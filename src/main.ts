import * as THREE from 'three';
import { createTextureBundle } from './scene/textures';
import { buildTerrain } from './scene/terrain';
import { buildHemuBridge, MAIN_BRIDGE_ANGLE, MAIN_BRIDGE_CENTER } from './scene/bridge';
import { buildAllCabins } from './scene/cabins';
import { buildPropsAndEnvironment } from './scene/props';
import { buildAtmosphere } from './scene/atmosphere';
import { PlayerController } from './scene/player';
import { VillageMinimap } from './scene/minimap';
import { CameraMode, Interactable, Season, TimeOfDay, WorldContext } from './scene/types';
import {
  BUILDING_CATEGORIES,
  BuildingArchiveEntry,
  BuildingCategory,
  HEMU_BUILDINGS,
} from './data/hemu_buildings';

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
const infoActionsEl = document.getElementById('info-actions')!;
const infoEnterBtn = document.getElementById('btn-info-enter')!;
const helpCardEl = document.getElementById('help-card')!;
const archiveCardEl = document.getElementById('archive-card')!;
const archiveToggleBtn = document.getElementById('btn-archive-toggle')!;
const archiveListEl = document.getElementById('archive-list')!;

// Renderer setup (2048x2048 crisp studio shadows updated on demand for high FPS)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.15, 420);

let currentSeason: Season = 'winter';
let currentTime: TimeOfDay = 'noon';
let toastTimer: number | null = null;
let pendingEnterPoi: string | null = null;

function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2400);
}

function showInfoCard(tag: string, title: string, body: string, enterPoi?: string) {
  infoTagEl.textContent = tag;
  infoTitleEl.textContent = title;
  infoBodyEl.textContent = body;
  pendingEnterPoi = enterPoi ?? null;
  infoActionsEl.classList.toggle('hidden', !enterPoi);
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
  showInfoCard: (tag, title, body) => showInfoCard(tag, title, body),
  enterSeat: (seat) => player.enterSeat(seat),
};

// Build entire real-geography Hemu Village 3D scene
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

// Apply initial Winter + Crisp Noon lighting & bake initial 2048 shadow map
atmosphere.applyEnv(currentSeason, currentTime);
renderer.shadowMap.needsUpdate = true;

// HUD Mode Switching
function syncModeButtons(mode: CameraMode) {
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.mode === mode);
  });
  crosshairEl.classList.toggle('hidden', mode !== 'first');
}

function setCameraMode(mode: CameraMode) {
  player.setMode(mode);
  syncModeButtons(mode);
  renderer.shadowMap.needsUpdate = true;
  if (mode === 'first') {
    showToast('第一人称模式 · 拖拽环视 / WASD 移动 / 靠近按 E 交互');
  } else if (mode === 'third') {
    showToast('第三人称模式 · 拖拽旋转镜头 / 滚轮缩放 / WASD 漫游');
  } else {
    showToast('沙盘鸟瞰模式 · 鼠标左键旋转 / 滚轮缩放欣赏真实禾木河谷');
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
  renderer.shadowMap.needsUpdate = true;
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
  renderer.shadowMap.needsUpdate = true;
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

// Helper: computes exact interior spawn point for a rotated Hero Cabin facing its rear hearth/view wall
function computeInteriorSpawn(pos: THREE.Vector3, rotY: number, offsetFromCenter = 1.45) {
  const sx = pos.x + Math.sin(rotY) * offsetFromCenter;
  const sz = pos.z + Math.cos(rotY) * offsetFromCenter;
  const yaw = Math.atan2(-Math.sin(rotY), -Math.cos(rotY));
  return { sx, sz, yaw };
}

function computeFrontPorchSpawn(pos: THREE.Vector3, rotY: number, dist = 6.2) {
  const sx = pos.x + Math.sin(rotY) * dist;
  const sz = pos.z + Math.cos(rotY) * dist;
  const yaw = Math.atan2(-Math.sin(rotY), -Math.cos(rotY));
  return { sx, sz, yaw };
}

// Focus & display a Building Archive entry
let activeArchiveCat: BuildingCategory | 'ALL' = 'ALL';
let selectedBuildingId: string | null = null;

function focusBuildingEntry(entry: BuildingArchiveEntry) {
  selectedBuildingId = entry.id;
  cabins.setSelectedBuilding(entry.id);
  renderArchiveList();

  player.focusDioramaOn(entry.x, entry.z, entry.viewDist ?? 16);
  syncModeButtons('diorama');

  const catMeta = BUILDING_CATEGORIES[entry.category];
  showInfoCard(
    `${catMeta.fullName} · ${entry.id}`,
    entry.name,
    `【结构特征】${entry.structure}\n【屋顶形制】${entry.roof}\n【功能用途】${entry.usage}\n【参考来源】${entry.sourceRef}\n【核查状态】${entry.verifyNote}`,
    entry.enterable ? entry.poi : undefined
  );
}

function renderArchiveList() {
  const filtered =
    activeArchiveCat === 'ALL'
      ? HEMU_BUILDINGS
      : HEMU_BUILDINGS.filter((b) => b.category === activeArchiveCat);

  archiveListEl.innerHTML = '';
  for (const b of filtered) {
    const cat = BUILDING_CATEGORIES[b.category];
    const btn = document.createElement('button');
    btn.className = `archive-item${selectedBuildingId === b.id ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="archive-item-top">
        <span class="archive-id"><span class="cat-dot" style="background:${cat.color}"></span>${b.id} · ${cat.shortName}</span>
        <span class="archive-badge ${b.verifyStatus === 'geo_verified' ? 'verified' : ''}">${
          b.verifyStatus === 'geo_verified' ? '地理实测' : '示意'
        }</span>
      </div>
      <div class="archive-name">${b.name}</div>
      <div class="archive-sub">${b.usage}</div>
    `;
    btn.addEventListener('click', () => focusBuildingEntry(b));
    archiveListEl.appendChild(btn);
  }
}

document.querySelectorAll('.filter-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const cat = (chip as HTMLElement).dataset.cat as BuildingCategory | 'ALL';
    activeArchiveCat = cat;
    document.querySelectorAll('.filter-chip').forEach((c) => {
      c.classList.toggle('active', c === chip);
    });
    cabins.setHighlightedCategory(cat);
    renderArchiveList();
    if (cat === 'ALL') {
      showToast('已显示全村五类建筑（A–E）');
    } else {
      showToast(`已在场景中高亮：${BUILDING_CATEGORIES[cat].fullName}`);
    }
  });
});

