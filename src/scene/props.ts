import * as THREE from 'three';
import { TextureBundle } from './textures';
import { batchStaticObjects } from './batcher';
import {
  distanceToNearestRoad,
  getGroundHeight,
  getRiverQuery,
  HEMU_GEO,
  isInsideIsland,
  isInsideRiver,
} from './terrain';
import { Season, TimeOfDay, WorldContext } from './types';
import { HEMU_BUILDINGS } from '../data/hemu_buildings';

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Builds a rustic 3-rail wooden fence segment between two XZ points */
function addFenceSegment(
  parent: THREE.Object3D,
  ctx: WorldContext,
  logMat: THREE.Material,
  snowMat: THREE.Material,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  addCollider = true
) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  const segs = Math.max(1, Math.round(dist / 2.4));
  const angle = Math.atan2(dx, dz);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const px = x1 + dx * t;
    const pz = z1 + dz * t;
    const py = getGroundHeight(px, pz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.15, 6), logMat);
    post.position.set(px, py + 0.52, pz);
    post.castShadow = true;
    parent.add(post);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), snowMat);
    cap.scale.set(1.1, 0.5, 1.1);
    cap.position.set(px, py + 1.12, pz);
    parent.add(cap);
    ctx.snowMeshes.push(cap);

    if (i < segs) {
      const nt = (i + 1) / segs;
      const nx = x1 + dx * nt;
      const nz = z1 + dz * nt;
      const ny = getGroundHeight(nx, nz);
      const segLen = Math.hypot(nx - px, nz - pz);
      const mx = (px + nx) * 0.5;
      const mz = (pz + nz) * 0.5;
      const my = (py + ny) * 0.5;
      const slope = Math.atan2(ny - py, segLen);

      for (const rh of [0.35, 0.68, 0.96]) {
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, segLen + 0.08, 6), logMat);
        rail.position.set(mx, my + rh, mz);
        rail.rotation.order = 'YXZ';
        rail.rotation.y = angle;
        rail.rotation.x = Math.PI * 0.5 - slope;
        rail.castShadow = true;
        parent.add(rail);
      }

      if (addCollider) {
        ctx.colliders.push({
          type: 'cylinder',
          id: `fence_${Math.round(mx * 10)}_${Math.round(mz * 10)}`,
          x: mx,
          z: mz,
          radius: segLen * 0.45,
          minY: my - 0.5,
          maxY: my + 1.4,
          enabled: true,
        });
      }
    }
  }
}

/** Builds a charming stylized 3D Altay horse with animated grazing/nodding head & tail */
function buildStylizedHorse(
  ctx: WorldContext,
  opts: {
    id: string;
    x: number;
    z: number;
    rotY: number;
    coatColor: string;
    maneColor: string;
    grazing?: boolean;
  }
): THREE.Group {
  const { id, x, z, rotY, coatColor, maneColor, grazing = false } = opts;
  const y = getGroundHeight(x, z);
  const horse = new THREE.Group();
  horse.userData.noBatch = true;
  horse.position.set(x, y, z);
  horse.rotation.y = rotY;

  const coatMat = new THREE.MeshStandardMaterial({ color: coatColor, roughness: 0.85 });
  const maneMat = new THREE.MeshStandardMaterial({ color: maneColor, roughness: 0.92 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: '#2b2521', roughness: 0.7 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1815', roughness: 0.2 });

  // Torso barrel
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.82, 6, 10), coatMat);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 1.18, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  horse.add(body);

  // 4 sturdy legs + hooves
  const legPositions: Array<[number, number]> = [
    [-0.19, 0.44],
    [0.19, 0.44],
    [-0.19, -0.44],
    [0.19, -0.44],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 1.05, 7), coatMat);
    leg.position.set(lx, 0.56, lz);
    leg.castShadow = true;
    horse.add(leg);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.14, 7), hoofMat);
    hoof.position.set(lx, 0.07, lz);
    horse.add(hoof);
  }

  // Animated Neck + Head Pivot
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.32, 0.5);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.68, 8), coatMat);
  neck.position.set(0, 0.28, 0.18);
  neck.rotation.x = 0.56;
  neck.castShadow = true;
  neckPivot.add(neck);

  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.16), maneMat);
  mane.position.set(0, 0.34, 0.05);
  mane.rotation.x = 0.56;
  neckPivot.add(mane);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.52), coatMat);
  head.position.set(0, 0.54, 0.44);
  head.rotation.x = 0.38;
  head.castShadow = true;
  neckPivot.add(head);

  const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.18), maneMat);
  muzzle.position.set(0, 0.44, 0.68);
  muzzle.rotation.x = 0.38;
  neckPivot.add(muzzle);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 5), coatMat);
    ear.position.set(s * 0.09, 0.72, 0.32);
    ear.rotation.z = -s * 0.18;
    neckPivot.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), eyeMat);
    eye.position.set(s * 0.125, 0.59, 0.45);
    neckPivot.add(eye);
  }
  horse.add(neckPivot);

  // Flowing Tail Pivot
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.24, -0.62);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.72, 7), maneMat);
  tail.position.set(0, -0.32, -0.08);
  tail.rotation.x = 0.24;
  tail.castShadow = true;
  tailPivot.add(tail);
  horse.add(tailPivot);

  let happyTimer = 0;
  const baseNeckPitch = grazing ? 0.95 : 0.05;
  ctx.updatables.push((dt, elapsed) => {
    if (happyTimer > 0) happyTimer = Math.max(0, happyTimer - dt);
    const nod = happyTimer > 0 ? Math.sin(happyTimer * 14) * 0.26 : Math.sin(elapsed * 1.4 + x) * 0.07;
    neckPivot.rotation.x = (happyTimer > 0 ? -0.15 : baseNeckPitch) + nod;
    tailPivot.rotation.z = Math.sin(elapsed * 2.1 + z) * 0.14;
  });

  ctx.colliders.push({
    type: 'cylinder',
    id: `${id}_col`,
    x,
    z,
    radius: 0.75,
    minY: y,
    maxY: y + 2,
    enabled: true,
  });

  ctx.interactables.push({
    id: `${id}_pet`,
    position: new THREE.Vector3(x, y + 1.25, z),
    radius: 2.8,
    getLabel: () => '轻抚阿勒泰雪地马',
    onInteract: () => {
      happyTimer = 2.2;
      ctx.showToast('阿勒泰骏马欢快地点头打了个响鼻 🐴');
    },
  });

  return horse;
}

