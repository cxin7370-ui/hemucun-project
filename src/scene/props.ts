import * as THREE from 'three';
import { TextureBundle } from './textures';
import { getGroundHeight, isInsideIsland, isInsideRiver, riverCenterX } from './terrain';
import { Season, TimeOfDay, WorldContext } from './types';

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

/** Builds the fenced horse paddock with water trough & haystacks (H2 pick!) */
function buildHorsePaddock(ctx: WorldContext, tex: TextureBundle) {
  const group = new THREE.Group();
  group.name = 'HorsePaddockH2';
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  // Fenced paddock right beside Hero Cabin 1 (West Bank: x ∈ [-28.5, -19.5], z ∈ [-1.5, 7.5])
  const x0 = -28.5,
    x1 = -19.5,
    z0 = -1.5,
    z1 = 7.5;
  addFenceSegment(group, ctx, logMat, snowMat, x0, z0, x1, z0);
  addFenceSegment(group, ctx, logMat, snowMat, x1, z0, x1, z1 - 2.2); // leave open gate gap on east side!
  addFenceSegment(group, ctx, logMat, snowMat, x0, z1, x1, z1);
  addFenceSegment(group, ctx, logMat, snowMat, x0, z0, x0, z1);

  // Carved wooden water trough (饮水槽 H2!)
  const tx = -22.2,
    tz = 2.2;
  const ty = getGroundHeight(tx, tz);
  const trough = new THREE.Group();
  trough.position.set(tx, ty, tz);
  trough.rotation.y = 0.25;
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
    [-26.4, 0.6, 1.0],
    [-26.8, 2.7, 0.8],
  ]) {
    const hy = getGroundHeight(hx, hz);
    const hay = new THREE.Mesh(new THREE.ConeGeometry(1.05 * hs, 1.45 * hs, 9), hayMat);
    hay.position.set(hx, hy + 0.7 * hs, hz);
    hay.castShadow = true;
    group.add(hay);
    const hSnow = new THREE.Mesh(new THREE.ConeGeometry(0.95 * hs, 0.65 * hs, 9), snowMat);
    hSnow.position.set(hx, hy + 1.15 * hs, hz);
    group.add(hSnow);
    ctx.snowMeshes.push(hSnow);
  }

  // Two stylized Altay horses inside the paddock (white + warm chestnut)
  group.add(
    buildStylizedHorse(ctx, {
      id: 'horse_white',
      x: -23.8,
      z: 3.1,
      rotY: 1.15,
      coatColor: '#ebe6dc',
      maneColor: '#cfc5b4',
      grazing: true,
    })
  );
  group.add(
    buildStylizedHorse(ctx, {
      id: 'horse_chestnut',
      x: -25.2,
      z: 5.2,
      rotY: 0.45,
      coatColor: '#7a4526',
      maneColor: '#2e1a0e',
      grazing: false,
    })
  );

  ctx.scene.add(group);
}

/** Builds the Village Courtyard Snow Bonfire & 4 Log Benches (F1 + F2 + F3 pick!) */
function buildCourtyardBonfire(ctx: WorldContext, tex: TextureBundle) {
  const bx = -5.5;
  const bz = 14.5;
  const by = getGroundHeight(bx, bz);

  const group = new THREE.Group();
  group.name = 'SnowBonfirePlaza';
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

/** Builds parked wooden horse sleigh (H5) near Hemu Bridge */
function buildWoodenSleigh(ctx: WorldContext, tex: TextureBundle) {
  const sx = -4.2,
    sz = 1.6;
  const sy = getGroundHeight(sx, sz);
  const sleigh = new THREE.Group();
  sleigh.position.set(sx, sy, sz);
  sleigh.rotation.y = 0.65;

  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.8 });
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.78 });
  const rugMat = new THREE.MeshStandardMaterial({ map: tex.shyrdakRug, roughness: 0.9 });

  // Twin curved wooden runners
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
  // Slatted timber bed + backrest + ethnic blanket seat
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
        '冬季民俗',
        '马拉爬犁（雪橇）',
        '禾木冬季积雪深达一米，马拉爬犁是图瓦人祖辈沿用的雪地交通工具。爬犁铺上厚实的花毡羊皮褥，铃声清脆穿行于白桦林与木屋巷陌之间。'
      );
    },
  });

  ctx.scene.add(sleigh);
}

