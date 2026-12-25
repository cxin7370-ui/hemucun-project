import * as THREE from 'three';
import { BoardId, CostumeId, GameMode, I18N, Lang } from './i18n';
import { SkiAudio } from './audio';
import { buildSkierVisual, SkierVisual } from './racer';

const RACE_LEN = 900; // Crisp ~38-45 second exhilarating run at comfortable controllable speed
const LANES = [-3.2, 0, 3.2];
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
let selectedCostume: CostumeId = 'kazakh';
let selectedBoard: BoardId = 'snowboard';
let phase: Phase = 'lobby';
let raceTime = 0;
let countdownTimer = 0;
let lastCountdownNum = 4;
let toastTimer: number | null = null;
let lobbyDragYaw = 0;
let lobbyDragging = false;
let lobbyDragX = 0;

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
renderer.toneMappingExposure = 1.06;
hostEl.appendChild(renderer.domElement);

// Procedural Bright Sunlit Alpine Sky Gradient Texture
function createAlpineSkyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#4688be');
  grad.addColorStop(0.38, '#7ab8df');
  grad.addColorStop(0.68, '#c2e2f4');
  grad.addColorStop(0.88, '#eef6fb');
  grad.addColorStop(1.0, '#fff2df');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Procedural Groomed Corduroy Snow Texture (sparkling subtle tracks instead of flat grey!)
function createGroomedSnowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f5fafe';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical corduroy grooming lines
  for (let x = 0; x < 512; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(182, 212, 232, 0.22)' : 'rgba(255, 255, 255, 0.5)';
    ctx.fillRect(x, 0, 3, 512);
  }
  // Soft subtle lane boundary corduroy tint (3 clean lanes)
  ctx.fillStyle = 'rgba(130, 178, 210, 0.22)';
  ctx.fillRect(198, 0, 4, 512);
  ctx.fillRect(310, 0, 4, 512);

  // Tiny snow crystal sparkles
  for (let i = 0; i < 420; i++) {
    const sx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const sy = (Math.sin(i * 78.233) * 43758.5453) % 1;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(180,218,242,0.38)';
    ctx.fillRect(Math.abs(sx) * 512, Math.abs(sy) * 512, 2.5, 2.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const scene = new THREE.Scene();
scene.background = createAlpineSkyTexture();
scene.fog = new THREE.Fog('#c8e4f5', 65, 215);

const cam1 = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.2, 260);
const cam2 = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.2, 260);

// Warm Golden Winter Resort Lighting
const hemi = new THREE.HemisphereLight('#eef8ff', '#a8cbe0', 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff2d9', 1.75);
sun.position.set(28, 44, 24);
sun.castShadow = !isSlowGPU;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 140;
const sc = 32;
sun.shadow.camera.left = -sc;
sun.shadow.camera.right = sc;
sun.shadow.camera.top = sc;
sun.shadow.camera.bottom = -sc;
scene.add(sun);
scene.add(sun.target);

// Shared Stylized Materials
const snowTex = createGroomedSnowTexture();
const snowGroundMat = new THREE.MeshStandardMaterial({ map: snowTex, roughness: 0.82 });
const bankSnowMat = new THREE.MeshStandardMaterial({ color: '#e9f3fa', roughness: 0.85 });
const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.88 });
const pineMats = [
  new THREE.MeshStandardMaterial({ color: '#1f4e34', roughness: 0.82, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#2c6440', roughness: 0.82, flatShading: true }),
  new THREE.MeshStandardMaterial({ color: '#3f7646', roughness: 0.82, flatShading: true }),
];
const snowCapMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.78, flatShading: true });
const rockMat = new THREE.MeshStandardMaterial({ color: '#6b7e8c', roughness: 0.85, flatShading: true });
const woodMat = new THREE.MeshStandardMaterial({ color: '#a66d40', roughness: 0.8 });
const woodDarkMat = new THREE.MeshStandardMaterial({ color: '#684024', roughness: 0.86 });
const redStripeMat = new THREE.MeshStandardMaterial({ color: '#e3483e', roughness: 0.55 });
const blueFlagMat = new THREE.MeshStandardMaterial({ color: '#2994d1', roughness: 0.5 });
const goldMat = new THREE.MeshStandardMaterial({
  color: '#ffd54f',
  emissive: '#f59e0b',
  emissiveIntensity: 0.42,
  roughness: 0.25,
  metalness: 0.45,
});
const boostMat = new THREE.MeshStandardMaterial({
  color: '#38bdf8',
  emissive: '#0ea5e9',
  emissiveIntensity: 0.5,
  transparent: true,
  opacity: 0.48,
});
const warmWindowMat = new THREE.MeshStandardMaterial({
  color: '#ffe8ad',
  emissive: '#ffaa3b',
  emissiveIntensity: 1.45,
});

// Helper: Lush Hemu 3-Tier Snow-Laden Siberian Spruce + Contact Shadow
function makePine(scale = 1, shade = 0): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 1.35, 7), trunkMat);
  trunk.position.y = 0.65;
  g.add(trunk);
  const pMat = pineMats[shade % 3];
  const tiers = [
    { y: 1.9, r: 1.52, h: 2.2 },
    { y: 3.25, r: 1.15, h: 1.95 },
    { y: 4.42, r: 0.72, h: 1.55 },
  ];
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), pMat);
    cone.position.y = t.y;
    cone.castShadow = !isSlowGPU;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.64, t.h * 0.38, 7), snowCapMat);
    cap.position.y = t.y + t.h * 0.34;
    g.add(cone, cap);
  }
  const sh = new THREE.Mesh(
    new THREE.CircleGeometry(1.45, 12),
    new THREE.MeshBasicMaterial({ color: '#6b94ad', transparent: true, opacity: 0.2, depthWrite: false })
  );
  sh.rotation.x = -Math.PI / 2;
  sh.position.y = 0.02;
  g.add(sh);
  g.scale.setScalar(scale);
  return g;
}

