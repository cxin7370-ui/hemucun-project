import * as THREE from 'three';
import { CAMPUS_BUILDINGS } from '../data/campus_buildings';
import { batchStaticObjects } from './batcher';
import { CampusTextureBundle } from './campus_textures';
import { getGroundHeight, ISLAND_RADIUS, isInsideCampus } from './campus_terrain';
import { Season, TimeOfDay, WorldContext } from './types';

function hash2(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Ensures trees never spawn inside a building footprint, sports pitch, or basketball court */
function isClearForTree(x: number, z: number): boolean {
  if (Math.hypot(x, z) > ISLAND_RADIUS - 4.5) return false;
  // Keep off Tuanjielu Boulevard asphalt (z in [56.8, 64.2])
  if (z > 56.6 && z < 64.4 && Math.abs(x) < 62) return false;
  // Keep off sports track + pitch + basketball courts + grandstand
  if (x > -17.5 && x < 38.5 && z > -51.5 && z < -11.5) return false;
  // Keep off main entrance gate apron
  if (x > -8.5 && x < 20.5 && z > 42.5 && z < 53.5) return false;
  // Keep off central seven-bay corridor walkway
  if (x > -10.8 && x < -3.2 && z > -6.5 && z < 17.5) return false;
  // Keep off all solid buildings with generous margin
  for (const b of CAMPUS_BUILDINGS) {
    if (b.category === 'D' || b.id === 'TJ-E-01' || b.id === 'TJ-E-02') continue;
    const hw = b.footprintW * 0.5 + 2.2;
    const hd = b.footprintD * 0.5 + 2.2;
    if (Math.abs(x - b.x) < hw && Math.abs(z - b.z) < hd) return false;
  }
  // Keep clear of raised U-complex plinth
  if (x > -5.2 && x < 36.8 && z > -3.5 && z < 22.0) return false;
  // Keep clear of central flagpole circle
  if (Math.hypot(x + 3.4, z - 24.4) < 4.5) return false;
  return true;
}

export function buildCampusProps(ctx: WorldContext, textures: CampusTextureBundle): void {
  const propsGroup = new THREE.Group();
  propsGroup.name = 'TuanjieluCampusPropsAndTrees';

  // ── 1. Stylized Low-Poly Campus Forest (InstancedMesh: Conifers + Golden Poplars/Birches + Blossoms) ──
  const conifers: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const poplars: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];
  const blossoms: Array<{ x: number; y: number; z: number; s: number; r: number }> = [];

  // 1A. Ordered Boulevard & Avenue Trees (South Tuanjielu Ave, Central Avenue, West Dorm Belt, East Perimeter)
  const addAvenuePoplar = (x: number, z: number, scale = 1.0) => {
    if (!isClearForTree(x, z)) return;
    poplars.push({
      x,
      y: getGroundHeight(x, z),
      z,
      s: scale * (0.86 + hash2(x, z) * 0.28),
      r: hash2(z, x) * Math.PI * 2,
    });
  };

  // South Tuanjielu Boulevard double tree rows (both sides of the avenue!)
  for (let x = -50; x <= 50; x += 6.8) {
    if (Math.abs(x - 10) < 9.5) continue; // clear view of main gate & crosswalk
    addAvenuePoplar(x, 55.2, 1.05);
    addAvenuePoplar(x + 2.0, 65.8, 0.95);
  }
  // West Campus Main Spine Avenue (between west buildings & central corridor, x ≈ -15.5)
  for (let z = -34; z <= 46; z += 7.5) {
    addAvenuePoplar(-15.8, z, 1.02);
  }
  // East Campus Perimeter Boulevard (x ≈ 37.5)
  for (let z = -38; z <= 38; z += 8.2) {
    addAvenuePoplar(37.6, z, 0.96);
  }
  // West Outer Park Belt (x ≈ -36.5)
  for (let z = -44; z <= 44; z += 8.4) {
    addAvenuePoplar(-36.8, z, 0.98);
  }

  // 1B. Ornamental Courtyard Blossom Trees around Art Theater, Flag Plaza & U-complex front
  const blossomSpots: Array<[number, number, number]> = [
    [-11.8, 22.0, 0.95],
    [-12.2, 32.5, 0.92],
    [-11.5, 41.0, 0.88],
    [10.2, 23.8, 0.92],
    [25.2, 25.5, 0.95],
    [32.5, 27.5, 0.9],
    [26.8, 36.2, 0.88],
    [-15.5, 16.5, 0.9],
    [-18.2, -18.5, 0.86],
    [-18.2, -2.5, 0.86],
    [0.5, 41.8, 0.82],
    [10.8, 41.2, 0.84],
  ];
  for (const [bx, bz, bs] of blossomSpots) {
    if (isClearForTree(bx, bz)) {
      blossoms.push({ x: bx, y: getGroundHeight(bx, bz), z: bz, s: bs, r: hash2(bx, bz) * 6.28 });
    }
  }

  // 1C. Tianshan Foothill Conifers & Outer Diorama Parkland Belt (echoing hemucun-project's alpine fringe!)
  for (let i = 0; i < 260; i++) {
    const a = hash2(i, 1.7) * Math.PI * 2;
    const r = 46 + Math.sqrt(hash2(i, 4.3)) * (ISLAND_RADIUS - 50.5);
    const tx = Math.cos(a) * r;
    const tz = Math.sin(a) * r;
    if (isInsideCampus(tx, tz, -1.5)) continue;
    if (!isClearForTree(tx, tz)) continue;
    const ty = getGroundHeight(tx, tz);
    if (ty > 11.5) continue; // keep snow peaks crisp and bare above treeline!

    if (tz < -38) {
      conifers.push({ x: tx, y: ty, z: tz, s: 0.78 + hash2(i, 8.1) * 0.62, r: hash2(i, 2.9) * 6.28 });
    } else if (hash2(i, 9.4) > 0.42) {
      poplars.push({ x: tx, y: ty, z: tz, s: 0.82 + hash2(i, 5.5) * 0.44, r: hash2(i, 3.1) * 6.28 });
    } else {
      conifers.push({ x: tx, y: ty, z: tz, s: 0.72 + hash2(i, 6.2) * 0.45, r: hash2(i, 7.3) * 6.28 });
    }
  }

  // Build Instanced Conifers (3-tier faceted alpine spruce + optional winter snow caps)
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c402c', roughness: 0.9, flatShading: true });
  const spruceMat = new THREE.MeshStandardMaterial({ color: '#2b593c', roughness: 0.84, flatShading: true });
  const spruceSnowMat = new THREE.MeshStandardMaterial({ color: '#f2f7fc', roughness: 0.84, flatShading: true });

  const cTrunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 1.8, 6);
  const cCone1 = new THREE.ConeGeometry(1.45, 2.6, 6);
  const cCone2 = new THREE.ConeGeometry(1.12, 2.3, 6);
  const cCone3 = new THREE.ConeGeometry(0.75, 1.9, 6);
  const cSnowTop = new THREE.ConeGeometry(0.79, 1.15, 6);

  if (conifers.length > 0) {
    const instTr = new THREE.InstancedMesh(cTrunkGeo, trunkMat, conifers.length);
    const instC1 = new THREE.InstancedMesh(cCone1, spruceMat, conifers.length);
    const instC2 = new THREE.InstancedMesh(cCone2, spruceMat, conifers.length);
    const instC3 = new THREE.InstancedMesh(cCone3, spruceMat, conifers.length);
    const instSn = new THREE.InstancedMesh(cSnowTop, spruceSnowMat, conifers.length);
    instC1.castShadow = true;
    instC2.castShadow = true;
    instC3.castShadow = true;
    ctx.snowMeshes.push(instSn);

    const d = new THREE.Object3D();
    conifers.forEach((p, idx) => {
      d.rotation.set(0, p.r, 0);
      d.position.set(p.x, p.y + 0.85 * p.s, p.z);
      d.scale.setScalar(p.s);
      d.updateMatrix();
      instTr.setMatrixAt(idx, d.matrix);

      d.position.set(p.x, p.y + 2.35 * p.s, p.z);
      d.updateMatrix();
      instC1.setMatrixAt(idx, d.matrix);

      d.position.set(p.x, p.y + 3.8 * p.s, p.z);
      d.updateMatrix();
      instC2.setMatrixAt(idx, d.matrix);

      d.position.set(p.x, p.y + 5.1 * p.s, p.z);
      d.updateMatrix();
      instC3.setMatrixAt(idx, d.matrix);

      d.position.set(p.x, p.y + 5.65 * p.s, p.z);
      d.updateMatrix();
      instSn.setMatrixAt(idx, d.matrix);
    });
    [instTr, instC1, instC2, instC3, instSn].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      propsGroup.add(m);
    });
  }

  // Build Instanced Poplars / Silver Birches / Ginkgoes (Signature Xinjiang Golden Autumn Foliage!)
  const birchBarkMat = new THREE.MeshStandardMaterial({ map: textures.birchBark, roughness: 0.86 });
  const poplarCanopyMat = new THREE.MeshStandardMaterial({
    color: '#e0a538',
    roughness: 0.82,
    flatShading: true,
  });
  const poplarTopMat = new THREE.MeshStandardMaterial({
    color: '#efc04a',
    roughness: 0.8,
    flatShading: true,
  });

  const pTrunkGeo = new THREE.CylinderGeometry(0.11, 0.19, 3.2, 6);
  const pCrownLo = new THREE.DodecahedronGeometry(1.38, 0);
  const pCrownHi = new THREE.DodecahedronGeometry(1.02, 0);

  if (poplars.length > 0) {
    const instPTr = new THREE.InstancedMesh(pTrunkGeo, birchBarkMat, poplars.length);
    const instPLo = new THREE.InstancedMesh(pCrownLo, poplarCanopyMat, poplars.length);
    const instPHi = new THREE.InstancedMesh(pCrownHi, poplarTopMat, poplars.length);
    instPTr.castShadow = true;
    instPLo.castShadow = true;
    instPHi.castShadow = true;

    const d = new THREE.Object3D();
    poplars.forEach((p, idx) => {
      d.rotation.set(0, p.r, 0);
      d.position.set(p.x, p.y + 1.55 * p.s, p.z);
      d.scale.setScalar(p.s);
      d.updateMatrix();
      instPTr.setMatrixAt(idx, d.matrix);

      d.position.set(p.x, p.y + 3.6 * p.s, p.z);
      d.scale.set(p.s * 0.95, p.s * 1.15, p.s * 0.95);
      d.updateMatrix();
      instPLo.setMatrixAt(idx, d.matrix);

      d.position.set(p.x, p.y + 5.0 * p.s, p.z);
      d.scale.set(p.s * 0.85, p.s * 1.1, p.s * 0.85);
      d.updateMatrix();
      instPHi.setMatrixAt(idx, d.matrix);
    });
    [instPTr, instPLo, instPHi].forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      propsGroup.add(m);
    });
  }

  // Build Instanced Ornamental Courtyard Blossom Trees
  const blossomMat = new THREE.MeshStandardMaterial({
    color: '#d97a46',
    roughness: 0.8,
    flatShading: true,
  });
  if (blossoms.length > 0) {
    const instBTr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.17, 2.3, 6), trunkMat, blossoms.length);
    const instBCr = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.5, 1), blossomMat, blossoms.length);
    instBCr.castShadow = true;
    const d = new THREE.Object3D();
    blossoms.forEach((p, idx) => {
      d.rotation.set(0, p.r, 0);
      d.position.set(p.x, p.y + 1.1 * p.s, p.z);
      d.scale.setScalar(p.s);
      d.updateMatrix();
      instBTr.setMatrixAt(idx, d.matrix);

      d.position.set(p.x, p.y + 2.95 * p.s, p.z);
      d.scale.set(p.s * 1.15, p.s * 0.88, p.s * 1.15);
      d.updateMatrix();
      instBCr.setMatrixAt(idx, d.matrix);
    });
    instBTr.instanceMatrix.needsUpdate = true;
    instBCr.instanceMatrix.needsUpdate = true;
    propsGroup.add(instBTr, instBCr);
  }

  // Seasonal Foliage Color Switching (Autumn Gold / Winter Frost / Spring Blossom / Summer Emerald)
  ctx.seasonListeners.push((season: Season) => {
    if (season === 'autumn') {
      spruceMat.color.set('#315b3a');
      poplarCanopyMat.color.set('#df9e30');
      poplarTopMat.color.set('#f2c44d');
      blossomMat.color.set('#d96846');
    } else if (season === 'winter') {
      spruceMat.color.set('#264c38');
      poplarCanopyMat.color.set('#d9e6f0');
      poplarTopMat.color.set('#eef5fb');
      blossomMat.color.set('#d7e4ef');
    } else if (season === 'spring') {
      spruceMat.color.set('#336b41');
      poplarCanopyMat.color.set('#73b554');
      poplarTopMat.color.set('#96cf6c');
      blossomMat.color.set('#f4adc3'); // Spring cherry/crabapple blossoms!
    } else {
      spruceMat.color.set('#235732');
      poplarCanopyMat.color.set('#448e42');
      poplarTopMat.color.set('#5fa853');
      blossomMat.color.set('#4c9a4e');
    }
  });

  // ── 2. Warm Boulevard Street Lamps (InstancedMesh + Auto Night Illumination) ──
  const lampPositions: Array<[number, number]> = [
    // Along central walkway & seven-bay corridor
    [-12.2, -10], [-12.2, 0], [-12.2, 10], [-12.2, 20], [-12.2, 32], [-12.2, 42],
    // Along south gate & rotunda plaza
    [0.5, 42.5], [10.0, 40.5], [22.5, 40.5],
    [-4.5, 56.2], [5.5, 56.2], [15.5, 56.2], [26.5, 56.2],
    // Around U-complex courtyard & east path
    [13.0, 21.5], [25.5, 22.5], [35.5, 5.0], [35.5, -10.0],
    // Around sports walkway
    [-15.5, -24.0], [-15.5, -38.0], [35.5, -28.0],
  ];

  const poleMat = new THREE.MeshStandardMaterial({ color: '#333f4a', roughness: 0.45, metalness: 0.45 });
  const globeMat = new THREE.MeshStandardMaterial({
    color: '#fff6de',
    emissive: new THREE.Color('#ffbe59'),
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });
  ctx.windowGlowMaterials.push(globeMat);

  const lPole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 3.6, 7), poleMat, lampPositions.length);
  const lGlobe = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 7), globeMat, lampPositions.length);
  lPole.castShadow = true;

  const ld = new THREE.Object3D();
  lampPositions.forEach(([lx, lz], idx) => {
    const ly = getGroundHeight(lx, lz);
    ld.position.set(lx, ly + 1.8, lz);
    ld.rotation.set(0, 0, 0);
    ld.scale.setScalar(1);
    ld.updateMatrix();
    lPole.setMatrixAt(idx, ld.matrix);

    ld.position.set(lx, ly + 3.7, lz);
    ld.updateMatrix();
    lGlobe.setMatrixAt(idx, ld.matrix);
  });
  lPole.instanceMatrix.needsUpdate = true;
  lGlobe.instanceMatrix.needsUpdate = true;
  propsGroup.add(lPole, lGlobe);

  // Add 3 warm accent point lights at key nighttime focal spots (Main Gate, Rotunda, Flag Plaza)
  const nightLights: THREE.PointLight[] = [];
  const lightSpots: Array<[number, number, number]> = [
    [10.5, 4.5, 46.2],
    [4.1, 7.2, 33.4],
    [-3.4, 4.8, 24.4],
  ];
  for (const [x, y, z] of lightSpots) {
    const pl = new THREE.PointLight('#ffba66', 0, 26, 1.6);
    pl.position.set(x, y, z);
    propsGroup.add(pl);
    nightLights.push(pl);
  }
  ctx.timeListeners.push((timeOfDay: TimeOfDay) => {
    const intensity = timeOfDay === 'night' ? 9.5 : timeOfDay === 'sunset' ? 4.5 : 0;
    for (const pl of nightLights) pl.intensity = intensity;
  });

  // ── 3. Campus Timber Benches & Trimmed Courtyard Hedges (Batched Static Props) ──
  const staticProps = new THREE.Group();
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#9c6638', roughness: 0.82 });
  const hedgeMat = new THREE.MeshStandardMaterial({ color: '#3f7c41', roughness: 0.88, flatShading: true });

  ctx.seasonListeners.push((season: Season) => {
    const cols: Record<Season, string> = {
      autumn: '#6f853c',
      winter: '#cfdce6',
      spring: '#559c4d',
      summer: '#36783c',
    };
    hedgeMat.color.set(cols[season]);
  });

  const benches: Array<{ x: number; z: number; rotY: number; label: string; lookX: number; lookZ: number }> = [
    { x: -10.8, z: 2.5, rotY: Math.PI / 2, label: '在七跨文化长廊休憩小坐', lookX: 12, lookZ: 5 },
    { x: -10.8, z: 10.5, rotY: Math.PI / 2, label: '在林荫长廊眺望中庭教学楼', lookX: 14, lookZ: 10 },
    { x: -1.8, z: 20.6, rotY: 0, label: '在升旗广场长椅欣赏圆形剧场', lookX: 4.1, lookZ: 33.4 },
    { x: -16.5, z: -26.0, rotY: Math.PI / 2, label: '在操场西畔看台小憩', lookX: 10, lookZ: -30 },
  ];

  benches.forEach((b, idx) => {
    const by = getGroundHeight(b.x, b.z);
    const bg = new THREE.Group();
    bg.position.set(b.x, by, b.z);
    bg.rotation.y = b.rotY;

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.55), benchWoodMat);
    seat.position.y = 0.45;
    seat.castShadow = true;
    bg.add(seat);

    const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.42, 0.08), benchWoodMat);
    back.position.set(0, 0.72, -0.24);
    back.rotation.x = -0.15;
    bg.add(back);

    for (const lx of [-0.72, 0.72]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.45, 0.5), poleMat);
      leg.position.set(lx, 0.22, 0);
      bg.add(leg);
    }
    staticProps.add(bg);

    // Make benches interactive for first-person / third-person campus roaming!
    ctx.interactables.push({
      id: `bench_${idx}`,
      position: new THREE.Vector3(b.x, by + 0.6, b.z),
      radius: 2.8,
      getLabel: () => b.label,
      onInteract: () => {
        ctx.enterSeat({
          id: `bench_${idx}`,
          label: b.label,
          seatPos: new THREE.Vector3(b.x, by + 1.15, b.z),
          lookAt: new THREE.Vector3(b.lookX, by + 3.2, b.lookZ),
          exitPos: new THREE.Vector3(b.x + Math.sin(b.rotY) * 1.3, by, b.z + Math.cos(b.rotY) * 1.3),
        });
      },
    });
  });

  // Trimmed hedges framing the south gate entrance & flagpole plaza
  const hedgeRuns: Array<[number, number, number, number]> = [
    [-12.5, 49.5, 9.0, 1.1],
    [25.0, 50.8, 12.0, 1.1],
    [-11.8, 25.4, 1.2, 8.5],
    [12.0, 22.8, 11.0, 1.0],
  ];
  for (const [hx, hz, hw, hd] of hedgeRuns) {
    const hy = getGroundHeight(hx, hz);
    const hedge = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.78, hd), hedgeMat);
    hedge.position.set(hx, hy + 0.39, hz);
    hedge.castShadow = true;
    hedge.receiveShadow = true;
    staticProps.add(hedge);
  }

  propsGroup.add(staticProps);
  batchStaticObjects([staticProps], ctx, 'BatchedCampusFurniture');
  ctx.scene.add(propsGroup);
}