/** Builds Haden Viewpoint Overlook Deck & Bench on NW Hill (x=-28, z=-18) */
function buildHadenViewpoint(ctx: WorldContext, tex: TextureBundle) {
  const vx = -28,
    vz = -18;
  const vy = getGroundHeight(vx, vz);
  const deck = new THREE.Group();
  deck.position.set(vx, vy, vz);
  deck.rotation.y = 0.72;

  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.82 });
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  const plat = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.24, 4.2), plankMat);
  plat.position.y = 0.25;
  plat.castShadow = true;
  plat.receiveShadow = true;
  deck.add(plat);

  // Stilts underneath for hillside fit
  for (const sx of [-2.5, 2.5]) {
    for (const sz of [-1.8, 1.8]) {
      const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 7), logMat);
      stilt.position.set(sx, -0.8, sz);
      deck.add(stilt);
    }
  }

  // Front overlook railing facing SE toward entire Hemu Village
  const railZ = 2.0;
  for (let i = 0; i <= 4; i++) {
    const px = -2.6 + i * 1.3;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.05, 0.12), logMat);
    post.position.set(px, 0.85, railZ);
    deck.add(post);
  }
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.09, 0.12), logMat);
  topRail.position.set(0, 1.35, railZ);
  deck.add(topRail);
  const railSnow = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.08, 0.15), snowMat);
  railSnow.position.set(0, 1.43, railZ);
  deck.add(railSnow);
  ctx.snowMeshes.push(railSnow);

  // Viewing bench
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.52), plankMat);
  bench.position.set(0, 0.78, 0.45);
  bench.castShadow = true;
  deck.add(bench);

  // Rustic Timber Viewing Pavilion Canopy (哈登观景凉亭屋盖)
  for (const sx of [-2.35, 2.35]) {
    for (const sz of [-1.55, 1.55]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 2.85, 7), logMat);
      col.position.set(sx, 1.72, sz);
      col.castShadow = true;
      deck.add(col);
    }
  }
  const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(3.85, 1.35, 4), plankMat);
  pavRoof.rotation.y = Math.PI * 0.25;
  pavRoof.position.set(0, 3.72, 0);
  pavRoof.castShadow = true;
  deck.add(pavRoof);
  const pavSnow = new THREE.Mesh(new THREE.ConeGeometry(3.92, 0.88, 4), snowMat);
  pavSnow.rotation.y = Math.PI * 0.25;
  pavSnow.position.set(0, 4.02, 0);
  deck.add(pavSnow);
  ctx.snowMeshes.push(pavSnow);

  // Walkable surface
  ctx.walkableSurfaces.push({
    id: 'haden_viewpoint_deck',
    getHeight: (x, z) => {
      if (Math.hypot(x - vx, z - vz) < 3.4) {
        return Math.max(vy + 0.38, getGroundHeight(x, z));
      }
      return null;
    },
  });

  // X3: Sit on Haden Viewpoint Bench overlooking whole village
  ctx.interactables.push({
    id: 'haden_sit',
    position: new THREE.Vector3(vx, vy + 1.1, vz),
    radius: 3.0,
    getLabel: () => '在哈登观景台落座俯瞰全村',
    onInteract: () => {
      ctx.enterSeat({
        id: 'haden_seat',
        label: '正在哈登观景台俯瞰禾木村全景',
        seatPos: new THREE.Vector3(vx + 0.4, vy + 1.65, vz + 0.4),
        lookAt: new THREE.Vector3(2, 2.5, 8),
        exitPos: new THREE.Vector3(vx + 2.2, vy + 0.3, vz + 2.2),
      });
    },
  });

  ctx.scene.add(deck);
}

