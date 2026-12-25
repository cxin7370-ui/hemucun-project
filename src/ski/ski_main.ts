import * as THREE from 'three';
import { BoardId, CostumeId, GameMode, I18N, Lang } from './i18n';
import { SkiAudio } from './audio';
import { buildSkierVisual, SkierVisual } from './racer';

const RACE_LEN = 1200;
const LANES = [-3.4, 0, 3.4];
const ALL_COSTUMES: CostumeId[] = ['tuva', 'kazakh', 'jike', 'aurora'];
const ALL_BOARDS: BoardId[] = ['snowboard', 'ski', 'fur_ski'];

type Phase = 'lobby' | 'countdown' | 'playing' | 'paused' | 'finished';
type EntityKind = 'tree' | 'rock' | 'fence' | 'banner' | 'ramp' | 'gate' | 'coin';

interface WorldEntity {
  kind: EntityKind;
  x: number;
  z: number;
  width: number;
  mesh: THREE.Object3D;
  consumed: Set<number>;
}

interface RacerState {
  id: number;
  isAI: boolean;
  isP2: boolean;
  costume: CostumeId;
  board: BoardId;
  visual: SkierVisual;
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  laneIdx: number;
  speed: number;
  baseSpeed: number;
  boostTimer: number;
  duckTimer: number;
  invulnTimer: number;
  stunTimer: number;
  airTime: number;
  score: number;
  combo: number;
  comboTimer: number;
  hearts: number;
  finished: boolean;
  finishTime: number;
  aiSkill: number;
  aiTargetX: number;
  aiDecisionTimer: number;
  dotColor: string;
}

// DOM Refs
const hostEl = document.getElementById('ski-canvas-host')!;
const splitDividerEl = document.getElementById('split-divider')!;
const lobbyOverlayEl = document.getElementById('lobby-overlay')!;
const raceHudEl = document.getElementById('race-hud')!;
const progressWrapEl = document.getElementById('progress-wrap')!;
const progressFillEl = document.getElementById('progress-fill')!;
const progressMarkersEl = document.getElementById('progress-markers')!;
const p1BadgeEl = document.getElementById('p1-badge')!;
const p2BadgeEl = document.getElementById('p2-badge')!;
const countdownEl = document.getElementById('countdown-banner')!;
const toastEl = document.getElementById('ski-toast')!;
const pauseModalEl = document.getElementById('pause-modal')!;
const resultModalEl = document.getElementById('result-modal')!;
const controlsBarEl = document.getElementById('controls-bar')!;
const touchControlsEl = document.getElementById('touch-controls')!;
const btnSoundEl = document.getElementById('btn-sound')!;
const btnPauseEl = document.getElementById('btn-pause')!;

const hudValSpeed = document.getElementById('hud-val-speed')!;
const hudChipRank = document.getElementById('hud-chip-rank')!;
const hudValRank = document.getElementById('hud-val-rank')!;
const hudChipHearts = document.getElementById('hud-chip-hearts')!;
const hudValHearts = document.getElementById('hud-val-hearts')!;
const hudValScore = document.getElementById('hud-val-score')!;
const hudValDist = document.getElementById('hud-val-dist')!;
const hudComboPill = document.getElementById('hud-combo-pill')!;

// App State
let lang: Lang = 'zh';
let selectedMode: GameMode = 'endless';
let selectedCostume: CostumeId = 'tuva';
let selectedBoard: BoardId = 'snowboard';
let phase: Phase = 'lobby';
let raceTime = 0;
let countdownTimer = 0;
let lastCountdownNum = 4;
let toastTimer: number | null = null;

const audio = new SkiAudio();

// Renderer & Scene
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const glCtx = renderer.getContext();
const glDbg = glCtx.getExtension('WEBGL_debug_renderer_info');
const glRendererName = String(
  (glDbg ? glCtx.getParameter(glDbg.UNMASKED_RENDERER_WEBGL) : null) ||
    glCtx.getParameter(glCtx.RENDERER) ||
    ''
);
const isSlowGPU = /swiftshader|llvmpipe|software|subzero/i.test(glRendererName);
const targetDpr = () => (isSlowGPU ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.setPixelRatio(targetDpr());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !isSlowGPU;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
hostEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#467483');
scene.fog = new THREE.FogExp2('#548392', 0.0062);

const cam1 = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 260);
const cam2 = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 260);

// Lights (crisp Hemu winter alpine sunlight + cool sky fill)
const hemi = new THREE.HemisphereLight('#d4eeff', '#7ea3b4', 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff6e4', 1.65);
sun.position.set(24, 42, 20);
sun.castShadow = !isSlowGPU;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 140;
const sc = 36;
sun.shadow.camera.left = -sc;
sun.shadow.camera.right = sc;
sun.shadow.camera.top = sc;
sun.shadow.camera.bottom = -sc;
scene.add(sun);
scene.add(sun.target);

// Shared Geometries & Materials (low-poly Hemu aesthetic)
const snowGroundMat = new THREE.MeshStandardMaterial({ color: '#f3f8fc', roughness: 0.86 });
const bankSnowMat = new THREE.MeshStandardMaterial({ color: '#e2edf5', roughness: 0.88, flatShading: true });
const trackLineMat = new THREE.MeshBasicMaterial({ color: '#cfe0ec', transparent: true, opacity: 0.55 });
const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3320', roughness: 0.9 });
const pineMats = [
  new THREE.MeshStandardMaterial({ color: '#1c422c', roughness: 0.84, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#285738', roughness: 0.84, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#3c683d', roughness: 0.84, flatShading: true }),
];
const snowCapMat = new THREE.MeshStandardMaterial({ color: '#f8fbff', roughness: 0.8, flatShading: true });
const rockMat = new THREE.MeshStandardMaterial({ color: '#64727d', roughness: 0.88, flatShading: true });
const woodMat = new THREE.MeshStandardMaterial({ color: '#8f5d38', roughness: 0.84 });
const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#5c3920', roughness: 0.88 });
const redStripeMat = new THREE.MeshStandardMaterial({ color: '#d94036', roughness: 0.65 });
const goldMat = new THREE.MeshStandardMaterial({
  color: '#ffd452',
  emissive: '#f59e0b',
  emissiveIntensity: 0.45,
  roughness: 0.25,
  metalness: 0.5,
});
const boostMat = new THREE.MeshStandardMaterial({
  color: '#38bdf8',
  emissive: '#0284c7',
  emissiveIntensity: 0.55,
  transparent: true,
  opacity: 0.55,
});
const warmWindowMat = new THREE.MeshStandardMaterial({
  color: '#ffe4a3',
  emissive: '#ffaa3b',
  emissiveIntensity: 1.4,
});

// Helper: Low-poly Hemu 3-tier frosted Siberian spruce
function makePine(scale = 1, shade = 0): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.3, 6), trunkMat);
  trunk.position.y = 0.65;
  g.add(trunk);
  const pMat = pineMats[shade % 3];
  const tiers = [
    { y: 1.9, r: 1.55, h: 2.2 },
    { y: 3.3, r: 1.18, h: 2.0 },
    { y: 4.5, r: 0.74, h: 1.6 },
  ];
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), pMat);
    cone.position.y = t.y;
    cone.castShadow = !isSlowGPU;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.62, t.h * 0.36, 7), snowCapMat);
    cap.position.y = t.y + t.h * 0.35;
    g.add(cone, cap);
  }
  g.scale.setScalar(scale);
  return g;
}

