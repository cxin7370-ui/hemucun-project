import * as THREE from 'three';
import hemuGeo from '../data/hemu_geo.json';
import { Season, WorldContext } from './types';

export const ISLAND_RADIUS = hemuGeo.meta.discRadius; // 76 units (= 760m real radius, 1.52km circular cut)
export const WATER_LEVEL = -0.35; // Reference river level near Hemu Bridge

export const HEMU_GEO = hemuGeo;

const DEM_SIZE = hemuGeo.dem.size;
const DEM_HALF = hemuGeo.dem.halfExtent;
const DEM_HEIGHTS = hemuGeo.dem.heights;

type Pt2 = [number, number];
interface BoundedPoly {
  pts: Pt2[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function makeBounded(pts: Pt2[]): BoundedPoly {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { pts, minX, maxX, minZ, maxZ };
}

const RIVER_MAIN_PTS = hemuGeo.river.main as Pt2[];
const RIVER_BRANCH_PTS = hemuGeo.river.branch as Pt2[];

const ALL_MAIN_ROADS = hemuGeo.roads.main.map((r) => makeBounded(r.pts as Pt2[]));
const ALL_BOARDWALKS = hemuGeo.roads.boardwalk.map((r) => makeBounded(r.pts as Pt2[]));
const ALL_TRAILS = hemuGeo.roads.trail.map((r) => makeBounded(r.pts as Pt2[]));

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Bilinear sampling of real Copernicus GLO-30 (30m) DEM in scene units */
export function sampleDemHeight(x: number, z: number): number {
  const u = ((x + DEM_HALF) / (2 * DEM_HALF)) * (DEM_SIZE - 1);
  const v = ((z + DEM_HALF) / (2 * DEM_HALF)) * (DEM_SIZE - 1);
  const ix = Math.max(0, Math.min(DEM_SIZE - 2, Math.floor(u)));
  const iz = Math.max(0, Math.min(DEM_SIZE - 2, Math.floor(v)));
  const fx = Math.max(0, Math.min(1, u - ix));
  const fz = Math.max(0, Math.min(1, v - iz));

  const i00 = iz * DEM_SIZE + ix;
  const h00 = DEM_HEIGHTS[i00];
  const h10 = DEM_HEIGHTS[i00 + 1];
  const h01 = DEM_HEIGHTS[i00 + DEM_SIZE];
  const h11 = DEM_HEIGHTS[i00 + DEM_SIZE + 1];

  return (
    h00 * (1 - fx) * (1 - fz) +
    h10 * fx * (1 - fz) +
    h01 * (1 - fx) * fz +
    h11 * fx * fz
  );
}

/** Precompute monotonically descending water elevation along an OSM river polyline */
function computeRiverElevations(pts: Pt2[], dropOffset = 0.42): number[] {
  const raw = pts.map(([x, z]) => sampleDemHeight(x, z) - dropOffset);
  let sm = raw.slice();
  for (let pass = 0; pass < 3; pass++) {
    const next = sm.slice();
    for (let i = 1; i < sm.length - 1; i++) {
      next[i] = (sm[i - 1] + 2 * sm[i] + sm[i + 1]) * 0.25;
    }
    sm = next;
  }
  for (let i = 1; i < sm.length; i++) {
    if (sm[i] > sm[i - 1] - 0.008) {
      sm[i] = sm[i - 1] - 0.008;
    }
  }
  return sm;
}

const RIVER_MAIN_Y = computeRiverElevations(RIVER_MAIN_PTS, 0.36);
const RIVER_BRANCH_Y = computeRiverElevations(RIVER_BRANCH_PTS, 0.32);

interface PolylineHit {
  dist: number;
  waterY: number;
  t: number;
}

function closestPointOnPolyline(x: number, z: number, pts: Pt2[], ys?: number[]): PolylineHit {
  let bestDistSq = Infinity;
  let bestY = WATER_LEVEL;
  let bestT = 0;

  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0];
    const az = pts[i][1];
    const bx = pts[i + 1][0];
    const bz = pts[i + 1][1];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz;
    let t = lenSq > 1e-6 ? ((x - ax) * dx + (z - az) * dz) / lenSq : 0;
    t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx;
    const pz = az + t * dz;
    const dSq = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      if (ys) {
        bestY = ys[i] * (1 - t) + ys[i + 1] * t;
      }
      bestT = (i + t) / Math.max(1, pts.length - 1);
    }
  }
  return { dist: Math.sqrt(bestDistSq), waterY: bestY, t: bestT };
}