// Helper: Cozy Warm-Lit Hemu Tuva Log Cabin (with thick snow roof, porch & chimney!)
function makeHemuCabin(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.9, 4.2), woodMat);
  body.position.y = 1.45;
  body.castShadow = !isSlowGPU;
  const roofWood = new THREE.Mesh(new THREE.ConeGeometry(4.15, 2.15, 4), woodDarkMat);
  roofWood.rotation.y = Math.PI * 0.25;
  roofWood.position.y = 3.9;
  const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(4.28, 1.9, 4), snowCapMat);
  roofSnow.rotation.y = Math.PI * 0.25;
  roofSnow.position.y = 4.12;
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.55), rockMat);
  chimney.position.set(1.3, 4.2, -0.6);

  for (const wx of [-1.15, 1.15]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.06, 0.14), woodDarkMat);
    frame.position.set(wx, 1.65, 2.1);
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.16), warmWindowMat);
    win.position.set(wx, 1.65, 2.11);
    g.add(frame, win);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.85, 0.14), woodDarkMat);
  door.position.set(0, 0.92, 2.11);
  // Handcrafted log cabin horizontal corner beams for authentic Hemu wood texture
  for (let ly = 0.35; ly <= 2.55; ly += 0.55) {
    const logFront = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.55, 6), woodDarkMat);
    logFront.rotation.z = Math.PI / 2;
    logFront.position.set(0, ly, 2.08);
    g.add(logFront);
  }
  g.add(body, roofWood, roofSnow, chimney, door);
  g.scale.setScalar(scale);
  return g;
}

// Helper: Resort Boundary Flag Pole
function makeFlagPost(isRed: boolean): THREE.Group {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 2.2, 6), woodDarkMat);
  pole.position.y = 1.1;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.44, 0.05), isRed ? redStripeMat : blueFlagMat);
  flag.position.set(0.42, 1.92, 0);
  g.add(pole, flag);
  return g;
}

// 1. Moving Snow Piste + Soft Rounded Snowbanks
const pisteGroup = new THREE.Group();
scene.add(pisteGroup);

const pistePlane = new THREE.Mesh(new THREE.PlaneGeometry(18, 340), snowGroundMat);
pistePlane.rotation.x = -Math.PI / 2;
pistePlane.position.set(0, 0, -135);
pistePlane.receiveShadow = true;
pisteGroup.add(pistePlane);

// Wide outer alpine snow slopes flanking the groomed piste
for (const side of [-1, 1]) {
  const slope = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 11.5, 340, 10, 1, false, 0, Math.PI), bankSnowMat);
  slope.rotation.x = Math.PI / 2;
  slope.rotation.z = side > 0 ? -Math.PI * 0.15 : Math.PI * 0.15;
  slope.position.set(side * 16.2, -1.8, -135);
  pisteGroup.add(slope);
}

// Distant Layered Faceted Altay Snow Mountain Range on the Horizon
const horizonGroup = new THREE.Group();
scene.add(horizonGroup);
{
  const peakDefs = [
    { x: -42, z: -172, r: 48, h: 58 },
    { x: 30, z: -178, r: 52, h: 64 },
    { x: -6, z: -195, r: 42, h: 44 },
    { x: -86, z: -156, r: 44, h: 46 },
    { x: 84, z: -160, r: 46, h: 48 },
  ];
  const pineFlankMat = new THREE.MeshStandardMaterial({ color: '#3b6b58', roughness: 0.85, flatShading: true });
  const peakSnowMat = new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.72, flatShading: true });
  for (const p of peakDefs) {
    const base = new THREE.Mesh(new THREE.ConeGeometry(p.r, p.h, 5), pineFlankMat);
    base.position.set(p.x, p.h * 0.42, p.z);
    base.rotation.y = p.x * 0.05;
    const snow = new THREE.Mesh(new THREE.ConeGeometry(p.r * 0.7, p.h * 0.68, 5), peakSnowMat);
    snow.position.set(p.x, p.h * 0.64, p.z);
    snow.rotation.y = p.x * 0.05;
    horizonGroup.add(base, snow);
  }
}

// Side Forest + Resort Flags + Valley Cabins (cleanly resettable & recycled!)
interface SideProp {
  obj: THREE.Object3D;
  initZ: number;
}
const sideProps: SideProp[] = [];
const sideForestGroup = new THREE.Group();
scene.add(sideForestGroup);

