import * as THREE from 'three';
import { Season, WorldContext } from './types';

export const ISLAND_RADIUS = 56;
export const WATER_LEVEL = -0.35;

/** Winding Hemu River center X as a function of Z (-56 north to +56 south) */
export function riverCenterX(z: number): number {
  return 3.5 + Math.sin(z * 0.055 + 0.35) * 8.2 + Math.cos(z * 0.025) * 2.2;
}

export function riverHalfWidth(z: number): number {
  return 3.8 + Math.sin(z * 0.08) * 0.65;
}

export function isInsideIsland(x: number, z: number, margin = 2.0): boolean {
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const edge = ISLAND_RADIUS - margin + Math.sin(angle * 3 + 0.5) * 1.8 + Math.cos(angle * 2) * 1.4;
  return r <= edge;
}

export function getIslandEdgeRadius(angle: number): number {
  return ISLAND_RADIUS + Math.sin(angle * 3 + 0.5) * 1.8 + Math.cos(angle * 2) * 1.4;
}

/** Smooth deterministic hash noise for subtle terrain organic undulation */
function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x: number, z: number): number {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic village ground elevation (meters). Flat enough for cabins, sculpted snow mountains in north. */
export function getGroundHeight(x: number, z: number): number {
  // Base gentle bowl rising slightly toward north
  let h = 0.6 + Math.max(0, (-z - 6) * 0.045);

  // Subtle organic ground ripples
  h += (valueNoise(x * 0.07 + 4.1, z * 0.07 + 2.3) - 0.5) * 0.55;

  // Haden Viewpoint hill (northwest overlooking terrace around x=-28, z=-18)
  const distView = Math.hypot((x + 28) * 0.85, (z + 18) * 0.9);
  const viewHill = Math.max(0, 1 - smoothstep(4, 17, distView)) * 5.2;
  h += viewHill;

  // Dramatic Altay Twin Snow Mountain Range in the north (z < -20)
  if (z < -16) {
    const northFactor = smoothstep(-16, -34, z);
    // Twin peaks echoing user's reference image (left peak & right peak with scenic saddle!)
    const leftPeak = Math.exp(-((x + 22) ** 2 / 310 + (z + 40) ** 2 / 180)) * 34;
    const rightPeak = Math.exp(-((x - 21) ** 2 / 330 + (z + 41) ** 2 / 190)) * 37;
    const midRidge = Math.exp(-((x - 1) ** 2 / 420 + (z + 46) ** 2 / 150)) * 21;
    const facet = (valueNoise(x * 0.14, z * 0.14) - 0.5) * 3.8 * northFactor;
    // Taper down cleanly at outer island rim so Option-A thin disc edge stays neat!
    const radial = Math.hypot(x, z);
    const rimTaper = 1 - smoothstep(ISLAND_RADIUS - 10, ISLAND_RADIUS + 0.5, radial);
    h += (leftPeak + rightPeak + midRidge + facet) * (0.25 + 0.75 * rimTaper);
  }

  // Carve winding Hemu River channel smoothly
  const rDist = Math.abs(x - riverCenterX(z));
  const hw = riverHalfWidth(z);
  const riverCarve = 1 - smoothstep(hw * 0.55, hw + 3.2, rDist);
  // Keep river flowing from saddle (z > -30) to southern edge
  const riverSouthMask = smoothstep(-34, -22, z);
  h -= riverCarve * riverSouthMask * (h + 1.45);

  return h;
}

export function isInsideRiver(x: number, z: number): boolean {
  if (z < -28) return false;
  return Math.abs(x - riverCenterX(z)) < riverHalfWidth(z) * 0.88;
}

/** Distance to map-based Hemu village road & alley network */
export function getPathFactor(x: number, z: number): number {
  // 1. Hemu Old Village Main Street (禾木老村主街: north-south artery on West Bank)
  const mainStreetX = -10.2 + Math.sin(z * 0.065) * 3.8;
  const dMain = z > -24 && z < 42 ? Math.abs(x - mainStreetX) : 99;

  // 2. Old Village Cross-Alley (百年老屋横巷 linking horse paddock -> Hero Cabin 1 -> Bonfire -> Hemu Bridge)
  const dCross = x > -22 && x < 28 ? Math.abs(z - (8.0 + Math.sin(x * 0.09) * 0.8)) : 99;

  // 3. Bonfire Courtyard Spur (篝火广场环路)
  const dBonfireLoop = Math.abs(Math.hypot(x + 5.5, z - 14.5) - 3.8);
  const dBonfireSpur = x > -12 && x < -3 && z > 8 && z < 20 ? Math.min(dBonfireLoop, Math.abs(x + 6.5)) : 99;

  // 4. East Bank Birch Forest Avenue (东岸白桦林步道 passing Hero Cabin 2 Tea House)
  const eastRoadX = 20.5 + Math.cos(z * 0.07) * 2.4;
  const dEast = z > -16 && z < 36 ? Math.abs(x - eastRoadX) : 99;

  // 5. Haden Viewpoint Ascent Trail (哈登观景台登山步道)
  const dView = x < -12 && x > -31 && z < 4 && z > -21 ? Math.abs((x + 20) - (z + 9) * 0.72) : 99;

  const dMin = Math.min(dMain, dCross, dBonfireSpur, dEast, dView);
  return 1 - smoothstep(1.35, 2.5, dMin);
}

interface TerrainSeasonPalette {
  ground: THREE.Color;
  path: THREE.Color;
  mountainFlank: THREE.Color;
  mountainSnow: THREE.Color;
  riverBed: THREE.Color;
  plinthSide: THREE.Color;
  waterColor: THREE.Color;
  iceOpacity: number;
  snowLineY: number;
}

const SEASON_PALETTES: Record<Season, TerrainSeasonPalette> = {
  winter: {
    ground: new THREE.Color('#f2f6fa'),
    path: new THREE.Color('#8e9ca8'),
    mountainFlank: new THREE.Color('#2f533c'),
    mountainSnow: new THREE.Color('#f7fbff'),
    riverBed: new THREE.Color('#5a7582'),
    plinthSide: new THREE.Color('#dce6ef'),
    waterColor: new THREE.Color('#5fb2c9'),
    iceOpacity: 0.72,
    snowLineY: 8.5,
  },
  autumn: {
    ground: new THREE.Color('#b69856'),
    path: new THREE.Color('#8f7554'),
    mountainFlank: new THREE.Color('#5e6738'),
    mountainSnow: new THREE.Color('#eff4f8'),
    riverBed: new THREE.Color('#6b776e'),
    plinthSide: new THREE.Color('#c9bda3'),
    waterColor: new THREE.Color('#3b9da8'),
    iceOpacity: 0.0,
    snowLineY: 20.0,
  },
  spring: {
    ground: new THREE.Color('#7eb35d'),
    path: new THREE.Color('#9c8666'),
    mountainFlank: new THREE.Color('#3d6d43'),
    mountainSnow: new THREE.Color('#f0f6fb'),
    riverBed: new THREE.Color('#6d7a72'),
    plinthSide: new THREE.Color('#cfd8cc'),
    waterColor: new THREE.Color('#47a8be'),
    iceOpacity: 0.0,
    snowLineY: 22.0,
  },
  summer: {
    ground: new THREE.Color('#5a9246'),
    path: new THREE.Color('#9e8867'),
    mountainFlank: new THREE.Color('#2b5c34'),
    mountainSnow: new THREE.Color('#edf4fa'),
    riverBed: new THREE.Color('#63726c'),
    plinthSide: new THREE.Color('#c8d4c6'),
    waterColor: new THREE.Color('#2d95ab'),
    iceOpacity: 0.0,
    snowLineY: 27.0,
  },
};

export function buildTerrain(ctx: WorldContext): {
  waterMesh: THREE.Mesh;
  iceCrustMesh: THREE.Mesh;
} {
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'HemuOptionAIsland';

  // 1. Polar-grid top terrain mesh (clean organic circular boundary matching Option A!)
  const radialSegs = 64;
  const angularSegs = 96;
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  // Center vertex
  const h0 = getGroundHeight(0, 0);
  positions.push(0, h0, 0);
  colors.push(1, 1, 1);

  for (let rIdx = 1; rIdx <= radialSegs; rIdx++) {
    const t = rIdx / radialSegs;
    for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
      const angle = (aIdx / angularSegs) * Math.PI * 2;
      const maxR = getIslandEdgeRadius(angle);
      const r = t * maxR;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      let y = getGroundHeight(x, z);
      // Slight smooth bevel at very outer rim for crisp Option-A disc look
      if (rIdx === radialSegs) {
        y = Math.min(y, 0.55);
      }
      positions.push(x, y, z);
      colors.push(1, 1, 1);
    }
  }

  // Center fan
  for (let a = 0; a < angularSegs; a++) {
    const next = (a + 1) % angularSegs;
    indices.push(0, 1 + next, 1 + a);
  }
  // Concentric rings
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
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true, // Crisp stylized facets matching user's reference snow mountains!
  });

  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  terrainGroup.add(topMesh);

  // 2. Option A Thin Flat Disc Plinth Side Rim (clean 2.4m rounded disc edge — NO rugged dirt/roots!)
  const rimBottomY = -2.2;
  const sidePositions: number[] = [];
  const sideIndices: number[] = [];
  const outerRingStart = 1 + (radialSegs - 1) * angularSegs;

  for (let a = 0; a <= angularSegs; a++) {
    const idx = outerRingStart + (a % angularSegs);
    const tx = positions[idx * 3];
    const ty = positions[idx * 3 + 1];
    const tz = positions[idx * 3 + 2];
    sidePositions.push(tx, ty, tz);
    // Slightly inward-tapered sleek bottom lip
    sidePositions.push(tx * 0.985, rimBottomY, tz * 0.985);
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
    color: SEASON_PALETTES.winter.plinthSide,
    roughness: 0.72,
    metalness: 0.04,
  });
  const sideMesh = new THREE.Mesh(sideGeo, plinthMat);
  sideMesh.receiveShadow = true;
  sideMesh.castShadow = true;
  terrainGroup.add(sideMesh);

  // Bottom cap disc so looking from below never sees hollow underside
  const bottomCapGeo = new THREE.CircleGeometry(ISLAND_RADIUS * 0.99, angularSegs);
  bottomCapGeo.rotateX(Math.PI / 2);
  const bottomCap = new THREE.Mesh(
    bottomCapGeo,
    new THREE.MeshStandardMaterial({ color: '#9eb2c0', roughness: 0.9 })
  );
  bottomCap.position.y = rimBottomY;
  terrainGroup.add(bottomCap);

  // 3. Winding Hemu River Water Surface
  const riverStepsZ = 68;
  const riverStepsX = 8;
  const wPos: number[] = [];
  const wIdx: number[] = [];
  for (let iz = 0; iz <= riverStepsZ; iz++) {
    const z = -26 + (iz / riverStepsZ) * 82.5;
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z) + 1.4;
    for (let ix = 0; ix <= riverStepsX; ix++) {
      const u = ix / riverStepsX - 0.5;
      let x = cx + u * hw * 2;
      // Clamp cleanly inside island perimeter
      const angle = Math.atan2(z, x);
      const maxR = getIslandEdgeRadius(angle) - 0.4;
      const curR = Math.hypot(x, z);
      if (curR > maxR) {
        const s = maxR / curR;
        x *= s;
      }
      wPos.push(x, WATER_LEVEL, z);
    }
  }
  const stride = riverStepsX + 1;
  for (let iz = 0; iz < riverStepsZ; iz++) {
    for (let ix = 0; ix < riverStepsX; ix++) {
      const a = iz * stride + ix;
      const b = a + 1;
      const c = (iz + 1) * stride + ix;
      const d = c + 1;
      wIdx.push(a, c, b);
      wIdx.push(b, c, d);
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3));
  waterGeo.setIndex(wIdx);
  waterGeo.computeVertexNormals();

  const waterMat = new THREE.MeshStandardMaterial({
    color: SEASON_PALETTES.winter.waterColor,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.86,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.receiveShadow = true;
  terrainGroup.add(waterMesh);

  // 4. Winter River Semi-Frozen Ice Crust (edges froze over with crisp ice blue shimmer)
  const iceMat = new THREE.MeshStandardMaterial({
    color: '#d8eff8',
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.55,
  });
  const iceCrustMesh = new THREE.Mesh(waterGeo.clone(), iceMat);
  iceCrustMesh.position.y = 0.04;
  terrainGroup.add(iceCrustMesh);

  // 5. Riverbank Cobblestones (stylized smooth stones lining Hemu River)
  const stoneGeo = new THREE.DodecahedronGeometry(0.45, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#7c848a',
    roughness: 0.85,
    flatShading: true,
  });
  const stoneCount = 130;
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  stones.castShadow = true;
  stones.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stoneCount; i++) {
    const z = -22 + (i / stoneCount) * 74;
    const side = i % 2 === 0 ? -1 : 1;
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const x = cx + side * (hw * 0.78 + hash2(i, 3.1) * 1.4);
    const y = getGroundHeight(x, z);
    if (!isInsideIsland(x, z, 2.5)) continue;
    dummy.position.set(x, Math.max(y - 0.08, WATER_LEVEL - 0.05), z);
    const s = 0.45 + hash2(i, 7.7) * 1.1;
    dummy.scale.set(s * 1.2, s * 0.58, s * 0.95);
    dummy.rotation.set(hash2(i, 1.2), hash2(i, 2.3) * Math.PI, hash2(i, 4.5));
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
  }
  stones.instanceMatrix.needsUpdate = true;
  terrainGroup.add(stones);

  // Vertex color updater per season
  const recolorTerrain = (season: Season) => {
    const pal = SEASON_PALETTES[season];
    const colAttr = topGeo.getAttribute('color') as THREE.BufferAttribute;
    const posAttr = topGeo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = topGeo.getAttribute('normal') as THREE.BufferAttribute;
    const tmp = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const ny = normAttr.getY(i);

      // Start with base seasonal ground
      tmp.copy(pal.ground);

      // Riverbed tint
      if (y < WATER_LEVEL + 0.35 && z > -28) {
        const tRiver = smoothstep(WATER_LEVEL + 0.35, WATER_LEVEL - 0.5, y);
        tmp.lerp(pal.riverBed, tRiver);
      } else {
        // Winding village path tint
        const pFactor = getPathFactor(x, z);
        if (pFactor > 0.01 && y < 6.5) {
          tmp.lerp(pal.path, pFactor * 0.85);
        }
      }

      // Dramatic stylized snow mountain coloring (matching user's attached reference!)
      if (z < -16 && y > 4.2) {
        const steep = 1 - Math.max(0, Math.min(1, ny));
        const mFactor = smoothstep(4.2, 9.5, y);
        const snowPatch = smoothstep(pal.snowLineY - 2.5, pal.snowLineY + 5.5, y - steep * 11);
        const ridgeColor = pal.mountainFlank.clone().lerp(pal.mountainSnow, snowPatch);
        // Subtle light-shadow tonal richness on mountain flanks
        if (season === 'winter') {
          const flankMask = smoothstep(0.28, 0.56, steep) * (1 - smoothstep(23, 33, y));
          ridgeColor.lerp(pal.mountainFlank, flankMask * 0.85);
        }
        tmp.lerp(ridgeColor, mFactor);
      }

      // Subtle organic variation
      const jitter = (hash2(Math.round(x * 2), Math.round(z * 2)) - 0.5) * 0.04;
      tmp.offsetHSL(0, 0, jitter);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;

    plinthMat.color.copy(pal.plinthSide);
    waterMat.color.copy(pal.waterColor);
    iceCrustMesh.visible = pal.iceOpacity > 0.05;
    iceMat.opacity = pal.iceOpacity;
  };

  recolorTerrain('winter');
  ctx.seasonListeners.push(recolorTerrain);

  // Subtle animated shimmer on river water
  ctx.updatables.push((_dt, elapsed, season) => {
    const waveAmp = season === 'winter' ? 0.012 : 0.035;
    waterMesh.position.y = Math.sin(elapsed * 1.8) * waveAmp;
    waterMat.roughness = season === 'winter' ? 0.14 : 0.18 + Math.sin(elapsed * 2.4) * 0.03;
  });

  ctx.scene.add(terrainGroup);
  return { waterMesh, iceCrustMesh };
}