/** Builds the fenced horse paddock + open timber livestock shelter with water trough & haystacks (HM-D-01) */
function buildHorsePaddock(ctx: WorldContext, tex: TextureBundle) {
  const group = new THREE.Group();
  group.name = 'HM-D-01';
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.82 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  // Fenced paddock right beside NW bridgehead 马队售票处 (x ∈ [-30.2, -22.2], z ∈ [1.6, 7.6])
  const x0 = -30.2,
    x1 = -22.2,
    z0 = 1.6,
    z1 = 7.6;
  addFenceSegment(group, ctx, logMat, snowMat, x0, z0, x1, z0);
  addFenceSegment(group, ctx, logMat, snowMat, x1, z0, x1, z1 - 2.2); // open gate on east side
  addFenceSegment(group, ctx, logMat, snowMat, x0, z1, x1, z1);
  addFenceSegment(group, ctx, logMat, snowMat, x0, z0, x0, z1);

  // Open-front sloped-roof timber livestock shelter along north fence edge (D 类附属建筑特征!)
  const shX = -26.5;
  const shZ = 2.8;
  const shY = getGroundHeight(shX, shZ);
  const shelter = new THREE.Group();
  shelter.position.set(shX, shY, shZ);
  const backW = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 0.24), logMat);
  backW.position.set(0, 1.05, -1.05);
  backW.castShadow = true;
  shelter.add(backW);
  for (const sx of [-2.1, 2.1]) {
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.0, 2.1), logMat);
    sideW.position.set(sx, 0.96, 0);
    sideW.castShadow = true;
    shelter.add(sideW);
  }
  const sRoof = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.16, 2.6), plankMat);
  sRoof.position.set(0, 2.22, 0.08);
  sRoof.rotation.x = 0.18;
  sRoof.castShadow = true;
  const sSnow = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.16, 2.5), snowMat);
  sSnow.position.set(0, 2.35, 0.08);
  sSnow.rotation.x = 0.18;
  shelter.add(sRoof, sSnow);
  ctx.snowMeshes.push(sSnow);
  group.add(shelter);

  // Carved wooden water trough (饮水槽)
  const tx = -23.8,
    tz = 3.6;
  const ty = getGroundHeight(tx, tz);
  const trough = new THREE.Group();
  trough.position.set(tx, ty, tz);
  trough.rotation.y = 0.28;
  const outer = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.56, 0.72), logMat);
  outer.position.y = 0.28;
  outer.castShadow = true;
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 0.52),
    new THREE.MeshStandardMaterial({ color: '#7cc4da', roughness: 0.15, metalness: 0.15 })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.57;
  trough.add(outer, water);
  group.add(trough);

  // Golden Haystacks with winter snow cap inside paddock corner
  const hayMat = new THREE.MeshStandardMaterial({ color: '#d4a84f', roughness: 0.95 });
  for (const [hx, hz, hs] of [
    [-28.6, 6.0, 0.95],
    [-27.8, 6.6, 0.72],
  ]) {
    const hy = getGroundHeight(hx, hz);
    const hay = new THREE.Mesh(new THREE.ConeGeometry(1.0 * hs, 1.4 * hs, 9), hayMat);
    hay.position.set(hx, hy + 0.68 * hs, hz);
    hay.castShadow = true;
    group.add(hay);
    const hSnow = new THREE.Mesh(new THREE.ConeGeometry(0.9 * hs, 0.62 * hs, 9), snowMat);
    hSnow.position.set(hx, hy + 1.12 * hs, hz);
    group.add(hSnow);
    ctx.snowMeshes.push(hSnow);
  }

  // Two stylized Altay horses inside the paddock (white + warm chestnut)
  group.add(
    buildStylizedHorse(ctx, {
      id: 'horse_white',
      x: -24.8,
      z: 5.3,
      rotY: 1.15,
      coatColor: '#ebe6dc',
      maneColor: '#cfc5b4',
      grazing: true,
    })
  );
  group.add(
    buildStylizedHorse(ctx, {
      id: 'horse_chestnut',
      x: -26.6,
      z: 5.5,
      rotY: 0.45,
      coatColor: '#7a4526',
      maneColor: '#2e1a0e',
      grazing: false,
    })
  );

  ctx.scene.add(group);
}

