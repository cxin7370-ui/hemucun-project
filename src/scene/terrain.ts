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
 * Real Copernicus GLO-30 (30m) elevation + sculpted alpine relief along the real northern Altay ridges
 * + carved real OSM Hemu River channels, tapering cleanly into the sleek thin Option-A circular snow disc.
 */
export function getGroundHeight(x: number, z: number): number {
  const demH = sampleDemHeight(x, z);
  const radial = Math.hypot(x, z);
  // Smooth outer rim taper so the Option-A exhibition disc keeps its sleek thin floating snow-rim silhouette!
  const rimTaper = 1 - smoothstep(ISLAND_RADIUS - 17.5, ISLAND_RADIUS - 1.2, radial);

  let h = 0.45 + demH * (0.18 + 0.56 * rimTaper);

  // Iconic sharp-faceted twin Altay snow peaks with crisp ridge creases (matches user_style_target.png!)
  if (z < -7) {
    const northMask = smoothstep(-7, -21, z);

    // NW Peak (-22, -37) — sharp pyramidal facet cone + crisp radiating ridge spines
    const dx1 = (x + 22) * 0.92;
    const dz1 = (z + 37) * 1.18;
    const d1 = Math.hypot(dx1, dz1);
    const nwCone = Math.pow(Math.max(0, 1 - d1 / 26.5), 1.18) * 19.8;
    const nwRidgeSW = Math.exp(-Math.abs((x + 22) * 0.62 - (z + 37) * 0.78) / 4.2) * Math.max(0, 1 - d1 / 25) * 3.8;
    const nwRidgeSE = Math.exp(-Math.abs((x + 22) * 0.68 + (z + 37) * 0.73) / 4.4) * Math.max(0, 1 - d1 / 24) * 3.4;

    // NE Peak (+19, -35) — slightly taller sharp twin peak with angular ridge ribs
    const dx2 = (x - 19) * 0.88;
    const dz2 = (z + 35) * 1.14;
    const d2 = Math.hypot(dx2, dz2);
    const neCone = Math.pow(Math.max(0, 1 - d2 / 27.5), 1.16) * 21.8;
    const neRidgeSW = Math.exp(-Math.abs((x - 19) * 0.72 - (z + 35) * 0.69) / 4.3) * Math.max(0, 1 - d2 / 25) * 3.8;
    const neRidgeSE = Math.exp(-Math.abs((x - 19) * 0.58 + (z + 35) * 0.81) / 4.5) * Math.max(0, 1 - d2 / 25) * 3.5;

    // Crisp alpine saddle pass connecting NW & NE peaks
    const saddle = Math.exp(-((x + 1.5) ** 2 / 340 + (z + 40) ** 2 / 95)) * 7.8;

    const peakVal = Math.max(nwCone + nwRidgeSW + nwRidgeSE, neCone + neRidgeSW + neRidgeSE, saddle);
    const facet = (hash2(Math.floor(x * 0.24), Math.floor(z * 0.24)) - 0.5) * 1.65 * northMask;
    h += (peakVal + facet) * (0.1 + 0.9 * rimTaper);
  }

  // Gentle organic snowdrift undulation across the valley floor
  h += Math.sin(x * 0.085 + z * 0.06) * 0.14 + (hash2(Math.floor(x * 0.26 + 3), Math.floor(z * 0.26 + 7)) - 0.5) * 0.14;

  // Carve real OSM Hemu River main & branch channels cleanly
  const rq = getRiverQuery(x, z);
  const bankOuter = rq.halfWidth + 2.6;
  if (rq.dist < bankOuter) {
    const carve = 1 - smoothstep(rq.halfWidth * 0.52, bankOuter, rq.dist);
    const targetBed = rq.waterY - (rq.isBranch ? 0.74 : 1.12);
    h = h * (1 - carve) + Math.min(h, targetBed) * carve;
  }

  return h;
}

/** Distance factor (0..1) to real OSM village roads, riverside boardwalks & Haden viewpoint trail */
export function getPathFactor(x: number, z: number): number {
  const bestMain = minDistToBoundedList(x, z, ALL_MAIN_ROADS, 2.5);
  let bestTrail = minDistToBoundedList(x, z, ALL_BOARDWALKS, 1.8);
  bestTrail = Math.min(bestTrail, minDistToBoundedList(x, z, ALL_TRAILS, bestTrail));

  const fMain = 1 - smoothstep(1.15, 2.25, bestMain);
  const fTrail = (1 - smoothstep(0.65, 1.45, bestTrail)) * 0.82;
  return Math.max(fMain, fTrail);
}