const SIDE_SPAN = 60 * 4.6;
for (let i = 0; i < 60; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  const iz = 16 - i * 4.6;
  const pine = makePine(0.9 + (i % 4) * 0.25, i % 3);
  pine.position.set(side * (10.2 + (i % 3) * 2.5), 0.15, iz);
  sideForestGroup.add(pine);
  sideProps.push({ obj: pine, initZ: iz });

  // Alternating Resort Boundary Flags along piste edge
  if (i % 4 === 0) {
    const fl = makeFlagPost(side < 0);
    fl.position.set(side * 8.4, 0, iz);
    fl.rotation.y = side < 0 ? 0 : Math.PI;
    sideForestGroup.add(fl);
    sideProps.push({ obj: fl, initZ: iz });
  }

  // Occasional Cozy Hemu Wooden Cabin nestled outside the pines
  if (i > 2 && i % 15 === 0) {
    const cab = makeHemuCabin(0.95);
    cab.position.set(side * 16.5, 0.4, iz);
    cab.rotation.y = side < 0 ? 0.65 : -0.65;
    sideForestGroup.add(cab);
    sideProps.push({ obj: cab, initZ: iz });
  }
}

function resetSideProps() {
  for (const sp of sideProps) {
    sp.obj.position.z = sp.initZ;
  }
}

// Start Summit Scenic Lodge Stage (visible behind hero skier in Lobby & at start!)
const startStageGroup = new THREE.Group();
scene.add(startStageGroup);
{
  const lodge = makeHemuCabin(1.1);
  lodge.position.set(-7.6, 0, -7.5);
  lodge.rotation.y = 0.55;
  startStageGroup.add(lodge);

  const lodgeR = makeHemuCabin(0.92);
  lodgeR.position.set(8.6, 0, -9.5);
  lodgeR.rotation.y = -0.5;
  startStageGroup.add(lodgeR);

  // Cute sculpted snow plinth under the lobby skier
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.2, 0.22, 24), snowCapMat);
  plinth.position.set(-1.3, -0.09, 0);
  plinth.name = 'lobbyPlinth';
  startStageGroup.add(plinth);
}

// Finish Hemu Village Cluster (at z = -RACE_LEN)
const finishGroup = new THREE.Group();
scene.add(finishGroup);
{
  for (const sx of [-7.0, 7.0]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 5.8, 8), woodDarkMat);
    post.position.set(sx, 2.9, 0);
    finishGroup.add(post);
  }
  const arch = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.9, 0.5), goldMat);
  arch.position.set(0, 5.6, 0);
  finishGroup.add(arch);

  const finishCabins: Array<[number, number, number]> = [
    [-11, -12, 0.45],
    [11, -11, -0.45],
    [-7.5, -24, 0.2],
    [8.5, -25, -0.25],
    [0, -32, 0],
  ];
  for (const [cx, cz, ry] of finishCabins) {
    const c = makeHemuCabin(1.15);
    c.position.set(cx, 0, cz);
    c.rotation.y = ry;
    finishGroup.add(c);
  }

  const line = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.4), goldMat);
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, 0.03, 0);
  finishGroup.add(line);
}
finishGroup.position.set(0, 0, -RACE_LEN);

// Falling Winter Snowflakes
const snowCount = 200;
const snowPos = new Float32Array(snowCount * 3);
for (let i = 0; i < snowCount; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 32;
  snowPos[i * 3 + 1] = Math.random() * 16;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 52;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snowPoints = new THREE.Points(
  snowGeo,
  new THREE.PointsMaterial({ color: '#ffffff', size: 0.22, transparent: true, opacity: 0.78 })
);
scene.add(snowPoints);

// Snow Spray Powder Particles behind active skier!
const SPRAY_N = 64;
const sprayPos = new Float32Array(SPRAY_N * 3);
const sprayVel = new Float32Array(SPRAY_N * 3);
const sprayLife = new Float32Array(SPRAY_N);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
const sprayMat = new THREE.PointsMaterial({ color: '#ffffff', size: 0.34, transparent: true, opacity: 0.85 });
const sprayPoints = new THREE.Points(sprayGeo, sprayMat);
scene.add(sprayPoints);
let sprayCursor = 0;

function emitSpray(x: number, y: number, z: number, count: number, golden = false) {
  sprayMat.color.set(golden ? '#ffe28a' : '#ffffff');
  for (let k = 0; k < count; k++) {
    const idx = sprayCursor % SPRAY_N;
    sprayCursor++;
    sprayPos[idx * 3] = x + (Math.random() - 0.5) * 0.5;
    sprayPos[idx * 3 + 1] = y + 0.12 + Math.random() * 0.2;
    sprayPos[idx * 3 + 2] = z + 0.7 + Math.random() * 0.4;
    sprayVel[idx * 3] = (Math.random() - 0.5) * 2.2;
    sprayVel[idx * 3 + 1] = 1.6 + Math.random() * 2.2;
    sprayVel[idx * 3 + 2] = 2.0 + Math.random() * 2.5;
    sprayLife[idx] = 0.42 + Math.random() * 0.25;
  }
}

function updateSpray(dt: number) {
  const attr = sprayGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < SPRAY_N; i++) {
    if (sprayLife[i] > 0) {
      sprayLife[i] -= dt;
      sprayPos[i * 3] += sprayVel[i * 3] * dt;
      sprayPos[i * 3 + 1] += sprayVel[i * 3 + 1] * dt;
      sprayPos[i * 3 + 2] += sprayVel[i * 3 + 2] * dt;
      sprayVel[i * 3 + 1] -= 7.2 * dt;
    } else {
      sprayPos[i * 3 + 1] = -99;
    }
  }
  attr.needsUpdate = true;
}

// Dynamic Entities & Racers
const entityGroup = new THREE.Group();
scene.add(entityGroup);
let entities: WorldEntity[] = [];
let nextSpawnZ = -34;