function minDistToBoundedList(x: number, z: number, list: BoundedPoly[], maxCheck: number): number {
  let best = maxCheck;
  for (const poly of list) {
    if (x < poly.minX - best || x > poly.maxX + best || z < poly.minZ - best || z > poly.maxZ + best) {
      continue;
    }
    const d = closestPointOnPolyline(x, z, poly.pts).dist;
    if (d < best) best = d;
  }
  return best;
}

export function getRiverQuery(x: number, z: number): {
  dist: number;
  halfWidth: number;
  waterY: number;
  isBranch: boolean;
} {
  const m = closestPointOnPolyline(x, z, RIVER_MAIN_PTS, RIVER_MAIN_Y);
  const b = closestPointOnPolyline(x, z, RIVER_BRANCH_PTS, RIVER_BRANCH_Y);
  const mainHW = 2.85 + Math.sin(m.t * 14) * 0.35;
  const branchHW = 1.65;

  if (m.dist / mainHW <= b.dist / branchHW) {
    return { dist: m.dist, halfWidth: mainHW, waterY: m.waterY, isBranch: false };
  }
  return { dist: b.dist, halfWidth: branchHW, waterY: b.waterY, isBranch: true };
}

/** Legacy-compatible helper returning approximate main river X at given Z */
export function riverCenterX(z: number): number {
  let bestX = -10.8;
  let bestDz = Infinity;
  for (let i = 0; i < RIVER_MAIN_PTS.length - 1; i++) {
    const [x0, z0] = RIVER_MAIN_PTS[i];
    const [x1, z1] = RIVER_MAIN_PTS[i + 1];
    const minZ = Math.min(z0, z1);
    const maxZ = Math.max(z0, z1);
    if (z >= minZ && z <= maxZ && Math.abs(z1 - z0) > 1e-4) {
      const t = (z - z0) / (z1 - z0);
      return x0 + (x1 - x0) * t;
    }
    const dz = Math.abs(z - z0);
    if (dz < bestDz) {
      bestDz = dz;
      bestX = x0;
    }
  }
  return bestX;
}

export function getIslandEdgeRadius(_angle: number): number {
  return ISLAND_RADIUS;
}

export function isInsideIsland(x: number, z: number, margin = 2.0): boolean {
  return Math.hypot(x, z) <= ISLAND_RADIUS - margin;
}

export function isInsideRiver(x: number, z: number): boolean {
  const q = getRiverQuery(x, z);
  return q.dist < q.halfWidth * 0.92;
}

/**
 * Real Copernicus GLO-30 (30m) elevation + carved real OSM Hemu River channels.
 */
export function getGroundHeight(x: number, z: number): number {
  let h = sampleDemHeight(x, z);

  if (h > 4.2) {
    const slopeWeight = smoothstep(4.2, 9.5, h);
    h += (hash2(Math.floor(x * 0.35), Math.floor(z * 0.35)) - 0.5) * 0.28 * slopeWeight;
  }

  const rq = getRiverQuery(x, z);
  const bankOuter = rq.halfWidth + 2.6;
  if (rq.dist < bankOuter) {
    const carve = 1 - smoothstep(rq.halfWidth * 0.52, bankOuter, rq.dist);
    const targetBed = rq.waterY - (rq.isBranch ? 0.72 : 1.05);
    h = h * (1 - carve) + Math.min(h, targetBed) * carve;
  }

  return h;
}

