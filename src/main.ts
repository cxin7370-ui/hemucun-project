import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  CAMPUS_BUILDINGS,
  CAMPUS_CATEGORIES,
  CampusBuildingEntry,
  CampusCategory,
} from './data/campus_buildings';
import { buildAtmosphere } from './scene/atmosphere';
import { buildCampusArchitecture } from './scene/campus_architecture';
import { CampusMinimap } from './scene/campus_minimap';
import { CampusPlayerController } from './scene/campus_player';
import { buildCampusProps } from './scene/campus_props';
import { buildCampusTerrain } from './scene/campus_terrain';
import { createCampusTextures } from './scene/campus_textures';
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
const infoActionsEl = document.getElementById('info-actions')!;
const infoEnterBtn = document.getElementById('btn-info-enter')!;
const helpCardEl = document.getElementById('help-card')!;
const archiveCardEl = document.getElementById('archive-card')!;
const archiveToggleBtn = document.getElementById('btn-archive-toggle')!;
const archiveListEl = document.getElementById('archive-list')!;

// Renderer setup (full 2x HiDPI/Retina sharpness + 2048x2048 crisp studio shadows)
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
const targetPixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(targetPixelRatio());
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
host.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.2, 520);

let currentSeason: Season = 'autumn';
let currentTime: TimeOfDay = 'noon';
let toastTimer: number | null = null;
let pendingWalkTarget: { x: number; z: number; yaw: number } | null = null;

function showToast(msg: string) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2400);
}

function showInfoCard(
  tag: string,
  title: string,
  body: string,
  walkTarget?: { x: number; z: number; yaw: number }
) {
  infoTagEl.textContent = tag;
  infoTitleEl.textContent = title;
  infoBodyEl.textContent = body;
  pendingWalkTarget = walkTarget ?? null;
  infoActionsEl.classList.toggle('hidden', !walkTarget);
  infoCardEl.classList.remove('hidden');
}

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

// Build complete 团结路校区 3D Jewel-Box Micro-Diorama
const textures = createCampusTextures();
buildCampusTerrain(ctx);
const campusArch = buildCampusArchitecture(ctx, textures);
buildCampusProps(ctx, textures);
const atmosphere = buildAtmosphere(ctx);

const player = new CampusPlayerController(ctx, camera, renderer.domElement, (seat) => {
  if (seat) {
    seatedTextEl.textContent = seat.label;
    seatedBannerEl.classList.remove('hidden');
  } else {
    seatedBannerEl.classList.add('hidden');
  }
});

// Apply initial Golden Autumn + Crisp Daylight studio lighting & bake 2048 shadow map
atmosphere.applyEnv(currentSeason, currentTime);
renderer.shadowMap.needsUpdate = true;

// Mode switching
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
    showToast('第一人称模式 · 拖拽环视 / WASD 校园漫游 / 靠近按 E 交互');
  } else if (mode === 'third') {
    showToast('第三人称模式 · 拖拽旋转镜头 / 滚轮缩放 / WASD 行走');
  } else {
    showToast('沙盘鸟瞰模式 · 左键旋转 / 滚轮缩放全景欣赏团结路校区');
  }
}

document.querySelectorAll('.mode-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    setCameraMode((btn as HTMLElement).dataset.mode as CameraMode);
  });
});

