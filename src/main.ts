import * as THREE from 'three';
import { createTextureBundle } from './scene/textures';
import { buildTerrain, riverCenterX } from './scene/terrain';
import { buildHemuBridge, BRIDGE_Z } from './scene/bridge';
import { buildAllCabins } from './scene/cabins';
import { buildPropsAndEnvironment } from './scene/props';
import { buildAtmosphere } from './scene/atmosphere';
import { PlayerController } from './scene/player';
import { VillageMinimap } from './scene/minimap';
import { CameraMode, Interactable, Season, TimeOfDay, WorldContext } from './scene/types';

const host = document.getElementById('canvas-host')!;
const crosshairEl = document.getElementById('crosshair')!;
const interactPromptEl = document.getElementById('interact-prompt')!;
const interactTextEl = document.getElementById('interact-text')!;
const seatedBannerEl = document.getElementById('seated-banner')!;
const seatedTextEl = document.getElementById('seated-text')!;
const toastEl = document.getElementById('toast')!;
const infoCardEl = document.getElementById('info-card')!;
const infoTagEl = document.getElementById('info-tag')!;
const infoTitleEl = document.getElementById('info-title')!;
const infoBodyEl = document.getElementById('info-body')!;
const helpCardEl = document.getElementById('help-card')!;

// Renderer setup
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.15, 360);

let currentSeason: Season = 'winter';
let currentTime: TimeOfDay = 'noon';
let toastTimer: number | null = null;

function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2400);
}

function showInfoCard(tag: string, title: string, body: string) {
  infoTagEl.textContent = tag;
  infoTitleEl.textContent = title;
  infoBodyEl.textContent = body;
  infoCardEl.classList.remove('hidden');
}

// Assemble WorldContext
const ctx: WorldContext = {
  scene,
  colliders: [],
  interactables: [],
  walkableSurfaces: [],
  snowMeshes: [],
  windowGlowMaterials: [],
  chimneyPositions: [],
  updatables: [],
  seasonListeners: [],
  timeListeners: [],
  showToast,
  showInfoCard,
  enterSeat: (seat) => player.enterSeat(seat),
};

// Build entire Hemu Village 3D scene
const textures = createTextureBundle();
buildTerrain(ctx);
buildHemuBridge(ctx, textures);
const cabins = buildAllCabins(ctx, textures);
buildPropsAndEnvironment(ctx, textures);
const atmosphere = buildAtmosphere(ctx);

// Player & 3-mode Camera Controller
const player = new PlayerController(ctx, camera, renderer.domElement, (seat) => {
  if (seat) {
    seatedTextEl.textContent = seat.label;
    seatedBannerEl.classList.remove('hidden');
  } else {
    seatedBannerEl.classList.add('hidden');
  }
});

// Apply initial Winter + Crisp Noon lighting
atmosphere.applyEnv(currentSeason, currentTime);

// HUD Mode Switching
function setCameraMode(mode: CameraMode) {
  player.setMode(mode);
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.mode === mode);
  });
  crosshairEl.classList.toggle('hidden', mode !== 'first');
  if (mode === 'first') {
    showToast('第一人称模式 · 拖拽环视 / WASD 移动 / 靠近按 E 交互');
  } else if (mode === 'third') {
    showToast('第三人称模式 · 拖拽旋转镜头 / 滚轮缩放 / WASD 漫游');
  } else {
    showToast('沙盘鸟瞰模式 · 鼠标左键旋转 / 滚轮缩放欣赏全村');
  }
}

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const mode = (btn as HTMLElement).dataset.mode as CameraMode;
    setCameraMode(mode);
  });
});

// Season & Time-of-Day Controls
function setSeason(season: Season) {
  currentSeason = season;
  atmosphere.applyEnv(currentSeason, currentTime);
  document.querySelectorAll('[data-season]').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.season === season);
  });
  const names: Record<Season, string> = {
    winter: '冬雪禾木 ❄️',
    autumn: '金秋白桦 🍂',
    spring: '春日花海 🌸',
    summer: '盛夏翠谷 🌿',
  };
  showToast(`已切换季节：${names[season]}`);
}

function setTimeOfDay(time: TimeOfDay) {
  currentTime = time;
  atmosphere.applyEnv(currentSeason, currentTime);
  document.querySelectorAll('[data-time]').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.time === time);
  });
}

document.querySelectorAll('[data-season]').forEach((btn) => {
  btn.addEventListener('click', () => setSeason((btn as HTMLElement).dataset.season as Season));
});
document.querySelectorAll('[data-time]').forEach((btn) => {
  btn.addEventListener('click', () => setTimeOfDay((btn as HTMLElement).dataset.time as TimeOfDay));
});