/** Builds Hemu River Scenic Wooden Boardwalk (禾木沿河木栈道) along the west bank */
function buildRiverBoardwalk(ctx: WorldContext, tex: TextureBundle) {
  const group = new THREE.Group();
  group.name = 'HemuRiverBoardwalk';
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.84 });
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.86 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  // Runs along west riverbank from z = -14 south to z = 26 (skipping the bridge junction z ∈ [5.5, 10.5])
  const segments: Array<[number, number]> = [
    [-13, 5.2],
    [10.8, 25.5],
  ];
  for (const [zStart, zEnd] of segments) {
    const steps = Math.round((zEnd - zStart) / 1.15);
    for (let i = 0; i < steps; i++) {
      const z = zStart + (i + 0.5) * ((zEnd - zStart) / steps);
      const rx = riverCenterX(z) - 5.45;
      const ry = getGroundHeight(rx, z);
      const nextZ = z + 0.8;
      const nextX = riverCenterX(nextZ) - 5.45;
      const angle = Math.atan2(nextX - rx, nextZ - z);

      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.12, 1.02), plankMat);
      plank.position.set(rx, ry + 0.16, z);
      plank.rotation.y = angle;
      plank.castShadow = true;
      plank.receiveShadow = true;
      group.add(plank);

      // Riverside safety railing post every 2 steps
      if (i % 2 === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.96, 6), logMat);
        post.position.set(rx + 0.78, ry + 0.56, z);
        post.castShadow = true;
        group.add(post);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.075, 6, 5), snowMat);
        cap.scale.set(1.1, 0.5, 1.1);
        cap.position.set(rx + 0.78, ry + 1.06, z);
        group.add(cap);
        ctx.snowMeshes.push(cap);
      }
    }
  }
  ctx.scene.add(group);
}

/** Builds Rustic Wooden Direction Signposts (禾木风物指路牌) at Main Street & Bridge Plaza */
function buildVillageSignposts(ctx: WorldContext, tex: TextureBundle) {
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const signMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.78 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  const posts: Array<{ x: number; z: number; title: string; body: string }> = [
    {
      x: -7.4,
      z: 9.8,
      title: '禾木桥头路标',
      body: '向东过禾木老木桥 → 东岸白桦林与河畔茶屋；向西沿主街 → 百年图瓦火炉老屋与雪地马厩；向南 → 篝火广场；向西北登山步道 → 哈登观景台。',
    },
    {
      x: -17.5,
      z: -6.5,
      title: '哈登观景台登山口',
      body: '沿西北缓坡步道向上行进即可抵达哈登观景台凉亭，清晨在此可俯瞰整个禾木村的炊烟晨雾与北侧阿勒泰雪山。',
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

    // Three staggered wooden arrow boards
    const angles = [0.2, -1.35, 2.1];
    angles.forEach((ang, idx) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.2, 0.06), signMat);
      board.position.set(Math.cos(ang) * 0.34, 1.98 - idx * 0.28, Math.sin(ang) * 0.34);
      board.rotation.y = -ang;
      board.castShadow = true;
      g.add(board);
    });

    ctx.interactables.push({
      id: `sign_${Math.round(sp.x)}_${Math.round(sp.z)}`,
      position: new THREE.Vector3(sp.x, sy + 1.3, sp.z),
      radius: 2.6,
      getLabel: () => `查看路标 · ${sp.title}`,
      onInteract: () => ctx.showInfoCard('村落导览', sp.title, sp.body),
    });

    ctx.scene.add(g);
  }
}

