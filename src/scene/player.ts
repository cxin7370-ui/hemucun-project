import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getGroundHeight, ISLAND_RADIUS, isInsideIsland, isInsideRiver } from './terrain';
import { CameraMode, SeatConfig, WorldContext } from './types';

export class PlayerController {
  public mode: CameraMode = 'diorama';
  public position = new THREE.Vector3(-6.2, 1.0, 20.6);
  public yaw = -0.45; // Facing NW across Hemu Bridge initially
  public pitch = -0.12;
  public seated: SeatConfig | null = null;

  private velocityY = 0;
  private onGround = true;
  private keys = new Set<string>();
  private dragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private thirdDist = 5.4;

  private avatar: THREE.Group;
  private leftLeg: THREE.Object3D;
  private rightLeg: THREE.Object3D;
  private leftArm: THREE.Object3D;
  private rightArm: THREE.Object3D;
  private walkPhase = 0;

  public orbitControls: OrbitControls;
  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private ctx: WorldContext;
  private onSeatChange: (seat: SeatConfig | null) => void;

  constructor(
    ctx: WorldContext,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    onSeatChange: (seat: SeatConfig | null) => void
  ) {
    this.ctx = ctx;
    this.camera = camera;
    this.domElement = domElement;
    this.onSeatChange = onSeatChange;

    // 1. OrbitControls for Diorama Mode
    this.orbitControls = new OrbitControls(camera, domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.06;
    this.orbitControls.maxPolarAngle = Math.PI * 0.48;
    this.orbitControls.minDistance = 12;
    this.orbitControls.maxDistance = 185;
    this.resetDioramaCamera();

    // 2. Stylized Winter-Parka Traveler Avatar (1.72m tall)
    const built = this.buildAvatar();
    this.avatar = built.root;
    this.leftLeg = built.leftLeg;
    this.rightLeg = built.rightLeg;
    this.leftArm = built.leftArm;
    this.rightArm = built.rightArm;
    this.position.y = this.sampleWalkableHeight(this.position.x, this.position.z);
    this.avatar.position.copy(this.position);
    ctx.scene.add(this.avatar);

    this.bindEvents();
  }

  private buildAvatar() {
    const root = new THREE.Group();
    root.name = 'TravelerAvatar';

    const parkaMat = new THREE.MeshStandardMaterial({ color: '#b53a2e', roughness: 0.78 });
    const furMat = new THREE.MeshStandardMaterial({ color: '#f2eadc', roughness: 0.94 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#273542', roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#452b18', roughness: 0.82 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f2c9a6', roughness: 0.7 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#e6a93b', roughness: 0.9 });
    const packMat = new THREE.MeshStandardMaterial({ color: '#6b492e', roughness: 0.85 });

    // Legs with hip pivot at y=0.72
    const makeLeg = (sx: number) => {
      const piv = new THREE.Group();
      piv.position.set(sx, 0.72, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.56, 7), pantsMat);
      leg.position.y = -0.28;
      leg.castShadow = true;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.26), bootMat);
      boot.position.set(0, -0.62, 0.04);
      boot.castShadow = true;
      piv.add(leg, boot);
      return piv;
    };
    const leftLeg = makeLeg(-0.12);
    const rightLeg = makeLeg(0.12);
    root.add(leftLeg, rightLeg);

    // Parka Torso + Fur Hem
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.66, 9), parkaMat);
    torso.position.y = 1.04;
    torso.castShadow = true;
    root.add(torso);
    const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.275, 0.1, 9), furMat);
    hem.position.y = 0.73;
    root.add(hem);

    // Cozy Scarf + Backpack
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 12), scarfMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.36;
    root.add(scarf);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), packMat);
    pack.position.set(0, 1.08, -0.24);
    pack.castShadow = true;
    root.add(pack);

    // Arms
    const makeArm = (sx: number) => {
      const piv = new THREE.Group();
      piv.position.set(sx, 1.3, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.5, 7), parkaMat);
      arm.position.y = -0.24;
      arm.castShadow = true;
      const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), furMat);
      mitten.position.y = -0.5;
      piv.add(arm, mitten);
      return piv;
    };
    const leftArm = makeArm(-0.26);
    const rightArm = makeArm(0.26);
    root.add(leftArm, rightArm);

    // Head + Warm Beanie with Pom-Pom
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skinMat);
    head.position.y = 1.54;
    head.castShadow = true;
    root.add(head);
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: '#2b5d7a', roughness: 0.9 })
    );
    beanie.position.y = 1.56;
    root.add(beanie);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), furMat);
    pom.position.y = 1.77;
    root.add(pom);

    return { root, leftLeg, rightLeg, leftArm, rightArm };
  }

  public resetDioramaCamera() {
    this.camera.position.set(8, 56, 102);
    this.orbitControls.target.set(1.5, 5.2, 2.5);
    this.orbitControls.update();
  }

  public focusDioramaOn(x: number, z: number, dist = 17) {
    if (this.seated) this.standUp();
    this.mode = 'diorama';
    this.orbitControls.enabled = true;
    this.avatar.visible = true;
    const y = getGroundHeight(x, z);
    this.orbitControls.target.set(x, y + 2.2, z);
    this.camera.position.set(x + dist * 0.72, y + dist * 0.62 + 3.5, z + dist * 0.85);
    this.orbitControls.update();
  }

  public setMode(newMode: CameraMode) {
    if (this.seated && newMode === 'diorama') {
      this.standUp();
    }
    this.mode = newMode;
    this.orbitControls.enabled = newMode === 'diorama';
    this.avatar.visible = newMode !== 'first';

    if (newMode !== 'first' && document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }
    if (newMode === 'diorama') {
      this.resetDioramaCamera();
    } else {
      // Clamp pitch smoothly when entering walk modes
      this.pitch = Math.max(-0.6, Math.min(0.45, this.pitch));
    }
  }

  public teleport(x: number, z: number, yaw?: number, targetMode?: CameraMode) {
    if (this.seated) this.standUp();
    this.position.set(x, this.sampleWalkableHeight(x, z), z);
    this.velocityY = 0;
    if (yaw !== undefined) this.yaw = yaw;
    this.pitch = -0.06;
    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.yaw;
    if (targetMode) {
      this.setMode(targetMode);
    } else if (this.mode === 'diorama') {
      this.setMode('third');
    }
  }

  public enterSeat(seat: SeatConfig) {
    this.seated = seat;
    if (this.mode === 'diorama') {
      this.setMode('first');
    }
    // Orient yaw/pitch toward seat's lookAt target
    const dir = seat.lookAt.clone().sub(seat.seatPos).normalize();
    this.yaw = Math.atan2(dir.x, dir.z);
    this.pitch = Math.asin(Math.max(-0.85, Math.min(0.85, dir.y)));
    this.avatar.visible = false;
    this.onSeatChange(seat);
  }

  public standUp() {
    if (!this.seated) return;
    const exit = this.seated.exitPos;
    this.position.set(exit.x, this.sampleWalkableHeight(exit.x, exit.z), exit.z);
    this.seated = null;
    this.avatar.visible = this.mode !== 'first';
    this.onSeatChange(null);
  }

  public sampleWalkableHeight(x: number, z: number): number {
    let h = getGroundHeight(x, z);
    for (const surf of this.ctx.walkableSurfaces) {
      const sh = surf.getHeight(x, z);
      if (sh !== null && sh > h) {
        h = sh;
      }
    }
    return h;
  }

  private resolveCollisions(nx: number, nz: number, curY: number): [number, number] {
    let x = nx;
    let z = nz;
    const playerR = 0.36;

    // 1. Keep player on the real exhibition disc
    if (!isInsideIsland(x, z, 2.5)) {
      const ang = Math.atan2(z, x);
      const maxR = Math.min(Math.hypot(x, z) - 0.5, ISLAND_RADIUS - 3.0);
      x = Math.cos(ang) * maxR;
      z = Math.sin(ang) * maxR;
    }

    // 2. Keep player out of deep river unless walking across any Hemu bridge deck!
    const onBridge = this.ctx.walkableSurfaces.some((s) => s.id.endsWith('_deck') && s.getHeight(x, z) !== null);
    if (!onBridge && isInsideRiver(x, z)) {
      return [this.position.x, this.position.z];
    }

    // 3. Allow climbing up to real Haden Viewpoint (y ≈ 14.05) while staying off outer cliff edge
    if (getGroundHeight(x, z) > 22.0) {
      return [this.position.x, this.position.z];
    }

    // 4. Box & Cylinder colliders
    for (const c of this.ctx.colliders) {
      if (!c.enabled) continue;
      if (curY + 1.6 < c.minY || curY > c.maxY) continue;

      if (c.type === 'box') {
        const clampedX = Math.max(c.minX, Math.min(x, c.maxX));
        const clampedZ = Math.max(c.minZ, Math.min(z, c.maxZ));
        const dx = x - clampedX;
        const dz = z - clampedZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < playerR * playerR) {
          const d = Math.sqrt(dSq);
          if (d > 0.0001) {
            const push = playerR - d;
            x += (dx / d) * push;
            z += (dz / d) * push;
          } else {
            // Inside box fallback: push out along smallest penetration
            const penL = Math.abs(x - c.minX);
            const penR = Math.abs(c.maxX - x);
            const penT = Math.abs(z - c.minZ);
            const penB = Math.abs(c.maxZ - z);
            const m = Math.min(penL, penR, penT, penB);
            if (m === penL) x = c.minX - playerR;
            else if (m === penR) x = c.maxX + playerR;
            else if (m === penT) z = c.minZ - playerR;
            else z = c.maxZ + playerR;
          }
        }
      } else {
        const dx = x - c.x;
        const dz = z - c.z;
        const minD = c.radius + playerR;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.00001) {
          const d = Math.sqrt(dSq);
          x = c.x + (dx / d) * minD;
          z = c.z + (dz / d) * minD;
        }
      }
    }

    return [x, z];
  }

  private bindEvents() {
    window.addEventListener('keydown', (e) => {
      const k = e.code;
      this.keys.add(k);
      if (this.seated && (k === 'KeyW' || k === 'KeyA' || k === 'KeyS' || k === 'KeyD' || k === 'Space' || k === 'Escape')) {
        this.standUp();
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });

    this.domElement.addEventListener('mousedown', (e) => {
      if (this.mode === 'diorama') return;
      if (e.button === 0) {
        this.dragging = true;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
      }
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });

    // Optional double-click PointerLock in first-person mode
    this.domElement.addEventListener('dblclick', () => {
      if (this.mode === 'first' && document.pointerLockElement !== this.domElement) {
        this.domElement.requestPointerLock?.();
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (this.mode === 'diorama') return;
      const locked = document.pointerLockElement === this.domElement;
      if (!locked && !this.dragging) return;
      const dx = locked ? e.movementX : e.clientX - this.lastMouseX;
      const dy = locked ? e.movementY : e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;

      const sens = locked ? 0.0024 : 0.0042;
      this.yaw -= dx * sens;
      this.pitch = Math.max(-1.15, Math.min(1.05, this.pitch - dy * sens));
    });

    this.domElement.addEventListener(
      'wheel',
      (e) => {
        if (this.mode === 'third') {
          this.thirdDist = Math.max(3.0, Math.min(9.5, this.thirdDist + e.deltaY * 0.004));
        }
      },
      { passive: true }
    );
  }

  public update(dt: number) {
    if (this.mode === 'diorama') {
      this.orbitControls.update();
      return;
    }

    if (this.seated) {
      this.camera.position.lerp(this.seated.seatPos, Math.min(1, dt * 8));
      const lookDir = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.lookAt(this.camera.position.clone().add(lookDir));
      return;
    }

    // 1. Movement input relative to camera yaw
    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;

    const moving = moveForward !== 0 || moveRight !== 0;
    const speed = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 8.2 : 4.6;

    if (moving) {
      const len = Math.hypot(moveForward, moveRight);
      const nf = moveForward / len;
      const nr = moveRight / len;
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const rightX = -Math.cos(this.yaw);
      const rightZ = Math.sin(this.yaw);

      const dx = (fwdX * nf + rightX * nr) * speed * dt;
      const dz = (fwdZ * nf + rightZ * nr) * speed * dt;

      const [rx, rz] = this.resolveCollisions(this.position.x + dx, this.position.z + dz, this.position.y);
      this.position.x = rx;
      this.position.z = rz;

      // Rotate avatar toward movement direction in third-person
      if (this.mode === 'third') {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.avatar.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.avatar.rotation.y += diff * Math.min(1, dt * 11);
      } else {
        this.avatar.rotation.y = this.yaw;
      }

      this.walkPhase += dt * (speed * 2.1);
      const swing = Math.sin(this.walkPhase) * 0.52;
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.7;
      this.rightArm.rotation.x = swing * 0.7;
    } else {
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.leftArm.rotation.x *= 0.85;
      this.rightArm.rotation.x *= 0.85;
    }

    // 2. Gravity, Jumping & Smooth Terrain/Stairs/Bridge Snapping
    const floorH = this.sampleWalkableHeight(this.position.x, this.position.z);
    if (this.onGround && this.keys.has('Space')) {
      this.velocityY = 5.4;
      this.onGround = false;
    }
    this.velocityY -= 16.5 * dt;
    this.position.y += this.velocityY * dt;
    if (this.position.y <= floorH) {
      this.position.y = floorH;
      this.velocityY = 0;
      this.onGround = true;
    } else if (this.onGround && this.position.y - floorH < 0.45) {
      this.position.y = floorH;
    }

    this.avatar.position.copy(this.position);

    // 3. Camera Placement for First-Person vs Third-Person
    if (this.mode === 'first') {
      const eyePos = new THREE.Vector3(
        this.position.x,
        this.position.y + 1.58 + (moving ? Math.sin(this.walkPhase * 2) * 0.035 : 0),
        this.position.z
      );
      this.camera.position.copy(eyePos);
      const lookDir = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.lookAt(eyePos.clone().add(lookDir));
    } else {
      // Third-person smooth trailing spring camera
      const target = new THREE.Vector3(this.position.x, this.position.y + 1.48, this.position.z);
      const horiz = Math.cos(this.pitch) * this.thirdDist;
      const desired = new THREE.Vector3(
        target.x - Math.sin(this.yaw) * horiz,
        Math.max(getGroundHeight(target.x - Math.sin(this.yaw) * horiz, target.z - Math.cos(this.yaw) * horiz) + 0.6, target.y - Math.sin(this.pitch) * this.thirdDist + 0.8),
        target.z - Math.cos(this.yaw) * horiz
      );
      this.camera.position.lerp(desired, Math.min(1, dt * 10));
      this.camera.lookAt(target);
    }
  }
}