/** Distance factor (0..1) to real OSM village roads, riverside boardwalks & Haden viewpoint trail */
export function getPathFactor(x: number, z: number): number {
  const bestMain = minDistToBoundedList(x, z, ALL_MAIN_ROADS, 2.4);
  let bestTrail = minDistToBoundedList(x, z, ALL_BOARDWALKS, 1.8);
  bestTrail = Math.min(bestTrail, minDistToBoundedList(x, z, ALL_TRAILS, bestTrail));

  const fMain = 1 - smoothstep(1.05, 2.05, bestMain);
  const fTrail = (1 - smoothstep(0.65, 1.45, bestTrail)) * 0.78;
  return Math.max(fMain, fTrail);
}

/** Distance to nearest OSM road (used for building/tree clearance) */
export function distanceToNearestRoad(x: number, z: number): number {
  return minDistToBoundedList(x, z, ALL_MAIN_ROADS, 12.0);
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
    iceOpacity: 0.68,
    snowLineY: 6.8,
  },
  autumn: {
    ground: new THREE.Color('#b69856'),
    path: new THREE.Color('#8f7554'),
    mountainFlank: new THREE.Color('#6a6e37'),
    mountainSnow: new THREE.Color('#eef4f8'),
    riverBed: new THREE.Color('#6b776e'),
    plinthSide: new THREE.Color('#c9bda3'),
    waterColor: new THREE.Color('#3b9da8'),
    iceOpacity: 0.0,
    snowLineY: 13.8,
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
    snowLineY: 14.5,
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
    snowLineY: 16.5,
  },
};