const racerGroup = new THREE.Group();
scene.add(racerGroup);
let racers: RacerState[] = [];
let previewVisual: SkierVisual | null = null;

function rebuildPreviewSkier() {
  if (previewVisual) {
    racerGroup.remove(previewVisual.root);
    previewVisual = null;
  }
  const plinth = startStageGroup.getObjectByName('lobbyPlinth');
  if (plinth) plinth.visible = phase === 'lobby';
  if (phase !== 'lobby') return;

  previewVisual = buildSkierVisual(selectedCostume, selectedBoard);
  // Position on the open left showcase stage FACING STRAIGHT TOWARD THE CAMERA!
  const isMobile = window.innerWidth <= 820;
  previewVisual.root.position.set(isMobile ? 0 : -1.3, 0.03, 0);
  if (plinth) plinth.position.set(isMobile ? 0 : -1.3, -0.09, 0);
  previewVisual.root.rotation.y = Math.PI + lobbyDragYaw;
  racerGroup.add(previewVisual.root);
  kickSlowRender(2);
}

// Obstacle / Collectible Factory
function spawnEntity(kind: EntityKind, x: number, z: number) {
  const g = new THREE.Group();
  let width = 1.5;

  if (kind === 'tree') {
    g.add(makePine(0.84 + Math.random() * 0.22, Math.floor(Math.random() * 3)));
    width = 1.5;
  } else if (kind === 'rock') {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.92, 0), rockMat);
    r.position.y = 0.52;
    r.scale.set(1.25, 0.72, 1.0);
    const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 0), snowCapMat);
    cap.position.y = 0.88;
    cap.scale.set(1.1, 0.4, 0.9);
    g.add(r, cap);
    width = 1.6;
  } else if (kind === 'fence') {
    // Low bright red-white wooden barrier -> JUMP OVER!
    for (const sx of [-1.15, 1.15]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.95, 6), woodDarkMat);
      p.position.set(sx, 0.48, 0);
      g.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.24, 0.14), redStripeMat);
    bar.position.y = 0.74;
    const bar2 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.18, 0.14), snowCapMat);
    bar2.position.y = 0.4;
    g.add(bar, bar2);
    width = 2.5;
  } else if (kind === 'banner') {
    // High Altay ethnic colorful arch -> DUCK UNDER!
    for (const sx of [-1.42, 1.42]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.65, 7), woodDarkMat);
      p.position.set(sx, 1.32, 0);
      g.add(p);
    }
    const cross = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.75, 0.2), redStripeMat);
    cross.position.y = 1.84;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.15, 0.24), goldMat);
    trim.position.y = 1.48;
    g.add(cross, trim);
    width = 2.75;
  } else if (kind === 'ramp') {
    // Striped wooden jump ramp -> BIG AIR + BOOST!
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 3.8), woodMat);
    ramp.position.set(0, 0.42, 0);
    ramp.rotation.x = 0.22;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 3.7), goldMat);
    stripe.position.set(0, 0.44, 0);
    stripe.rotation.x = 0.22;
    g.add(ramp, stripe);
    width = 2.45;
  } else if (kind === 'gate') {
    // Glowing blue/gold speed boost slalom gate
    for (const sx of [-1.65, 1.65]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.8, 7), goldMat);
      pole.position.set(sx, 1.4, 0);
      g.add(pole);
    }
    const field = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), boostMat);
    field.position.y = 1.32;
    g.add(field);
    width = 3.2;
  } else if (kind === 'coin') {
    // Spinning Golden Altay Snowflake
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), goldMat);
    star.position.y = 1.02;
    g.add(star);
    width = 1.45;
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
    // Fair, readable 3-lane obstacle runner: ALWAYS at least 1 clear lane + generous spacing!
    const lanes = [0, 1, 2];
    const openLane = Math.floor(Math.random() * 3);
    const roll = Math.random();

    for (const l of lanes) {
      const lx = LANES[l];
      if (l === openLane) {
        if (roll < 0.5) {
          spawnEntity('coin', lx, z);
          spawnEntity('coin', lx, z - 4.0);
        } else if (roll < 0.72) {
          spawnEntity('ramp', lx, z);
          spawnEntity('coin', lx, z - 6.5);
        } else {
          spawnEntity('gate', lx, z);
        }
      } else {
        const obsRoll = Math.random();
        if (obsRoll < 0.25) continue; // Keep extra breathing room!
        if (obsRoll < 0.48) spawnEntity('tree', lx, z);
        else if (obsRoll < 0.66) spawnEntity('rock', lx, z);
        else if (obsRoll < 0.84) spawnEntity('fence', lx, z);
        else spawnEntity('banner', lx, z);
      }
    }
  } else {
    // Smooth wide Alpine Slalom Race piste (-6.0 .. +6.0)
    const gateX = Math.sin(z * 0.022) * 3.5;
    if (Math.abs(Math.round(z)) % 56 < 28) {
      spawnEntity('gate', gateX, z);
      spawnEntity('coin', gateX, z - 4.2);
    } else {
      spawnEntity('ramp', gateX * 0.75, z);
      spawnEntity('coin', gateX * 0.75, z - 6.8);
    }

    for (let k = 0; k < 2; k++) {
      const ox = (Math.random() - 0.5) * 11.4;
      if (Math.abs(ox - gateX) < 3.0) continue;
      const r = Math.random();
      if (r < 0.45) spawnEntity('tree', ox, z - k * 5.5);
      else if (r < 0.75) spawnEntity('rock', ox, z - k * 5.5);
      else spawnEntity('fence', ox, z - k * 5.5);
    }
  }
}