// Helper: Warm Hemu Tuva Log Cabin (for start summit lodge & finish village!)
function makeHemuCabin(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.0, 4.2), woodMat);
  body.position.y = 1.5;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.1, 2.2, 4), snowCapMat);
  roof.rotation.y = Math.PI * 0.25;
  roof.position.y = 4.05;
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.12), warmWindowMat);
  win1.position.set(-1.1, 1.65, 2.12);
  const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.12), warmWindowMat);
  win2.position.set(1.1, 1.65, 2.12);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.8, 0.12), woodDarkMat);
  door.position.set(0, 0.9, 2.12);
  g.add(body, roof, win1, win2, door);
  g.scale.setScalar(scale);
  return g;
}

// 1. Moving Snow Piste + Distant Faceted Altay Twin Peaks (always follows leading skier!)
const pisteGroup = new THREE.Group();
scene.add(pisteGroup);

const pistePlane = new THREE.Mesh(new THREE.PlaneGeometry(24, 340), snowGroundMat);
pistePlane.rotation.x = -Math.PI / 2;
pistePlane.position.set(0, 0, -135);
pistePlane.receiveShadow = true;
pisteGroup.add(pistePlane);

// Groomed lane guidelines
for (const lx of [-1.7, 1.7]) {
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 340), trackLineMat);
  line.rotation.x = -Math.PI / 2;
  line.position.set(lx, 0.015, -135);
  pisteGroup.add(line);
}

// Raised snowbanks left & right
for (const side of [-1, 1]) {
  const bank = new THREE.Mesh(new THREE.BoxGeometry(16, 2.8, 340), bankSnowMat);
  bank.position.set(side * 16.5, 1.1, -135);
  bank.rotation.z = side * 0.16;
  pisteGroup.add(bank);
}

// Distant Iconic Twin Altay Snow Peaks on the Horizon
const horizonGroup = new THREE.Group();
scene.add(horizonGroup);
{
  const peakDefs = [
    { x: -34, z: -170, r: 44, h: 52 },
    { x: 26, z: -176, r: 48, h: 58 },
    { x: -6, z: -190, r: 36, h: 36 },
    { x: -72, z: -155, r: 38, h: 40 },
    { x: 74, z: -158, r: 40, h: 42 },
  ];
  const flankMat = new THREE.MeshStandardMaterial({ color: '#2b553b', roughness: 0.88, flatShading: true });
  for (const p of peakDefs) {
    const base = new THREE.Mesh(new THREE.ConeGeometry(p.r, p.h, 5), flankMat);
    base.position.set(p.x, p.h * 0.44, p.z);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(p.r * 0.64, p.h * 0.62, 5), snowCapMat);
    snow.position.set(p.x, p.h * 0.66, p.z);
    horizonGroup.add(base, snow);
  }
}

// Side Forest Scenic Strips (recycled endlessly ahead of racers!)
const sideTrees: THREE.Object3D[] = [];
const sideForestGroup = new THREE.Group();
scene.add(sideForestGroup);
for (let i = 0; i < 64; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  const pine = makePine(0.95 + (i % 5) * 0.22, i % 3);
  pine.position.set(side * (9.5 + (i % 4) * 2.4), 0, 12 - i * 4.2);
  sideForestGroup.add(pine);
  sideTrees.push(pine);
}

// Start Summit Gate & Lodge (z = 4)
const startStageGroup = new THREE.Group();
scene.add(startStageGroup);
{
  const lodge = makeHemuCabin(1.1);
  lodge.position.set(-10.5, 0, 4);
  lodge.rotation.y = 0.55;
  startStageGroup.add(lodge);

  const lodge2 = makeHemuCabin(0.85);
  lodge2.position.set(10.8, 0, 3);
  lodge2.rotation.y = -0.6;
  startStageGroup.add(lodge2);

  // Wooden Summit Archway
  for (const sx of [-6.2, 6.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 5.4, 7), woodDarkMat);
    post.position.set(sx, 2.7, -4);
    startStageGroup.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.72, 0.45), redStripeMat);
  beam.position.set(0, 5.2, -4);
  startStageGroup.add(beam);
}

// Finish Hemu Village Cluster (placed at z = -RACE_LEN for race/solo/2p modes)
const finishGroup = new THREE.Group();
scene.add(finishGroup);
{
  for (const sx of [-7.2, 7.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 6.2, 7), woodDarkMat);
    post.position.set(sx, 3.1, 0);
    finishGroup.add(post);
  }
  const arch = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.95, 0.55), goldMat);
  arch.position.set(0, 5.9, 0);
  finishGroup.add(arch);

  const finishCabins: Array<[number, number, number]> = [
    [-11, -12, 0.4],
    [11, -11, -0.45],
    [-8, -24, 0.2],
    [9, -25, -0.25],
    [0, -32, 0],
  ];
  for (const [cx, cz, ry] of finishCabins) {
    const c = makeHemuCabin(1.15);
    c.position.set(cx, 0, cz);
    c.rotation.y = ry;
    finishGroup.add(c);
  }

  // Glowing Finish Line Strip on Snow
  const line = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.4), goldMat);
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.03, 0);
  finishGroup.add(line);
}
finishGroup.position.set(0, 0, -RACE_LEN);

// Falling Snow Particles (single Points draw call)
const snowCount = 260;
const snowPos = new Float32Array(snowCount * 3);
for (let i = 0; i < snowCount; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 34;
  snowPos[i * 3 + 1] = Math.random() * 18;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 60;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPoints = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({ color: '#ffffff', size: 0.24, transparent: true, opacity: 0.8 })
);
scene.add(snowPoints);

// Dynamic Entities Container
const entityGroup = new THREE.Group();
scene.add(entityGroup);
let entities: WorldEntity[] = [];
let nextSpawnZ = -26;

// Racers Container
const racerGroup = new THREE.Group();
scene.add(racerGroup);
let racers: RacerState[] = [];
let previewVisual: SkierVisual | null = null;

function rebuildPreviewSkier() {
  if (previewVisual) {
    racerGroup.remove(previewVisual.root);
    previewVisual = null;
  }
  if (phase !== 'lobby') return;
  previewVisual = buildSkierVisual(selectedCostume, selectedBoard);
  previewVisual.root.position.set(0, 0, 0);
  racerGroup.add(previewVisual.root);
  kickSlowRender(2);
}