/** Distance to nearest OSM road (used for building/tree clearance) */
export function distanceToNearestRoad(x: number, z: number): number {
  return minDistToBoundedList(x, z, ALL_MAIN_ROADS, 12.0);
}

interface TerrainSeasonPalette {
  ground: THREE.Color;
  path: THREE.Color;
  roadRibbon: THREE.Color;
  roadEdge: THREE.Color;
  mountainFlank: THREE.Color;
  mountainSunlit: THREE.Color;
  mountainSnow: THREE.Color;
  mountainShadowSnow: THREE.Color;
  riverBed: THREE.Color;
  plinthSide: THREE.Color;
  waterColor: THREE.Color;
  iceOpacity: number;
  snowLineY: number;
}

const SEASON_PALETTES: Record<Season, TerrainSeasonPalette> = {
  winter: {
    ground: new THREE.Color('#f3f7fb'),
    path: new THREE.Color('#8696a3'),
    roadRibbon: new THREE.Color('#6b7b88'),
    roadEdge: new THREE.Color('#b6c4cf'),
    mountainFlank: new THREE.Color('#234733'),
    mountainSunlit: new THREE.Color('#5a723f'),
    mountainSnow: new THREE.Color('#fafdff'),
    mountainShadowSnow: new THREE.Color('#b9d4e6'),
    riverBed: new THREE.Color('#3d5e6b'),
    plinthSide: new THREE.Color('#dce6ef'),
    waterColor: new THREE.Color('#288ca6'),
    iceOpacity: 0.92,
    snowLineY: 6.4,
  },
  autumn: {
    ground: new THREE.Color('#b89a58'),
    path: new THREE.Color('#856c4c'),
    roadRibbon: new THREE.Color('#7f684c'),
    roadEdge: new THREE.Color('#9f8760'),
    mountainFlank: new THREE.Color('#5d6431'),
    mountainSunlit: new THREE.Color('#a88538'),
    mountainSnow: new THREE.Color('#eff5fa'),
    mountainShadowSnow: new THREE.Color('#c2d4e0'),
    riverBed: new THREE.Color('#5a6a60'),
    plinthSide: new THREE.Color('#c9bda3'),
    waterColor: new THREE.Color('#2e96a6'),
    iceOpacity: 0.0,
    snowLineY: 13.5,
  },
  spring: {
    ground: new THREE.Color('#7eb35d'),
    path: new THREE.Color('#927c5e'),
    roadRibbon: new THREE.Color('#8a7457'),
    roadEdge: new THREE.Color('#9d926c'),
    mountainFlank: new THREE.Color('#35663e'),
    mountainSunlit: new THREE.Color('#6c8c47'),
    mountainSnow: new THREE.Color('#f2f8fd'),
    mountainShadowSnow: new THREE.Color('#c6dceb'),
    riverBed: new THREE.Color('#5c6f65'),
    plinthSide: new THREE.Color('#cfd8cc'),
    waterColor: new THREE.Color('#3aa3b8'),
    iceOpacity: 0.0,
    snowLineY: 14.5,
  },
  summer: {
    ground: new THREE.Color('#599145'),
    path: new THREE.Color('#917c5d'),
    roadRibbon: new THREE.Color('#877154'),
    roadEdge: new THREE.Color('#7c865b'),
    mountainFlank: new THREE.Color('#265730'),
    mountainSunlit: new THREE.Color('#4f7a3c'),
    mountainSnow: new THREE.Color('#edf4fa'),
    mountainShadowSnow: new THREE.Color('#c4d9e8'),
    riverBed: new THREE.Color('#516660'),
    plinthSide: new THREE.Color('#c8d4c6'),
    waterColor: new THREE.Color('#248ea6'),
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

/**
 * Builds sculpted jagged white winter shore-ice shelves clinging to BOTH banks of the Hemu River,
 * leaving a vivid flowing emerald-blue open-water channel right down the middle!
 */
function buildShoreIceGeometry(pts: Pt2[], ys: number[], halfWidth: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  let vertBase = 0;

  for (const side of [-1, 1]) {
    const ringCount = pts.length;
    for (let i = 0; i < ringCount; i++) {
      const [cx, cz] = pts[i];
      const pPrev = pts[Math.max(0, i - 1)];
      const pNext = pts[Math.min(ringCount - 1, i + 1)];
      let tx = pNext[0] - pPrev[0];
      let tz = pNext[1] - pPrev[1];
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;
      const wy = ys[i] + 0.06;

      // Jagged organic shore-ice reach (leaves 45-65% center channel open emerald water!)
      const jag = 0.24 + hash2(i * 3.7, side * 11.3) * 0.36;
      const innerOff = side * halfWidth * (1 - jag);
      const outerOff = side * (halfWidth + 0.65);

      const pairs: Array<[number, number, number]> = [
        [cx + nx * innerOff, wy, cz + nz * innerOff],
        [cx + nx * outerOff, wy + 0.08, cz + nz * outerOff],
      ];
      for (let [x, y, z] of pairs) {
        const r = Math.hypot(x, z);
        const maxR = ISLAND_RADIUS - 0.5;
        if (r > maxR) {
          const s = maxR / r;
          x *= s;
          z *= s;
        }
        positions.push(x, y, z);
      }
    }

    for (let i = 0; i < ringCount - 1; i++) {
      const a = vertBase + i * 2;
      const b = a + 1;
      const c = vertBase + (i + 1) * 2;
      const d = c + 1;
      if (side > 0) {
        indices.push(a, c, b, b, c, d);
      } else {
        indices.push(a, b, c, b, d, c);
      }
    }
    vertBase += ringCount * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds crisp smooth curved cleared-road ribbons along real OSM village streets
 * (Meilifeng Road, Youyifeng Road, Bridgehead approaches) so roads weave visibly between cabins
 * just like user_style_target.png — in ONE single draw call!
 */
function buildClearedRoadRibbons(polylines: Pt2[][], halfWidth = 1.18): {
  geo: THREE.BufferGeometry;
  uProfile: Float32Array;
} {
  const positions: number[] = [];
  const colors: number[] = [];
  const uList: number[] = [];
  const indices: number[] = [];
  let vertBase = 0;

  for (const rawPts of polylines) {
    if (rawPts.length < 2) continue;

    // Resample into crisp ~1.6-unit terrain-conforming sub-segments, splitting cleanly across river/edge gaps
    const runs: Pt2[][] = [];
    let currentRun: Pt2[] = [];

    for (let i = 0; i < rawPts.length - 1; i++) {
      const [x0, z0] = rawPts[i];
      const [x1, z1] = rawPts[i + 1];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.ceil(segLen / 1.6));
      for (let s = 0; s <= steps; s++) {
        if (i > 0 && s === 0) continue;
        const t = s / steps;
        const px = x0 + (x1 - x0) * t;
        const pz = z0 + (z1 - z0) * t;
        const rq = getRiverQuery(px, pz);
        const radial = Math.hypot(px, pz);
        // Keep cleared village roads neatly within the inhabited snow basin (no abrupt spurs out to the rim!)
        const inVillageBasin = radial < 46.5 && !(px > 37 && pz > -6 && pz < 26);
        const inside =
          inVillageBasin && isInsideIsland(px, pz, 4.0) && rq.dist > rq.halfWidth + 0.95 && getGroundHeight(px, pz) < 6.8;
        if (inside) {
          currentRun.push([px, pz]);
        } else if (currentRun.length >= 2) {
          runs.push(currentRun);
          currentRun = [];
        } else {
          currentRun = [];
        }
      }
    }
    if (currentRun.length >= 2) runs.push(currentRun);

    const crossUs = [-1.0, -0.68, 0.0, 0.68, 1.0];
    const stride = crossUs.length;

    for (const rawRun of runs) {
      // Skip tiny disconnected outer fragments
      let runLen = 0;
      for (let i = 1; i < rawRun.length; i++) {
        runLen += Math.hypot(rawRun[i][0] - rawRun[i - 1][0], rawRun[i][1] - rawRun[i - 1][1]);
      }
      if (runLen < 5.5) continue;

      // 1-pass Chaikin corner smoothing for graceful natural village curves
      const run: Pt2[] = [rawRun[0]];
      for (let i = 0; i < rawRun.length - 1; i++) {
        const [ax, az] = rawRun[i];
        const [bx, bz] = rawRun[i + 1];
        run.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25]);
        run.push([ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
      }
      run.push(rawRun[rawRun.length - 1]);

      for (let i = 0; i < run.length; i++) {
        const [cx, cz] = run[i];
        const pPrev = run[Math.max(0, i - 1)];
        const pNext = run[Math.min(run.length - 1, i + 1)];
        let tx = pNext[0] - pPrev[0];
        let tz = pNext[1] - pPrev[1];
        const len = Math.hypot(tx, tz) || 1;
        tx /= len;
        tz /= len;
        const nx = -tz;
        const nz = tx;

        // Taper width & elevation smoothly at open endpoints so roads fade organically into snow
        const endTaper = smoothstep(0, 4, Math.min(i, run.length - 1 - i));
        const localHW = halfWidth * (0.22 + 0.78 * endTaper);

        for (let j = 0; j < stride; j++) {
          const u = crossUs[j];
          const x = cx + nx * u * localHW;
          const z = cz + nz * u * localHW;
          const edgeDrop = (Math.abs(u) > 0.95 ? 0.04 : 0.13) * (0.35 + 0.65 * endTaper);
          const y = getGroundHeight(x, z) + edgeDrop;
          positions.push(x, y, z);
          colors.push(1, 1, 1);
          // Blend outer endpoints softly toward snow-edge color
          const uEff = Math.min(1, Math.abs(u) + (1 - endTaper) * 0.55);
          uList.push(uEff);
        }
      }

      for (let i = 0; i < run.length - 1; i++) {
        for (let j = 0; j < stride - 1; j++) {
          const a = vertBase + i * stride + j;
          const b = a + 1;
          const c = vertBase + (i + 1) * stride + j;
          const d = c + 1;
          indices.push(a, b, c, b, d, c);
        }
      }
      vertBase += run.length * stride;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return { geo, uProfile: new Float32Array(uList) };
}

export function buildTerrain(ctx: WorldContext): {
  waterMesh: THREE.Mesh;
  iceCrustMesh: THREE.Mesh;
} {
  const terrainGroup = new THREE.Group();
  terrainGroup.name = 'HemuRealGeoExhibitionDisc';

  // 1. Polar-grid top terrain mesh clipped cleanly to circular exhibition plinth (Option-A style!)
  const radialSegs = 60;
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
      let y = getGroundHeight(x, z);
      // Crisp thin Option-A floating snow-disc outer rim bevel (matches user_style_target.png!)
      if (rIdx === radialSegs) {
        y = Math.min(y, 0.58);
      } else if (rIdx === radialSegs - 1) {
        y = Math.min(y, Math.max(0.7, y * 0.65));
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
  terrainGroup.add(topMesh);

  // 2. Option-A Sleek Thin Floating Snow Disc Plinth Rim (NO bulky cake wall!)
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
    roughness: 0.7,
    metalness: 0.03,
  });
  const sideMesh = new THREE.Mesh(sideGeo, plinthMat);
  sideMesh.receiveShadow = true;
  sideMesh.castShadow = false;
  terrainGroup.add(sideMesh);

  const bottomCapGeo = new THREE.CircleGeometry(ISLAND_RADIUS * 0.988, angularSegs);
  bottomCapGeo.rotateX(Math.PI / 2);
  const bottomCap = new THREE.Mesh(
    bottomCapGeo,
    new THREE.MeshStandardMaterial({ color: '#a8bccb', roughness: 0.9 })
  );
  bottomCap.position.y = rimBottomY;
  terrainGroup.add(bottomCap);

  // 2.5 Crisp Cleared Dark-Slate OSM Village Road Ribbons (Meilifeng / Youyifeng / Bridge approaches!)
  const roadPolys = hemuGeo.roads.main.map((r) => r.pts as Pt2[]);
  const { geo: roadGeo, uProfile: roadU } = buildClearedRoadRibbons(roadPolys, 1.32);
  const roadMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  roadMesh.castShadow = false;
  terrainGroup.add(roadMesh);

  // 3. Real OSM Hemu River Emerald Water Surface (Main Channel + Western Braided Channel)
  const waterMat = new THREE.MeshStandardMaterial({
    color: SEASON_PALETTES.winter.waterColor,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.92,
  });
  const mainWaterGeo = buildRiverRibbonGeometry(RIVER_MAIN_PTS, RIVER_MAIN_Y, 3.65, 0);
  const waterMesh = new THREE.Mesh(mainWaterGeo, waterMat);
  waterMesh.receiveShadow = true;
  terrainGroup.add(waterMesh);

  const branchWaterGeo = buildRiverRibbonGeometry(RIVER_BRANCH_PTS, RIVER_BRANCH_Y, 2.25, -0.02);
  const branchWaterMesh = new THREE.Mesh(branchWaterGeo, waterMat);
  branchWaterMesh.receiveShadow = true;
  terrainGroup.add(branchWaterMesh);

  // 4. Sculpted Jagged Winter Shore-Ice Shelves clinging to BOTH riverbanks (leaving emerald center stream!)
  const iceMat = new THREE.MeshStandardMaterial({
    color: '#eef8ff',
    roughness: 0.22,
    metalness: 0.12,
    transparent: true,
    opacity: 0.92,
    flatShading: true,
  });
  const iceCrustMesh = new THREE.Mesh(buildShoreIceGeometry(RIVER_MAIN_PTS, RIVER_MAIN_Y, 3.55), iceMat);
  iceCrustMesh.receiveShadow = true;
  terrainGroup.add(iceCrustMesh);

  const branchIceMesh = new THREE.Mesh(buildShoreIceGeometry(RIVER_BRANCH_PTS, RIVER_BRANCH_Y, 2.15), iceMat);
  branchIceMesh.receiveShadow = true;
  terrainGroup.add(branchIceMesh);

  // 5. Stylized Riverbank Cobblestones & Mid-Stream Snow-Capped Boulders along real OSM Hemu River
  const stoneGeo = new THREE.DodecahedronGeometry(0.46, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#63717b',
    roughness: 0.84,
    flatShading: true,
  });
  const stoneSnowMat = new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.82, flatShading: true });
  const stonePlacements: Array<{ x: number; y: number; z: number; s: number; rx: number; ry: number; rz: number }> = [];
  for (let i = 0; i < RIVER_MAIN_PTS.length - 1; i++) {
    const [ax, az] = RIVER_MAIN_PTS[i];
    const [bx, bz] = RIVER_MAIN_PTS[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    // Bank cobblestones
    for (let k = 0; k < 3; k++) {
      const side = (i + k) % 2 === 0 ? -1 : 1;
      const frac = (k + 0.3) / 3;
      const off = 2.4 + hash2(i * 5 + k, 3.1) * 1.55;
      const sx = ax + dx * frac + nx * side * off;
      const sz = az + dz * frac + nz * side * off;
      if (!isInsideIsland(sx, sz, 2.2)) continue;
      const sy = getGroundHeight(sx, sz);
      const wy = RIVER_MAIN_Y[i] * (1 - frac) + RIVER_MAIN_Y[i + 1] * frac;
      stonePlacements.push({
        x: sx,
        y: Math.max(sy - 0.05, wy - 0.03),
        z: sz,
        s: 0.5 + hash2(i, k * 7.3) * 0.95,
        rx: hash2(i, 1.2),
        ry: hash2(k, 2.3) * Math.PI,
        rz: hash2(i + k, 4.5),
      });
    }
    // Iconic snow-capped mid-stream boulders peeking through emerald winter current!
    if (i % 3 === 1) {
      const frac = 0.5;
      const midOff = (hash2(i * 9.2, 4.1) - 0.5) * 2.2;
      const sx = ax + dx * frac + nx * midOff;
      const sz = az + dz * frac + nz * midOff;
      const mb = hemuGeo.bridge.main.center;
      const fb = hemuGeo.bridge.foot?.center;
      const nearBridge =
        Math.hypot(sx - mb[0], sz - mb[1]) < 4.5 ||
        (fb ? Math.hypot(sx - fb[0], sz - fb[1]) < 3.5 : false);
      if (isInsideIsland(sx, sz, 3.0) && !nearBridge) {
        const wy = RIVER_MAIN_Y[i] * (1 - frac) + RIVER_MAIN_Y[i + 1] * frac;
        stonePlacements.push({
          x: sx,
          y: wy - 0.02,
          z: sz,
          s: 0.85 + hash2(i * 2.1, 8.7) * 0.65,
          rx: hash2(i, 5.1) * 0.4,
          ry: hash2(i, 6.2) * Math.PI,
          rz: hash2(i, 7.3) * 0.4,
        });
      }
    }
  }
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, stonePlacements.length);
  stones.receiveShadow = true;
  stones.castShadow = true;
  const stoneCaps = new THREE.InstancedMesh(stoneGeo, stoneSnowMat, stonePlacements.length);
  ctx.snowMeshes.push(stoneCaps);
  const dummy = new THREE.Object3D();
  stonePlacements.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.scale.set(p.s * 1.25, p.s * 0.6, p.s * 0.98);
    dummy.rotation.set(p.rx, p.ry, p.rz);
    dummy.updateMatrix();
    stones.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, p.y + p.s * 0.2, p.z);
    dummy.scale.set(p.s * 1.04, p.s * 0.36, p.s * 0.82);
    dummy.updateMatrix();
    stoneCaps.setMatrixAt(idx, dummy.matrix);
  });
  stones.instanceMatrix.needsUpdate = true;
  stoneCaps.instanceMatrix.needsUpdate = true;
  terrainGroup.add(stones, stoneCaps);

  // Vertex color updater per season (high-contrast faceted snow peaks + sunlit/shadowed pine flanks + crisp roads!)
  const recolorTerrain = (season: Season) => {
    const pal = SEASON_PALETTES[season];
    const colAttr = topGeo.getAttribute('color') as THREE.BufferAttribute;
    const posAttr = topGeo.getAttribute('position') as THREE.BufferAttribute;
    const normAttr = topGeo.getAttribute('normal') as THREE.BufferAttribute;
    const tmp = new THREE.Color();
    const snowTone = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const y = posAttr.getY(i);
      const z = posAttr.getZ(i);
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);

      tmp.copy(pal.ground);

      const rq = getRiverQuery(x, z);
      if (rq.dist < rq.halfWidth + 1.3 && y < rq.waterY + 0.55) {
        const tRiver = smoothstep(rq.waterY + 0.55, rq.waterY - 0.45, y);
        tmp.lerp(pal.riverBed, tRiver);
      } else {
        const pFactor = getPathFactor(x, z);
        if (pFactor > 0.01 && y < 7.5) {
          tmp.lerp(pal.path, pFactor * 0.86);
        }
      }

      // High-contrast angular sunlit vs cool-shadow mountain facet coloring (matches user_style_target.png!)
      if (z < -8 && y > 3.2) {
        const steep = 1 - Math.max(0, Math.min(1, ny));
        const mFactor = smoothstep(3.2, 7.6, y);
        const sunFacing = smoothstep(-0.35, 0.45, nx * 0.85 + normAttr.getZ(i) * 0.52);

        const flankTone = pal.mountainFlank.clone().lerp(pal.mountainSunlit, sunFacing * 0.82);
        snowTone.copy(pal.mountainShadowSnow).lerp(pal.mountainSnow, 0.35 + sunFacing * 0.65);

        const snowPatch = smoothstep(pal.snowLineY + 0.6, pal.snowLineY + 8.0, y - steep * 12.5);
        const ridgeColor = flankTone.lerp(snowTone, snowPatch);
        if (season === 'winter') {
          const flankMask = smoothstep(0.22, 0.48, steep) * (1 - smoothstep(12.5, 20.0, y));
          ridgeColor.lerp(flankTone, flankMask * 0.72);
        }
        tmp.lerp(ridgeColor, mFactor);
      }

      const jitter = (hash2(Math.round(x * 1.5), Math.round(z * 1.5)) - 0.5) * 0.028;
      tmp.offsetHSL(0, 0, jitter);
      colAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colAttr.needsUpdate = true;

    // Recolor crisp OSM road ribbons per season (dark slate center + lighter plowed shoulder in winter)
    const rColAttr = roadGeo.getAttribute('color') as THREE.BufferAttribute;
    const rTmp = new THREE.Color();
    for (let i = 0; i < roadU.length; i++) {
      const u = roadU[i];
      rTmp.copy(pal.roadRibbon);
      if (u > 0.72) {
        rTmp.lerp(pal.roadEdge, (u - 0.72) / 0.28);
      } else if (u < 0.14 && season === 'winter') {
        // Subtle crisp pale center dashed wheel-track contrast matching user_style_target.png!
        rTmp.offsetHSL(0, 0, 0.08);
      }
      rColAttr.setXYZ(i, rTmp.r, rTmp.g, rTmp.b);
    }
    rColAttr.needsUpdate = true;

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
    waterMat.roughness = season === 'winter' ? 0.12 : 0.18 + Math.sin(elapsed * 2.4) * 0.03;
  });

  ctx.scene.add(terrainGroup);
  return { waterMesh, iceCrustMesh };
}
