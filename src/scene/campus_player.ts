import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { getGroundHeight, ISLAND_RADIUS, isInsideIsland } from './campus_terrain';
import { CameraMode, SeatConfig, WorldContext } from './types';

export class CampusPlayerController {
  public mode: CameraMode = 'diorama';
  public position = new THREE.Vector3(10.0, 1.0, 52.0); // Start right outside Tuanjielu Main Gate!
  public yaw = Math.PI; // Facing North into campus
  public pitch = -0.08;
  public seated: SeatConfig | null = null;

  private velocityY = 0;
  private onGround = true;
  private keys = new Set<string>();
  private dragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private thirdDist = 6.4;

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

    this.orbitControls = new OrbitControls(camera, domElement);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.06;
    this.orbitControls.maxPolarAngle = Math.PI * 0.48;
    this.orbitControls.minDistance = 12;
    this.orbitControls.maxDistance = 210;
    this.resetDioramaCamera();

    const built = this.buildAvatar();
    this.avatar = built.root;
    this.leftLeg = built.leftLeg;
    this.rightLeg = built.rightLeg;
    this.leftArm = built.leftArm;
    this.rightArm = built.rightArm;
    this.position.y = this.sampleWalkableHeight(this.position.x, this.position.z);
    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.yaw;
    ctx.scene.add(this.avatar);