// Obstacle / Collectible Factory
function spawnEntity(kind: EntityKind, x: number, z: number) {
  const g = new THREE.Group();
  let width = 1.6;

  if (kind === 'tree') {
    g.add(makePine(0.88 + Math.random() * 0.25, Math.floor(Math.random() * 3)));
    width = 1.6;
  } else if (kind === 'rock') {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), rockMat);
    r.position.y = 0.55;
    r.scale.set(1.25, 0.72, 1.0);
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), snowCapMat);
    cap.position.y = 0.92;
    cap.scale.set(1.1, 0.42, 0.9);
    g.add(r, cap);
    width = 1.7;
  } else if (kind === 'fence') {
    // Low red-white striped barrier -> JUMP OVER!
    for (const sx of [-1.2, 1.2]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.05, 6), woodDarkMat);
      p.position.set(sx, 0.52, 0);
      g.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.26, 0.14), redStripeMat);
    bar.position.y = 0.78;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 0.14), snowCapMat);
    bar2.position.y = 0.42;
    g.add(bar, bar2);
    width = 2.6;
  } else if (kind === 'banner') {
    // High colorful Altay ethnic arch -> DUCK UNDER!
    for (const sx of [-1.45, 1.45]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.65, 6), woodDarkMat);
      p.position.set(sx, 1.32, 0);
      g.add(p);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.78, 0.22), redStripeMat);
    cross.position.y = 1.82;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.16, 0.26), goldMat);
    trim.position.y = 1.46;
    g.add(cross, trim);
    width = 2.8;
  } else if (kind === 'ramp') {
    // Wooden jump ramp -> BIG AIR + BOOST!
    const rampGeo = new THREE.BoxGeometry(2.5, 0.22, 3.6);
    const ramp = new THREE.Mesh(rampGeo, woodMat);
    ramp.position.set(0, 0.42, 0);
    ramp.rotation.x = 0.24;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 3.5), goldMat);
    stripe.position.set(0, 0.44, 0);
    stripe.rotation.x = 0.24;
    g.add(ramp, stripe);
    width = 2.5;
  } else if (kind === 'gate') {
    // Glowing blue/gold speed boost slalom gate!
    for (const sx of [-1.6, 1.6]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 6), goldMat);
      pole.position.set(sx, 1.4, 0);
      g.add(pole);
    }
    const field = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.5), boostMat);
    field.position.y = 1.35;
    g.add(field);
    width = 3.1;
  } else if (kind === 'coin') {
    // Spinning Golden Altay Snowflake
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), goldMat);
    star.position.y = 1.05;
    g.add(star);
    width = 1.4;
  }

  g.position.set(x, 0, z);
  entityGroup.add(g);
  entities.push({ kind, x, z, width, mesh: g, consumed: new Set() });
}

function clearEntities() {
  for (const e of entities) entityGroup.remove(e.mesh);
  entities = [];
}

function spawnRowAt(z: number, mode: GameMode) {
  if (mode === 'endless') {
    // Subway-Surfers style 3-lane pattern: always keep at least 1 clear/passable lane!
    const lanes = [0, 1, 2];
    const openLane = Math.floor(Math.random() * 3);
    const roll = Math.random();

    for (const l of lanes) {
      const lx = LANES[l];
      if (l === openLane) {
        if (roll < 0.45) {
          spawnEntity('coin', lx, z);
          spawnEntity('coin', lx, z - 3.2);
        } else if (roll < 0.62) {
          spawnEntity('ramp', lx, z);
          spawnEntity('coin', lx, z - 5.5);
        } else if (roll < 0.78) {
          spawnEntity('gate', lx, z);
        }
      } else {
        const obsRoll = Math.random();
        if (obsRoll < 0.34) spawnEntity('tree', lx, z);
        else if (obsRoll < 0.54) spawnEntity('rock', lx, z);
        else if (obsRoll < 0.78) spawnEntity('fence', lx, z);
        else spawnEntity('banner', lx, z);
      }
    }
  } else {
    // Wide Alpine Speed Race piste (-6.5 .. +6.5): slalom gates, ramps, scattered pines/rocks/fences
    const gateX = Math.sin(z * 0.025) * 3.8;
    if (Math.abs(Math.round(z)) % 44 < 22) {
      spawnEntity('gate', gateX, z);
      spawnEntity('coin', gateX, z - 3.5);
    } else {
      spawnEntity('ramp', gateX * 0.7, z);
      spawnEntity('coin', gateX * 0.7, z - 6);
    }

    const obsCount = 2;
    for (let k = 0; k < obsCount; k++) {
      const ox = (Math.random() - 0.5) * 12.2;
      if (Math.abs(ox - gateX) < 2.8) continue;
      const r = Math.random();
      if (r < 0.42) spawnEntity('tree', ox, z - k * 4.5);
      else if (r < 0.72) spawnEntity('rock', ox, z - k * 4.5);
      else spawnEntity('fence', ox, z - k * 4.5);
    }
  }
}

function populateInitialCourse() {
  clearEntities();
  nextSpawnZ = -26;
  if (selectedMode === 'endless') {
    finishGroup.visible = false;
    while (nextSpawnZ > -220) {
      spawnRowAt(nextSpawnZ, 'endless');
      nextSpawnZ -= 21;
    }
  } else {
    finishGroup.visible = true;
    finishGroup.position.set(0, 0, -RACE_LEN);
    for (let z = -34; z > -RACE_LEN + 45; z -= 24) {
      spawnRowAt(z, selectedMode);
    }
  }
}

// Create Racers for Active Mode
function buildRacersForMode() {
  for (const r of racers) racerGroup.remove(r.visual.root);
  racers = [];
  if (previewVisual) {
    racerGroup.remove(previewVisual.root);
    previewVisual = null;
  }

  const makeRacer = (
    id: number,
    isAI: boolean,
    isP2: boolean,
    costume: CostumeId,
    board: BoardId,
    startX: number,
    dotColor: string,
    aiSkill = 1
  ): RacerState => {
    const visual = buildSkierVisual(costume, board);
    visual.root.position.set(startX, 0, 0);
    racerGroup.add(visual.root);
    const baseSpeed = board === 'ski' ? 35.5 : board === 'fur_ski' ? 34.0 : 33.5;
    return {
      id,
      isAI,
      isP2,
      costume,
      board,
      visual,
      x: startX,
      y: 0,
      z: 0,
      vy: 0,
      vx: 0,
      laneIdx: 1,
      speed: 0,
      baseSpeed,
      boostTimer: 0,
      duckTimer: 0,
      invulnTimer: 0,
      stunTimer: 0,
      airTime: 0,
      score: 0,
      combo: 1,
      comboTimer: 0,
      hearts: 3,
      finished: false,
      finishTime: 0,
      aiSkill,
      aiTargetX: startX,
      aiDecisionTimer: 0,
      dotColor,
    };
  };

  if (selectedMode === 'endless' || selectedMode === 'solo_time') {
    racers.push(makeRacer(0, false, false, selectedCostume, selectedBoard, 0, '#f3c873'));
  } else if (selectedMode === 'versus_2p') {
    const p2Costume = ALL_COSTUMES.find((c) => c !== selectedCostume) ?? 'aurora';
    racers.push(makeRacer(0, false, false, selectedCostume, selectedBoard, -2.4, '#f3c873'));
    racers.push(makeRacer(1, false, true, p2Costume, 'ski', 2.4, '#38bdf8'));
  } else {
    // race_ai: Player + 3 distinct AI skiers wearing other costumes!
    racers.push(makeRacer(0, false, false, selectedCostume, selectedBoard, -1.2, '#f3c873'));
    const aiCostumes = ALL_COSTUMES.filter((c) => c !== selectedCostume);
    const aiX = [-4.2, 1.6, 4.4];
    const aiColors = ['#fb7185', '#38bdf8', '#a3e635'];
    const aiSkills = [0.95, 1.0, 1.04];
    aiCostumes.slice(0, 3).forEach((c, idx) => {
      racers.push(
        makeRacer(idx + 1, true, false, c, ALL_BOARDS[idx % 3], aiX[idx], aiColors[idx], aiSkills[idx])
      );
    });
  }

  // Create progress bar dots
  progressMarkersEl.innerHTML = '';
  racers.forEach((r) => {
    const dot = document.createElement('span');
    dot.className = 'p-dot';
    dot.id = `p-dot-${r.id}`;
    dot.style.background = r.dotColor;
    dot.style.left = '0%';
    progressMarkersEl.appendChild(dot);
  });
}