function toggleArchive() {
  const hidden = archiveCardEl.classList.toggle('hidden');
  archiveToggleBtn.classList.toggle('active', !hidden);
  if (!hidden) renderArchiveList();
}
archiveToggleBtn.addEventListener('click', toggleArchive);
document.getElementById('btn-close-archive')!.addEventListener('click', () => {
  archiveCardEl.classList.add('hidden');
  archiveToggleBtn.classList.remove('active');
  selectedBuildingId = null;
  activeArchiveCat = 'ALL';
  document.querySelectorAll('.filter-chip').forEach((c) => {
    c.classList.toggle('active', (c as HTMLElement).dataset.cat === 'ALL');
  });
  cabins.setHighlightedCategory('ALL');
  cabins.setSelectedBuilding(null);
});

infoEnterBtn.addEventListener('click', () => {
  if (pendingEnterPoi) {
    infoCardEl.classList.add('hidden');
    goToPOI(pendingEnterPoi);
  }
});

// Quick POI Teleports aligned to real OSM + Copernicus DEM coordinates
function goToPOI(poi: string) {
  if (poi.startsWith('building:')) {
    const id = poi.slice('building:'.length);
    const found = HEMU_BUILDINGS.find((b) => b.id === id);
    if (found) focusBuildingEntry(found);
    return;
  }

  document.querySelectorAll('.poi-btn').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.poi === poi);
  });

  switch (poi) {
    case 'overview':
      selectedBuildingId = null;
      activeArchiveCat = 'ALL';
      document.querySelectorAll('.filter-chip').forEach((c) => {
        c.classList.toggle('active', (c as HTMLElement).dataset.cat === 'ALL');
      });
      cabins.setHighlightedCategory('ALL');
      cabins.setSelectedBuilding(null);
      setCameraMode('diorama');
      break;
    case 'bridge': {
      // Stand at SE approach of real Hemu Bridge looking NW across the wooden arch
      const bx = MAIN_BRIDGE_CENTER[0] - Math.cos(MAIN_BRIDGE_ANGLE) * 6.4;
      const bz = MAIN_BRIDGE_CENTER[1] - Math.sin(MAIN_BRIDGE_ANGLE) * 6.4;
      const yaw = Math.atan2(Math.cos(MAIN_BRIDGE_ANGLE), Math.sin(MAIN_BRIDGE_ANGLE));
      player.teleport(bx, bz, yaw, player.mode === 'diorama' ? 'third' : player.mode);
      syncModeButtons(player.mode);
      showToast('已传送至 · 禾木老木桥（OSM 实测桥位）');
      break;
    }
    case 'cabin1': {
      const f = computeFrontPorchSpawn(cabins.hero1Pos, cabins.hero1RotY, 6.2);
      player.teleport(f.sx, f.sz, f.yaw, player.mode === 'diorama' ? 'third' : player.mode);
      syncModeButtons(player.mode);
      showToast('已传送至 · 图瓦火炉老屋门前（HM-A-01）');
      break;
    }
    case 'cabin1_in': {
      const s = computeInteriorSpawn(cabins.hero1Pos, cabins.hero1RotY, 1.45);
      player.teleport(s.sx, s.sz, s.yaw, 'first');
      player.pitch = -0.05;
      syncModeButtons('first');
      showToast('已进入 · 图瓦火炉老屋（A 类传统木刻楞 · 室内示意）');
      break;
    }
    case 'cabin2_in': {
      const s = computeInteriorSpawn(cabins.hero2Pos, cabins.hero2RotY, 1.35);
      player.teleport(s.sx, s.sz, s.yaw, 'first');
      player.pitch = -0.04;
      syncModeButtons('first');
      showToast('已进入 · 河畔茶屋（C 类经营性建筑 · 待填充硬装留白）');
      break;
    }
    case 'bonfire':
      player.teleport(-1.8, 32.0, 0.72, player.mode === 'diorama' ? 'third' : player.mode);
      syncModeButtons(player.mode);
      showToast('已传送至 · 老村雪地篝火院落（HM-D-05 示意）');
      break;
    case 'viewpoint': {
      const vp = HEMU_BUILDINGS.find((b) => b.id === 'HM-E-02') ?? { x: -17.5, z: -34.0 };
      // Face SE directly across Hemu River onto Old Village & Hemu Bridge!
      const yaw = Math.atan2(10 - vp.x, 22 - vp.z);
      player.teleport(vp.x + 0.4, vp.z + 0.8, yaw, 'first');
      player.pitch = -0.2;
      syncModeButtons('first');
      showToast('已登上 · 哈登观景台（俯瞰禾木全村与河谷）');
      break;
    }
  }
  renderer.shadowMap.needsUpdate = true;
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
      syncModeButtons(player.mode);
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