// Season & Time switching
function setSeason(season: Season) {
  currentSeason = season;
  atmosphere.applyEnv(currentSeason, currentTime);
  renderer.shadowMap.needsUpdate = true;
  document.querySelectorAll('[data-season]').forEach((btn) => {
    btn.classList.toggle('active', (btn as HTMLElement).dataset.season === season);
  });
  const names: Record<Season, string> = {
    autumn: '金秋白杨校园 🍂',
    winter: '冬雪静谧校园 ❄️',
    spring: '春日海棠花季 🌸',
    summer: '盛夏葱郁校园 🌿',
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

// Building Archive Drawer (B)
let activeArchiveCat: CampusCategory | 'ALL' = 'ALL';
let selectedBuildingId: string | null = null;

function focusBuildingEntry(entry: CampusBuildingEntry) {
  selectedBuildingId = entry.id;
  campusArch.setSelectedBuilding(entry.id);
  renderArchiveList();

  player.focusDioramaOn(entry.x, entry.z, entry.viewDist);
  syncModeButtons('diorama');

  const catMeta = CAMPUS_CATEGORIES[entry.category];
  const walkZ = Math.min(52, entry.z + entry.footprintD * 0.5 + 3.2);
  showInfoCard(
    `${catMeta.fullName} · ${entry.id}`,
    entry.name,
    `【建筑体量】${entry.structure}\n【立面与材质】${entry.facade}\n【功能定位】${entry.usage}\n【模型来源】${entry.sourceRef}\n【精雕说明】${entry.verifyNote}`,
    { x: entry.x, z: walkZ, yaw: Math.PI }
  );
}

function renderArchiveList() {
  const filtered =
    activeArchiveCat === 'ALL'
      ? CAMPUS_BUILDINGS
      : CAMPUS_BUILDINGS.filter((b) => b.category === activeArchiveCat);

  archiveListEl.innerHTML = '';
  for (const b of filtered) {
    const cat = CAMPUS_CATEGORIES[b.category];
    const btn = document.createElement('button');
    btn.className = `archive-item${selectedBuildingId === b.id ? ' active' : ''}`;
    btn.innerHTML = `
      <div class="archive-item-top">
        <span class="archive-id"><span class="cat-dot" style="background:${cat.color}"></span>${b.id} · ${cat.shortName}</span>
        <span class="archive-badge verified">${b.verifyStatus === 'glb_exact' ? 'GLB 实测' : '精雕重制'}</span>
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
    const cat = (chip as HTMLElement).dataset.cat as CampusCategory | 'ALL';
    activeArchiveCat = cat;
    document.querySelectorAll('.filter-chip').forEach((c) => {
      c.classList.toggle('active', c === chip);
    });
    campusArch.setHighlightedCategory(cat);
    renderArchiveList();
    if (cat === 'ALL') {
      showToast('已显示全校五类建筑（A–E 共 15 处）');
    } else {
      showToast(`已在沙盘高亮：${CAMPUS_CATEGORIES[cat].fullName}`);
    }
  });
});

renderArchiveList();

// POI Quick Teleport Bar
function teleportToPoi(poi: string, customX?: number, customZ?: number) {
  if (poi === 'overview') {
    selectedBuildingId = null;
    campusArch.setSelectedBuilding(null);
    renderArchiveList();
    infoCardEl.classList.add('hidden');
    setCameraMode('diorama');
    return;
  }
  if (poi === 'custom' && customX !== undefined && customZ !== undefined) {
    player.teleport(customX, customZ, Math.PI, 'third');
    syncModeButtons('third');
    showToast('已传送到指定校园位置');
    return;
  }

  const byPoi = CAMPUS_BUILDINGS.find((b) => b.poi === poi);
  if (byPoi) {
    if (player.mode === 'diorama') {
      focusBuildingEntry(byPoi);
    } else {
      const spawnZ = byPoi.id === 'TJ-E-01' ? 51.5 : byPoi.z + byPoi.footprintD * 0.5 + 3.2;
      player.teleport(byPoi.x, spawnZ, Math.PI, player.mode);
      showToast(`已到达：${byPoi.name}`);
    }
    return;
  }
}

document.querySelectorAll('.poi-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    teleportToPoi((btn as HTMLElement).dataset.poi!);
  });
});

infoEnterBtn.addEventListener('click', () => {
  if (!pendingWalkTarget) return;
  player.teleport(pendingWalkTarget.x, pendingWalkTarget.z, pendingWalkTarget.yaw, 'third');
  syncModeButtons('third');
  infoCardEl.classList.add('hidden');
  showToast('已切换到第三人称近距离漫游 · WASD 自由行走');
});

// Panel toggles
const minimapCardEl = document.getElementById('minimap-card')!;
const mapToggleBtn = document.getElementById('btn-map-toggle')!;
const minimap = new CampusMinimap(
  document.getElementById('minimap-canvas') as HTMLCanvasElement,
  (poi, x, z) => teleportToPoi(poi, x, z)
);

const toggleArchive = () => {
  const hidden = archiveCardEl.classList.toggle('hidden');
  archiveToggleBtn.classList.toggle('active', !hidden);
  if (!hidden) helpCardEl.classList.add('hidden');
};
const toggleMap = () => {
  const hidden = minimapCardEl.classList.toggle('hidden');
  mapToggleBtn.classList.toggle('active', !hidden);
};

archiveToggleBtn.addEventListener('click', toggleArchive);
document.getElementById('btn-close-archive')!.addEventListener('click', () => {
  archiveCardEl.classList.add('hidden');
  archiveToggleBtn.classList.remove('active');
});
mapToggleBtn.addEventListener('click', toggleMap);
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
  selectedBuildingId = null;
  campusArch.setSelectedBuilding(null);
  renderArchiveList();
});
document.getElementById('btn-stand-up')!.addEventListener('click', () => player.standUp());

// Keyboard shortcuts
let activeInteractable: Interactable | null = null;
function triggerActiveInteraction() {
  if (player.seated) {
    player.standUp();
    return;
  }
  if (activeInteractable) {
    activeInteractable.onInteract();
  }
}
interactPromptEl.addEventListener('click', triggerActiveInteraction);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Digit1') setCameraMode('diorama');
  else if (e.code === 'Digit2') setCameraMode('third');
  else if (e.code === 'Digit3') setCameraMode('first');
  else if (e.code === 'KeyB') toggleArchive();
  else if (e.code === 'KeyM') toggleMap();
  else if (e.code === 'KeyE') triggerActiveInteraction();
  else if (e.code === 'Escape') {
    infoCardEl.classList.add('hidden');
    helpCardEl.classList.add('hidden');
  }
});

// Resize handling
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(targetPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
});

let loopPaused = false;

// Debug hooks for automated visual QA
(window as unknown as Record<string, unknown>).__campusDebug = {
  setSeason,
  setTimeOfDay,
  setCameraMode,
  teleportToPoi,
  focusBuilding: (id: string) => {
    const b = CAMPUS_BUILDINGS.find((item) => item.id === id);
    if (b) focusBuildingEntry(b);
  },
  toggleArchive,
  toggleMap,
  toggleMainGate: campusArch.toggleMainGate,
  setPaused: (p: boolean) => {
    loopPaused = p;
  },
  renderOnce: () => {
    player.update(0.016);
    if (!minimapCardEl.classList.contains('hidden')) {
      minimap.render(player.position.x, player.position.z, player.yaw, currentSeason);
    }
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  },
  getStats: () => ({
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
  }),
  exportGLB: async () => {
    const exporter = new GLTFExporter();
    const buf = (await exporter.parseAsync(scene, {
      binary: true,
      onlyVisible: true,
    })) as ArrayBuffer;
    const bytes = new Uint8Array(buf);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  },
};

// Main animation loop
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  if (loopPaused) return;
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  player.update(dt);
  for (const fn of ctx.updatables) {
    fn(dt, elapsed, currentSeason, currentTime);
  }

  // Contextual proximity interaction in walk modes
  if (player.mode !== 'diorama' && !player.seated) {
    let best: Interactable | null = null;
    let bestDist = Infinity;
    for (const item of ctx.interactables) {
      const d = player.position.distanceTo(item.position);
      if (d <= item.radius && d < bestDist) {
        bestDist = d;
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

  if (!minimapCardEl.classList.contains('hidden')) {
    minimap.render(player.position.x, player.position.z, player.yaw, currentSeason);
  }

  renderer.render(scene, camera);
}

animate();