/** Builds warm wooden village lamp posts along roads & bridgehead */
function buildLampPosts(ctx: WorldContext, tex: TextureBundle) {
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe4a8',
    emissive: '#ffaa44',
    emissiveIntensity: 0.8,
    roughness: 0.2,
  });
  ctx.windowGlowMaterials.push(bulbMat);

  const spots: Array<[number, number]> = [
    [-8.8, 10.2],
    [-9.5, 19.5],
    [11.2, 11.2],
    [13.5, 2.2],
    [-8.5, -2.5],
    [15.8, 18.5],
  ];
  const lampLights: THREE.PointLight[] = [];

  for (const [lx, lz] of spots) {
    const ly = getGroundHeight(lx, lz);
    const g = new THREE.Group();
    g.position.set(lx, ly, lz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.1, 7), logMat);
    post.position.y = 1.55;
    post.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.08), logMat);
    arm.position.set(0.28, 2.95, 0);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.26, 6), bulbMat);
    lantern.position.set(0.55, 2.78, 0);
    g.add(post, arm, lantern);

    const pt = new THREE.PointLight('#ffba66', 0, 11, 1.8);
    pt.position.set(0.55, 2.68, 0);
    g.add(pt);
    lampLights.push(pt);
    ctx.scene.add(g);
  }

  ctx.timeListeners.push((timeOfDay: TimeOfDay) => {
    const intensity = timeOfDay === 'night' ? 7.5 : timeOfDay === 'sunset' ? 3.8 : timeOfDay === 'dawn' ? 2.4 : 0;
    for (const l of lampLights) l.intensity = intensity;
  });
}

/**
 * Dual Vegetation System:
 * 1. Layered Siberian Spruces (西伯利亚云杉) with independent winter snow-cap layers
 * 2. Altay White Birches (阿勒泰白桦林) with lenticel white bark & 4-season dynamic canopies
 * 3. Spring/Summer Alpine Wildflowers
 */