// Quick POI Teleports
const bridgeX = riverCenterX(BRIDGE_Z);
function goToPOI(poi: string) {
  document.querySelectorAll('.poi-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.poi === poi);
  });
  switch (poi) {
    case 'overview':
      setCameraMode('diorama');
      break;
    case 'bridge':
      player.teleport(bridgeX - 4.8, BRIDGE_Z, Math.PI * 0.5, player.mode === 'diorama' ? 'third' : player.mode);
      setCameraMode(player.mode);
      showToast('已传送至 · 禾木老木桥');
      break;
    case 'cabin1':
      player.teleport(-8.2, 6.5, -Math.PI * 0.5, player.mode === 'diorama' ? 'third' : player.mode);
      setCameraMode(player.mode);
      showToast('已传送至 · 图瓦火炉老屋门前');
      break;
    case 'cabin1_in':
      player.teleport(-12.75, 6.5, -Math.PI * 0.5, 'first');
      player.pitch = -0.05;
      setCameraMode('first');
      showToast('已进入 · 图瓦火炉老屋（I1 鹅卵石壁炉与阿勒泰滑雪板）');
      break;
    case 'cabin2_in':
      player.teleport(23.1, 11.5, Math.PI * 0.5, 'first');
      player.pitch = -0.04;
      setCameraMode('first');
      showToast('已进入 · 河畔茶屋（待填充硬装空间）');
      break;
    case 'bonfire':
      player.teleport(-3.8, 19.6, Math.PI - 0.28, player.mode === 'diorama' ? 'third' : player.mode);
      setCameraMode(player.mode);
      showToast('已传送至 · 雪地篝火广场');
      break;
    case 'viewpoint':
      player.teleport(-28.0, -18.0, 0.72, 'first');
      setCameraMode('first');
      showToast('已登上 · 哈登观景台俯瞰全村');
      break;
  }
}

document.querySelectorAll('.poi-btn').forEach((btn) => {
  btn.addEventListener('click', () => goToPOI((btn as HTMLElement).dataset.poi!));
});

// Help, Village Map & Info Card & Stand-Up buttons
const minimapCardEl = document.getElementById('minimap-card')!;
const mapToggleBtn = document.getElementById('btn-map-toggle')!;
const minimap = new VillageMinimap(
  document.getElementById('minimap-canvas') as HTMLCanvasElement,
  (poi, wx, wz) => {
    if (poi === 'custom' && wx !== undefined && wz !== undefined) {
      player.teleport(wx, wz, player.yaw, player.mode === 'diorama' ? 'third' : player.mode);
      setCameraMode(player.mode);
      showToast('已传送至地图选点位置');
    } else {
      goToPOI(poi);
    }
  }
);

function toggleMinimap() {
  const hidden = minimapCardEl.classList.toggle('hidden');
  mapToggleBtn.classList.toggle('active', !hidden);
}
mapToggleBtn.addEventListener('click', toggleMinimap);
document.getElementById('btn-close-map')!.addEventListener('click', () => {
  minimapCardEl.classList.add('hidden');
  mapToggleBtn.classList.remove('active');
});

document.getElementById('btn-help-toggle')!.addEventListener('click', () => {
  helpCardEl.classList.toggle('hidden');
});
document.getElementById('btn-close-help')!.addEventListener('click', () => {
  helpCardEl.classList.add('hidden');
});
document.getElementById('btn-close-info')!.addEventListener('click', () => {
  infoCardEl.classList.add('hidden');
});
document.getElementById('btn-stand-up')!.addEventListener('click', () => {
  player.standUp();
});

// Proximity Interaction Detection (X1 - X6)
let activeInteractable: Interactable | null = null;
function triggerInteraction() {
  if (player.seated) {
    player.standUp();
    return;
  }
  if (activeInteractable) {
    activeInteractable.onInteract();
  }
}
interactPromptEl.addEventListener('click', triggerInteraction);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Digit1') setCameraMode('diorama');
  else if (e.code === 'Digit2') setCameraMode('third');
  else if (e.code === 'Digit3') setCameraMode('first');
  else if (e.code === 'KeyE') triggerInteraction();
  else if (e.code === 'KeyM') toggleMinimap();
  else if (e.code === 'Escape') {
    infoCardEl.classList.add('hidden');
    helpCardEl.classList.add('hidden');
    minimapCardEl.classList.add('hidden');
    mapToggleBtn.classList.remove('active');
  }
});

// Resize handler (works reliably inside standalone preview panes & iframes)
function handleResize() {
  const w = Math.max(host.clientWidth || window.innerWidth, 320);
  const h = Math.max(host.clientHeight || window.innerHeight, 240);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener('resize', handleResize);
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(handleResize).observe(host);
}
handleResize();

// Main 60 FPS Render Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  player.update(dt);

  for (const fn of ctx.updatables) {
    fn(dt, elapsed, currentSeason, currentTime);
  }

  // Update 2D village map when visible
  if (!minimapCardEl.classList.contains('hidden')) {
    minimap.render(player.position.x, player.position.z, player.yaw, currentSeason);
  }

  // Find nearest interactable when in 1st or 3rd person walk mode
  if (player.mode !== 'diorama' && !player.seated) {
    const pPos = player.position.clone().add(new THREE.Vector3(0, 1.1, 0));
    let best: Interactable | null = null;
    let bestDist = Infinity;
    for (const item of ctx.interactables) {
      const d = pPos.distanceTo(item.position);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    activeInteractable = best;
    if (best) {
      interactTextEl.textContent = best.getLabel();
      interactPromptEl.classList.remove('hidden');
    } else {
      interactPromptEl.classList.add('hidden');
    }
  } else {
    activeInteractable = null;
    interactPromptEl.classList.add('hidden');
  }

  renderer.render(scene, camera);
}

animate();

// Expose clean debug/test helpers on window
(window as unknown as Record<string, unknown>).__HEMU_APP__ = {
  setCameraMode,
  setSeason,
  setTimeOfDay,
  goToPOI,
  cabins,
};