/** Builds the Village Courtyard Snow Bonfire & 4 Log Benches (HM-D-05 · 示意) */
function buildCourtyardBonfire(ctx: WorldContext, tex: TextureBundle) {
  const bx = 0.8;
  const bz = 28.8;
  const by = getGroundHeight(bx, bz);

  const group = new THREE.Group();
  group.name = 'HM-D-05';
  group.position.set(bx, by, bz);

  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#6b7075', roughness: 0.9, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  // Stone ring firepit (F3)
  const stoneCount = 12;
  for (let i = 0; i < stoneCount; i++) {
    const a = (i / stoneCount) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), stoneMat);
    st.scale.set(1.1, 0.72, 1.0);
    st.position.set(Math.cos(a) * 0.95, 0.14, Math.sin(a) * 0.95);
    st.castShadow = true;
    group.add(st);
  }
  // Glowing charcoal bed
  const emberBed = new THREE.Mesh(
    new THREE.CylinderGeometry(0.82, 0.85, 0.1, 10),
    new THREE.MeshStandardMaterial({ color: '#2b1810', emissive: '#ff4e14', emissiveIntensity: 1.4, roughness: 0.9 })
  );
  emberBed.position.y = 0.08;
  group.add(emberBed);

  // Teepee stacked bonfire logs (F2)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 1.25, 7), logMat);
    log.position.set(Math.cos(a) * 0.3, 0.42, Math.sin(a) * 0.3);
    log.rotation.order = 'YXZ';
    log.rotation.y = -a;
    log.rotation.x = 0.56;
    log.castShadow = true;
    group.add(log);
  }

  // Animated multi-cone stylized flame
  const flameGroup = new THREE.Group();
  flameGroup.userData.noBatch = true;
  flameGroup.position.y = 0.55;
  const f1 = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 1.15, 7),
    new THREE.MeshBasicMaterial({ color: '#ff6414', transparent: true, opacity: 0.85 })
  );
  const f2 = new THREE.Mesh(
    new THREE.ConeGeometry(0.26, 0.82, 6),
    new THREE.MeshBasicMaterial({ color: '#ffd147', transparent: true, opacity: 0.94 })
  );
  f2.position.y = -0.1;
  flameGroup.add(f1, f2);
  group.add(flameGroup);

  // Rising glowing spark particles
  const sparkCount = 26;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkPhase = new Float32Array(sparkCount);
  for (let i = 0; i < sparkCount; i++) {
    sparkPhase[i] = Math.random();
    sparkPos[i * 3] = (Math.random() - 0.5) * 0.6;
    sparkPos[i * 3 + 1] = Math.random() * 2.8;
    sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkPoints = new THREE.Points(
    sparkGeo,
    new THREE.PointsMaterial({ color: '#ffbe55', size: 0.12, transparent: true, opacity: 0.9 })
  );
  sparkPoints.position.y = 0.55;
  group.add(sparkPoints);

  const fireLight = new THREE.PointLight('#ff8430', 12, 18, 1.5);
  fireLight.position.set(0, 1.4, 0);
  fireLight.castShadow = true;
  group.add(fireLight);

  // 4 Surrounding snow-dusted rustic log benches (F1!)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
    const bench = new THREE.Group();
    bench.position.set(Math.cos(a) * 2.85, 0, Math.sin(a) * 2.85);
    bench.rotation.y = -a + Math.PI * 0.5;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.44), logMat);
    seat.position.y = 0.44;
    seat.castShadow = true;
    seat.receiveShadow = true;
    bench.add(seat);
    for (const lx of [-0.62, 0.62]) {
      const stump = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.42, 7), logMat);
      stump.position.set(lx, 0.21, 0);
      bench.add(stump);
    }
    const bSnow = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 0.36), snowMat);
    bSnow.position.y = 0.53;
    bench.add(bSnow);
    ctx.snowMeshes.push(bSnow);
    group.add(bench);
  }

  let fireLevel = 2; // 0 = off, 1 = cozy, 2 = roaring
  ctx.updatables.push((dt, elapsed) => {
    const active = fireLevel > 0;
    flameGroup.visible = active;
    sparkPoints.visible = active;
    (emberBed.material as THREE.MeshStandardMaterial).emissiveIntensity = active ? 1.0 + fireLevel * 0.5 : 0.1;

    if (active) {
      const baseScale = fireLevel === 2 ? 1.15 : 0.72;
      const flicker = Math.sin(elapsed * 13) * 0.12 + Math.cos(elapsed * 19.7) * 0.07;
      flameGroup.scale.set(baseScale * (0.95 + flicker * 0.4), baseScale * (1 + flicker), baseScale);
      fireLight.intensity = (fireLevel === 2 ? 13.5 : 7.5) + Math.sin(elapsed * 14) * 2.0;

      const arr = sparkGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sparkCount; i++) {
        sparkPhase[i] = (sparkPhase[i] + dt * (0.35 + (i % 5) * 0.07)) % 1;
        const p = sparkPhase[i];
        const ang = elapsed * 1.4 + i * 2.1;
        arr.setXYZ(i, Math.cos(ang) * (0.18 + p * 0.55), p * (fireLevel === 2 ? 3.2 : 2.1), Math.sin(ang) * (0.18 + p * 0.55));
      }
      arr.needsUpdate = true;
    } else {
      fireLight.intensity = 0;
    }
  });

  // Bonfire collider
  ctx.colliders.push({
    type: 'cylinder',
    id: 'bonfire_pit_col',
    x: bx,
    z: bz,
    radius: 1.2,
    minY: by,
    maxY: by + 2,
    enabled: true,
  });

  // X2: Stoke / Toggle Bonfire
  ctx.interactables.push({
    id: 'bonfire_stoke',
    position: new THREE.Vector3(bx, by + 0.9, bz),
    radius: 2.7,
    getLabel: () => (fireLevel === 0 ? '点燃雪地篝火' : fireLevel === 1 ? '往篝火添柴加旺' : '压小/熄灭篝火'),
    onInteract: () => {
      fireLevel = (fireLevel + 1) % 3;
      const msgs = ['篝火已熄灭', '篝火重新燃起暖火 🔥', '添上松柴，篝火熊熊燃起！🔥🔥'];
      ctx.showToast(msgs[fireLevel]);
    },
  });

  // X3: Sit by the Bonfire on South-East bench
  const seatPos = new THREE.Vector3(bx + 2.05, by + 1.12, bz + 2.05);
  ctx.interactables.push({
    id: 'bonfire_sit',
    position: new THREE.Vector3(bx + 2.1, by + 0.7, bz + 2.1),
    radius: 2.1,
    getLabel: () => '坐下烤雪地篝火',
    onInteract: () => {
      ctx.enterSeat({
        id: 'bonfire_bench_seat',
        label: '正在雪地篝火旁围炉取暖',
        seatPos,
        lookAt: new THREE.Vector3(bx, by + 0.95, bz),
        exitPos: new THREE.Vector3(bx + 3.2, by + 0.1, bz + 3.2),
      });
    },
  });

  ctx.scene.add(group);
}

/** Builds parked wooden horse sleigh (H5) near NW bridgehead horse station */
function buildWoodenSleigh(ctx: WorldContext, tex: TextureBundle) {
  const sx = -21.0,
    sz = 6.2;
  const sy = getGroundHeight(sx, sz);
  const sleigh = new THREE.Group();
  sleigh.position.set(sx, sy, sz);
  sleigh.rotation.y = 0.85;

  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.8 });
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.78 });
  const rugMat = new THREE.MeshStandardMaterial({ map: tex.shyrdakRug, roughness: 0.9 });

  for (const side of [-0.52, 0.52]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.5), logMat);
    runner.position.set(side, 0.08, 0);
    runner.castShadow = true;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.55), logMat);
    tip.position.set(side, 0.22, 1.42);
    tip.rotation.x = -0.62;
    sleigh.add(runner, tip);
    for (const pz of [-0.75, 0.75]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), logMat);
      strut.position.set(side, 0.25, pz);
      sleigh.add(strut);
    }
  }
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.12, 2.05), plankMat);
  bed.position.set(0, 0.42, -0.08);
  bed.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.55, 0.1), plankMat);
  back.position.set(0, 0.72, -1.04);
  back.rotation.x = -0.18;
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 1.35), rugMat);
  blanket.position.set(0, 0.52, -0.25);
  sleigh.add(bed, back, blanket);

  ctx.interactables.push({
    id: 'info_sleigh',
    position: new THREE.Vector3(sx, sy + 0.9, sz),
    radius: 2.5,
    getLabel: () => '查看风物 · 禾木冬季马拉爬犁',
    onInteract: () => {
      ctx.showInfoCard(
        '冬季民俗 · D 类附属设施',
        '马拉爬犁（雪橇）',
        '禾木冬季积雪深达一米，马拉爬犁是当地传统的雪地交通工具，停泊于禾木桥北马队集合区旁，铺有花毡褥垫穿行于白桦林与雪原之间。'
      );
    },
  });

  ctx.scene.add(sleigh);
}