function populateInitialCourse() {
  clearEntities();
  nextSpawnZ = -34;
  if (selectedMode === 'endless') {
    finishGroup.visible = false;
    while (nextSpawnZ > -220) {
      spawnRowAt(nextSpawnZ, 'endless');
      nextSpawnZ -= 27;
    }
  } else {
    finishGroup.visible = true;
    finishGroup.position.set(0, 0, -RACE_LEN);
    for (let z = -40; z > -RACE_LEN + 48; z -= 28) {
      spawnRowAt(z, selectedMode);
    }
  }
}

// Create Racers on Clean Starting Grid (no camera-blocking overlap!)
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
    startZ: number,
    dotColor: string,
    aiSkill = 1,
    showBadge = false
  ): RacerState => {
    const visual = buildSkierVisual(costume, board, showBadge ? dotColor : undefined);
    visual.root.position.set(startX, 0, startZ);
    racerGroup.add(visual.root);

    // Comfortable, rhythmic, genuinely fun speeds!
    const endlessBase = board === 'ski' ? 16.4 : 15.5;
    const raceBase = board === 'ski' ? 22.8 : board === 'fur_ski' ? 21.8 : 21.4;
    const baseSpeed = selectedMode === 'endless' ? endlessBase : raceBase;

    return {
      id,
      isAI,
      isP2,
      costume,
      board,
      visual,
      x: startX,
      y: 0,
      z: startZ,
      vy: 0,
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
    racers.push(makeRacer(0, false, false, selectedCostume, selectedBoard, 0, 0, '#f3c873'));
  } else if (selectedMode === 'versus_2p') {
    const p2Costume = ALL_COSTUMES.find((c) => c !== selectedCostume) ?? 'aurora';
    racers.push(makeRacer(0, false, false, selectedCostume, selectedBoard, -2.5, 0, '#f3c873', 1, true));
    racers.push(makeRacer(1, false, true, p2Costume, 'ski', 2.5, 0, '#38bdf8', 1, true));
  } else {
    // Clean 4-racer side-by-side grid; AI skiers start slightly to sides so P1 is always crystal clear!
    racers.push(makeRacer(0, false, false, selectedCostume, selectedBoard, 0, 0, '#f3c873', 1, true));
    const aiCostumes = ALL_COSTUMES.filter((c) => c !== selectedCostume);
    const aiSlots: Array<[number, number]> = [
      [-3.8, -1.6],
      [3.8, -1.6],
      [-2.0, -3.2],
    ];
    const aiColors = ['#fb7185', '#38bdf8', '#4ade80'];
    const aiSkills = [0.94, 0.99, 1.03];
    aiCostumes.slice(0, 3).forEach((c, idx) => {
      racers.push(
        makeRacer(
          idx + 1,
          true,
          false,
          c,
          ALL_BOARDS[idx % 3],
          aiSlots[idx][0],
          aiSlots[idx][1],
          aiColors[idx],
          aiSkills[idx],
          true
        )
      );
    });
  }

  // Progress bar dots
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

// Input State & Lobby 3D Drag Rotation
const keys = new Set<string>();
let touchSteer = 0;

function triggerJump(racer: RacerState) {
  if (racer.y <= 0.05 && racer.stunTimer <= 0) {
    racer.vy = 11.2;
    racer.duckTimer = 0;
    if (!racer.isAI) audio.playJump();
  }
}

function triggerDuck(racer: RacerState) {
  if (racer.y > 0.1) racer.vy = Math.min(racer.vy, -14);
  racer.duckTimer = 0.78;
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

// Lobby Drag-to-Rotate + Mobile Swipe Gestures
let swipeStartX = 0;
let swipeStartY = 0;
let swipeActive = false;

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (phase === 'lobby') {
    lobbyDragging = true;
    lobbyDragX = e.clientX;
  }
});
window.addEventListener('pointermove', (e) => {
  if (phase === 'lobby' && lobbyDragging) {
    lobbyDragYaw += (e.clientX - lobbyDragX) * 0.012;
    lobbyDragX = e.clientX;
    kickSlowRender(2);
  }
});
window.addEventListener('pointerup', () => {
  lobbyDragging = false;
});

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
    if (!p1 || Math.hypot(dx, dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      if (selectedMode === 'endless') shiftLane(p1, dx < 0 ? -1 : 1);
    } else if (dy < -24) {
      triggerJump(p1);
    } else if (dy > 24) {
      triggerDuck(p1);
    }
  },
  { passive: true }
);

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
  toastTimer = window.setTimeout(() => toastEl.classList.add('hidden'), 1800);
}

function getBestRecord(mode: GameMode): number | null {
  try {
    const raw = localStorage.getItem(`hemu_ski_v2_best_${mode}`);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function saveBestRecord(mode: GameMode, value: number): boolean {
  const prev = getBestRecord(mode);
  const isBetter = prev === null || (mode === 'endless' ? value > prev : value < prev);
  if (isBetter) {
    try {
      localStorage.setItem(`hemu_ski_v2_best_${mode}`, String(value));
    } catch {
      // ignore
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
  });

  document.getElementById('ui-mode-desc')!.textContent = t.modes[selectedMode].desc;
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
    el.textContent = `${t.costumes[selectedCostume].sub}`;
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
    document.getElementById('ui-mode-desc')!.textContent = I18N[lang].modes[selectedMode].desc;
    updateBestHint();
    updateControlsBar();
  });
});