// Input State
const keys = new Set<string>();
let touchSteer = 0;

function triggerJump(racer: RacerState) {
  if (racer.y <= 0.05 && racer.stunTimer <= 0) {
    racer.vy = 11.4;
    racer.duckTimer = 0;
    if (!racer.isAI) audio.playJump();
  }
}

function triggerDuck(racer: RacerState) {
  if (racer.y > 0.1) {
    // Fast-fall slam when in air
    racer.vy = Math.min(racer.vy, -14);
  }
  racer.duckTimer = 0.72;
}

function shiftLane(racer: RacerState, dir: -1 | 1) {
  racer.laneIdx = Math.max(0, Math.min(2, racer.laneIdx + dir));
}

window.addEventListener('keydown', (e) => {
  const code = e.code;
  const fresh = !keys.has(code);
  keys.add(code);

  if (code === 'Escape' && (phase === 'playing' || phase === 'paused')) {
    togglePause();
    return;
  }
  if (phase !== 'playing' || !fresh) return;

  const p1 = racers[0];
  const p2 = selectedMode === 'versus_2p' ? racers[1] : null;

  if (selectedMode === 'endless') {
    if (code === 'KeyA' || code === 'ArrowLeft') shiftLane(p1, -1);
    else if (code === 'KeyD' || code === 'ArrowRight') shiftLane(p1, 1);
    else if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') triggerJump(p1);
    else if (code === 'KeyS' || code === 'ArrowDown') triggerDuck(p1);
  } else if (selectedMode === 'versus_2p' && p2) {
    if (code === 'KeyW') triggerJump(p1);
    if (code === 'ArrowUp') triggerJump(p2);
  } else {
    if (code === 'KeyW' || code === 'ArrowUp' || code === 'Space') triggerJump(p1);
    if (code === 'KeyS' || code === 'ArrowDown') triggerDuck(p1);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

// Mobile Swipe Gestures on Canvas
let swipeStartX = 0;
let swipeStartY = 0;
let swipeActive = false;

renderer.domElement.addEventListener(
  'touchstart',
  (e) => {
    if (phase !== 'playing' || e.touches.length === 0) return;
    swipeActive = true;
    swipeStartX = e.touches[0].clientX;
    swipeStartY = e.touches[0].clientY;
  },
  { passive: true }
);

renderer.domElement.addEventListener(
  'touchend',
  (e) => {
    if (!swipeActive || phase !== 'playing' || e.changedTouches.length === 0) return;
    swipeActive = false;
    const dx = e.changedTouches[0].clientX - swipeStartX;
    const dy = e.changedTouches[0].clientY - swipeStartY;
    const p1 = racers[0];
    if (!p1) return;

    if (Math.hypot(dx, dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (selectedMode === 'endless') {
        shiftLane(p1, dx < 0 ? -1 : 1);
      }
    } else if (dy < -24) {
      triggerJump(p1);
    } else if (dy > 24) {
      triggerDuck(p1);
    }
  },
  { passive: true }
);

// On-screen Mobile Touch Buttons
function bindTouchBtn(id: string, onDown: () => void, onUp?: () => void) {
  const el = document.getElementById(id)!;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (phase !== 'playing') return;
    onDown();
  });
  if (onUp) {
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onUp);
  }
}

bindTouchBtn(
  'btn-touch-left',
  () => {
    if (selectedMode === 'endless' && racers[0]) shiftLane(racers[0], -1);
    else touchSteer = -1;
  },
  () => {
    if (touchSteer < 0) touchSteer = 0;
  }
);
bindTouchBtn(
  'btn-touch-right',
  () => {
    if (selectedMode === 'endless' && racers[0]) shiftLane(racers[0], 1);
    else touchSteer = 1;
  },
  () => {
    if (touchSteer > 0) touchSteer = 0;
  }
);
bindTouchBtn('btn-touch-jump', () => racers[0] && triggerJump(racers[0]));
bindTouchBtn('btn-touch-duck', () => racers[0] && triggerDuck(racers[0]));

// UI Helpers & I18N Sync
function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 2000);
}

function bestStorageKey(mode: GameMode) {
  return `hemu_ski_best_${mode}`;
}

