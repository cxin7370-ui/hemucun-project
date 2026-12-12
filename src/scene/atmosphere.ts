import * as THREE from 'three';
import { Season, TimeOfDay, WorldContext } from './types';

interface LightingPreset {
  bg: string;
  fogColor: string;
  fogDensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  windowGlow: number;
  starsVisible: boolean;
}

function getLightingPreset(season: Season, timeOfDay: TimeOfDay): LightingPreset {
  // Base background echoes user's crisp muted slate-teal studio backdrop in winter noon!
  if (timeOfDay === 'night') {
    return {
      bg: '#101d2b',
      fogColor: '#132333',
      fogDensity: 0.0042,
      sunColor: '#7fb2e8',
      sunIntensity: 0.75,
      sunPos: [-38, 52, 28],
      hemiSky: '#264466',
      hemiGround: '#1a2530',
      hemiIntensity: 0.55,
      windowGlow: 2.3,
      starsVisible: true,
    };
  }
  if (timeOfDay === 'dawn') {
    return {
      bg: season === 'winter' ? '#8eaab8' : '#c9b8a3',
      fogColor: season === 'winter' ? '#b8cdd9' : '#e6d3bd',
      fogDensity: 0.0085, // Iconic Hemu morning mist!
      sunColor: '#ffb873',
      sunIntensity: 2.1,
      sunPos: [55, 19, -22],
      hemiSky: '#c6dced',
      hemiGround: '#6c6862',
      hemiIntensity: 0.85,
      windowGlow: 1.25,
      starsVisible: false,
    };
  }
  if (timeOfDay === 'sunset') {
    return {
      bg: '#4b5b73',
      fogColor: '#9c786e',
      fogDensity: 0.0052,
      sunColor: '#ff8a47',
      sunIntensity: 2.35,
      sunPos: [-56, 17, 26],
      hemiSky: '#e8a88a',
      hemiGround: '#3d4c5c',
      hemiIntensity: 0.75,
      windowGlow: 1.85,
      starsVisible: false,
    };
  }
  // Noon (default): crisp, bright, high-contrast stylized daylight matching user's reference!
  const bgBySeason: Record<Season, string> = {
    winter: '#467483',
    autumn: '#5c7e82',
    spring: '#5c8ea6',
    summer: '#4e88a8',
  };
  return {
    bg: bgBySeason[season],
    fogColor: bgBySeason[season],
    fogDensity: 0.00045,
    sunColor: season === 'autumn' ? '#ffe0b3' : '#fff7eb',
    sunIntensity: 2.7,
    sunPos: [42, 54, 34],
    hemiSky: season === 'winter' ? '#d4eaf7' : '#e0f1fa',
    hemiGround: season === 'winter' ? '#5e7a8c' : '#58694c',
    hemiIntensity: 1.05,
    windowGlow: season === 'winter' ? 1.48 : 0.42,
    starsVisible: false,
  };
}