function buildVegetation(ctx: WorldContext, tex: TextureBundle) {
  const vegGroup = new THREE.Group();
  vegGroup.name = 'HemuVegetation';

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4d3320', roughness: 0.9 });
  const spruceMat = new THREE.MeshStandardMaterial({ color: '#275337', roughness: 0.85, flatShading: true });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f4f8fc', roughness: 0.82, flatShading: true });

  const birchBarkMat = new THREE.MeshStandardMaterial({ map: tex.birchBark, roughness: 0.85 });
  const birchFoliageMat = new THREE.MeshStandardMaterial({ color: '#f0b835', roughness: 0.82, flatShading: true });
  const birchWinterFrostMat = new THREE.MeshStandardMaterial({ color: '#eaf2f8', roughness: 0.86, flatShading: true });

  const birchCanopies: THREE.Object3D[] = [];
  const birchFrostTwigs: THREE.Object3D[] = [];

  // Avoid placing trees on cabins, bridge, bonfire, paddock, or roads
  const keepClearSpots: Array<[number, number, number]> = [
    [-14.5, 6.5, 7.2], // Hero 1
    [24.5, 11.5, 7.2], // Hero 2 (Tea House cleanly east of Hemu Bridge!)
    [-24.0, 3.0, 6.5], // Horse paddock
    [-5.5, 14.5, 5.2], // Bonfire
    [riverCenterX(8), 8, 8.2], // Bridge + east/west plazas
    [-28, -18, 4.8], // Viewpoint
    [-24.5, 21.0, 5.8],
    [-11.0, 25.5, 5.8],
    [-12.0, -9.5, 5.6],
    [2.5, -17.5, 5.8],
    [18.5, -6.5, 5.6],
    [28.5, 24.5, 5.8],
  ];

  const isSpotClear = (x: number, z: number, minEdge = 3.5) => {
    if (!isInsideIsland(x, z, minEdge)) return false;
    if (isInsideRiver(x, z)) return false;
    for (const [cx, cz, r] of keepClearSpots) {
      if (Math.hypot(x - cx, z - cz) < r) return false;
    }
    return true;
  };

  // 1. Siberian Spruce Trees (framing snow mountain foothills & village rim like user's ref!)
  const spruceGroup = new THREE.Group();
  let sprucePlaced = 0;
  for (let i = 0; i < 240 && sprucePlaced < 88; i++) {
    const angle = hash(i * 1.73) * Math.PI * 2;
    // Bias more spruces toward northern mountain slopes & outer island ring
    const isMountain = i < 120;
    const x = isMountain ? (hash(i * 3.1) - 0.5) * 92 : Math.cos(angle) * (31 + hash(i * 5.7) * 21);
    const z = isMountain ? -14 - hash(i * 4.3) * 28 : Math.sin(angle) * (31 + hash(i * 6.1) * 21);
    if (!isSpotClear(x, z, 3.0)) continue;
    const y = getGroundHeight(x, z);
    if (y > 19.5) continue;

    const scale = 0.85 + hash(i * 9.1) * 0.85;
    const tree = new THREE.Group();
    tree.position.set(x, y - 0.1, z);
    tree.rotation.y = hash(i * 2.4) * Math.PI * 2;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 1.3 * scale, 6), trunkMat);
    trunk.position.y = 0.65 * scale;
    trunk.castShadow = true;
    tree.add(trunk);

    const tiers = [
      { y: 1.9, r: 1.55, h: 2.1 },
      { y: 3.15, r: 1.25, h: 1.9 },
      { y: 4.25, r: 0.92, h: 1.7 },
      { y: 5.15, r: 0.58, h: 1.35 },
    ];
    for (const t of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r * scale, t.h * scale, 7), spruceMat);
      cone.position.y = t.y * scale;
      cone.castShadow = true;
      cone.receiveShadow = true;
      tree.add(cone);

      // Independent winter snow cap cone perched on each tier!
      const sCone = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.78 * scale, t.h * 0.52 * scale, 7), snowMat);
      sCone.position.y = (t.y + t.h * 0.28) * scale;
      tree.add(sCone);
      ctx.snowMeshes.push(sCone);
    }

    spruceGroup.add(tree);
    sprucePlaced++;
  }
  vegGroup.add(spruceGroup);

  // 2. Altay White Birch Groves (clustered along Hemu Riverbanks & East Bank!)
  let birchPlaced = 0;
  for (let i = 0; i < 160 && birchPlaced < 42; i++) {
    const z = -18 + hash(i * 2.91 + 10) * 62;
    const side = i % 3 === 0 ? -1 : 1;
    const rx = riverCenterX(z);
    const x = rx + side * (5.8 + hash(i * 7.13 + 3) * 18.5);
    if (!isSpotClear(x, z, 4.2)) continue;
    const y = getGroundHeight(x, z);
    if (y > 8.5) continue;

    const scale = 0.85 + hash(i * 4.4) * 0.55;
    const birch = new THREE.Group();
    birch.position.set(x, y - 0.08, z);

    // Multi-stem slender white trunks (1 or 2 slightly leaning stems!)
    const stems = i % 2 === 0 ? 2 : 1;
    for (let s = 0; s < stems; s++) {
      const h = (4.8 + hash(i + s * 13) * 2.0) * scale;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * scale, 0.13 * scale, h, 7), birchBarkMat);
      const leanX = (s === 0 ? 0.06 : -0.1) * (hash(i + s) + 0.5);
      const leanZ = (hash(i * 2 + s) - 0.5) * 0.14;
      trunk.position.set(leanX * h * 0.5, h * 0.5, leanZ * h * 0.5);
      trunk.rotation.set(leanZ, 0, -leanX);
      trunk.castShadow = true;
      birch.add(trunk);

      const topPos = new THREE.Vector3(leanX * h, h, leanZ * h);

      // Leafy 3-season canopy (3 overlapping faceted foliage blobs)
      const canopy = new THREE.Group();
      canopy.position.copy(topPos);
      for (let b = 0; b < 3; b++) {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry((0.95 + b * 0.18) * scale, 1), birchFoliageMat);
        blob.position.set((b - 1) * 0.45 * scale, (b === 1 ? 0.45 : -0.15) * scale, ((b % 2) - 0.5) * 0.4 * scale);
        blob.castShadow = true;
        canopy.add(blob);
      }
      birch.add(canopy);
      birchCanopies.push(canopy);

      // Winter delicate frost-dusted bare twig clusters!
      const twigs = new THREE.Group();
      twigs.position.copy(topPos);
      for (let t = 0; t < 4; t++) {
        const a = (t / 4) * Math.PI * 2 + s;
        const br = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.042, 1.35 * scale, 5), birchBarkMat);
        br.position.set(Math.cos(a) * 0.35 * scale, 0.2 * scale, Math.sin(a) * 0.35 * scale);
        br.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
        twigs.add(br);
      }
      const frost = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52 * scale, 0), birchWinterFrostMat);
      frost.scale.set(1.2, 0.45, 1.2);
      frost.position.y = 0.35 * scale;
      twigs.add(frost);
      birch.add(twigs);
      birchFrostTwigs.push(twigs);
    }

    vegGroup.add(birch);
    birchPlaced++;
  }

  // 3. Spring & Summer Alpine Wildflower Clusters
  const flowerCount = 140;
  const flowerGeo = new THREE.DodecahedronGeometry(0.14, 0);
  const flowerMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
  const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, flowerCount);
  const fDummy = new THREE.Object3D();
  const fColors = [new THREE.Color('#ffd84d'), new THREE.Color('#b68cf0'), new THREE.Color('#ffffff'), new THREE.Color('#ff8fa3')];
  for (let i = 0; i < flowerCount; i++) {
    const a = hash(i * 4.17) * Math.PI * 2;
    const r = 6 + hash(i * 8.31) * 38;
    const fx = Math.cos(a) * r;
    const fz = Math.sin(a) * r;
    if (!isSpotClear(fx, fz, 5) || fz < -12) {
      fDummy.scale.set(0, 0, 0);
    } else {
      const fy = getGroundHeight(fx, fz);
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

  // Dynamic Season Listener for Vegetation!
  const applyVegSeason = (season: Season) => {
    const isWinter = season === 'winter';
    spruceMat.color.set(
      season === 'winter' ? '#244d34' : season === 'autumn' ? '#2c5433' : season === 'spring' ? '#367042' : '#1f5a30'
    );
    birchFoliageMat.color.set(
      season === 'autumn' ? '#f0ac2b' : season === 'spring' ? '#95cf53' : '#4fa347'
    );
    for (const c of birchCanopies) c.visible = !isWinter;
    for (const t of birchFrostTwigs) t.visible = isWinter;
    flowers.visible = season === 'spring' || season === 'summer';
  };
  applyVegSeason('winter');
  ctx.seasonListeners.push(applyVegSeason);

  ctx.scene.add(vegGroup);
}

/** Yard fences enclosing Hero Cabin 1 & Hero Cabin 2 courtyards */
function buildVillageFences(ctx: WorldContext, tex: TextureBundle) {
  const group = new THREE.Group();
  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.85 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.84 });

  // Rustic wooden yard fence behind/beside Hero Cabin 1
  addFenceSegment(group, ctx, logMat, snowMat, -19.2, 11.5, -10.5, 11.5);
  // Rustic wooden fence edging Hero Cabin 2 East Bank yard (cleanly east of bridge plaza!)
  addFenceSegment(group, ctx, logMat, snowMat, 21.5, 17.5, 30.5, 17.5);
  addFenceSegment(group, ctx, logMat, snowMat, 30.5, 17.5, 30.5, 5.5);
  addFenceSegment(group, ctx, logMat, snowMat, 21.5, 5.5, 30.5, 5.5);

  ctx.scene.add(group);
}

export function buildPropsAndEnvironment(ctx: WorldContext, tex: TextureBundle) {
  buildHorsePaddock(ctx, tex);
  buildCourtyardBonfire(ctx, tex);
  buildWoodenSleigh(ctx, tex);
  buildHadenViewpoint(ctx, tex);
  buildRiverBoardwalk(ctx, tex);
  buildVillageSignposts(ctx, tex);
  buildLampPosts(ctx, tex);
  buildVillageFences(ctx, tex);
  buildVegetation(ctx, tex);
}