function getBestRecord(mode: GameMode): number | null {
  try {
    const raw = localStorage.getItem(bestStorageKey(mode));
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function saveBestRecord(mode: GameMode, value: number): boolean {
  const prev = getBestRecord(mode);
  const isBetter =
    prev === null || (mode === 'endless' ? value > prev : value < prev);
  if (isBetter) {
    try {
      localStorage.setItem(bestStorageKey(mode), String(value));
    } catch {
      // ignore storage errors
    }
  }
  return isBetter;
}

function applyLanguage() {
  const t = I18N[lang];
  document.title = t.brandTitle;
  document.getElementById('ui-brand-title')!.textContent = t.brandTitle;
  document.getElementById('ui-brand-sub')!.textContent = t.brandSub;
  document.getElementById('ui-mode-label')!.textContent = t.modeLabel;
  document.getElementById('ui-costume-label')!.textContent = t.costumeLabel;
  document.getElementById('ui-board-label')!.textContent = t.boardLabel;
  document.getElementById('btn-start')!.textContent = t.startBtn;
  document.getElementById('ui-pause-title')!.textContent = t.pauseTitle;
  document.getElementById('btn-resume')!.textContent = t.resumeBtn;
  document.getElementById('btn-pause-menu')!.textContent = t.backMenu;
  document.getElementById('btn-result-menu')!.textContent = t.backMenu;
  document.getElementById('btn-replay')!.textContent = t.replayBtn;
  document.getElementById('btn-postcard')!.textContent = t.postcardBtn;
  btnSoundEl.textContent = audio.muted ? t.soundOff : t.soundOn;

  document.getElementById('hud-lbl-speed')!.textContent = t.hud.speed;
  document.getElementById('hud-lbl-rank')!.textContent = t.hud.rank;
  document.getElementById('hud-lbl-score')!.textContent = t.hud.score;
  document.getElementById('hud-lbl-dist')!.textContent = t.hud.dist;
  document.getElementById('lbl-touch-jump')!.textContent = t.hud.jump;
  document.getElementById('lbl-touch-duck')!.textContent = t.hud.duck;

  (['endless', 'race_ai', 'versus_2p', 'solo_time'] as GameMode[]).forEach((m) => {
    document.querySelector(`[data-mode-name="${m}"]`)!.textContent = t.modes[m].name;
    document.querySelector(`[data-mode-tag="${m}"]`)!.textContent = t.modes[m].tag;
    document.querySelector(`[data-mode-desc="${m}"]`)!.textContent = t.modes[m].desc;
  });

  ALL_COSTUMES.forEach((c) => {
    document.querySelector(`[data-costume-name="${c}"]`)!.textContent = t.costumes[c].name;
  });
  ALL_BOARDS.forEach((b) => {
    document.querySelector(`[data-board-name="${b}"]`)!.textContent = t.boards[b].name;
  });

  document.getElementById('ui-board-perk')!.textContent = t.boards[selectedBoard].perk;
  updateBestHint();
  updateControlsBar();

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.lang === lang);
  });
}

function updateBestHint() {
  const t = I18N[lang];
  const best = getBestRecord(selectedMode);
  const el = document.getElementById('ui-best-hint')!;
  if (best === null) {
    el.textContent = `${t.modes[selectedMode].name} · ${t.boards[selectedBoard].name}`;
  } else if (selectedMode === 'endless') {
    el.textContent = `${t.hud.best}: ${Math.round(best)} ${t.hud.score}`;
  } else {
    el.textContent = `${t.hud.best}: ${best.toFixed(1)}s`;
  }
}

function updateControlsBar() {
  const t = I18N[lang];
  if (selectedMode === 'endless') controlsBarEl.textContent = t.hud.controlsEndless;
  else if (selectedMode === 'versus_2p') controlsBarEl.textContent = t.hud.controls2P;
  else controlsBarEl.textContent = t.hud.controlsRace;
}

// Lobby Selection Wiring
document.querySelectorAll('.lang-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    lang = (btn as HTMLElement).dataset.lang as Lang;
    applyLanguage();
  });
});

document.querySelectorAll('.mode-card').forEach((card) => {
  card.addEventListener('click', () => {
    selectedMode = (card as HTMLElement).dataset.mode as GameMode;
    document.querySelectorAll('.mode-card').forEach((c) => c.classList.toggle('active', c === card));
    updateBestHint();
    updateControlsBar();
  });
});

document.querySelectorAll('[data-costume]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedCostume = (btn as HTMLElement).dataset.costume as CostumeId;
    document.querySelectorAll('[data-costume]').forEach((c) => c.classList.toggle('active', c === btn));
    rebuildPreviewSkier();
  });
});

document.querySelectorAll('[data-board]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedBoard = (btn as HTMLElement).dataset.board as BoardId;
    document.querySelectorAll('[data-board]').forEach((c) => c.classList.toggle('active', c === btn));
    document.getElementById('ui-board-perk')!.textContent = I18N[lang].boards[selectedBoard].perk;
    updateBestHint();
    rebuildPreviewSkier();
  });
});

btnSoundEl.addEventListener('click', () => {
  audio.toggleMute();
  btnSoundEl.textContent = audio.muted ? I18N[lang].soundOff : I18N[lang].soundOn;
});

function enterLobby() {
  phase = 'lobby';
  lobbyOverlayEl.classList.remove('hidden');
  raceHudEl.classList.add('hidden');
  progressWrapEl.classList.add('hidden');
  p1BadgeEl.classList.add('hidden');
  p2BadgeEl.classList.add('hidden');
  splitDividerEl.classList.add('hidden');
  controlsBarEl.classList.add('hidden');
  touchControlsEl.classList.add('hidden');
  btnPauseEl.classList.add('hidden');
  pauseModalEl.classList.add('hidden');
  resultModalEl.classList.add('hidden');
  countdownEl.classList.add('hidden');

  for (const r of racers) racerGroup.remove(r.visual.root);
  racers = [];
  clearEntities();
  pisteGroup.position.z = 0;
  horizonGroup.position.z = 0;
  rebuildPreviewSkier();
  updateBestHint();
}

function startRun() {
  audio.unlock();
  lobbyOverlayEl.classList.add('hidden');
  pauseModalEl.classList.add('hidden');
  resultModalEl.classList.add('hidden');
  raceHudEl.classList.remove('hidden');
  btnPauseEl.classList.remove('hidden');
  controlsBarEl.classList.remove('hidden');
  touchControlsEl.classList.toggle('hidden', selectedMode === 'versus_2p');

  const isRace = selectedMode !== 'endless';
  progressWrapEl.classList.toggle('hidden', !isRace);
  hudChipRank.classList.toggle('hidden', selectedMode !== 'race_ai');
  hudChipHearts.classList.toggle('hidden', selectedMode !== 'endless');
  splitDividerEl.classList.toggle('hidden', selectedMode !== 'versus_2p');
  p1BadgeEl.classList.toggle('hidden', selectedMode !== 'versus_2p');
  p2BadgeEl.classList.toggle('hidden', selectedMode !== 'versus_2p');

  populateInitialCourse();
  buildRacersForMode();
  updateControlsBar();

  raceTime = 0;
  countdownTimer = selectedMode === 'endless' ? 0.6 : 2.6;
  lastCountdownNum = 4;
  phase = 'countdown';
  countdownEl.classList.remove('hidden');
  kickSlowRender(4);
}

function togglePause() {
  if (phase === 'playing') {
    phase = 'paused';
    pauseModalEl.classList.remove('hidden');
  } else if (phase === 'paused') {
    phase = 'playing';
    pauseModalEl.classList.add('hidden');
  }
}

document.getElementById('btn-start')!.addEventListener('click', startRun);
document.getElementById('btn-replay')!.addEventListener('click', startRun);
document.getElementById('btn-pause')!.addEventListener('click', togglePause);
document.getElementById('btn-resume')!.addEventListener('click', togglePause);
document.getElementById('btn-pause-menu')!.addEventListener('click', enterLobby);
document.getElementById('btn-result-menu')!.addEventListener('click', enterLobby);