    this.bindEvents();
  }

  private buildAvatar() {
    const root = new THREE.Group();
    root.name = 'CampusStudentAvatar';

    const jacketMat = new THREE.MeshStandardMaterial({ color: '#296b75', roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#f2eadc', roughness: 0.88 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#2c3844', roughness: 0.85 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: '#eae6de', roughness: 0.78 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#f2c9a6', roughness: 0.7 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#e6a23c', roughness: 0.88 });
    const packMat = new THREE.MeshStandardMaterial({ color: '#5c4132', roughness: 0.84 });

    const makeLeg = (sx: number) => {
      const piv = new THREE.Group();
      piv.position.set(sx, 0.72, 0);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.56, 7), pantsMat);
      leg.position.y = -0.28;
      leg.castShadow = true;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.26), shoeMat);
      shoe.position.set(0, -0.62, 0.04);
      shoe.castShadow = true;
      piv.add(leg, shoe);
      return piv;
    };
    const leftLeg = makeLeg(-0.12);
    const rightLeg = makeLeg(0.12);
    root.add(leftLeg, rightLeg);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 0.66, 9), jacketMat);
    torso.position.y = 1.04;
    torso.castShadow = true;
    root.add(torso);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.055, 6, 12), scarfMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 1.36;
    root.add(collar);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), packMat);
    pack.position.set(0, 1.08, -0.24);
    pack.castShadow = true;
    root.add(pack);

    const makeArm = (sx: number) => {
      const piv = new THREE.Group();
      piv.position.set(sx, 1.3, 0);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.065, 0.5, 7), jacketMat);
      arm.position.y = -0.24;
      arm.castShadow = true;
      const cuff = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 5), trimMat);
      cuff.position.y = -0.5;
      piv.add(arm, cuff);
      return piv;
    };
    const leftArm = makeArm(-0.26);
    const rightArm = makeArm(0.26);
    root.add(leftArm, rightArm);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), skinMat);
    head.position.y = 1.54;
    head.castShadow = true;
    root.add(head);

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58),
      new THREE.MeshStandardMaterial({ color: '#242930', roughness: 0.85 })
    );
    hair.position.y = 1.56;
    root.add(hair);

    return { root, leftLeg, rightLeg, leftArm, rightArm };
  }

  public resetDioramaCamera() {
    // Signature hemucun-project jewel-box 3/4 hero framing of the entire circular exhibition disc!
    this.camera.position.set(34, 68, 118);
    this.orbitControls.target.set(0, 3.8, -2);
    this.orbitControls.update();
  }

  public focusDioramaOn(x: number, z: number, dist = 24) {
    if (this.seated) this.standUp();
    this.mode = 'diorama';
    this.orbitControls.enabled = true;
    this.avatar.visible = true;
    const y = getGroundHeight(x, z);
    this.orbitControls.target.set(x, y + 3.0, z);
    this.camera.position.set(x + dist * 0.72, y + dist * 0.64 + 4.5, z + dist * 0.86);
    this.orbitControls.update();
  }

  public setMode(newMode: CameraMode) {
    if (this.seated && newMode === 'diorama') this.standUp();
    this.mode = newMode;
    this.orbitControls.enabled = newMode === 'diorama';
    this.avatar.visible = newMode !== 'first';

    if (newMode !== 'first' && document.pointerLockElement === this.domElement) {
      document.exitPointerLock();
    }
    if (newMode === 'diorama') {
      this.resetDioramaCamera();
    } else {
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
    if (this.mode === 'diorama') this.setMode('first');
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
      if (sh !== null && sh > h) h = sh;
    }
    return h;
  }

  private resolveCollisions(nx: number, nz: number, curY: number): [number, number] {
    let x = nx;
    let z = nz;
    const playerR = 0.42;

    if (!isInsideIsland(x, z, 2.5)) {
      const ang = Math.atan2(z, x);
      const maxR = Math.min(Math.hypot(x, z) - 0.5, ISLAND_RADIUS - 3.0);
      x = Math.cos(ang) * maxR;
      z = Math.sin(ang) * maxR;
    }

    for (const col of this.ctx.colliders) {
      if (!col.enabled) continue;
      if (curY + 1.6 < col.minY || curY > col.maxY) continue;
      if (col.type === 'box') {
        const cx = Math.max(col.minX, Math.min(x, col.maxX));
        const cz = Math.max(col.minZ, Math.min(z, col.maxZ));
        const dx = x - cx;
        const dz = z - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < playerR * playerR) {
          const d = Math.sqrt(dSq);
          if (d > 1e-4) {
            const push = playerR - d;
            x += (dx / d) * push;
            z += (dz / d) * push;
          } else {
            const dl = Math.abs(x - col.minX);
            const dr = Math.abs(col.maxX - x);
            const dt = Math.abs(z - col.minZ);
            const db = Math.abs(col.maxZ - z);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) x = col.minX - playerR;
            else if (m === dr) x = col.maxX + playerR;
            else if (m === dt) z = col.minZ - playerR;
            else z = col.maxZ + playerR;
          }
        }
      }
    }
    return [x, z];
  }

  private bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (this.seated && ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        this.standUp();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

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
    window.addEventListener('mousemove', (e) => {
      if (this.mode === 'diorama') return;
      if (document.pointerLockElement === this.domElement) {
        this.yaw -= e.movementX * 0.0024;
        this.pitch = Math.max(-1.05, Math.min(0.85, this.pitch - e.movementY * 0.0022));
      } else if (this.dragging) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.yaw -= dx * 0.0052;
        this.pitch = Math.max(-1.05, Math.min(0.85, this.pitch - dy * 0.0044));
      }
    });
    this.domElement.addEventListener(
      'wheel',
      (e) => {
        if (this.mode === 'third') {
          this.thirdDist = Math.max(3.2, Math.min(18.0, this.thirdDist + e.deltaY * 0.008));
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
      const lookDir = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.position.copy(this.seated.seatPos);
      this.camera.lookAt(this.seated.seatPos.clone().add(lookDir));
      return;
    }

    let moveF = 0;
    let moveR = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveF += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveF -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveR += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveR -= 1;

    const moving = moveF !== 0 || moveR !== 0;
    const speed = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 13.5 : 7.8) * dt;

    if (moving) {
      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      const rightX = -Math.cos(this.yaw);
      const rightZ = Math.sin(this.yaw);
      let dx = fwdX * moveF + rightX * moveR;
      let dz = fwdZ * moveF + rightZ * moveR;
      const len = Math.hypot(dx, dz) || 1;
      dx = (dx / len) * speed;
      dz = (dz / len) * speed;

      const [rx, rz] = this.resolveCollisions(this.position.x + dx, this.position.z + dz, this.position.y);
      this.position.x = rx;
      this.position.z = rz;
      this.walkPhase += dt * (this.keys.has('ShiftLeft') ? 12 : 8.5);
    }

    // Gravity & Jump
    const groundY = this.sampleWalkableHeight(this.position.x, this.position.z);
    if (this.onGround && this.keys.has('Space')) {
      this.velocityY = 6.5;
      this.onGround = false;
    }
    this.velocityY -= 18.0 * dt;
    this.position.y += this.velocityY * dt;
    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocityY = 0;
      this.onGround = true;
    }

    // Animate student avatar
    this.avatar.position.copy(this.position);
    this.avatar.rotation.y = this.yaw;
    const swing = moving ? Math.sin(this.walkPhase) * 0.52 : 0;
    this.leftLeg.rotation.x = swing;
    this.rightLeg.rotation.x = -swing;
    this.leftArm.rotation.x = -swing * 0.7;
    this.rightArm.rotation.x = swing * 0.7;

    // Position Camera
    if (this.mode === 'first') {
      const eye = new THREE.Vector3(this.position.x, this.position.y + 1.62, this.position.z);
      const dir = new THREE.Vector3(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch)
      );
      this.camera.position.copy(eye);
      this.camera.lookAt(eye.clone().add(dir));
    } else {
      const target = new THREE.Vector3(this.position.x, this.position.y + 1.55, this.position.z);
      const camX = target.x - Math.sin(this.yaw) * Math.cos(this.pitch) * this.thirdDist;
      const camY = Math.max(groundY + 1.1, target.y - Math.sin(this.pitch) * this.thirdDist + 1.6);
      const camZ = target.z - Math.cos(this.yaw) * Math.cos(this.pitch) * this.thirdDist;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(target);
    }
  }
}