document.querySelectorAll('[data-costume]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedCostume = (btn as HTMLElement).dataset.costume as CostumeId;
    document.querySelectorAll('[data-costume]').forEach((c) => c.classList.toggle('active', c === btn));
    updateBestHint();
    rebuildPreviewSkier();
  });
});

document.querySelectorAll('[data-board]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedBoard = (btn as HTMLElement).dataset.board as BoardId;
    document.querySelectorAll('[data-board]').forEach((c) => c.classList.toggle('active', c === btn));
    document.getElementById('ui-board-perk')!.textContent = I18N[lang].boards[selectedBoard].perk;
    rebuildPreviewSkier();
  });
});

btnSoundEl.addEventListener('click', () => {
  audio.toggleMute();
  btnSoundEl.textContent = audio.muted ? I18N[lang].soundOff : I18N[lang].soundOn;
});

function enterLobby() {
  phase = 'lobby';
  keys.clear();
  touchSteer = 0;
  lobbyDragYaw = 0;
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
  resetSideProps();
  rebuildPreviewSkier();
  updateBestHint();
}

function startRun() {
  audio.unlock();
  keys.clear();
  touchSteer = 0;
  pisteGroup.position.z = 0;
  horizonGroup.position.z = 0;
  resetSideProps();

  const plinth = startStageGroup.getObjectByName('lobbyPlinth');
  if (plinth) plinth.visible = false;

  lobbyOverlayEl.classList.add('hidden');
  pauseModalEl.classList.add('hidden');
  resultModalEl.classList.add('hidden');
  raceHudEl.classList.toggle('hidden', selectedMode === 'versus_2p');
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

  // Snap cameras cleanly behind starting grid immediately (no jarring sweep!)
  const p1 = racers[0];
  cam1.position.set(p1.x * 0.6, 4.1, p1.z + 8.0);
  cam1.lookAt(p1.x * 0.4, 1.2, p1.z - 16);
  if (racers[1]) {
    const p2 = racers[1];
    cam2.position.set(p2.x * 0.6, 4.1, p2.z + 8.0);
    cam2.lookAt(p2.x * 0.4, 1.2, p2.z - 16);
  }

  raceTime = 0;
  countdownTimer = selectedMode === 'endless' ? 0.5 : 2.3;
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
  const grad = c2d.createLinearGradient(0, h - 140, 0, h);
  grad.addColorStop(0, 'rgba(18, 36, 52, 0)');
  grad.addColorStop(1, 'rgba(18, 36, 52, 0.82)');
  c2d.fillStyle = grad;
  c2d.fillRect(0, h - 140, w, 140);

  const s = Math.max(1, Math.min(2, w / 960));
  const pad = Math.round(24 * s);
  const t = I18N[lang];
  const p1 = racers[0];
  c2d.fillStyle = '#ffffff';
  c2d.font = `800 ${Math.round(22 * s)}px -apple-system, "PingFang SC", sans-serif`;
  c2d.fillText(`${t.brandTitle} · ${t.modes[selectedMode].name}`, pad, h - Math.round(46 * s));

  c2d.fillStyle = '#ffd56b';
  c2d.font = `600 ${Math.round(13 * s)}px -apple-system, "PingFang SC", sans-serif`;
  const statLine = p1
    ? `${t.results.scoreLabel}: ${Math.round(p1.score)}  |  ${t.results.distLabel}: ${Math.round(-p1.z)}m  |  ${t.results.timeLabel}: ${raceTime.toFixed(1)}s`
    : t.brandSub;
  c2d.fillText(statLine, pad, h - Math.round(20 * s));

  const a = document.createElement('a');
  a.download = `hemu_ski_${selectedMode}_${Math.round(p1?.score ?? 0)}.png`;
  a.href = out.toDataURL('image/png');
  a.click();
  showToast(t.results.postcardSaved);
}
document.getElementById('btn-postcard')!.addEventListener('click', captureSkiPostcard);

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
    document.getElementById('res-lbl-1')!.textContent = t.results.scoreLabel;
    document.getElementById('res-val-1')!.textContent = `${Math.round(p1.score)} vs ${Math.round(p2.score)}`;
  } else if (selectedMode === 'race_ai') {
    const sorted = [...racers].sort((a, b) => a.z - b.z);
    const rank = sorted.findIndex((r) => r.id === 0) + 1;
    honor = rank === 1 ? t.results.titles[0] : rank === 2 ? t.results.titles[1] : t.results.titles[2];
    isNewBest = saveBestRecord(selectedMode, raceTime);
    document.getElementById('res-lbl-1')!.textContent = t.results.rankLabel;
    document.getElementById('res-val-1')!.textContent = `#${rank} / ${racers.length}`;
  } else if (selectedMode === 'endless') {
    honor = finalScore >= 1400 ? t.results.titles[0] : finalScore >= 600 ? t.results.titles[1] : t.results.titles[2];
    isNewBest = saveBestRecord('endless', finalScore);
    document.getElementById('res-lbl-1')!.textContent = t.results.scoreLabel;
    document.getElementById('res-val-1')!.textContent = String(finalScore);
  } else {
    honor = raceTime <= 38 ? t.results.titles[0] : raceTime <= 46 ? t.results.titles[1] : t.results.titles[2];
    isNewBest = saveBestRecord('solo_time', raceTime);
    document.getElementById('res-lbl-1')!.textContent = t.results.scoreLabel;
    document.getElementById('res-val-1')!.textContent = String(finalScore);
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
      r.aiDecisionTimer = 0.18;
      let avoidX = 0;
      let gateX: number | null = null;
      for (const e of entities) {
        const dz = r.z - e.z;
        if (dz < 2 || dz > 26) continue;
        if (e.kind === 'gate' || e.kind === 'ramp') {
          if (gateX === null) gateX = e.x;
        } else if ((e.kind === 'tree' || e.kind === 'rock' || e.kind === 'fence') && Math.abs(e.x - r.x) < 2.2) {
          if (e.kind === 'fence' && dz < 7.5) triggerJump(r);
          else avoidX += r.x <= e.x ? -3.0 : 3.0;
        }
      }
      // Keep AI from blocking P1's camera lens right behind P1!
      const p1 = racers[0];
      if (r.z > p1.z + 0.5 && r.z < p1.z + 9.0 && Math.abs(r.x - p1.x) < 2.6) {
        avoidX += r.x <= p1.x ? -3.2 : 3.2;
      }

      if (avoidX !== 0) r.aiTargetX = Math.max(-5.8, Math.min(5.8, r.x + avoidX));
      else if (gateX !== null) r.aiTargetX = gateX;
    }
    const diff = r.aiTargetX - r.x;
    steer = Math.max(-1, Math.min(1, diff * 0.45));
    const gap = r.z - racers[0].z;
    tuckBoost = gap > 10;
  } else if (selectedMode === 'endless') {
    const targetX = LANES[r.laneIdx];
    const diff = targetX - r.x;
    steer = Math.max(-1, Math.min(1, diff * 0.85));
    r.x += diff * Math.min(1, dt * 11);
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

  // Smooth, controllable speed curve!
  const endlessRamp = selectedMode === 'endless' ? Math.min(9.5, (-r.z) * 0.008) : 0;
  let targetSpeed = (r.baseSpeed + endlessRamp) * (r.isAI ? r.aiSkill : 1);
  if (r.boostTimer > 0) targetSpeed += 7.5;
  if (tuckBoost) targetSpeed += 3.0;
  if (r.stunTimer > 0) targetSpeed *= 0.52;

  r.speed += (targetSpeed - r.speed) * Math.min(1, dt * 4.2);
  r.z -= r.speed * dt;

  if (selectedMode !== 'endless') {
    const steerPower = r.board === 'snowboard' ? 11.4 : 10.2;
    r.x += steer * steerPower * dt;
    r.x = Math.max(-6.4, Math.min(6.4, r.x));
  }

  // Jump Arc Physics
  if (r.y > 0 || r.vy > 0) {
    r.y += r.vy * dt;
    r.vy -= 26.0 * dt;
    r.airTime += dt;
    if (r.y <= 0) {
      r.y = 0;
      r.vy = 0;
      r.airTime = 0;
      if (!r.isAI) emitSpray(r.x, 0, r.z, 8, r.board === 'fur_ski');
    }
  } else if (!r.isAI && r.speed > 8 && Math.random() < (Math.abs(steer) > 0.25 ? 0.85 : 0.35)) {
    emitSpray(r.x, 0, r.z, Math.abs(steer) > 0.25 ? 2 : 1, r.board === 'fur_ski');
  }

  r.score += r.speed * dt * 0.45;

  // Forgiving, Accurate Collisions
  for (const e of entities) {
    if (e.consumed.has(r.id)) continue;
    const dz = Math.abs(r.z - e.z);
    if (dz > 1.35) continue;
    const dx = Math.abs(r.x - e.x);
    if (dx > e.width * 0.48 + 0.28) continue;

    if (e.kind === 'coin') {
      e.consumed.add(r.id);
      if (!r.isAI) {
        e.mesh.visible = false;
        audio.playCoin(r.combo);
      }
      r.combo = Math.min(8, r.combo + 1);
      r.comboTimer = 4.5;
      r.score += 50 * r.combo;
    } else if (e.kind === 'gate') {
      e.consumed.add(r.id);
      r.boostTimer = 1.4;
      r.combo = Math.min(8, r.combo + 1);
      r.comboTimer = 4.8;
      r.score += 80 * r.combo;
      if (!r.isAI) audio.playBoost();
    } else if (e.kind === 'ramp') {
      e.consumed.add(r.id);
      r.vy = 13.8;
      r.boostTimer = 1.2;
      r.score += 120;
      if (!r.isAI) audio.playJump();
    } else if (e.kind === 'fence') {
      if (r.y > 0.62) {
        e.consumed.add(r.id);
        r.score += 60;
        continue;
      }
      e.consumed.add(r.id);
      handleCrash(r);
    } else if (e.kind === 'banner') {
      if (r.duckTimer > 0 && r.y < 0.25) {
        e.consumed.add(r.id);
        r.score += 65;
        continue;
      }
      e.consumed.add(r.id);
      handleCrash(r);
    } else {
      if (r.y > 1.65 && e.kind === 'rock') continue;
      e.consumed.add(r.id);
      handleCrash(r);
    }
  }

  if (selectedMode !== 'endless' && r.z <= -RACE_LEN) {
    r.finished = true;
    r.finishTime = raceTime;
    if (!r.isAI) finishRun();
  }

  r.visual.root.position.set(r.x, r.y, r.z);
  r.visual.root.visible = r.invulnTimer <= 0 || Math.floor(elapsed * 16) % 2 === 0;
  r.visual.updatePose(
    dt,
    elapsed,
    steer,
    r.y > 0.08,
    r.airTime,
    r.duckTimer > 0,
    Math.min(1, r.speed / 34)
  );
}