// Postcard Capture with Score Stamp
function captureSkiPostcard() {
  renderer.render(scene, cam1);
  const src = renderer.domElement;
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const c2d = out.getContext('2d');
  if (!c2d) return;
  c2d.drawImage(src, 0, 0);

  const w = out.width;
  const h = out.height;
  const grad = c2d.createLinearGradient(0, h - 150, 0, h);
  grad.addColorStop(0, 'rgba(12, 24, 34, 0)');
  grad.addColorStop(1, 'rgba(12, 24, 34, 0.82)');
  c2d.fillStyle = grad;
  c2d.fillRect(0, h - 150, w, 150);

  const s = Math.max(1, Math.min(2, w / 960));
  const pad = Math.round(24 * s);
  const t = I18N[lang];
  const p1 = racers[0];
  c2d.fillStyle = '#ffffff';
  c2d.font = `800 ${Math.round(22 * s)}px -apple-system, "PingFang SC", sans-serif`;
  c2d.fillText(`${t.brandTitle} · ${t.modes[selectedMode].name}`, pad, h - Math.round(48 * s));

  c2d.fillStyle = '#f3c873';
  c2d.font = `600 ${Math.round(13 * s)}px -apple-system, "PingFang SC", sans-serif`;
  const statLine = p1
    ? `${t.results.scoreLabel}: ${Math.round(p1.score)}  |  ${t.results.distLabel}: ${Math.round(-p1.z)}m  |  ${t.results.timeLabel}: ${raceTime.toFixed(1)}s`
    : t.brandSub;
  c2d.fillText(statLine, pad, h - Math.round(22 * s));

  const a = document.createElement('a');
  a.download = `hemu_ski_${selectedMode}_${Math.round(p1?.score ?? 0)}.png`;
  a.href = out.toDataURL('image/png');
  a.click();
  showToast(t.results.postcardSaved);
}
document.getElementById('btn-postcard')!.addEventListener('click', captureSkiPostcard);

// Finish & Results Screen
function finishRun() {
  phase = 'finished';
  audio.playFinish();
  btnPauseEl.classList.add('hidden');
  controlsBarEl.classList.add('hidden');
  touchControlsEl.classList.add('hidden');

  const t = I18N[lang];
  const p1 = racers[0];
  const scoreMult = p1.board === 'fur_ski' ? 1.15 : 1.0;
  const finalScore = Math.round(p1.score * scoreMult);

  let title = selectedMode === 'endless' ? t.results.runOverTitle : t.results.finishTitle;
  let honor = t.results.titles[2];
  let isNewBest = false;

  if (selectedMode === 'versus_2p' && racers[1]) {
    const p2 = racers[1];
    if (p1.z < p2.z - 0.5) title = t.results.p1Wins;
    else if (p2.z < p1.z - 0.5) title = t.results.p2Wins;
    else title = t.results.tie;
    honor = t.modes.versus_2p.name;
  } else if (selectedMode === 'race_ai') {
    const sorted = [...racers].sort((a, b) => a.z - b.z);
    const rank = sorted.findIndex((r) => r.id === 0) + 1;
    honor = rank === 1 ? t.results.titles[0] : rank === 2 ? t.results.titles[1] : t.results.titles[2];
    isNewBest = saveBestRecord(selectedMode, raceTime);
    document.getElementById('res-lbl-1')!.textContent = t.results.rankLabel;
    document.getElementById('res-val-1')!.textContent = `#${rank} / ${racers.length}`;
  } else if (selectedMode === 'endless') {
    honor = finalScore >= 1800 ? t.results.titles[0] : finalScore >= 800 ? t.results.titles[1] : t.results.titles[2];
    isNewBest = saveBestRecord('endless', finalScore);
    document.getElementById('res-lbl-1')!.textContent = t.results.scoreLabel;
    document.getElementById('res-val-1')!.textContent = String(finalScore);
  } else {
    honor = raceTime <= 34 ? t.results.titles[0] : raceTime <= 42 ? t.results.titles[1] : t.results.titles[2];
    isNewBest = saveBestRecord('solo_time', raceTime);
    document.getElementById('res-lbl-1')!.textContent = t.results.scoreLabel;
    document.getElementById('res-val-1')!.textContent = String(finalScore);
  }

  if (selectedMode === 'versus_2p') {
    document.getElementById('res-lbl-1')!.textContent = t.results.scoreLabel;
    document.getElementById('res-val-1')!.textContent = `${Math.round(p1.score)} vs ${Math.round(racers[1].score)}`;
  }

  document.getElementById('res-honor-tag')!.textContent = honor;
  document.getElementById('res-title')!.textContent = title;
  document.getElementById('res-new-best')!.textContent = t.results.newBest;
  document.getElementById('res-new-best')!.classList.toggle('hidden', !isNewBest);
  document.getElementById('res-lbl-2')!.textContent = t.results.timeLabel;
  document.getElementById('res-val-2')!.textContent = `${raceTime.toFixed(1)}s`;
  document.getElementById('res-lbl-3')!.textContent = t.results.distLabel;
  document.getElementById('res-val-3')!.textContent = `${Math.round(-p1.z)} m`;

  resultModalEl.classList.remove('hidden');
}