/** Builds a smooth sloped water ribbon along an OSM river polyline clipped to ISLAND_RADIUS */
function buildRiverRibbonGeometry(pts: Pt2[], ys: number[], halfWidth: number, yBoost = 0): THREE.BufferGeometry {
  const crossSegs = 6;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < pts.length; i++) {
    const [cx, cz] = pts[i];
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(pts.length - 1, i + 1)];
    let tx = pNext[0] - pPrev[0];
    let tz = pNext[1] - pPrev[1];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    // Perpendicular normal in XZ
    const nx = -tz;
    const nz = tx;
    const wy = ys[i] + yBoost;

    for (let j = 0; j <= crossSegs; j++) {
      const u = j / crossSegs - 0.5;
      let x = cx + nx * u * halfWidth * 2;
      let z = cz + nz * u * halfWidth * 2;
      const r = Math.hypot(x, z);
      const maxR = ISLAND_RADIUS - 0.35;
      if (r > maxR) {
        const s = maxR / r;
        x *= s;
        z *= s;
      }
      positions.push(x, wy, z);
    }
  }

  const stride = crossSegs + 1;
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = 0; j < crossSegs; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = (i + 1) * stride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTerrain(ctx: WorldContext): {
  waterMesh: THREE.Mesh;
  iceCrustMesh: THREE.Mesh;
} {
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'HemuRealGeoExhibitionDisc';

  // 1. Polar-grid top terrain mesh clipped cleanly to circular exhibition plinth (Option-A style!)
  const radialSegs = 58;
  const angularSegs = 96;
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];

  const h0 = getGroundHeight(0, 0);
  positions.push(0, h0, 0);
  colors.push(1, 1, 1);

  for (let rIdx = 1; rIdx <= radialSegs; rIdx++) {
    const t = rIdx / radialSegs;
    for (let aIdx = 0; aIdx < angularSegs; aIdx++) {
      const angle = (aIdx / angularSegs) * Math.PI * 2;
      const r = t * ISLAND_RADIUS;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const y = getGroundHeight(x, z);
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
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true, // Preserves crisp stylized faceted aesthetic!
  });

  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  topMesh.castShadow = false;
  terrainGroup.add(topMesh);

  // 2. Option-A Circular Exhibition Plinth Rim (clean museum-style circular slice wall!)
  const rimBottomY = -3.8;
  const sidePositions: number[] = [];
  const sideIndices: number[] = [];
  const outerRingStart = 1 + (radialSegs - 1) * angularSegs;

  for (let a = 0; a <= angularSegs; a++) {
    const idx = outerRingStart + (a % angularSegs);
    const tx = positions[idx * 3];
    const ty = positions[idx * 3 + 1];
    const tz = positions[idx * 3 + 2];
    sidePositions.push(tx, ty, tz);
    sidePositions.push(tx * 0.992, rimBottomY, tz * 0.992);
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

  // Subtle recessed exhibition disc collar ring at base (clean architectural model plinth feel)
  const collarRing = new THREE.Mesh(
    new THREE.CylinderGeometry(ISLAND_RADIUS * 1.006, ISLAND_RADIUS * 1.014, 0.75, angularSegs),
    new THREE.MeshStandardMaterial({ color: '#c4d3df', roughness: 0.65, metalness: 0.08 })
  );
  collarRing.position.y = rimBottomY - 0.35;
  collarRing.receiveShadow = true;
  terrainGroup.add(collarRing);

  // Solid bottom cap
  const bottomCapGeo = new THREE.CircleGeometry(ISLAND_RADIUS * 1.012, angularSegs);
  bottomCapGeo.rotateX(Math.PI / 2);
  const bottomCap = new THREE.Mesh(
    bottomCapGeo,
    new THREE.MeshStandardMaterial({ color: '#9eb2c0', roughness: 0.9 })
  );
  bottomCap.position.y = rimBottomY - 0.72;
  terrainGroup.add(bottomCap);

  // 3. Real OSM Hemu River Water Surface (Main Channel + Western Braided Channel)
  const waterMat = new THREE.MeshStandardMaterial({
    color: SEASON_PALETTES.winter.waterColor,
    roughness: 0.16,
    metalness: 0.12,
    transparent: true,
    opacity: 0.87,
  });
  const mainWaterGeo = buildRiverRibbonGeometry(RIVER_MAIN_PTS, RIVER_MAIN_Y, 3.6, 0);
  const waterMesh = new THREE.Mesh(mainWaterGeo, waterMat);
  waterMesh.receiveShadow = true;
  terrainGroup.add(waterMesh);

  const branchWaterGeo = buildRiverRibbonGeometry(RIVER_BRANCH_PTS, RIVER_BRANCH_Y, 2.2, -0.02);
  const branchWaterMesh = new THREE.Mesh(branchWaterGeo, waterMat);
  branchWaterMesh.receiveShadow = true;
  terrainGroup.add(branchWaterMesh);

  // 4. Winter Semi-Frozen Ice Crust along real river channels
  const iceMat = new THREE.MeshStandardMaterial({
    color: '#d8eff8',
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.56,
  });
  const iceCrustMesh = new THREE.Mesh(mainWaterGeo.clone(), iceMat);
  iceCrustMesh.position.y = 0.04;
  terrainGroup.add(iceCrustMesh);

  const branchIceMesh = new THREE.Mesh(branchWaterGeo.clone(), iceMat);
  branchIceMesh.position.y = 0.03;
  terrainGroup.add(branchIceMesh);

  // 5. Stylized Riverbank Cobblestones along the real OSM Hemu River
  const stoneGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#7c848a',
    roughness: 0.85,
    flatShading: true,
  });
  const stonePlacements: Array<{ x: number; y: number; z: number; s: number; rx: number; ry: number; rz: number }> = [];
  for (let i = 0; i < RIVER_MAIN_PTS.length - 1; i++) {
    const [ax, az] = RIVER_MAIN_PTS[i];
    const [bx, bz] = RIVER_MAIN_PTS[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    for (let k = 0; k < 3; k++) {
      const side = (i + k) % 2 === 0 ? -1 : 1;
      const frac = (k + 0.3) / 3;
      const off = 2.6 + hash2(i * 5 + k, 3.1) * 1.45;
      const sx = ax + dx * frac + nx * side * off;
      const sz = az + dz * frac + nz * side * off;
      if (!isInsideIsland(sx, sz, 2.2)) continue;
      const sy = getGroundHeight(sx, sz);
      const wy = RIVER_MAIN_Y[i] * (1 - frac) + RIVER_MAIN_Y[i + 1] * frac;
      stonePlacements.push({
        x: sx,
        y: Math.max(sy - 0.06, wy - 0.04),
        z: sz,
        s: 0.42 + hash2(i, k * 7.3) * 0.92,
        rx: hash2(i, 1.2),
        ry: hash2(k, 2.3) * Math.PI,
        rz: hash2(i + k, 4.5),
      });
    }
  }
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, stonePlacements.length);
  stones.castShadow = true;
  stones.receiveShadow = true;
  const dummy = new THREE.Object3D();
  stonePlacements.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.scale.set(p.s * 1.2, p.s * 0.56, p.s * 0.95);
    dummy.rotation.set(p.rx, p.ry, p.rz);
    dummy.updateMatrix();
    stones.setMatrixAt(idx, dummy.matrix);
  });
  stones.instanceMatrix.needsUpdate = true;
  terrainGroup.add(stones);

  // Vertex color updater per season (preserving exact warm stylized aesthetic!)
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

      tmp.copy(pal.ground);

      const rq = getRiverQuery(x, z);
      if (rq.dist < rq.halfWidth + 1.3 && y < rq.waterY + 0.55) {
        const tRiver = smoothstep(rq.waterY + 0.55, rq.waterY - 0.45, y);
        tmp.lerp(pal.riverBed, tRiver);
      } else {
        const pFactor = getPathFactor(x, z);
        if (pFactor > 0.01) {
          tmp.lerp(pal.path, pFactor * 0.85);
        }
      }

      // Stylized snow-mountain & forested valley slope coloring based on real Copernicus elevation + slope!
      if (y > 3.6) {
        const steep = 1 - Math.max(0, Math.min(1, ny));
        const mFactor = smoothstep(3.6, 8.2, y);
        const snowPatch = smoothstep(pal.snowLineY - 2.2, pal.snowLineY + 4.2, y - steep * 12);
        const ridgeColor = pal.mountainFlank.clone().lerp(pal.mountainSnow, snowPatch);
        if (season === 'winter') {
          const flankMask = smoothstep(0.14, 0.36, steep) * (1 - smoothstep(13.5, 17.5, y));
          ridgeColor.lerp(pal.mountainFlank, flankMask * 0.82);
        }
        tmp.lerp(ridgeColor, mFactor);
      }

      const jitter = (hash2(Math.round(x * 1.5), Math.round(z * 1.5)) - 0.5) * 0.036;
      tmp.offsetHSL(0, 0, jitter);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;

    plinthMat.color.copy(pal.plinthSide);
    waterMat.color.copy(pal.waterColor);
    iceCrustMesh.visible = pal.iceOpacity > 0.05;
    branchIceMesh.visible = pal.iceOpacity > 0.05;
    iceMat.opacity = pal.iceOpacity;
  };

  recolorTerrain('winter');
  ctx.seasonListeners.push(recolorTerrain);

  ctx.updatables.push((_dt, elapsed, season) => {
    const waveAmp = season === 'winter' ? 0.01 : 0.03;
    const dy = Math.sin(elapsed * 1.8) * waveAmp;
    waterMesh.position.y = dy;
    branchWaterMesh.position.y = dy;
    waterMat.roughness = season === 'winter' ? 0.14 : 0.18 + Math.sin(elapsed * 2.4) * 0.03;
  });

  ctx.scene.add(terrainGroup);
  return { waterMesh, iceCrustMesh };
}
