import * as THREE from 'three';
import { CAMPUS_HEIGHT_GRID } from '../data/campus_mesh_data';
import { Season, WorldContext } from './types';

export const ISLAND_RADIUS = 84;
export const CAMPUS_HALF_X = 41.2;
export const CAMPUS_HALF_Z = 54.2;

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function isInsideIsland(x: number, z: number, margin = 2.5): boolean {
  return Math.hypot(x, z) <= ISLAND_RADIUS - margin;
}

export function isInsideCampus(x: number, z: number, margin = 0): boolean {
  return Math.abs(x) <= CAMPUS_HALF_X - margin && Math.abs(z) <= CAMPUS_HALF_Z - margin;
}

/** Exact bilinear lookup of the stepped ground surface extracted from 团结路校区.glb */
export function sampleCampusHeight(x: number, z: number): number {
  const g = CAMPUS_HEIGHT_GRID;
  const u = ((x - g.x0) / (g.x1 - g.x0)) * (g.nx - 1);
  const v = ((z - g.z0) / (g.z1 - g.z0)) * (g.nz - 1);
  const ix = Math.max(0, Math.min(g.nx - 2, Math.floor(u)));
  const iz = Math.max(0, Math.min(g.nz - 2, Math.floor(v)));
  const fx = Math.max(0, Math.min(1, u - ix));
  const fz = Math.max(0, Math.min(1, v - iz));

  const i00 = iz * g.nx + ix;
  const h00 = g.heights[i00];
  const h10 = g.heights[i00 + 1];
  const h01 = g.heights[i00 + g.nx];
  const h11 = g.heights[i00 + g.nx + 1];

  return (
    h00 * (1 - fx) * (1 - fz) +
    h10 * fx * (1 - fz) +
    h01 * (1 - fx) * fz +
    h11 * fx * fz
  );
}

/**
 * Unified terrain elevation for the circular micro-diorama exhibition disc:
 * - Inside campus footprint: exact stepped terrace height from 团结路校区.glb
 * - South front boulevard (团结路): smooth flat street plateau around y = 0.52
 * - Far northern arc behind stadium: sculpted faceted Tianshan / Bogda snow peaks
 *   echoing hemucun-project's iconic jewel-box diorama silhouette!
 */
export function getGroundHeight(x: number, z: number): number {
  if (isInsideCampus(x, z, 0.3)) {
    return sampleCampusHeight(x, z);
  }

  const radial = Math.hypot(x, z);
  const rimTaper = 1 - smoothstep(ISLAND_RADIUS - 14.5, ISLAND_RADIUS - 1.4, radial);

  // Subtle low-poly park surround height
  let h = 0.42 + (hash2(Math.floor(x * 0.24 + 5), Math.floor(z * 0.24 + 9)) - 0.5) * 0.14;

  // Gentle transition near campus boundary
  const dx = Math.max(0, Math.abs(x) - CAMPUS_HALF_X);
  const dz = Math.max(0, Math.abs(z) - CAMPUS_HALF_Z);
  const edgeDist = Math.hypot(dx, dz);
  if (edgeDist < 6.0) {
    const t = 1 - smoothstep(0, 6.0, edgeDist);
    const edgeCampusH = sampleCampusHeight(
      Math.max(-CAMPUS_HALF_X + 0.5, Math.min(CAMPUS_HALF_X - 0.5, x)),
      Math.max(-CAMPUS_HALF_Z + 0.5, Math.min(CAMPUS_HALF_Z - 0.5, z))
    );
    h = h * (1 - t) + Math.min(edgeCampusH, 1.35) * t;
  }

  // Sculpted faceted Tianshan / Bogda twin snow peaks framing the northern horizon (Z < -54)
  if (z < -53.5) {
    const northMask = smoothstep(-53.5, -61.5, z);
    const nwPeak = Math.exp(-((x + 26) ** 2 / 310 + (z + 70) ** 2 / 115)) * 18.8;
    const nePeak = Math.exp(-((x - 22) ** 2 / 330 + (z + 69) ** 2 / 120)) * 21.2;
    const midPeak = Math.exp(-((x - 2) ** 2 / 260 + (z + 73) ** 2 / 95)) * 14.2;
    const facet = (hash2(Math.floor(x * 0.28), Math.floor(z * 0.28)) - 0.5) * 1.65 * northMask;
    h += (nwPeak + nePeak + midPeak + facet) * northMask * (0.14 + 0.86 * rimTaper);
  }

  return h;
}