// Update Racer Physics & AI
function updateRacer(r: RacerState, dt: number, elapsed: number) {
  if (r.finished) {
    r.speed *= Math.max(0, 1 - dt * 2.5);
    r.z -= r.speed * dt;
    r.visual.root.position.set(r.x, r.y, r.z);
    r.visual.updatePose(dt, elapsed, 0, false, 0, false, 0);
    return;
  }

  if (r.boostTimer > 0) r.boostTimer -= dt;
  if (r.duckTimer > 0) r.duckTimer -= dt;
  if (r.invulnTimer > 0) r.invulnTimer -= dt;
  if (r.stunTimer > 0) r.stunTimer -= dt;
  if (r.comboTimer > 0) {
    r.comboTimer -= dt;
    if (r.comboTimer <= 0) r.combo = 1;
  }

  let steer = 0;
  let tuckBoost = false;

  if (r.isAI) {
    r.aiDecisionTimer -= dt;
    if (r.aiDecisionTimer <= 0) {
      r.aiDecisionTimer = 0.16;
      // Look ahead for obstacles or boost gates
      let avoidX = 0;
      let gateX: number | null = null;
      for (const e of entities) {
        const dz = r.z - e.z;
        if (dz < 2 || dz > 28) continue;
        if (e.kind === 'gate' || e.kind === 'ramp') {
          if (gateX === null) gateX = e.x;
        } else if ((e.kind === 'tree' || e.kind === 'rock' || e.kind === 'fence') && Math.abs(e.x - r.x) < 2.2) {
          if (e.kind === 'fence' && dz < 8) {
            triggerJump(r);
          } else {
            avoidX += r.x <= e.x ? -3.4 : 3.4;
          }
        }
      }
      if (avoidX !== 0) r.aiTargetX = Math.max(-5.8, Math.min(5.8, r.x + avoidX));
      else if (gateX !== null) r.aiTargetX = gateX;
    }
    const diff = r.aiTargetX - r.x;
    steer = Math.max(-1, Math.min(1, diff * 0.45));
    // Gentle competitive rubber-banding vs Player 1
    const p1 = racers[0];
    const gap = r.z - p1.z; // positive = AI is behind P1
    tuckBoost = gap > 14;
  } else if (selectedMode === 'endless') {
    const targetX = LANES[r.laneIdx];
    const diff = targetX - r.x;
    steer = Math.max(-1, Math.min(1, diff * 0.9));
    r.x += diff * Math.min(1, dt * 13);
  } else if (r.isP2) {
    if (keys.has('ArrowLeft')) steer -= 1;
    if (keys.has('ArrowRight')) steer += 1;
    if (keys.has('ArrowDown')) {
      tuckBoost = true;
      r.duckTimer = Math.max(r.duckTimer, 0.12);
    }
  } else {
    if (keys.has('KeyA') || (selectedMode !== 'versus_2p' && keys.has('ArrowLeft'))) steer -= 1;
    if (keys.has('KeyD') || (selectedMode !== 'versus_2p' && keys.has('ArrowRight'))) steer += 1;
    if (touchSteer !== 0) steer = touchSteer;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || (selectedMode === 'versus_2p' && keys.has('KeyS'))) {
      tuckBoost = true;
      r.duckTimer = Math.max(r.duckTimer, 0.12);
    }
  }

  // Compute target downhill speed
  const endlessRamp = selectedMode === 'endless' ? Math.min(18, (-r.z) * 0.015) : 0;
  let targetSpeed = (r.baseSpeed + endlessRamp) * (r.isAI ? r.aiSkill : 1);
  if (r.boostTimer > 0) targetSpeed += 14.5;
  if (tuckBoost) targetSpeed += 4.2;
  if (r.stunTimer > 0) targetSpeed *= 0.46;

  r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 4.5);
  r.z -= r.speed * dt;

  // Lateral steering for free-carve race/solo/2p modes
  if (selectedMode !== 'endless') {
    const steerPower = r.board === 'snowboard' ? 14.2 : 12.6;
    const maxLat = 6.6;
    r.x += steer * steerPower * dt;
    r.x = Math.max(-maxLat, Math.min(maxLat, r.x));
  }

  // Vertical jump physics
  if (r.y > 0 || r.vy > 0) {
    r.y += r.vy * dt;
    r.vy -= 28.0 * dt;
    r.airTime += dt;
    if (r.y <= 0) {
      r.y = 0;
      r.vy = 0;
      r.airTime = 0;
    }
  }

  // Distance score tick
  r.score += r.speed * dt * 0.45;

  // Collisions against nearby entities
  for (const e of entities) {
    if (e.consumed.has(r.id)) continue;
    const dz = Math.abs(r.z - e.z);
    if (dz > 1.55) continue;
    const dx = Math.abs(r.x - e.x);
    if (dx > e.width * 0.52 + 0.32) continue;

    if (e.kind === 'coin') {
      e.consumed.add(r.id);
      if (!r.isAI) {
        e.mesh.visible = false;
        audio.playCoin(r.combo);
      }
      r.combo = Math.min(8, r.combo + 1);
      r.comboTimer = 4.2;
      r.score += 50 * r.combo;
    } else if (e.kind === 'gate') {
      e.consumed.add(r.id);
      r.boostTimer = 1.65;
      r.combo = Math.min(8, r.combo + 1);
      r.comboTimer = 4.5;
      r.score += 80 * r.combo;
      if (!r.isAI) audio.playBoost();
    } else if (e.kind === 'ramp') {
      e.consumed.add(r.id);
      r.vy = 15.2;
      r.boostTimer = 1.35;
      r.score += 120;
      if (!r.isAI) audio.playJump();
    } else if (e.kind === 'fence') {
      if (r.y > 0.72) continue; // Cleared by jumping!
      e.consumed.add(r.id);
      handleCrash(r);
    } else if (e.kind === 'banner') {
      if (r.duckTimer > 0 && r.y < 0.25) {
        // Successfully ducked under ethnic banner!
        e.consumed.add(r.id);
        r.score += 65;
        continue;
      }
      e.consumed.add(r.id);
      handleCrash(r);
    } else {
      // tree or rock
      if (r.y > 1.8 && e.kind === 'rock') continue;
      e.consumed.add(r.id);
      handleCrash(r);
    }
  }

  // Finish Line Check for Race / 2P / Solo
  if (selectedMode !== 'endless' && r.z <= -RACE_LEN) {
    r.finished = true;
    r.finishTime = raceTime;
    if (!r.isAI) {
      finishRun();
    }
  }

  // Apply Visual Transform + Blink on Invulnerability
  r.visual.root.position.set(r.x, r.y, r.z);
  r.visual.root.visible = r.invulnTimer <= 0 || Math.floor(elapsed * 18) % 2 === 0;
  r.visual.updatePose(
    dt,
    elapsed,
    steer,
    r.y > 0.08,
    r.airTime,
    r.duckTimer > 0,
    Math.min(1, r.speed / 48)
  );
}

function handleCrash(r: RacerState) {
  if (r.invulnTimer > 0) return;
  r.invulnTimer = 1.35;
  r.stunTimer = 0.65;
  r.combo = 1;
  if (!r.isAI) audio.playHit();

  if (selectedMode === 'endless' && !r.isAI) {
    r.hearts -= 1;
    if (r.hearts <= 0) {
      finishRun();
    }
  }
}

function updateHUD() {
  const p1 = racers[0];
  if (!p1) return;
  const kmh = Math.round(p1.speed * 2.15);
  hudValSpeed.textContent = `${kmh} km/h`;
  hudValScore.textContent = String(Math.round(p1.score));
  hudValDist.textContent = `${Math.max(0, Math.round(-p1.z))} m`;

  if (selectedMode === 'endless') {
    hudValHearts.textContent = '❤️'.repeat(Math.max(0, p1.hearts)) + '🖤'.repeat(Math.max(0, 3 - p1.hearts));
  } else {
    const pct = Math.max(0, Math.min(100, (-p1.z / RACE_LEN) * 100));
    progressFillEl.style.width = `${pct.toFixed(1)}%`;
    racers.forEach((r) => {
      const dot = document.getElementById(`p-dot-${r.id}`);
      if (dot) dot.style.left = `${Math.max(0, Math.min(100, (-r.z / RACE_LEN) * 100)).toFixed(1)}%`;
    });

    if (selectedMode === 'race_ai') {
      const sorted = [...racers].sort((a, b) => a.z - b.z);
      const rank = sorted.findIndex((r) => r.id === 0) + 1;
      hudValRank.textContent = `${rank} / ${racers.length}`;
    } else if (selectedMode === 'versus_2p' && racers[1]) {
      const t = I18N[lang];
      p1BadgeEl.textContent = `${t.hud.p1} · ${Math.round(-p1.z)}m`;
      p2BadgeEl.textContent = `${t.hud.p2} · ${Math.round(-racers[1].z)}m`;
    }
  }

  if (p1.combo > 1) {
    hudComboPill.textContent = `x${p1.combo}`;
    hudComboPill.classList.remove('hidden');
  } else {
    hudComboPill.classList.add('hidden');
  }
}