function handleCrash(r: RacerState) {
  if (r.invulnTimer > 0) return;
  r.invulnTimer = 1.5;
  r.stunTimer = 0.55;
  r.combo = 1;
  if (!r.isAI) audio.playHit();
  if (selectedMode === 'endless' && !r.isAI) {
    r.hearts -= 1;
    if (r.hearts <= 0) finishRun();
  }
}

function updateHUD() {
  const p1 = racers[0];
  if (!p1) return;
  const kmh = Math.round(p1.speed * 2.1);
  hudValSpeed.textContent = `${kmh} km/h`;
  hudValScore.textContent = String(Math.round(p1.score));
  hudValDist.textContent = `${Math.max(0, Math.round(-p1.z))} m`;

  if (selectedMode === 'endless') {
    hudValHearts.textContent = '❤️'.repeat(Math.max(0, p1.hearts)) + '🤍'.repeat(Math.max(0, 3 - p1.hearts));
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

window.addEventListener('resize', () => {
  renderer.setPixelRatio(targetDpr());
  renderer.setSize(window.innerWidth, window.innerHeight);
  cam1.aspect = window.innerWidth / window.innerHeight;
  cam1.updateProjectionMatrix();
  if (phase === 'lobby') rebuildPreviewSkier();
});

// Software-GL Frame Pacing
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

function positionFollowCameras(dt: number) {
  const alpha = 1 - Math.exp(-9 * dt);
  const p1 = racers[0];
  if (p1) {
    const boostPull = p1.boostTimer > 0 ? 1.3 : 0;
    cam1.position.lerp(new THREE.Vector3(p1.x * 0.65, 4.1 + p1.y * 0.3, p1.z + 8.0 + boostPull), alpha);
    cam1.lookAt(p1.x * 0.45, 1.2 + p1.y * 0.22, p1.z - 16);
  }
  const p2 = racers[1];
  if (selectedMode === 'versus_2p' && p2) {
    const boostPull = p2.boostTimer > 0 ? 1.3 : 0;
    cam2.position.lerp(new THREE.Vector3(p2.x * 0.65, 4.1 + p2.y * 0.3, p2.z + 8.0 + boostPull), alpha);
    cam2.lookAt(p2.x * 0.45, 1.2 + p2.y * 0.22, p2.z - 16);
  }
}

function animate() {
  rafScheduled = false;
  const t0 = performance.now();
  frameIndex++;
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  for (const e of entities) {
    if (e.kind === 'coin') e.mesh.rotation.y = elapsed * 2.8;
  }
  updateSpray(dt);

  const leadZ = racers.length > 0 ? Math.min(...racers.map((r) => r.z)) : 0;
  const sAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < snowCount; i++) {
    let sy = sAttr.getY(i) - dt * 2.1;
    if (sy < 0) sy = 16;
    sAttr.setY(i, sy);
  }
  sAttr.needsUpdate = true;
  snowPoints.position.set(0, 0, leadZ - 10);

  if (phase === 'lobby') {
    const isMobile = window.innerWidth <= 820;
    if (previewVisual) {
      previewVisual.root.rotation.y = Math.PI + lobbyDragYaw + Math.sin(elapsed * 0.55) * 0.16;
      previewVisual.updatePose(dt, elapsed, 0, false, 0, false, 0, true);
    }
    // Bright hero portrait framing — full cute character on the left, resort panel on the right!
    if (isMobile) {
      cam1.position.set(0.15, 1.75, 4.4);
      cam1.lookAt(0, 0.85, 0);
    } else {
      cam1.position.set(0.35, 1.82, 4.95);
      cam1.lookAt(-0.1, 1.05, -0.5);
    }
    sun.position.set(28, 44, 24);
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
      window.setTimeout(() => countdownEl.classList.add('hidden'), 500);
    }
    positionFollowCameras(dt);
  } else if (phase === 'playing') {
    raceTime += dt;
    for (const r of racers) updateRacer(r, dt, elapsed);

    // Smooth scrolling snow texture & scenic side recycling
    snowTex.offset.y = -leadZ * 0.045;
    pisteGroup.position.z = leadZ;
    horizonGroup.position.z = leadZ;
    sun.position.set(28, 44, leadZ + 24);
    sun.target.position.set(0, 0, leadZ - 16);

    for (const sp of sideProps) {
      if (sp.obj.position.z > leadZ + 22) {
        sp.obj.position.z -= SIDE_SPAN;
      }
    }

    if (selectedMode === 'endless') {
      while (nextSpawnZ > leadZ - 210) {
        spawnRowAt(nextSpawnZ, 'endless');
        nextSpawnZ -= Math.max(21.5, 27 - Math.min(5.5, (-leadZ) * 0.003));
      }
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
      costume: selectedCostume,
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

applyLanguage();
rebuildPreviewSkier();
scheduleFrame();