/** Distance factor (0..1) for southern Tuanjielu Boulevard & campus perimeter loop */
function getBoulevardFactor(x: number, z: number): number {
  // Tuanjielu Avenue running east-west right outside the south main gate (z ≈ 58..65)
  const aveDist = Math.abs(z - 60.5);
  const onAve = 1 - smoothstep(2.9, 4.1, aveDist);
  const withinDisc = 1 - smoothstep(54, 62, Math.abs(x));
  return onAve * withinDisc;
}

interface DiscSeasonPalette {
  lawn: THREE.Color;
  road: THREE.Color;
  mountainFlank: THREE.Color;
  mountainSnow: THREE.Color;
  plinthSide: THREE.Color;
  snowLineY: number;
}

const SEASON_PALETTES: Record<Season, DiscSeasonPalette> = {
  autumn: {
    lawn: new THREE.Color('#9ea355'),
    road: new THREE.Color('#5a626b'),
    mountainFlank: new THREE.Color('#5f6939'),
    mountainSnow: new THREE.Color('#f1f6fa'),
    plinthSide: new THREE.Color('#d2c7b2'),
    snowLineY: 9.8,
  },
  winter: {
    lawn: new THREE.Color('#eef4f9'),
    road: new THREE.Color('#778591'),
    mountainFlank: new THREE.Color('#2f533c'),
    mountainSnow: new THREE.Color('#f8fbff'),
    plinthSide: new THREE.Color('#dce6ef'),
    snowLineY: 5.5,
  },
  spring: {
    lawn: new THREE.Color('#7cb35d'),
    road: new THREE.Color('#59626c'),
    mountainFlank: new THREE.Color('#3b6e44'),
    mountainSnow: new THREE.Color('#f2f7fb'),
    plinthSide: new THREE.Color('#cfd8cc'),
    snowLineY: 11.2,
  },
  summer: {
    lawn: new THREE.Color('#579146'),
    road: new THREE.Color('#525b65'),
    mountainFlank: new THREE.Color('#2a5b35'),
    mountainSnow: new THREE.Color('#eff5fa'),
    plinthSide: new THREE.Color('#c8d4c6'),
    snowLineY: 13.0,
  },
};

