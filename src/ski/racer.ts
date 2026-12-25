import * as THREE from 'three';
import { BoardId, CostumeId } from './i18n';

interface CostumePalette {
  jacket: string;
  trim: string;
  pants: string;
  scarf: string;
  hat: string;
  hatStyle: 'fur' | 'pointed' | 'helmet' | 'beanie';
  goggles: boolean;
}

const COSTUMES: Record<CostumeId, CostumePalette> = {
  tuva: {
    jacket: '#6e452a',
    trim: '#efe3cf',
    pants: '#2c2927',
    scarf: '#d9932e',
    hat: '#4d321f',
    hatStyle: 'fur',
    goggles: false,
  },
  kazakh: {
    jacket: '#b8292f',
    trim: '#f2c75c',
    pants: '#222b38',
    scarf: '#f6d068',
    hat: '#9e1f26',
    hatStyle: 'pointed',
    goggles: false,
  },
  jike: {
    jacket: '#ee6a24',
    trim: '#fff4e6',
    pants: '#1e2c3a',
    scarf: '#263849',
    hat: '#202a36',
    hatStyle: 'helmet',
    goggles: true,
  },
  aurora: {
    jacket: '#2d8bb5',
    trim: '#f0f7fc',
    pants: '#223344',
    scarf: '#f2b840',
    hat: '#1f5e7d',
    hatStyle: 'beanie',
    goggles: true,
  },
};

export interface SkierVisual {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  gearPivot: THREE.Group;
  scarfTail: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  boardId: BoardId;
  costumeId: CostumeId;
  updatePose: (
    dt: number,
    elapsed: number,
    steer: number,
    isJumping: boolean,
    airTime: number,
    isDucking: boolean,
    speedNorm: number
  ) => void;
}