/** Builds Haden Viewpoint Overlook Deck & Pavilion on the north ridge overlooking the full village */
function buildHadenViewpoint(ctx: WorldContext, tex: TextureBundle) {
  const entry = HEMU_BUILDINGS.find((b) => b.id === 'HM-E-02');
  const vx = entry ? entry.x : -17.5;
  const vz = entry ? entry.z : -34.0;
  const vy = getGroundHeight(vx, vz);
  const deck = new THREE.Group();
  deck.name = 'HM-E-02';
  deck.position.set(vx, vy, vz);
  // Face Southeast toward Hemu River, Hemu Bridge & Old Village core!
  deck.rotation.y = 0.45;

  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.82 });
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  const plat = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.28, 4.4), plankMat);
  plat.position.y = 0.36;
  plat.castShadow = true;
  plat.receiveShadow = true;
  deck.add(plat);

  // Tall hillside stilts anchored solidly into the north ridge slope
  for (const sx of [-2.6, 2.6]) {
    for (const sz of [-1.9, 1.9]) {
      const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.4, 7), logMat);
      stilt.position.set(sx, -2.3, sz);
      stilt.castShadow = true;
      deck.add(stilt);
    }
  }

  // Front overlook railing facing SE toward entire Hemu Village
  const railZ = 2.1;
  for (let i = 0; i <= 4; i++) {
    const px = -2.8 + i * 1.4;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.12), logMat);
    post.position.set(px, 0.96, railZ);
    deck.add(post);
  }
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.09, 0.12), logMat);
  topRail.position.set(0, 1.46, railZ);
  deck.add(topRail);
  const railSnow = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.08, 0.15), snowMat);
  railSnow.position.set(0, 1.54, railZ);
  deck.add(railSnow);
  ctx.snowMeshes.push(railSnow);

  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.52), plankMat);
  bench.position.set(0, 0.88, 0.45);
  bench.castShadow = true;
  deck.add(bench);

  // Rustic Timber Viewing Pavilion Canopy (哈登观景台木亭)
  for (const sx of [-2.45, 2.45]) {
    for (const sz of [-1.6, 1.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 2.95, 7), logMat);
      col.position.set(sx, 1.88, sz);
      col.castShadow = true;
      deck.add(col);
    }
  }
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(4.0, 1.4, 4), plankMat);
  pavRoof.rotation.y = Math.PI * 0.25;
  pavRoof.position.set(0, 3.9, 0);
  pavRoof.castShadow = true;
  deck.add(pavRoof);
  const pavSnow = new THREE.Mesh(new THREE.ConeGeometry(4.08, 0.92, 4), snowMat);
  pavSnow.rotation.y = Math.PI * 0.25;
  pavSnow.position.set(0, 4.22, 0);
  deck.add(pavSnow);
  ctx.snowMeshes.push(pavSnow);

  ctx.walkableSurfaces.push({
    id: 'haden_viewpoint_deck',
    getHeight: (x, z) => {
      if (Math.hypot(x - vx, z - vz) < 3.6) {
        return Math.max(vy + 0.5, getGroundHeight(x, z));
      }
      return null;
    },
  });

  ctx.interactables.push({
    id: 'haden_sit',
    position: new THREE.Vector3(vx, vy + 1.15, vz),
    radius: 3.4,
    getLabel: () => '在哈登观景台落座俯瞰禾木全村',
    onInteract: () => {
      ctx.enterSeat({
        id: 'haden_seat',
        label: '正在哈登观景台俯瞰禾木河谷与老村木屋全景',
        seatPos: new THREE.Vector3(vx + 0.5, vy + 1.8, vz + 0.8),
        lookAt: new THREE.Vector3(10, 1.2, 22),
        exitPos: new THREE.Vector3(vx + 1.2, vy + 0.5, vz + 2.4),
      });
    },
  });

  ctx.scene.add(deck);
}

/** Builds Hemu River Scenic Wooden Boardwalk directly along real OSM riverbank footway using InstancedMesh */
function buildRiverBoardwalk(ctx: WorldContext, tex: TextureBundle) {
  const group = new THREE.Group();
  group.name = 'HM-E-03_Boardwalk';
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.84 });
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.86 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  const bwWay = HEMU_GEO.roads.boardwalk.find((b) => b.osmId === '1467196280') ?? HEMU_GEO.roads.boardwalk[0];
  if (!bwWay) return;

  const pts = bwWay.pts as Array<[number, number]>;
  const mb = HEMU_GEO.bridge.main.center;
  const fb = HEMU_GEO.bridge.foot?.center;

  const planks: Array<{ x: number; y: number; z: number; ang: number }> = [];
  const posts: Array<{ x: number; y: number; z: number }> = [];

  let postCounter = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i];
    const [x1, z1] = pts[i + 1];
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.round(segLen / 1.45));
    const ang = Math.atan2(x1 - x0, z1 - z0);
    const nx = -(z1 - z0) / (segLen || 1);
    const nz = (x1 - x0) / (segLen || 1);

    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const px = x0 + (x1 - x0) * t;
      const pz = z0 + (z1 - z0) * t;
      if (!isInsideIsland(px, pz, 4.0)) continue;
      if (Math.hypot(px - mb[0], pz - mb[1]) < 4.5) continue;
      if (fb && Math.hypot(px - fb[0], pz - fb[1]) < 3.6) continue;
      if (isInsideRiver(px, pz)) continue;

      const py = getGroundHeight(px, pz);
      planks.push({ x: px, y: py + 0.15, z: pz, ang });

      if (postCounter % 3 === 0) {
        posts.push({ x: px + nx * 0.72, y: py, z: pz + nz * 0.72 });
      }
      postCounter++;
    }
  }

  const dummy = new THREE.Object3D();
  if (planks.length > 0) {
    const plankInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.12, 1.22), plankMat, planks.length);
    plankInst.receiveShadow = true;
    planks.forEach((p, idx) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ang, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      plankInst.setMatrixAt(idx, dummy.matrix);
    });
    plankInst.instanceMatrix.needsUpdate = true;
    group.add(plankInst);
  }
  if (posts.length > 0) {
    const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.06, 0.92, 6), logMat, posts.length);
    const capInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), snowMat, posts.length);
    posts.forEach((p, idx) => {
      dummy.position.set(p.x, p.y + 0.54, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 1.02, p.z);
      dummy.scale.set(1.1, 0.5, 1.1);
      dummy.updateMatrix();
      capInst.setMatrixAt(idx, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    ctx.snowMeshes.push(capInst);
    group.add(postInst, capInst);
  }

  ctx.scene.add(group);
}

/** Builds Rustic Wooden Direction Signposts at real Hemu Bridge & Haden Trailhead junctions */
function buildVillageSignposts(ctx: WorldContext, tex: TextureBundle) {
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const signMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.78 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  const posts: Array<{ x: number; z: number; title: string; body: string }> = [
    {
      x: -8.0,
      z: 19.0,
      title: '禾木桥东南桥头路标',
      body: '向东沿美丽峰路 → 游客服务点、图瓦火炉老屋、友谊峰现代民宿群；向东北沿河木栈道 → 河畔茶屋与人行木桥；向西北过禾木老桥 → 马队售票处与哈登观景台登山步道。',
    },
    {
      x: -14.6,
      z: 10.6,
      title: '哈登观景台登山口路标',
      body: '沿西北山坡步道向上攀升，即可抵达北岸高台上的哈登观景台覆雪木亭，俯瞰整条禾木河谷与老村木屋群。',
    },
  ];

  for (const sp of posts) {
    const sy = getGroundHeight(sp.x, sp.z);
    const g = new THREE.Group();
    g.position.set(sp.x, sy, sp.z);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.35, 7), logMat);
    pole.position.y = 1.18;
    pole.castShadow = true;
    g.add(pole);

    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), snowMat);
    cap.scale.set(1.1, 0.55, 1.1);
    cap.position.y = 2.38;
    g.add(cap);
    ctx.snowMeshes.push(cap);

    const angles = [0.2, -1.35, 2.1];
    angles.forEach((ang, idx) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, 0.06), signMat);
      board.position.set(Math.cos(ang) * 0.34, 1.98 - idx * 0.28, Math.sin(ang) * 0.34);
      board.rotation.y = -ang;
      g.add(board);
    });

    ctx.interactables.push({
      id: `sign_${Math.round(sp.x)}_${Math.round(sp.z)}`,
      position: new THREE.Vector3(sp.x, sy + 1.3, sp.z),
      radius: 2.8,
      getLabel: () => `查看路标 · ${sp.title}`,
      onInteract: () => ctx.showInfoCard('E 类 · 公共导览路标', sp.title, sp.body),
    });

    ctx.scene.add(g);
  }
}