// Resize Handling
window.addEventListener('resize', () => {
  renderer.setPixelRatio(targetDpr());
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam1.aspect = window.innerWidth / window.innerHeight;
  cam1.updateProjectionMatrix();
});

// Software-GL Frame Pacing (keeps headless browser verification snappy!)
const clock = new THREE.Clock();
let frameIndex = 0;
let slowFramesRemaining = 2;
let slowTimerId: number | null = null;
let rafScheduled = false;

function scheduleFrame() {
  if (rafScheduled) return;
  rafScheduled = true;
  requestAnimationFrame(animate);
}

function kickSlowRender(frames = 2) {
  if (!isSlowGPU) return;
  slowFramesRemaining = Math.max(slowFramesRemaining, frames);
  if (slowTimerId !== null) {
    window.clearTimeout(slowTimerId);
    slowTimerId = null;
  }
  scheduleFrame();
}

window.addEventListener('click', () => kickSlowRender(3), { passive: true });
window.addEventListener('keydown', () => kickSlowRender(3), { passive: true });
window.addEventListener('resize', () => kickSlowRender(2), { passive: true });

function animate() {
  rafScheduled = false;
  const t0 = performance.now();
  frameIndex++;
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  // Spin golden snowflakes
  for (const e of entities) {
    if (e.kind === 'coin') e.mesh.rotation.y = elapsed * 3.0;
  }

  // Falling winter snow follows lead Z
  const leadZ = racers.length > 0 ? Math.min(...racers.map((r) => r.z)) : 0;
  const sAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < snowCount; i++) {
    let sy = sAttr.getY(i) - dt * 2.6;
    if (sy < 0) sy = 18;
    sAttr.setY(i, sy);
  }
  sAttr.needsUpdate = true;
  snowPoints.position.set(0, 0, leadZ - 12);

  if (phase === 'lobby') {
    // Showcase turntable camera around the live 3D skier at Jikepulin summit!
    if (previewVisual) {
      previewVisual.root.rotation.y = Math.sin(elapsed * 0.65) * 0.48 + Math.PI * 0.14;
      previewVisual.updatePose(dt, elapsed, Math.sin(elapsed * 0.9) * 0.2, false, 0, false, 0.2);
    }
    cam1.position.set(Math.sin(elapsed * 0.25) * 1.6 + 2.4, 2.35, 5.2);
    cam1.lookAt(0, 1.05, -2.5);
    sun.position.set(24, 42, 20);
    sun.target.position.set(0, 0, -10);
  } else if (phase === 'countdown') {
    countdownTimer -= dt;
    const num = Math.ceil(countdownTimer);
    if (num !== lastCountdownNum && num >= 1) {
      lastCountdownNum = num;
      countdownEl.textContent = String(num);
      audio.playCountdown(false);
    }
    if (countdownTimer <= 0) {
      phase = 'playing';
      countdownEl.textContent = I18N[lang].hud.go;
      audio.playCountdown(true);
      window.setTimeout(() => countdownEl.classList.add('hidden'), 550);
    }
    positionFollowCameras(dt);
  } else if (phase === 'playing') {
    raceTime += dt;
    for (const r of racers) {
      updateRacer(r, dt, elapsed);
    }

    // Recycle piste, side trees, horizon & endless obstacles smoothly ahead
    pisteGroup.position.z = leadZ;
    horizonGroup.position.z = leadZ;
    sun.position.set(24, 42, leadZ + 20);
    sun.target.position.set(0, 0, leadZ - 16);

    for (const st of sideTrees) {
      if (st.position.z > leadZ + 22) {
        st.position.z -= 64 * 4.2;
      }
    }

    if (selectedMode === 'endless') {
      while (nextSpawnZ > leadZ - 210) {
        spawnRowAt(nextSpawnZ, 'endless');
        nextSpawnZ -= Math.max(15.5, 21 - Math.min(5.5, (-leadZ) * 0.004));
      }
      // Remove passed obstacles cleanly
      entities = entities.filter((e) => {
        if (e.z > leadZ + 22) {
          entityGroup.remove(e.mesh);
          return false;
        }
        return true;
      });
    }

    positionFollowCameras(dt);
    updateHUD();
  }

  // Render Single or 2P Split-Screen
  const W = window.innerWidth;
  const H = window.innerHeight;
  if (selectedMode === 'versus_2p' && phase !== 'lobby' && racers[1]) {
    const half = Math.floor(W / 2);
    renderer.setScissorTest(true);

    cam1.aspect = half / H;
    cam1.updateProjectionMatrix();
    renderer.setViewport(0, 0, half, H);
    renderer.setScissor(0, 0, half, H);
    renderer.render(scene, cam1);

    cam2.aspect = (W - half) / H;
    cam2.updateProjectionMatrix();
    renderer.setViewport(half, 0, W - half, H);
    renderer.setScissor(half, 0, W - half, H);
    renderer.render(scene, cam2);

    renderer.setScissorTest(false);
  } else {
    cam1.aspect = W / H;
    cam1.updateProjectionMatrix();
    renderer.setViewport(0, 0, W, H);
    renderer.render(scene, cam1);
  }

  const jsMs = Math.round(performance.now() - t0);
  if (frameIndex <= 4 || frameIndex % 15 === 0 || isSlowGPU) {
    document.body.dataset.skiPerf = JSON.stringify({
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
      jsMs,
      phase,
      mode: selectedMode,
      lang,
      isSlowGPU,
    });
  }

  if (isSlowGPU) {
    if (phase === 'playing' || phase === 'countdown') {
      slowTimerId = window.setTimeout(() => {
        slowTimerId = null;
        scheduleFrame();
      }, 65);
    } else {
      slowFramesRemaining--;
      if (slowFramesRemaining > 0) {
        slowTimerId = window.setTimeout(() => {
          slowTimerId = null;
          scheduleFrame();
        }, 120);
      }
    }
  } else {
    scheduleFrame();
  }
}

function positionFollowCameras(dt: number) {
  const p1 = racers[0];
  if (p1) {
    const boostPull = p1.boostTimer > 0 ? 1.8 : 0;
    const tx = p1.x * 0.72;
    const ty = 4.4 + p1.y * 0.35;
    const tz = p1.z + 9.2 + boostPull;
    cam1.position.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 10 + 0.2));
    cam1.lookAt(p1.x * 0.5, 1.3 + p1.y * 0.25, p1.z - 12);
  }
  const p2 = racers[1];
  if (selectedMode === 'versus_2p' && p2) {
    const boostPull = p2.boostTimer > 0 ? 1.8 : 0;
    cam2.position.lerp(new THREE.Vector3(p2.x * 0.72, 4.4 + p2.y * 0.35, p2.z + 9.2 + boostPull), Math.min(1, dt * 10 + 0.2));
    cam2.lookAt(p2.x * 0.5, 1.3 + p2.y * 0.25, p2.z - 12);
  }
}

// Initialize
applyLanguage();
rebuildPreviewSkier();
scheduleFrame();