export function buildAtmosphere(ctx: WorldContext): {
  applyEnv: (season: Season, timeOfDay: TimeOfDay) => void;
} {
  // Directional Sunlight with crisp soft shadows
  const sun = new THREE.DirectionalLight('#fff7eb', 2.65);
  sun.position.set(42, 54, 34);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -66;
  sun.shadow.camera.right = 66;
  sun.shadow.camera.top = 66;
  sun.shadow.camera.bottom = -66;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 175;
  sun.shadow.bias = -0.00045;
  ctx.scene.add(sun);

  // Subtle cool alpine backlight rim to sculpt the faceted snow peaks cleanly against the teal backdrop!
  const rimLight = new THREE.DirectionalLight('#a8daf5', 0.52);
  rimLight.position.set(-40, 32, -55);
  ctx.scene.add(rimLight);

  const hemi = new THREE.HemisphereLight('#d6ecfa', '#557284', 1.02);
  ctx.scene.add(hemi);

  const fog = new THREE.FogExp2('#467483', 0.0019);
  ctx.scene.fog = fog;
  ctx.scene.background = new THREE.Color('#467483');

  // 1. Weather Particle System (Snowflakes in Winter, Gold Leaves in Autumn, Petals in Spring)
  const pCount = 480;
  const pPos = new Float32Array(pCount * 3);
  const pSpeed = new Float32Array(pCount);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * 124;
    pPos[i * 3 + 1] = Math.random() * 44;
    pPos[i * 3 + 2] = (Math.random() - 0.5) * 124;
    pSpeed[i] = 1.6 + Math.random() * 2.2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: '#ffffff',
    size: 0.34,
    transparent: true,
    opacity: 0.85,
  });
  const weatherPoints = new THREE.Points(pGeo, pMat);
  ctx.scene.add(weatherPoints);

  // 2. Chimney Smoke Plumes (InstancedMesh — 1 draw call for all village chimneys!)
  const smokeMat = new THREE.MeshStandardMaterial({
    color: '#f2f5f8',
    transparent: true,
    opacity: 0.55,
    roughness: 1,
    depthWrite: false,
  });
  const puffGeo = new THREE.IcosahedronGeometry(0.32, 1);
  interface SmokePuff {
    origin: THREE.Vector3;
    phase: number;
  }
  const smokePuffs: SmokePuff[] = [];
  for (const origin of ctx.chimneyPositions) {
    for (let k = 0; k < 4; k++) {
      smokePuffs.push({ origin, phase: k / 4 });
    }
  }
  const smokeInst =
    smokePuffs.length > 0 ? new THREE.InstancedMesh(puffGeo, smokeMat, smokePuffs.length) : null;
  if (smokeInst) {
    smokeInst.frustumCulled = false;
    ctx.scene.add(smokeInst);
  }
  const smokeDummy = new THREE.Object3D();

  // 3. Night Starfield Dome
  const starCount = 450;
  const sPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.45;
    const R = 175;
    sPos[i * 3] = R * Math.sin(phi) * Math.cos(theta);
    sPos[i * 3 + 1] = R * Math.cos(phi) + 10;
    sPos[i * 3 + 2] = R * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: '#eef5ff', size: 0.9, transparent: true, opacity: 0.85, fog: false })
  );
  stars.visible = false;
  ctx.scene.add(stars);

  // Animation loop for particles & chimney smoke
  ctx.updatables.push((dt, elapsed, season) => {
    // Weather particles
    if (weatherPoints.visible) {
      const arr = pGeo.getAttribute('position') as THREE.BufferAttribute;
      const windX = season === 'autumn' ? 1.8 : 0.7;
      for (let i = 0; i < pCount; i++) {
        let x = arr.getX(i) + (Math.sin(elapsed + i) * 0.4 + windX) * dt;
        let y = arr.getY(i) - pSpeed[i] * dt;
        let z = arr.getZ(i) + Math.cos(elapsed * 0.8 + i) * 0.35 * dt;
        if (y < 0) {
          y = 42;
          x = (Math.random() - 0.5) * 115;
          z = (Math.random() - 0.5) * 115;
        }
        arr.setXYZ(i, x, y, z);
      }
      arr.needsUpdate = true;
    }

    // Chimney smoke puffs (thicker in winter/autumn, hidden in summer)
    if (smokeInst) {
      const showSmoke = season !== 'summer';
      smokeInst.visible = showSmoke;
      if (showSmoke) {
        for (let i = 0; i < smokePuffs.length; i++) {
          const sp = smokePuffs[i];
          sp.phase = (sp.phase + dt * 0.22) % 1;
          const p = sp.phase;
          smokeDummy.position.set(
            sp.origin.x + Math.sin(elapsed * 0.8 + p * 5) * 0.45 + p * 1.4,
            sp.origin.y + p * 5.2,
            sp.origin.z + Math.cos(elapsed * 0.7 + p * 4) * 0.35
          );
          const sc = 0.55 + Math.sin(p * Math.PI) * 1.65;
          smokeDummy.scale.setScalar(sc);
          smokeDummy.updateMatrix();
          smokeInst.setMatrixAt(i, smokeDummy.matrix);
        }
        smokeInst.instanceMatrix.needsUpdate = true;
      }
    }
  });

  const applyEnv = (season: Season, timeOfDay: TimeOfDay) => {
    const preset = getLightingPreset(season, timeOfDay);
    ctx.scene.background = new THREE.Color(preset.bg);
    fog.color.set(preset.fogColor);
    fog.density = preset.fogDensity;

    sun.color.set(preset.sunColor);
    sun.intensity = preset.sunIntensity;
    sun.position.set(...preset.sunPos);

    hemi.color.set(preset.hemiSky);
    hemi.groundColor.set(preset.hemiGround);
    hemi.intensity = preset.hemiIntensity;

    stars.visible = preset.starsVisible;

    // Toggle all winter snow meshes cleanly
    const isWinter = season === 'winter';
    for (const sm of ctx.snowMeshes) {
      sm.visible = isWinter;
    }

    // Update cabin emissive window glow
    for (const mat of ctx.windowGlowMaterials) {
      mat.emissiveIntensity = preset.windowGlow;
    }

    // Update weather particle look per season
    if (season === 'winter') {
      weatherPoints.visible = true;
      pMat.color.set('#ffffff');
      pMat.size = 0.34;
      pMat.opacity = 0.85;
    } else if (season === 'autumn') {
      weatherPoints.visible = true;
      pMat.color.set('#f2b632');
      pMat.size = 0.38;
      pMat.opacity = 0.8;
    } else if (season === 'spring') {
      weatherPoints.visible = true;
      pMat.color.set('#ffe0ec');
      pMat.size = 0.26;
      pMat.opacity = 0.65;
    } else {
      weatherPoints.visible = false;
    }

    // Notify registered terrain/vegetation/lamp listeners
    for (const fn of ctx.seasonListeners) fn(season);
    for (const fn of ctx.timeListeners) fn(timeOfDay, season);
  };

  return { applyEnv };
}
