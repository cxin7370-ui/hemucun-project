import * as THREE from 'three';
import {
  CAMPUS_BUILDINGS,
  CAMPUS_CATEGORIES,
  CampusBuildingEntry,
  CampusCategory,
} from '../data/campus_buildings';
import {
  CAMPUS_MESH_BIN_B64,
  CAMPUS_MESH_MANIFEST,
  CAMPUS_QUANT_SCALE,
  MeshBucketMeta,
} from '../data/campus_mesh_data';
import { batchStaticObjects } from './batcher';
import { CampusTextureBundle } from './campus_textures';
import { getGroundHeight } from './campus_terrain';
import { Season, WorldContext } from './types';

function decodeBase64ToBytes(b64: string): Uint8Array {
  const binStr = atob(b64);
  const len = binStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

/**
 * Decodes a quantized mesh bucket from CAMPUS_MESH_BIN_B64 into a non-indexed BufferGeometry
 * with crisp flat/faceted normals and world-space box-projected UVs so procedural PBR textures
 * tile cleanly across every wall, roof, step, and cylinder without stretching!
 */
function buildBucketGeometry(
  rawBytes: Uint8Array,
  meta: MeshBucketMeta,
  uvScale = 0.14
): THREE.BufferGeometry {
  const dv = new DataView(rawBytes.buffer, rawBytes.byteOffset, rawBytes.byteLength);
  const invScale = 1 / CAMPUS_QUANT_SCALE;

  const verts = new Float32Array(meta.vCount * 3);
  for (let i = 0; i < meta.vCount; i++) {
    const o = meta.vOff + i * 6;
    verts[i * 3] = dv.getInt16(o, true) * invScale;
    verts[i * 3 + 1] = dv.getInt16(o + 2, true) * invScale;
    verts[i * 3 + 2] = dv.getInt16(o + 4, true) * invScale;
  }

  const triVerts = meta.iCount;
  const posArr = new Float32Array(triVerts * 3);
  const uvArr = new Float32Array(triVerts * 2);

  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const norm = new THREE.Vector3();

  for (let t = 0; t < triVerts; t += 3) {
    const i0 = meta.u32
      ? dv.getUint32(meta.iOff + t * 4, true)
      : dv.getUint16(meta.iOff + t * 2, true);
    const i1 = meta.u32
      ? dv.getUint32(meta.iOff + (t + 1) * 4, true)
      : dv.getUint16(meta.iOff + (t + 1) * 2, true);
    const i2 = meta.u32
      ? dv.getUint32(meta.iOff + (t + 2) * 4, true)
      : dv.getUint16(meta.iOff + (t + 2) * 2, true);

    a.set(verts[i0 * 3], verts[i0 * 3 + 1], verts[i0 * 3 + 2]);
    b.set(verts[i1 * 3], verts[i1 * 3 + 1], verts[i1 * 3 + 2]);
    c.set(verts[i2 * 3], verts[i2 * 3 + 1], verts[i2 * 3 + 2]);

    ab.subVectors(b, a);
    ac.subVectors(c, a);
    norm.crossVectors(ab, ac).normalize();

    const anx = Math.abs(norm.x);
    const any = Math.abs(norm.y);
    const anz = Math.abs(norm.z);

    const pts = [a, b, c];
    for (let k = 0; k < 3; k++) {
      const p = pts[k];
      const outV = t + k;
      posArr[outV * 3] = p.x;
      posArr[outV * 3 + 1] = p.y;
      posArr[outV * 3 + 2] = p.z;

      if (any >= anx && any >= anz) {
        // Horizontal roof / floor projection (XZ)
        uvArr[outV * 2] = p.x * uvScale;
        uvArr[outV * 2 + 1] = p.z * uvScale;
      } else if (anx >= anz) {
        // East/West wall projection (ZY)
        uvArr[outV * 2] = p.z * uvScale;
        uvArr[outV * 2 + 1] = p.y * uvScale;
      } else {
        // North/South wall projection (XY)
        uvArr[outV * 2] = p.x * uvScale;
        uvArr[outV * 2 + 1] = p.y * uvScale;
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.computeVertexNormals();
  return geo;
}

export interface CampusArchController {
  archRoot: THREE.Group;
  setHighlightedCategory: (cat: CampusCategory | 'ALL') => void;
  setSelectedBuilding: (id: string | null) => void;
  toggleMainGate: () => void;
}

export function buildCampusArchitecture(
  ctx: WorldContext,
  textures: CampusTextureBundle
): CampusArchController {
  const archRoot = new THREE.Group();
  archRoot.name = 'TuanjieluCampusArchitecture';

  const rawBytes = decodeBase64ToBytes(CAMPUS_MESH_BIN_B64);

  // ── 1. Architectural Material Palette (Stylized Silk-Road Collegiate Jewel-Box) ──
  const matGroundTop = new THREE.MeshStandardMaterial({
    map: textures.campusGround,
    color: '#dad4c8',
    roughness: 0.88,
    metalness: 0.02,
  });
  const matGroundWall = new THREE.MeshStandardMaterial({
    color: '#9c968b',
    roughness: 0.86,
    flatShading: true,
  });
  const matMainWall = new THREE.MeshStandardMaterial({
    map: textures.sandstoneFacade,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: textures.sandstoneGlow,
    emissiveIntensity: 0.0,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const matAcademicWall = new THREE.MeshStandardMaterial({
    map: textures.terracottaFacade,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: textures.terracottaGlow,
    emissiveIntensity: 0.0,
    roughness: 0.76,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const matRotundaWall = new THREE.MeshStandardMaterial({
    map: textures.rotundaFacade,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: textures.rotundaGlow,
    emissiveIntensity: 0.0,
    roughness: 0.56,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const matDormWall = new THREE.MeshStandardMaterial({
    map: textures.dormFacade,
    emissive: new THREE.Color('#ffffff'),
    emissiveMap: textures.dormGlow,
    emissiveIntensity: 0.0,
    roughness: 0.78,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  ctx.windowGlowMaterials.push(matMainWall, matAcademicWall, matRotundaWall, matDormWall);
  const matSlateRoof = new THREE.MeshStandardMaterial({
    map: textures.slateRoof,
    color: '#738596',
    roughness: 0.58,
    metalness: 0.12,
    side: THREE.DoubleSide,
  });
  const matWarmRoof = new THREE.MeshStandardMaterial({
    map: textures.slateRoof,
    color: '#a36b54',
    roughness: 0.64,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  const matTealRoof = new THREE.MeshStandardMaterial({
    color: '#2f828d',
    roughness: 0.34,
    metalness: 0.22,
    side: THREE.DoubleSide,
  });
  const matPlinth = new THREE.MeshStandardMaterial({
    map: textures.plazaPaver,
    roughness: 0.84,
    metalness: 0.02,
  });
  const matCorridor = new THREE.MeshStandardMaterial({
    color: '#e8dfd1',
    roughness: 0.76,
    flatShading: true,
  });
  const matGateStone = new THREE.MeshStandardMaterial({
    color: '#d9d2c4',
    roughness: 0.72,
  });
  const matGrandstand = new THREE.MeshStandardMaterial({
    color: '#ded7cb',
    roughness: 0.78,
  });
  const matGrandstandSteps = new THREE.MeshStandardMaterial({
    map: textures.concreteSteps,
    roughness: 0.82,
  });
  const matTrack = new THREE.MeshStandardMaterial({
    map: textures.trackSurface,
    roughness: 0.86,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matTurf = new THREE.MeshStandardMaterial({
    map: textures.turfGrass,
    roughness: 0.9,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const matCourt = new THREE.MeshStandardMaterial({
    map: textures.courtAcrylic,
    roughness: 0.78,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const matLines = new THREE.MeshStandardMaterial({
    color: '#f5f8fa',
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const matGoalMetal = new THREE.MeshStandardMaterial({
    color: '#eef2f5',
    roughness: 0.35,
    metalness: 0.45,
  });
  const matWinterSnow = new THREE.MeshStandardMaterial({
    color: '#f5f9fd',
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  // Warm studio glowing window material (subtle reflective amber by day, cozy warm golden glow at dusk & night!)
  const matWindowGlow = new THREE.MeshStandardMaterial({
    color: '#2f4b61',
    emissive: new THREE.Color('#ffbe66'),
    emissiveIntensity: 0.4,
    roughness: 0.22,
    metalness: 0.35,
  });
  ctx.windowGlowMaterials.push(matWindowGlow);

  const matCyanGlow = new THREE.MeshStandardMaterial({
    color: '#34838e',
    emissive: new THREE.Color('#6fe2e8'),
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.38,
  });
  ctx.windowGlowMaterials.push(matCyanGlow);

  // ── 2. Instantiate All 29 Extracted GLB Buckets with Exact World Geometry ──
  const bucketConfig: Record<
    string,
    { mat: THREE.Material; uvScale: number; cast: boolean; recv: boolean; snowRoof?: boolean }
  > = {
    campus_ground_top: { mat: matGroundTop, uvScale: 0.12, cast: false, recv: true },
    campus_ground_wall: { mat: matGroundWall, uvScale: 0.2, cast: true, recv: true },
    plinth_stone: { mat: matPlinth, uvScale: 0.18, cast: true, recv: true },
    plaza_monument: { mat: matGateStone, uvScale: 0.2, cast: true, recv: true },
    corridor: { mat: matCorridor, uvScale: 0.22, cast: true, recv: true, snowRoof: true },
    gate_arch: { mat: matGateStone, uvScale: 0.18, cast: true, recv: true },
    gate_arch_roof: { mat: matSlateRoof, uvScale: 0.18, cast: true, recv: true, snowRoof: true },

    bldg_main: { mat: matMainWall, uvScale: 0.11, cast: true, recv: true },
    bldg_main_roof: { mat: matSlateRoof, uvScale: 0.12, cast: true, recv: true, snowRoof: true },
    bldg_academic: { mat: matAcademicWall, uvScale: 0.12, cast: true, recv: true },
    bldg_academic_roof: { mat: matWarmRoof, uvScale: 0.12, cast: true, recv: true, snowRoof: true },
    bldg_tower: { mat: matAcademicWall, uvScale: 0.13, cast: true, recv: true },
    bldg_tower_roof: { mat: matSlateRoof, uvScale: 0.15, cast: true, recv: true, snowRoof: true },
    bldg_rotunda: { mat: matRotundaWall, uvScale: 0.14, cast: true, recv: true },
    bldg_rotunda_roof: { mat: matTealRoof, uvScale: 0.14, cast: true, recv: true, snowRoof: true },
    bldg_gallery: { mat: matMainWall, uvScale: 0.14, cast: true, recv: true },
    bldg_gallery_roof: { mat: matTealRoof, uvScale: 0.14, cast: true, recv: true, snowRoof: true },
    bldg_office: { mat: matMainWall, uvScale: 0.13, cast: true, recv: true },
    bldg_office_roof: { mat: matSlateRoof, uvScale: 0.14, cast: true, recv: true, snowRoof: true },
    bldg_dorm: { mat: matDormWall, uvScale: 0.14, cast: true, recv: true },
    bldg_dorm_roof: { mat: matWarmRoof, uvScale: 0.14, cast: true, recv: true, snowRoof: true },

    grandstand: { mat: matGrandstand, uvScale: 0.14, cast: true, recv: true },
    grandstand_steps: { mat: matGrandstandSteps, uvScale: 0.2, cast: true, recv: true },
    grandstand_roof: { mat: matSlateRoof, uvScale: 0.14, cast: true, recv: true, snowRoof: true },

    track_red: { mat: matTrack, uvScale: 0.12, cast: false, recv: true },
    turf_green: { mat: matTurf, uvScale: 0.08, cast: false, recv: true },
    court_blue: { mat: matCourt, uvScale: 0.18, cast: false, recv: true },
    sport_lines: { mat: matLines, uvScale: 0.2, cast: false, recv: true },
    goal_metal: { mat: matGoalMetal, uvScale: 0.3, cast: true, recv: true },
  };

  const snowGroup = new THREE.Group();
  snowGroup.name = 'CampusWinterSnowOverlays';
  ctx.snowMeshes.push(snowGroup);

  for (const [bname, meta] of Object.entries(CAMPUS_MESH_MANIFEST)) {
    const cfg = bucketConfig[bname];
    if (!cfg) continue;
    const geo = buildBucketGeometry(rawBytes, meta, cfg.uvScale);
    const mesh = new THREE.Mesh(geo, cfg.mat);
    mesh.name = `glb_${bname}`;
    mesh.castShadow = cfg.cast;
    mesh.receiveShadow = cfg.recv;
    archRoot.add(mesh);

    // Add thin lifted winter snow blanket on building roofs!
    if (cfg.snowRoof) {
      const sMesh = new THREE.Mesh(geo, matWinterSnow);
      sMesh.position.y = 0.09;
      sMesh.receiveShadow = true;
      snowGroup.add(sMesh);
    }
  }

  // Seasonal ground & turf tinting (fresh green in spring/summer, warm golden-stone in autumn, snowy frost in winter!)
  ctx.seasonListeners.push((season: Season) => {
    if (season === 'winter') {
      matGroundTop.color.set('#e8f0f6');
      matPlinth.color.set('#dce5ee');
      matTurf.color.set('#b9d4c4');
      matTrack.color.set('#c4847a');
    } else if (season === 'autumn') {
      matGroundTop.color.set('#dad2c2');
      matPlinth.color.set('#e2d7c4');
      matTurf.color.set('#8db05a');
      matTrack.color.set('#c95442');
    } else if (season === 'spring') {
      matGroundTop.color.set('#d7dfd0');
      matPlinth.color.set('#e0dfd6');
      matTurf.color.set('#6cb85b');
      matTrack.color.set('#cf5240');
    } else {
      matGroundTop.color.set('#d2d7cc');
      matPlinth.color.set('#dcdbd4');
      matTurf.color.set('#55a84e');
      matTrack.color.set('#cc4e3c');
    }
  });

  // ── 3. Handcrafted Architectural Detail Overlays (Refining & Elevating the GLB) ──
  const detailGroup = new THREE.Group();
  detailGroup.name = 'ArchitecturalMicroDetails';

  const matTrimGold = new THREE.MeshStandardMaterial({ color: '#d4a656', roughness: 0.42, metalness: 0.36 });
  const matTrimDark = new THREE.MeshStandardMaterial({ color: '#394652', roughness: 0.56, metalness: 0.25 });
  const matTrimTimber = new THREE.MeshStandardMaterial({ color: '#8f5d38', roughness: 0.82 });
  const matTrimStone = new THREE.MeshStandardMaterial({ color: '#ece5d8', roughness: 0.72 });
  const matChrome = new THREE.MeshStandardMaterial({ color: '#cfd9e2', roughness: 0.26, metalness: 0.72 });
  const matOrangeRim = new THREE.MeshStandardMaterial({ color: '#e65c28', roughness: 0.45, metalness: 0.2 });
  const matBackboard = new THREE.MeshStandardMaterial({
    color: '#d9effa',
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.72,
  });

  // A-01 Flagship Southwest Teaching Building: golden roof crown skylight pavilion & east portico fascia
  const mainPenthouse = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.35, 9.2), matTrimStone);
  mainPenthouse.position.set(-25.6, 16.45, 31.25);
  mainPenthouse.castShadow = true;
  detailGroup.add(mainPenthouse);
  const mainPentRoof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.25, 9.8), matSlateRoof);
  mainPentRoof.position.set(-25.6, 17.2, 31.25);
  detailGroup.add(mainPentRoof);
  const mainPentGlow = new THREE.Mesh(new THREE.BoxGeometry(5.75, 0.55, 7.6), matCyanGlow);
  mainPentGlow.position.set(-25.6, 16.5, 31.25);
  detailGroup.add(mainPentGlow);
  const porticoTrim = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 11.4), matTrimGold);
  porticoTrim.position.set(-19.4, 5.9, 31.25);
  detailGroup.add(porticoTrim);

  // A-02 Central U-Shaped Teaching Complex: rooftop architectural daylight skylights
  for (let i = 0; i < 3; i++) {
    const sk = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.65, 2.2), matCyanGlow);
    sk.position.set(6.5 + i * 5.8, 9.55, 2.75);
    detailGroup.add(sk);
    const skCap = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.14, 2.5), matTrimDark);
    skCap.position.set(6.5 + i * 5.8, 9.9, 2.75);
    detailGroup.add(skCap);
  }

  // B-01 Iconic Circular Art Theater / Auditorium (X≈4.15, Z≈33.4, Ytop≈5.0)
  // Crown it with a signature Silk-Road青绿 glazed clerestory drum & ribbed lantern dome!
  const rotundaDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.15, 1.35, 24), matCyanGlow);
  rotundaDrum.position.set(4.15, 5.15, 33.4);
  rotundaDrum.castShadow = true;
  detailGroup.add(rotundaDrum);
  const rotundaRing = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.14, 8, 28), matTrimGold);
  rotundaRing.rotation.x = Math.PI / 2;
  rotundaRing.position.set(4.15, 5.82, 33.4);
  detailGroup.add(rotundaRing);
  const rotundaCap = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 3.22, 0.72, 24), matTealRoof);
  rotundaCap.position.set(4.15, 6.2, 33.4);
  rotundaCap.castShadow = true;
  detailGroup.add(rotundaCap);
  const rotundaSnowCap = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 3.12, 0.35, 24), matWinterSnow);
  rotundaSnowCap.position.set(4.15, 6.42, 33.4);
  snowGroup.add(rotundaSnowCap);
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.45, 0.16), matTrimStone);
    rib.position.set(4.15 + Math.cos(a) * 3.05, 5.15, 33.4 + Math.sin(a) * 3.05);
    detailGroup.add(rib);
  }

  // B-02 Southeast Art Gallery & Cylindrical Turret (n[100] at X=13.63, Z=32.53, Ytop=7.3)
  const turretCap = new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.35, 16), matTealRoof);
  turretCap.position.set(13.63, 7.95, 32.53);
  turretCap.castShadow = true;
  detailGroup.add(turretCap);
  const turretGlow = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.75, 16), matWindowGlow);
  turretGlow.position.set(13.63, 6.85, 32.53);
  detailGroup.add(turretGlow);

  // E-02 Seven-Bay Cultural Pergola Corridor Timber Trellis Beams & Climbing Seasonal Vines
  const vineMat = new THREE.MeshStandardMaterial({
    color: '#d99834',
    roughness: 0.85,
    flatShading: true,
  });
  ctx.seasonListeners.push((season: Season) => {
    const col: Record<Season, string> = {
      autumn: '#d99430',
      winter: '#dce8f2',
      spring: '#eb9eb8',
      summer: '#3e8c44',
    };
    vineMat.color.set(col[season]);
  });
  for (let z = -4.6; z <= 15.2; z += 1.65) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.14, 0.22), matTrimTimber);
    slat.position.set(-7.0, 5.15, z);
    slat.castShadow = true;
    detailGroup.add(slat);
  }
  for (let z = -3.8; z <= 14.4; z += 3.3) {
    const vine = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), vineMat);
    vine.scale.set(2.2, 0.55, 1.3);
    vine.position.set(-7.0, 5.38, z);
    detailGroup.add(vine);
  }

  // D-02 North Stadium Rostrum Canopy Banner & 4 Tall Stadium Floodlight Towers
  const bannerMat = new THREE.MeshStandardMaterial({ map: textures.rostrumBanner, roughness: 0.55 });
  const banner = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.15, 0.18), bannerMat);
  banner.position.set(10.55, 7.2, -44.08);
  detailGroup.add(banner);
  // Twin ceremonial flagpoles flanking rostrum
  for (const fx of [4.8, 16.3]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 6.5, 8), matChrome);
    pole.position.set(fx, 5.2, -44.4);
    detailGroup.add(pole);
  }

  // 4 Stadium Floodlight Masts around the running track
  const floodLampMat = new THREE.MeshStandardMaterial({
    color: '#fff9e8',
    emissive: new THREE.Color('#ffe09e'),
    emissiveIntensity: 0.25,
    roughness: 0.2,
  });
  ctx.windowGlowMaterials.push(floodLampMat);
  const floodCoords: Array<[number, number, number]> = [
    [-11.8, -42.5, 0.7],
    [32.5, -42.5, -0.7],
    [-11.8, -18.5, 2.4],
    [32.5, -18.5, -2.4],
  ];
  for (const [fx, fz, rotY] of floodCoords) {
    const gy = getGroundHeight(fx, fz);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.22, 11.2, 8), matTrimDark);
    mast.position.set(fx, gy + 5.6, fz);
    mast.castShadow = true;
    detailGroup.add(mast);

    const head = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 0.28), matTrimDark);
    head.position.set(fx, gy + 11.2, fz);
    head.rotation.y = rotY;
    detailGroup.add(head);

    const lampFace = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.45, 0.12), floodLampMat);
    lampFace.position.set(fx + Math.sin(rotY) * 0.16, gy + 11.2, fz + Math.cos(rotY) * 0.16);
    lampFace.rotation.y = rotY;
    detailGroup.add(lampFace);
  }

  // D-03 Four Crisp Basketball Hoops on the Twin Blue Courts (Z = -14.6, courts X=[-1.4..6.5] and X=[7.8..15.7])
  const hoopSpecs: Array<[number, number, number]> = [
    [-1.25, -14.6, 1],
    [6.35, -14.6, -1],
    [7.95, -14.6, 1],
    [15.55, -14.6, -1],
  ];
  const courtY = getGroundHeight(7.2, -14.6);
  for (const [hx, hz, dirX] of hoopSpecs) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.95, 8), matTrimDark);
    post.position.set(hx, courtY + 1.48, hz);
    post.castShadow = true;
    detailGroup.add(post);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.1), matTrimDark);
    arm.position.set(hx + dirX * 0.35, courtY + 2.85, hz);
    detailGroup.add(arm);

    const board = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 1.35), matBackboard);
    board.position.set(hx + dirX * 0.72, courtY + 2.9, hz);
    detailGroup.add(board);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 12), matOrangeRim);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(hx + dirX * 0.96, courtY + 2.66, hz);
    detailGroup.add(rim);
  }

  // E-01 Main South Gate Golden Plaque ("团结路校区") + Campus Perimeter Iron Fence
  const plaqueMat = new THREE.MeshStandardMaterial({ map: textures.gatePlaque, roughness: 0.36, metalness: 0.25 });
  const gatePlaqueMesh = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.65, 0.26), plaqueMat);
  gatePlaqueMesh.position.set(13.18, 3.65, 45.75);
  gatePlaqueMesh.castShadow = true;
  detailGroup.add(gatePlaqueMesh);

  // Subtle gold trim cap over gate beam
  const gateCap = new THREE.Mesh(new THREE.BoxGeometry(11.1, 0.18, 1.55), matTrimGold);
  gateCap.position.set(13.18, 4.55, 45.05);
  detailGroup.add(gateCap);

  // Neat Campus Perimeter Stone Piers & Wrought-Iron Fence around West, North, East & South flanks
  const addFenceRun = (x0: number, z0: number, x1: number, z1: number, piers: number) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    for (let i = 0; i <= piers; i++) {
      const t = i / piers;
      const px = x0 + dx * t;
      const pz = z0 + dz * t;
      const py = getGroundHeight(px, pz);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.7, 0.42), matTrimStone);
      pier.position.set(px, py + 0.85, pz);
      pier.castShadow = true;
      detailGroup.add(pier);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.14, 0.52), matTrimDark);
      cap.position.set(px, py + 1.75, pz);
      detailGroup.add(cap);
    }
    const midX = (x0 + x1) * 0.5;
    const midZ = (z0 + z1) * 0.5;
    const midY = getGroundHeight(midX, midZ);
    const baseWall = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.58, len), matTrimStone);
    baseWall.position.set(midX, midY + 0.29, midZ);
    baseWall.rotation.y = angle;
    detailGroup.add(baseWall);

    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), matTrimDark);
    railTop.position.set(midX, midY + 1.48, midZ);
    railTop.rotation.y = angle;
    detailGroup.add(railTop);
  };
  addFenceRun(-40.2, 52.8, -7.8, 52.8, 7);   // South-West fence
  addFenceRun(35.2, 52.8, 40.2, 52.8, 2);    // South-East short fence
  addFenceRun(-40.2, -53.2, -40.2, 52.8, 16); // West perimeter fence
  addFenceRun(40.2, -53.2, 40.2, 52.8, 16);   // East perimeter fence
  addFenceRun(-40.2, -53.2, 40.2, -53.2, 12); // North perimeter fence

  // Batch all static micro-details into minimal draw calls!
  archRoot.add(detailGroup);
  batchStaticObjects([detailGroup], ctx, 'BatchedCampusMicroDetails');
  archRoot.add(snowGroup);

  // ── 4. Dynamic Interactive Landmarks (unbatched so they animate smoothly!) ──

  // 4A. Crisp Low-Poly Animated Electric Telescopic Gate (replaces 354k-tri pCube664 with ~120 tris!)
  const teleGateGroup = new THREE.Group();
  teleGateGroup.name = 'InteractiveTelescopicGate';
  const gateY = getGroundHeight(13.2, 45.0);
  teleGateGroup.position.set(13.15, gateY, 45.05);
  const gateBars: THREE.Mesh[] = [];
  for (let i = 0; i < 11; i++) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 0.34), matChrome);
    post.position.set(-2.6 + i * 0.52, 0.58, 0);
    post.castShadow = true;
    teleGateGroup.add(post);
    gateBars.push(post);
  }
  const topTrack = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.08, 0.26), matChrome);
  topTrack.position.set(0, 1.12, 0);
  teleGateGroup.add(topTrack);
  const gateBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), matTrimGold);
  gateBeacon.position.set(-2.6, 1.24, 0);
  teleGateGroup.add(gateBeacon);
  archRoot.add(teleGateGroup);

  let gateOpen = false;
  let gateProgress = 0;
  const toggleMainGate = () => {
    gateOpen = !gateOpen;
    ctx.showToast(gateOpen ? '团结路主校门电动伸缩门已开启' : '团结路主校门电动伸缩门已关闭');
  };

  // 4B. Central Flagpole Plaza Stainless Pole & Gently Waving Crimson Flag (TJ-E-03)
  const flagX = -3.4;
  const flagZ = 24.4;
  const flagBaseY = getGroundHeight(flagX, flagZ);
  const flagPedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.85, 0.42, 16), matTrimStone);
  flagPedestal.position.set(flagX, flagBaseY + 0.21, flagZ);
  flagPedestal.receiveShadow = true;
  archRoot.add(flagPedestal);

  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 10.6, 10), matChrome);
  flagPole.position.set(flagX, flagBaseY + 5.5, flagZ);
  flagPole.castShadow = true;
  archRoot.add(flagPole);

  const flagFinial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), matTrimGold);
  flagFinial.position.set(flagX, flagBaseY + 10.85, flagZ);
  archRoot.add(flagFinial);

  const flagGeo = new THREE.PlaneGeometry(2.4, 1.55, 10, 4);
  flagGeo.translate(1.2, 0, 0);
  const flagBasePos = new Float32Array((flagGeo.getAttribute('position') as THREE.BufferAttribute).array);
  const flagMat = new THREE.MeshStandardMaterial({
    color: '#c92622',
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.position.set(flagX + 0.06, flagBaseY + 9.85, flagZ);
  flagMesh.castShadow = true;
  archRoot.add(flagMesh);

  // ── 5. Floating Category & Selection Highlight Beacons + Building Colliders & Interactables ──
  const beaconMap = new Map<string, { pin: THREE.Mesh; ring: THREE.Mesh; entry: CampusBuildingEntry; baseY: number }>();

  for (const entry of CAMPUS_BUILDINGS) {
    const gy = getGroundHeight(entry.x, entry.z);
    const catColor = CAMPUS_CATEGORIES[entry.category].color;

    // Add walk collider for solid buildings (skip open sports grounds / gate walkway / plaza)
    if (entry.category === 'A' || entry.category === 'B' || entry.category === 'C' || entry.id === 'TJ-D-02') {
      const hw = entry.footprintW * 0.46;
      const hd = entry.footprintD * 0.46;
      ctx.colliders.push({
        type: 'box',
        id: `col_${entry.id}`,
        minX: entry.x - hw,
        maxX: entry.x + hw,
        minZ: entry.z - hd,
        maxZ: entry.z + hd,
        minY: gy - 1,
        maxY: gy + entry.height + 2,
        enabled: true,
      });
    }

    // Subtle floating diamond pin (shown when category filtered or building selected)
    const pinY = gy + entry.height + 2.6;
    const pinMat = new THREE.MeshStandardMaterial({
      color: catColor,
      emissive: new THREE.Color(catColor),
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const pin = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), pinMat);
    pin.position.set(entry.x, pinY, entry.z);
    pin.visible = false;
    archRoot.add(pin);

    const ringMat = new THREE.MeshBasicMaterial({
      color: catColor,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.3, 24), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(entry.x, gy + 0.25, entry.z);
    ring.visible = false;
    archRoot.add(ring);

    beaconMap.set(entry.id, { pin, ring, entry, baseY: pinY });

    // Contextual E-key inspection near major landmarks
    if (entry.id === 'TJ-E-01') {
      ctx.interactables.push({
        id: 'interact_gate',
        position: new THREE.Vector3(13.15, gateY + 1.2, 46.8),
        radius: 6.5,
        getLabel: () => (gateOpen ? '关闭主校门伸缩门' : '开启主校门伸缩门'),
        onInteract: toggleMainGate,
      });
    } else {
      ctx.interactables.push({
        id: `inspect_${entry.id}`,
        position: new THREE.Vector3(entry.x, gy + 1.5, entry.z + entry.footprintD * 0.5 + 2.2),
        radius: Math.max(4.5, entry.footprintW * 0.35),
        getLabel: () => `查看「${entry.name}」建筑档案`,
        onInteract: () => {
          const catMeta = CAMPUS_CATEGORIES[entry.category];
          ctx.showInfoCard(
            `${catMeta.fullName} · ${entry.id}`,
            entry.name,
            `【建筑体量】${entry.structure}\n【立面与材质】${entry.facade}\n【功能定位】${entry.usage}\n【模型来源】${entry.sourceRef}\n【精雕说明】${entry.verifyNote}`
          );
        },
      });
    }
  }

  let activeCat: CampusCategory | 'ALL' = 'ALL';
  let activeSelectedId: string | null = null;

  const refreshBeacons = () => {
    for (const [id, item] of beaconMap.entries()) {
      const matchCat = activeCat !== 'ALL' && item.entry.category === activeCat;
      const isSelected = activeSelectedId === id;
      item.pin.visible = matchCat || isSelected;
      item.ring.visible = isSelected;
      item.pin.scale.setScalar(isSelected ? 1.35 : 0.92);
    }
  };

  // Animation loop: waving flag, telescopic gate motion, floating highlight beacons
  ctx.updatables.push((dt, elapsed) => {
    // Smooth telescopic gate compression / expansion
    const target = gateOpen ? 1 : 0;
    if (Math.abs(gateProgress - target) > 0.002) {
      gateProgress += (target - gateProgress) * Math.min(1, dt * 4.5);
      const scaleX = 1 - gateProgress * 0.72;
      teleGateGroup.scale.x = scaleX;
      teleGateGroup.position.x = 13.15 - (1 - scaleX) * 2.6;
    }

    // Gentle wind wave on crimson flag
    const pos = flagGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const bx = flagBasePos[i * 3];
      const by = flagBasePos[i * 3 + 1];
      const amp = (bx / 2.4) * 0.18;
      const wz = Math.sin(elapsed * 4.2 - bx * 2.4 + by * 0.8) * amp;
      pos.setZ(i, wz);
    }
    pos.needsUpdate = true;

    // Hovering diamond pins
    for (const item of beaconMap.values()) {
      if (item.pin.visible) {
        item.pin.position.y = item.baseY + Math.sin(elapsed * 3.0) * 0.45;
        item.pin.rotation.y = elapsed * 1.4;
      }
    }
  });

  ctx.scene.add(archRoot);

  return {
    archRoot,
    setHighlightedCategory: (cat) => {
      activeCat = cat;
      refreshBeacons();
    },
    setSelectedBuilding: (id) => {
      activeSelectedId = id;
      refreshBeacons();
    },
    toggleMainGate,
  };
}