export function buildCampusTerrain(ctx: WorldContext): void {
  const group = new THREE.Group();
  group.name = 'TuanjieluDioramaDisc';

  // 1. Polar-grid top exhibition disc (exact Option-A hemucun-project floating disc craftsmanship!)
  const radialSegs = 64;
  const angularSegs = 104;
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  // Keep inner campus area slightly depressed (-0.08) so the exact GLB campus_ground_top slab sits cleanly on top with zero z-fighting!
  const sampleDiscY = (x: number, z: number) => {
    if (isInsideCampus(x, z, 0.2)) {
      return Math.min(0.32, sampleCampusHeight(x, z) - 0.18);
    }
    return getGroundHeight(x, z);
  };

  positions.push(0, sampleDiscY(0, 0), 0);
  colors.push(1, 1, 1);

  for (let rIdx = 1; rIdx <= radialSegs; rIdx++) {
    const t = rIdx / radialSegs;
    for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
      const angle = (aIdx / angularSegs) * Math.PI * 2;
      const r = t * ISLAND_RADIUS;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      let y = sampleDiscY(x, z);
      if (rIdx === radialSegs) {
        y = Math.min(y, 0.56);
      } else if (rIdx === radialSegs - 1) {
        y = Math.min(y, Math.max(0.66, y * 0.65));
      }
      positions.push(x, y, z);
      colors.push(1, 1, 1);
    }
  }

  for (let a = 0; a < angularSegs; a++) {
    const next = (a + 1) % angularSegs;
    indices.push(0, 1 + next, 1 + a);
  }
  for (let r = 1; r < radialSegs; r++) {
    const ringStart = 1 + (r - 1) * angularSegs;
    const nextRingStart = 1 + r * angularSegs;
    for (let a = 0; a < angularSegs; a++) {
      const next = (a + 1) % angularSegs;
      const v00 = ringStart + a;
      const v01 = ringStart + next;
      const v10 = nextRingStart + a;
      const v11 = nextRingStart + next;
      indices.push(v00, v01, v11);
      indices.push(v00, v11, v10);
    }
  }

  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  topGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  topGeo.setIndex(indices);
  topGeo.computeVertexNormals();

  const topMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.02,
    flatShading: true,
  });

  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  topMesh.castShadow = false;
  group.add(topMesh);

  // 2. Sleek Thin Floating Exhibition Plinth Rim (hemucun-project Option-A signature!)
  const rimBottomY = -2.4;
  const sidePositions: number[] = [];
  const sideIndices: number[] = [];
  const outerRingStart = 1 + (radialSegs - 1) * angularSegs;

  for (let a = 0; a <= angularSegs; a++) {
    const idx = outerRingStart + (a % angularSegs);
    const tx = positions[idx * 3];
    const ty = positions[idx * 3 + 1];
    const tz = positions[idx * 3 + 2];
    sidePositions.push(tx, ty, tz);
    sidePositions.push(tx * 0.986, rimBottomY, tz * 0.986);
  }
  for (let a = 0; a < angularSegs; a++) {
    const i0 = a * 2;
    const i1 = i0 + 1;
    const i2 = i0 + 2;
    const i3 = i0 + 3;
    sideIndices.push(i0, i1, i3);
    sideIndices.push(i0, i3, i2);
  }

  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePositions, 3));
  sideGeo.setIndex(sideIndices);
  sideGeo.computeVertexNormals();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: SEASON_PALETTES.autumn.plinthSide,
    roughness: 0.68,
    metalness: 0.03,
  });
  const sideMesh = new THREE.Mesh(sideGeo, plinthMat);
  sideMesh.receiveShadow = true;
  group.add(sideMesh);

  const bottomCapGeo = new THREE.CircleGeometry(ISLAND_RADIUS * 0.988, angularSegs);
  bottomCapGeo.rotateX(Math.PI / 2);
  const bottomCap = new THREE.Mesh(
    bottomCapGeo,
    new THREE.MeshStandardMaterial({ color: '#a5b7c6', roughness: 0.9 })
  );
  bottomCap.position.y = rimBottomY;
  group.add(bottomCap);

  // 3. Crisp Tuanjielu Boulevard Lane Markings & Gate Crosswalk (z = 60.5)
  const stripeMat = new THREE.MeshStandardMaterial({ color: '#eef1f4', roughness: 0.72 });
  const roadGroup = new THREE.Group();
  roadGroup.name = 'TuanjieluBoulevardMarkings';
  // Dashed center line
  for (let x = -48; x <= 48; x += 6.0) {
    if (Math.abs(x - 10) < 5.5) continue; // leave crosswalk gap in front of main gate
    const dash = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.04, 0.22), stripeMat);
    dash.position.set(x, 0.49, 60.5);
    dash.receiveShadow = true;
    roadGroup.add(dash);
  }
  // Zebra crosswalk leading into the main school gate (x = 10)
  for (let zOff = -2.4; zOff <= 2.4; zOff += 0.8) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.045, 0.36), stripeMat);
    bar.position.set(10.0, 0.495, 60.5 + zOff);
    bar.receiveShadow = true;
    roadGroup.add(bar);
  }
  group.add(roadGroup);

  // 4. Four-Season Vertex Recoloring
  const recolorTerrain = (season: Season) => {
    const pal = SEASON_PALETTES[season];
    const colAttr = topGeo.getAttribute('color') as THREE.BufferAttribute;
    const posAttr = topGeo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = topGeo.getAttribute('normal') as THREE.BufferAttribute;
    const tmp = new THREE.Color();
    const sunlitFlank = new THREE.Color(season === 'autumn' ? '#9c7e38' : '#536e3b');

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);

      tmp.copy(pal.lawn);

      // Tuanjielu Boulevard asphalt band along south front
      const ave = getBoulevardFactor(x, z);
      if (ave > 0.01) {
        tmp.lerp(pal.road, ave * 0.92);
      }

      // Northern Tianshan / Bogda faceted mountain ridge coloring
      if (z < -54.0 && y > 2.2) {
        const steep = 1 - Math.max(0, Math.min(1, ny));
        const mFactor = smoothstep(2.2, 6.0, y);
        const snowPatch = smoothstep(pal.snowLineY, pal.snowLineY + 7.2, y - steep * 11.5);
        const flankTone = pal.mountainFlank.clone().lerp(sunlitFlank, smoothstep(0.05, 0.52, nx) * 0.6);
        const ridgeColor = flankTone.lerp(pal.mountainSnow, snowPatch);
        if (season === 'winter') {
          const flankMask = smoothstep(0.18, 0.44, steep) * (1 - smoothstep(13, 20, y));
          ridgeColor.lerp(flankTone, flankMask * 0.85);
        }
        tmp.lerp(ridgeColor, mFactor);
      }

      const jitter = (hash2(Math.round(x * 1.4), Math.round(z * 1.4)) - 0.5) * 0.028;
      tmp.offsetHSL(0, 0, jitter);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;
    plinthMat.color.copy(pal.plinthSide);
  };

  recolorTerrain('autumn');
  ctx.seasonListeners.push(recolorTerrain);
  ctx.scene.add(group);
}