// Proximity Interaction Detection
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
  else if (e.code === 'KeyB') toggleArchive();
  else if (e.code === 'Escape') {
    infoCardEl.classList.add('hidden');
    helpCardEl.classList.add('hidden');
    minimapCardEl.classList.add('hidden');
    archiveCardEl.classList.add('hidden');
    mapToggleBtn.classList.remove('active');
    archiveToggleBtn.classList.remove('active');
  }
});

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Main Animation Loop (full 60-120 FPS on hardware GPU; GPU-friendly pacing on software WebGL)
const glCtx = renderer.getContext();
const glDbg = glCtx.getExtension('WEBGL_debug_renderer_info');
const glRendererName = String(
  (glDbg ? glCtx.getParameter(glDbg.UNMASKED_RENDERER_WEBGL) : null) ||
    glCtx.getParameter(glCtx.RENDERER) ||
    ''
);
let isSlowGPU = /swiftshader|llvmpipe|software|subzero/i.test(glRendererName);
if (isSlowGPU) {
  renderer.setPixelRatio(1);
}

const clock = new THREE.Clock();
let mapFrameTick = 0;
let shadowFrameTick = 0;
let prevRafAt = performance.now();
let smoothedRafMs = 16;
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

// Re-render promptly on any user input when running on software WebGL
window.addEventListener('pointerdown', () => kickSlowRender(3), { passive: true });
window.addEventListener('pointermove', (e) => {
  if (e.buttons !== 0) kickSlowRender(2);
}, { passive: true });
window.addEventListener('wheel', () => kickSlowRender(2), { passive: true });
window.addEventListener('click', () => kickSlowRender(2), { passive: true });
window.addEventListener('keydown', () => kickSlowRender(2), { passive: true });
window.addEventListener('resize', () => kickSlowRender(2), { passive: true });

function animate() {
  rafScheduled = false;
  const t0 = performance.now();
  if (frameIndex > 0 && !isSlowGPU) {
    const rawDelta = Math.min(2000, t0 - prevRafAt);
    smoothedRafMs = smoothedRafMs * 0.65 + rawDelta * 0.35;
    if (frameIndex >= 2 && smoothedRafMs > 65) {
      isSlowGPU = true;
      renderer.setPixelRatio(1);
    }
  }
  prevRafAt = t0;
  frameIndex++;

  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  player.update(dt);

  for (const fn of ctx.updatables) {
    fn(dt, elapsed, currentSeason, currentTime);
  }

  if (player.mode !== 'diorama' && !player.seated) {
    let best: Interactable | null = null;
    let bestDist = Infinity;
    const pPos = player.position;
    for (const item of ctx.interactables) {
      const dx = pPos.x - item.position.x;
      const dz = pPos.z - item.position.z;
      const dy = pPos.y + 1.0 - item.position.y;
      const dist = Math.hypot(dx, dz, dy * 0.6);
      if (dist <= item.radius && dist < bestDist) {
        bestDist = dist;
        best = item;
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

  if (player.mode !== 'diorama' && shadowFrameTick++ % 4 === 0) {
    renderer.shadowMap.needsUpdate = true;
  }

  if (!minimapCardEl.classList.contains('hidden') && mapFrameTick++ % 3 === 0) {
    minimap.render(player.position.x, player.position.z, player.yaw, currentSeason);
  }

  renderer.render(scene, camera);
  const jsMs = Math.round(performance.now() - t0);

  if (frameIndex <= 4 || frameIndex % 15 === 0 || isSlowGPU) {
    document.body.dataset.hemuPerf = JSON.stringify({
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
      progs: renderer.info.programs?.length ?? 0,
      jsMs,
      rafMs: Math.round(smoothedRafMs),
      isSlowGPU,
      gl: glRendererName.slice(0, 64),
    });
  }

  if (isSlowGPU) {
    slowFramesRemaining--;
    if (slowFramesRemaining > 0) {
      slowTimerId = window.setTimeout(() => {
        slowTimerId = null;
        scheduleFrame();
      }, 120);
    }
  } else {
    scheduleFrame();
  }
}

scheduleFrame();