export function buildSkierVisual(costumeId: CostumeId, boardId: BoardId): SkierVisual {
  const pal = COSTUMES[costumeId];
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const gearPivot = new THREE.Group();
  root.add(gearPivot, bodyPivot);

  const jacketMat = new THREE.MeshStandardMaterial({ color: pal.jacket, roughness: 0.72, flatShading: true });
  const trimMat = new THREE.MeshStandardMaterial({ color: pal.trim, roughness: 0.86, flatShading: true });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pal.pants, roughness: 0.82 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: pal.scarf, roughness: 0.78 });
  const hatMat = new THREE.MeshStandardMaterial({ color: pal.hat, roughness: 0.76, flatShading: true });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f2c8a4', roughness: 0.68 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#2b2420', roughness: 0.7 });
  const goggleMat = new THREE.MeshStandardMaterial({
    color: '#ffba42',
    emissive: '#ff8a1e',
    emissiveIntensity: 0.3,
    roughness: 0.15,
    metalness: 0.65,
  });

  // 1. Ski / Board Gear
  if (boardId === 'snowboard') {
    const boardMat = new THREE.MeshStandardMaterial({ color: '#f3b83e', roughness: 0.35, metalness: 0.2 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#1b3545', roughness: 0.4 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 2.05), boardMat);
    deck.position.y = 0.05;
    deck.castShadow = true;
    const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.06, 8), boardMat);
    nose.position.set(0, 0.07, -1.02);
    nose.rotation.x = 0.18;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.06, 8), boardMat);
    tail.position.set(0, 0.07, 1.02);
    tail.rotation.x = -0.18;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.068, 1.6), stripeMat);
    stripe.position.y = 0.052;
    gearPivot.add(deck, nose, tail, stripe);
  } else {
    const isFur = boardId === 'fur_ski';
    const skiMat = new THREE.MeshStandardMaterial({
      color: isFur ? '#9b6b3e' : '#e6493a',
      roughness: isFur ? 0.92 : 0.32,
      metalness: isFur ? 0.0 : 0.25,
    });
    const furEdgeMat = new THREE.MeshStandardMaterial({ color: '#dccab0', roughness: 0.95 });
    const w = isFur ? 0.24 : 0.15;
    const len = isFur ? 2.28 : 2.15;
    for (const sx of [-0.22, 0.22]) {
      const ski = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, len), skiMat);
      ski.position.set(sx, 0.04, 0);
      ski.castShadow = true;
      gearPivot.add(ski);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.28), isFur ? furEdgeMat : skiMat);
      tip.position.set(sx, 0.11, -len * 0.5 - 0.08);
      tip.rotation.x = 0.42;
      gearPivot.add(tip);
    }
  }

  // 2. Legs & Boots
  const stanceAngle = boardId === 'snowboard' ? 0.55 : 0;
  bodyPivot.rotation.y = stanceAngle;

  for (const sx of [-0.17, 0.17]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.62, 7), pantsMat);
    leg.position.set(sx, 0.44, 0);
    leg.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.2, 0.3), bootMat);
    boot.position.set(sx, 0.15, -0.03);
    boot.castShadow = true;
    bodyPivot.add(leg, boot);
  }

  // 3. Torso / Ethnic Coat
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.78, 8), jacketMat);
  torso.position.y = 1.08;
  torso.castShadow = true;
  bodyPivot.add(torso);

  const hem = new THREE.Mesh(new THREE.CylinderGeometry(0.325, 0.34, 0.13, 8), trimMat);
  hem.position.y = 0.72;
  bodyPivot.add(hem);

  // Ethnic Sash / Belt
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.3, 0.1, 8), scarfMat);
  belt.position.y = 0.94;
  bodyPivot.add(belt);

  // Flowing Scarf Collar + Animated Tail
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 6, 12), scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.46;
  bodyPivot.add(collar);

  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.68), scarfMat);
  scarfTail.position.set(0.08, 1.42, 0.34);
  bodyPivot.add(scarfTail);

  // 4. Arms & Poles
  const poleMat = new THREE.MeshStandardMaterial({
    color: boardId === 'fur_ski' ? '#7a4f2b' : '#dfe7ee',
    roughness: boardId === 'fur_ski' ? 0.9 : 0.35,
  });

  const makeArm = (sx: number, withPole: boolean, longStaff = false) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 1.38, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.56, 7), jacketMat);
    arm.position.y = -0.24;
    arm.castShadow = true;
    const glove = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), trimMat);
    glove.position.y = -0.52;
    piv.add(arm, glove);

    if (withPole) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(longStaff ? 0.036 : 0.018, longStaff ? 0.036 : 0.016, longStaff ? 2.15 : 1.38, 6),
        poleMat
      );
      pole.position.set(0, -0.5, 0.32);
      pole.rotation.x = 0.72;
      piv.add(pole);
    }
    return piv;
  };

  const leftArm = makeArm(-0.34, boardId === 'ski', false);
  const rightArm = makeArm(0.34, boardId === 'ski' || boardId === 'fur_ski', boardId === 'fur_ski');
  bodyPivot.add(leftArm, rightArm);

  // 5. Head & Ethnic / Alpine Headwear
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), skinMat);
  head.position.y = 1.66;
  head.castShadow = true;
  bodyPivot.add(head);

  if (pal.hatStyle === 'fur') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.26, 0.14, 9), trimMat);
    brim.position.y = 1.76;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.18, 9), hatMat);
    crown.position.y = 1.88;
    bodyPivot.add(brim, crown);
  } else if (pal.hatStyle === 'pointed') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.25, 0.1, 9), trimMat);
    brim.position.y = 1.74;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.42, 8), hatMat);
    cone.position.y = 1.98;
    const tassel = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), scarfMat);
    tassel.position.y = 2.2;
    bodyPivot.add(brim, cone, tassel);
  } else if (pal.hatStyle === 'helmet') {
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.235, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hatMat
    );
    helmet.position.y = 1.68;
    bodyPivot.add(helmet);
  } else {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.225, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hatMat
    );
    beanie.position.y = 1.68;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), trimMat);
    pom.position.y = 1.93;
    bodyPivot.add(beanie, pom);
  }

  if (pal.goggles) {
    const gog = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.12), goggleMat);
    gog.position.set(0, 1.68, -0.18);
    bodyPivot.add(gog);
  }

  // Contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.75, 16),
    new THREE.MeshBasicMaterial({ color: '#1b3545', transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  let smoothLean = 0;
  let smoothDuck = 0;

  const updatePose = (
    dt: number,
    elapsed: number,
    steer: number,
    isJumping: boolean,
    airTime: number,
    isDucking: boolean,
    speedNorm: number
  ) => {
    smoothLean += (steer - smoothLean) * Math.min(1, dt * 11);
    smoothDuck += ((isDucking ? 1 : 0) - smoothDuck) * Math.min(1, dt * 14);

    // Carving body tilt + board edge angle
    gearPivot.rotation.z = -smoothLean * 0.32;
    gearPivot.rotation.y = -smoothLean * 0.22;
    bodyPivot.rotation.z = -smoothLean * 0.36;

    // Aerodynamic crouch / duck under overhead banner gates
    bodyPivot.scale.y = 1 - smoothDuck * 0.36;
    bodyPivot.rotation.x = -0.14 - smoothDuck * 0.45 - speedNorm * 0.12;
    bodyPivot.position.y = -smoothDuck * 0.08;

    // Midair spin / grab trick
    if (isJumping) {
      const spin = boardId === 'snowboard' ? Math.sin(Math.min(airTime * 4.5, Math.PI)) * 0.75 : 0;
      bodyPivot.rotation.y = stanceAngle + spin;
      gearPivot.rotation.x = 0.22;
      leftArm.rotation.z = -0.75;
      rightArm.rotation.z = 0.75;
    } else {
      bodyPivot.rotation.y = stanceAngle - smoothLean * 0.18;
      gearPivot.rotation.x = 0;
      const swing = Math.sin(elapsed * (7 + speedNorm * 6)) * 0.24;
      leftArm.rotation.x = swing - smoothDuck * 0.5;
      rightArm.rotation.x = -swing - smoothDuck * 0.5;
      leftArm.rotation.z = -0.22 - Math.abs(smoothLean) * 0.2;
      rightArm.rotation.z = 0.22 + Math.abs(smoothLean) * 0.2;
    }

    // Scarf fluttering dynamically with speed
    scarfTail.rotation.x = 0.15 + Math.sin(elapsed * (10 + speedNorm * 14)) * 0.18;
    scarfTail.rotation.y = Math.cos(elapsed * 8) * 0.16 - smoothLean * 0.35;
  };

  return {
    root,
    bodyPivot,
    gearPivot,
    scarfTail,
    leftArm,
    rightArm,
    boardId,
    costumeId,
    updatePose,
  };
}