/** Builds warm wooden village lamp posts with soft golden glow halos along real OSM streets */
function buildLampPosts(ctx: WorldContext, tex: TextureBundle) {
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe4a8',
    emissive: '#ffaa44',
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });
  ctx.windowGlowMaterials.push(bulbMat);

  const glowMat = new THREE.SpriteMaterial({
    map: tex.warmGlow,
    color: '#ffbe66',
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const spots: Array<[number, number]> = [
    [-8.2, 17.8],
    [-14.2, 12.2],
    [1.8, 21.5],
    [11.8, 21.2],
    [22.4, 21.0],
    [30.5, 20.6],
    [8.0, 11.4],
    [12.0, 31.4],
  ];

  for (const [lx, lz] of spots) {
    const ly = getGroundHeight(lx, lz);
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.1, 7), logMat);
    post.position.y = 1.55;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), logMat);
    arm.position.set(0.28, 2.95, 0);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.26, 6), bulbMat);
    lantern.position.set(0.55, 2.78, 0);
    const halo = new THREE.Sprite(glowMat);
    halo.position.set(0.55, 2.76, 0);
    halo.scale.set(2.3, 2.3, 1);
    g.add(post, arm, lantern, halo);
    ctx.scene.add(g);
  }

  // Soft warm glow halo over the central village snow bonfire (HM-D-05 at 0.8, 28.8)
  const bfGlowMat = new THREE.SpriteMaterial({
    map: tex.warmGlow,
    color: '#ff8a34',
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const bfGlow = new THREE.Sprite(bfGlowMat);
  bfGlow.position.set(0.8, getGroundHeight(0.8, 28.8) + 1.05, 28.8);
  bfGlow.scale.set(5.4, 5.4, 1);
  ctx.scene.add(bfGlow);

  ctx.timeListeners.push((timeOfDay: TimeOfDay) => {
    bulbMat.emissiveIntensity =
      timeOfDay === 'night' ? 2.8 : timeOfDay === 'sunset' ? 2.0 : timeOfDay === 'dawn' ? 1.5 : 0.9;
    glowMat.opacity =
      timeOfDay === 'night' ? 0.88 : timeOfDay === 'sunset' ? 0.65 : timeOfDay === 'dawn' ? 0.45 : 0.24;
    bfGlowMat.opacity =
      timeOfDay === 'night' ? 0.92 : timeOfDay === 'sunset' ? 0.72 : timeOfDay === 'dawn' ? 0.56 : 0.42;
  });
}

/**
 * High-Performance Instanced Dual Vegetation & Alpine Boulders System tuned for R=62 Jewel-Box Real Hemu Diorama:
 * 1. 96 Multi-Tone (3-Shade) Layered Siberian Spruces + Ground Contact Shadows
 * 2. Altay White Birches with delicate multi-twig frosted winter silhouettes + golden autumn foliage
 * 3. 38 Snow-Dusted Alpine Boulders & Low Frosted Shrubs framing outer snow sweeps & foothills
 * 4. Spring/Summer Alpine Wildflowers
 */
function buildVegetation(ctx: WorldContext, tex: TextureBundle) {
  const vegGroup = new THREE.Group();
  vegGroup.name = 'HemuVegetation';

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3320', roughness: 0.9 });
  // Base white multiplier so per-instance 3-tone pine colors show cleanly across all 4 seasons!
  const spruceMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.84, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f6fafe', roughness: 0.82, flatShading: true });

  const birchBarkMat = new THREE.MeshStandardMaterial({ map: tex.birchBark, roughness: 0.85 });
  const birchFoliageMat = new THREE.MeshStandardMaterial({ color: '#f0b835', roughness: 0.82, flatShading: true });
  const birchTwigMat = new THREE.MeshStandardMaterial({ color: '#d8e4ee', roughness: 0.84 });
  const birchSnowTuftMat = new THREE.MeshStandardMaterial({ color: '#f4f8fc', roughness: 0.82, flatShading: true });

  const keepClearSpots: Array<[number, number, number]> = HEMU_BUILDINGS.map((b) => [
    b.x,
    b.z,
    Math.max(b.W, b.D) * 0.72 + 2.6,
  ]);

  const isSpotClear = (x: number, z: number, minEdge = 3.4) => {
    if (!isInsideIsland(x, z, minEdge)) return false;
    if (isInsideRiver(x, z)) return false;
    if (distanceToNearestRoad(x, z) < 2.6) return false;
    for (const [cx, cz, r] of keepClearSpots) {
      if (Math.hypot(x - cx, z - cz) < r) return false;
    }
    return true;
  };

  const dummy = new THREE.Object3D();
  const shadowSpots: Array<{ x: number; y: number; z: number; r: number }> = [];

  // 1. Siberian Spruces (Instanced — 118 lush 3-tier alpine pines in 3 natural shades!)
  const spruces: Array<{ x: number; y: number; z: number; scale: number; ry: number; shadeIdx: number }> = [];
  for (let i = 0; i < 620 && spruces.length < 118; i++) {
    const angle = hash(i * 1.73) * Math.PI * 2;
    const isNorthSlope = i < 250;
    const isWestOuter = i >= 250 && i < 360;
    const isFrontFlanks = i >= 360 && i < 470;
    let x: number, z: number;
    if (isNorthSlope) {
      x = (hash(i * 3.1) - 0.5) * 114;
      z = -3 - hash(i * 4.3) * 52;
    } else if (isWestOuter) {
      // Frame the western & southwestern snow sweeps organically
      x = -26 - hash(i * 5.3) * 30;
      z = -12 + hash(i * 6.7) * 58;
    } else if (isFrontFlanks) {
      // Gently accent empty left-front & right-front snowfield perimeters without blocking cabins
      const leftSide = i % 3 !== 0;
      if (leftSide) {
        x = -52 + hash(i * 7.3) * 24;
        z = 4 + hash(i * 8.1) * 34;
      } else {
        x = 34 + hash(i * 7.9) * 20;
        z = 12 + hash(i * 8.7) * 28;
      }
    } else {
      x = Math.cos(angle) * (36 + hash(i * 5.7) * 21);
      z = Math.sin(angle) * (36 + hash(i * 6.1) * 21);
    }
    if (!isSpotClear(x, z, 3.3)) continue;
    const y = getGroundHeight(x, z);
    if (y > 18.5) continue;
    spruces.push({
      x,
      y: y - 0.12,
      z,
      scale: (isFrontFlanks ? 0.72 : 0.9) + hash(i * 9.1) * (isFrontFlanks ? 0.58 : 0.9),
      ry: hash(i * 2.4) * Math.PI * 2,
      shadeIdx: i % 3,
    });
  }

  let spruceConeInsts: THREE.InstancedMesh[] = [];
  if (spruces.length > 0) {
    const N = spruces.length;
    const trunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.24, 1.3, 6), trunkMat, N);
    const tiers = [
      { y: 2.0, r: 1.64, h: 2.38 },
      { y: 3.45, r: 1.25, h: 2.16 },
      { y: 4.75, r: 0.78, h: 1.8 },
    ];
    spruceConeInsts = tiers.map((t) => {
      const m = new THREE.InstancedMesh(new THREE.ConeGeometry(t.r, t.h, 7), spruceMat, N);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    });
    const snowInsts = tiers.map((t) => {
      const m = new THREE.InstancedMesh(new THREE.ConeGeometry(t.r * 0.62, t.h * 0.34, 7), snowMat, N);
      ctx.snowMeshes.push(m);
      return m;
    });

    spruces.forEach((sp, i) => {
      shadowSpots.push({ x: sp.x, y: sp.y + 0.18, z: sp.z, r: 2.35 * sp.scale });

      dummy.position.set(sp.x, sp.y + 0.65 * sp.scale, sp.z);
      dummy.rotation.set(0, sp.ry, 0);
      dummy.scale.setScalar(sp.scale);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      tiers.forEach((t, ti) => {
        dummy.position.set(sp.x, sp.y + t.y * sp.scale, sp.z);
        dummy.rotation.set(0, sp.ry, 0);
        dummy.scale.setScalar(sp.scale);
        dummy.updateMatrix();
        spruceConeInsts[ti].setMatrixAt(i, dummy.matrix);

        dummy.position.set(sp.x, sp.y + (t.y + t.h * 0.34) * sp.scale, sp.z);
        dummy.updateMatrix();
        snowInsts[ti].setMatrixAt(i, dummy.matrix);
      });
    });

    trunkInst.instanceMatrix.needsUpdate = true;
    vegGroup.add(trunkInst);
    spruceConeInsts.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      vegGroup.add(m);
    });
    snowInsts.forEach((m) => {
      m.instanceMatrix.needsUpdate = true;
      vegGroup.add(m);
    });
  }

  // 2. Altay White Birches (Instanced with delicate diverging winter twigs & frosted crowns!)
  const riverPts = HEMU_GEO.river.main as Array<[number, number]>;
  const birchStems: Array<{ x: number; y: number; z: number; h: number; scale: number; lx: number; lz: number; seed: number }> = [];
  let birchCount = 0;
  for (let i = 0; i < 300 && birchCount < 68; i++) {
    const rIdx = Math.floor(hash(i * 2.91 + 10) * (riverPts.length - 1));
    const [rx0, rz0] = riverPts[rIdx];
    const [rx1, rz1] = riverPts[Math.min(riverPts.length - 1, rIdx + 1)];
    const len = Math.hypot(rx1 - rx0, rz1 - rz0) || 1;
    const nx = -(rz1 - rz0) / len;
    const nz = (rx1 - rx0) / len;
    const side = i % 2 === 0 ? 1 : -1;
    const off = 4.2 + hash(i * 7.13 + 3) * 14.5;
    const x = rx0 + nx * side * off;
    const z = rz0 + nz * side * off;
    if (!isSpotClear(x, z, 3.8)) continue;
    const rq = getRiverQuery(x, z);
    if (rq.dist < rq.halfWidth + 2.0) continue;
    const y = getGroundHeight(x, z);
    if (y > 9.0) continue;

    const scale = 0.88 + hash(i * 4.4) * 0.56;
    shadowSpots.push({ x, y: y + 0.06, z, r: 1.2 * scale });
    const stems = i % 2 === 0 ? 2 : 1;
    for (let s = 0; s < stems; s++) {
      birchStems.push({
        x,
        y: y - 0.08,
        z,
        h: (4.8 + hash(i + s * 13) * 2.0) * scale,
        scale,
        lx: (s === 0 ? 0.06 : -0.1) * (hash(i + s) + 0.5),
        lz: (hash(i * 2 + s) - 0.5) * 0.14,
        seed: i * 3 + s,
      });
    }
    birchCount++;
  }

  let birchCanopyInst: THREE.InstancedMesh | null = null;
  let birchTwigsInst: THREE.InstancedMesh | null = null;
  let birchTuftInst: THREE.InstancedMesh | null = null;
  if (birchStems.length > 0) {
    const S = birchStems.length;
    const bTrunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.065, 0.13, 1, 7), birchBarkMat, S);
    bTrunkInst.castShadow = true;
    birchCanopyInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.15, 1), birchFoliageMat, S * 2);
    birchCanopyInst.castShadow = true;

    // 3 delicate diverging winter branches + 2 frosted rime-snow crown tufts per stem
    birchTwigsInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.045, 1.55, 5), birchTwigMat, S * 3);
    birchTwigsInst.castShadow = true;
    birchTuftInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.32, 0), birchSnowTuftMat, S * 2);

    const twigQuat = new THREE.Quaternion();
    const twigEuler = new THREE.Euler();

    birchStems.forEach((st, idx) => {
      dummy.position.set(st.x + st.lx * st.h * 0.5, st.y + st.h * 0.5, st.z + st.lz * st.h * 0.5);
      dummy.rotation.set(st.lz, 0, -st.lx);
      dummy.scale.set(st.scale, st.h, st.scale);
      dummy.updateMatrix();
      bTrunkInst.setMatrixAt(idx, dummy.matrix);

      const tx = st.x + st.lx * st.h;
      const ty = st.y + st.h;
      const tz = st.z + st.lz * st.h;

      dummy.position.set(tx, ty + 0.25 * st.scale, tz);
      dummy.rotation.set(0, idx, 0);
      dummy.scale.setScalar(st.scale);
      dummy.updateMatrix();
      birchCanopyInst!.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(tx + 0.42 * st.scale, ty - 0.1 * st.scale, tz - 0.25 * st.scale);
      dummy.scale.setScalar(st.scale * 0.85);
      dummy.updateMatrix();
      birchCanopyInst!.setMatrixAt(idx * 2 + 1, dummy.matrix);

      for (let b = 0; b < 3; b++) {
        const az = (b * Math.PI * 2) / 3 + hash(st.seed + b * 7) * 0.8;
        const tilt = 0.48 + b * 0.12;
        const hFrac = 0.72 + b * 0.1;
        const bx = st.x + st.lx * st.h * hFrac;
        const by = st.y + st.h * hFrac;
        const bz = st.z + st.lz * st.h * hFrac;
        const len = 0.72 * st.scale;

        dummy.position.set(
          bx + Math.sin(az) * Math.sin(tilt) * len,
          by + Math.cos(tilt) * len,
          bz + Math.cos(az) * Math.sin(tilt) * len
        );
        twigEuler.set(tilt * Math.cos(az), 0, -tilt * Math.sin(az));
        twigQuat.setFromEuler(twigEuler);
        dummy.quaternion.copy(twigQuat);
        dummy.scale.set(st.scale, st.scale * (0.9 + b * 0.12), st.scale);
        dummy.updateMatrix();
        birchTwigsInst!.setMatrixAt(idx * 3 + b, dummy.matrix);
      }

      dummy.rotation.set(0, st.seed, 0);
      dummy.position.set(tx + 0.22 * st.scale, ty + 0.36 * st.scale, tz - 0.14 * st.scale);
      dummy.scale.set(1.35 * st.scale, 0.55 * st.scale, 1.2 * st.scale);
      dummy.updateMatrix();
      birchTuftInst!.setMatrixAt(idx * 2, dummy.matrix);

      dummy.position.set(tx - 0.28 * st.scale, ty + 0.14 * st.scale, tz + 0.2 * st.scale);
      dummy.scale.set(1.1 * st.scale, 0.48 * st.scale, 1.05 * st.scale);
      dummy.updateMatrix();
      birchTuftInst!.setMatrixAt(idx * 2 + 1, dummy.matrix);
    });

    bTrunkInst.instanceMatrix.needsUpdate = true;
    birchCanopyInst.instanceMatrix.needsUpdate = true;
    birchTwigsInst.instanceMatrix.needsUpdate = true;
    birchTuftInst.instanceMatrix.needsUpdate = true;
    vegGroup.add(bTrunkInst, birchCanopyInst, birchTwigsInst, birchTuftInst);
  }

  // 3. Snow-Dusted Alpine Boulders & Low Frosted Shrubs (fills outer snow expanses organically!)
  const boulderSpots: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
  for (let i = 0; i < 160 && boulderSpots.length < 38; i++) {
    const a = hash(i * 3.77 + 19) * Math.PI * 2;
    const r = 18 + hash(i * 6.43 + 5) * 39;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    if (!isSpotClear(bx, bz, 3.6)) continue;
    const by = getGroundHeight(bx, bz);
    if (by > 14.5) continue;
    const s = 0.65 + hash(i * 2.13) * 0.95;
    boulderSpots.push({ x: bx, y: by - 0.05, z: bz, s, ry: hash(i * 5.1) * Math.PI * 2 });
    shadowSpots.push({ x: bx, y: by + 0.05, z: bz, r: 1.45 * s });
  }
  if (boulderSpots.length > 0) {
    const bGeo = new THREE.DodecahedronGeometry(0.62, 0);
    const bMat = new THREE.MeshStandardMaterial({ color: '#6b7780', roughness: 0.88, flatShading: true });
    const bInst = new THREE.InstancedMesh(bGeo, bMat, boulderSpots.length);
    bInst.castShadow = true;
    bInst.receiveShadow = true;
    const bSnowInst = new THREE.InstancedMesh(bGeo, snowMat, boulderSpots.length);
    ctx.snowMeshes.push(bSnowInst);

    boulderSpots.forEach((bp, idx) => {
      dummy.position.set(bp.x, bp.y + 0.16 * bp.s, bp.z);
      dummy.rotation.set(0.15, bp.ry, 0.1);
      dummy.scale.set(bp.s * 1.25, bp.s * 0.68, bp.s * 0.96);
      dummy.updateMatrix();
      bInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(bp.x, bp.y + 0.34 * bp.s, bp.z);
      dummy.scale.set(bp.s * 1.05, bp.s * 0.42, bp.s * 0.82);
      dummy.updateMatrix();
      bSnowInst.setMatrixAt(idx, dummy.matrix);
    });
    bInst.instanceMatrix.needsUpdate = true;
    bSnowInst.instanceMatrix.needsUpdate = true;
    vegGroup.add(bInst, bSnowInst);
  }

  // 4. Instanced Radial Ground Contact Shadows under EVERY spruce, birch & alpine boulder (1 draw call!)
  if (shadowSpots.length > 0) {
    const shGeo = new THREE.PlaneGeometry(2, 2);
    shGeo.rotateX(-Math.PI / 2);
    const shMat = new THREE.MeshBasicMaterial({
      map: tex.contactShadow,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shInst = new THREE.InstancedMesh(shGeo, shMat, shadowSpots.length);
    shadowSpots.forEach((sp, idx) => {
      dummy.position.set(sp.x, sp.y + 0.04, sp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sp.r, 1, sp.r);
      dummy.updateMatrix();
      shInst.setMatrixAt(idx, dummy.matrix);
    });
    shInst.instanceMatrix.needsUpdate = true;
    vegGroup.add(shInst);
  }

  // 5. Spring & Summer Alpine Wildflower Clusters
  const flowerCount = 150;
  const flowerGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const fDummy = new THREE.Object3D();
  const fColors = [new THREE.Color('#ffd84d'), new THREE.Color('#b68cf0'), new THREE.Color('#ffffff'), new THREE.Color('#ff8fa3')];
  for (let i = 0; i < flowerCount; i++) {
    const a = hash(i * 4.17) * Math.PI * 2;
    const r = 6 + hash(i * 8.31) * 44;
    const fx = Math.cos(a) * r;
    const fz = Math.sin(a) * r;
    const fy = getGroundHeight(fx, fz);
    if (!isSpotClear(fx, fz, 5) || fy > 6.0) {
      fDummy.scale.set(0, 0, 0);
    } else {
      fDummy.position.set(fx, fy + 0.12, fz);
      const s = 0.7 + hash(i * 3.3) * 0.8;
      fDummy.scale.set(s, s * 0.7, s);
    }
    fDummy.updateMatrix();
    flowers.setMatrixAt(i, fDummy.matrix);
    flowers.setColorAt(i, fColors[i % fColors.length]);
  }
  flowers.instanceMatrix.needsUpdate = true;
  if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  vegGroup.add(flowers);

  // Per-season 3-tone spruce shade palettes (deep cold pine / rich spruce / sunlit alpine olive)
  const spruceShadesBySeason: Record<Season, [THREE.Color, THREE.Color, THREE.Color]> = {
    winter: [new THREE.Color('#1c422c'), new THREE.Color('#285738'), new THREE.Color('#3c683d')],
    autumn: [new THREE.Color('#23462c'), new THREE.Color('#345c34'), new THREE.Color('#5c6c34')],
    spring: [new THREE.Color('#2a5c38'), new THREE.Color('#397445'), new THREE.Color('#528748')],
    summer: [new THREE.Color('#1a4a2a'), new THREE.Color('#266035'), new THREE.Color('#3b733b')],
  };

  const applyVegSeason = (season: Season) => {
    const isWinter = season === 'winter';
    const shades = spruceShadesBySeason[season];
    for (const m of spruceConeInsts) {
      spruces.forEach((sp, i) => m.setColorAt(i, shades[sp.shadeIdx]));
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    birchFoliageMat.color.set(
      season === 'autumn' ? '#f0ac2b' : season === 'spring' ? '#95cf53' : '#4fa347'
    );
    if (birchCanopyInst) birchCanopyInst.visible = !isWinter;
    if (birchTwigsInst) birchTwigsInst.visible = isWinter;
    if (birchTuftInst) birchTuftInst.visible = isWinter;
    flowers.visible = season === 'spring' || season === 'summer';
  };
  applyVegSeason('winter');
  ctx.seasonListeners.push(applyVegSeason);

  ctx.scene.add(vegGroup);
}

/** Rustic split-rail wooden courtyard fences & stacked birch firewood piles framing Old Village yards */
function buildVillageFences(ctx: WorldContext, tex: TextureBundle) {
  const group = new THREE.Group();
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });
  const fwMat = new THREE.MeshStandardMaterial({ map: tex.firewoodEnds, roughness: 0.9 });

  // Courtyard fence behind/beside HM-A-01 (图瓦火炉老屋 at 8.8, 27.5 — open to SW bonfire yard!)
  addFenceSegment(group, ctx, logMat, snowMat, 13.4, 31.6, 13.4, 24.4);
  addFenceSegment(group, ctx, logMat, snowMat, 7.6, 23.2, 13.4, 24.4);
  // Courtyard fence edging HM-C-01 (河畔茶屋 at 11.4, 10.6) rear/east terrace
  addFenceSegment(group, ctx, logMat, snowMat, 15.2, 7.6, 17.2, 13.8);
  // Courtyard fence framing HM-A-02 (老村南巷传统木刻楞 at 18.8, 33.8)
  addFenceSegment(group, ctx, logMat, snowMat, 14.8, 37.8, 22.8, 37.2);
  addFenceSegment(group, ctx, logMat, snowMat, 22.8, 37.2, 23.4, 31.8);
  // Courtyard fence framing HM-A-03 (西河湾图瓦老宅 at -5.5, 34.8)
  addFenceSegment(group, ctx, logMat, snowMat, -9.8, 37.8, -1.6, 38.2);
  // Courtyard fence along HM-A-04 / HM-B-01 eastern village edge
  addFenceSegment(group, ctx, logMat, snowMat, 30.8, 25.2, 37.2, 26.0);

  // Stacked winter birch firewood piles tucked beside village fences
  const woodPiles: Array<[number, number, number]> = [
    [5.6, 31.3, 0.05],
    [21.6, 36.4, -0.3],
    [-8.4, 36.8, 0.2],
    [29.5, 24.5, 0.15],
  ];
  for (const [wx, wz, ry] of woodPiles) {
    const wy = getGroundHeight(wx, wz);
    const pg = new THREE.Group();
    pg.position.set(wx, wy, wz);
    pg.rotation.y = ry;
    const stack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.88, 0.72), fwMat);
    stack.position.y = 0.44;
    stack.castShadow = true;
    stack.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 0.78), snowMat);
    cap.position.y = 0.94;
    ctx.snowMeshes.push(cap);
    pg.add(stack, cap);
    group.add(pg);
  }

  ctx.scene.add(group);
}

export function buildPropsAndEnvironment(ctx: WorldContext, tex: TextureBundle) {
  const staticStart = ctx.scene.children.length;
  buildHorsePaddock(ctx, tex);
  buildCourtyardBonfire(ctx, tex);
  buildWoodenSleigh(ctx, tex);
  buildHadenViewpoint(ctx, tex);
  buildVillageSignposts(ctx, tex);
  buildLampPosts(ctx, tex);
  buildVillageFences(ctx, tex);
  batchStaticObjects(ctx.scene.children.slice(staticStart), ctx, 'BatchedStaticProps');
  buildRiverBoardwalk(ctx, tex);
  buildVegetation(ctx, tex);
}
