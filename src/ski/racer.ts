import * as THREE from 'three';
import { BoardId, CostumeId } from './i18n';

interface CostumeStyle {
  jacket: string;
  jacketAccent: string;
  trim: string;
  pants: string;
  scarf: string;
  hat: string;
  hair: string;
  hatStyle: 'tuva_fur' | 'kazakh_plume' | 'helmet' | 'pom_beanie';
  goggles: boolean;
  goggleColor: string;
  backpack: boolean;
}

const COSTUMES: Record<CostumeId, CostumeStyle> = {
  tuva: {
    jacket: '#8b5634',
    jacketAccent: '#c4833e',
    trim: '#f7efe1',
    pants: '#3a3330',
    scarf: '#d9483b',
    hat: '#633c24',
    hair: '#2a1d17',
    hatStyle: 'tuva_fur',
    goggles: false,
    goggleColor: '#ffba42',
    backpack: false,
  },
  kazakh: {
    jacket: '#c92e3b',
    jacketAccent: '#f2c14e',
    trim: '#fff6e3',
    pants: '#2c3547',
    scarf: '#f5c754',
    hat: '#a82230',
    hair: '#241915',
    hatStyle: 'kazakh_plume',
    goggles: false,
    goggleColor: '#ffd166',
    backpack: false,
  },
  jike: {
    jacket: '#f26a2e',
    jacketAccent: '#fff6eb',
    trim: '#ffffff',
    pants: '#243447',
    scarf: '#2c4660',
    hat: '#f4f7fa',
    hair: '#3b281e',
    hatStyle: 'helmet',
    goggles: true,
    goggleColor: '#38d3f2',
    backpack: true,
  },
  aurora: {
    jacket: '#3594c9',
    jacketAccent: '#eaf6fc',
    trim: '#ffffff',
    pants: '#283d52',
    scarf: '#f7c548',
    hat: '#236e9c',
    hair: '#2c2019',
    hatStyle: 'pom_beanie',
    goggles: true,
    goggleColor: '#ffb74d',
    backpack: true,
  },
};

export interface SkierVisual {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  gearPivot: THREE.Group;
  headGroup: THREE.Group;
  scarfTailL: THREE.Mesh;
  scarfTailR: THREE.Mesh;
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
    speedNorm: number,
    isLobby?: boolean
  ) => void;
}

/**
 * Builds a charming, toy-diorama stylized 3D skier facing -Z (downhill).
 * Proportions: expressive rounded head with glossy eyes & rosy cheeks, quilted parka with
 * fluffy trim, authentic ethnic headwear (Tuva earflap fur hat / Kazakh plume hat / alpine helmet),
 * and accurately oriented snowboard / twin skis / Altay ancient fur skis.
 */
export function buildSkierVisual(costumeId: CostumeId, boardId: BoardId, badgeColor?: string): SkierVisual {
  const st = COSTUMES[costumeId];
  const root = new THREE.Group();
  const gearPivot = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(gearPivot, bodyPivot);

  const jacketMat = new THREE.MeshStandardMaterial({ color: st.jacket, roughness: 0.62 });
  const accentMat = new THREE.MeshStandardMaterial({ color: st.jacketAccent, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: st.trim, roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: st.pants, roughness: 0.78 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: st.scarf, roughness: 0.74 });
  const hatMat = new THREE.MeshStandardMaterial({ color: st.hat, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: st.hair, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#ffdfc4', roughness: 0.62 });
  const cheekMat = new THREE.MeshStandardMaterial({ color: '#ff8f8f', roughness: 0.7 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.12, metalness: 0.1 });
  const eyeShineMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#332924', roughness: 0.65 });
  const goggleMat = new THREE.MeshStandardMaterial({
    color: st.goggleColor,
    emissive: st.goggleColor,
    emissiveIntensity: 0.22,
    roughness: 0.1,
    metalness: 0.65,
  });
  const goggleFrameMat = new THREE.MeshStandardMaterial({ color: '#222a35', roughness: 0.45 });

  // 1. Ski / Board Equipment (oriented cleanly along -Z forward)
  const isSnowboard = boardId === 'snowboard';
  if (isSnowboard) {
    const deckMat = new THREE.MeshStandardMaterial({ color: '#f6c144', roughness: 0.3, metalness: 0.15 });
    const noseMat = new THREE.MeshStandardMaterial({ color: '#e85d3f', roughness: 0.35 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.055, 1.85), deckMat);
    deck.position.y = 0.05;
    deck.castShadow = true;
    gearPivot.add(deck);

    for (const sz of [-0.94, 0.94]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.055, 12), noseMat);
      tip.position.set(0, 0.075, sz);
      tip.rotation.x = sz < 0 ? 0.22 : -0.22;
      gearPivot.add(tip);
    }
    const centerStripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.062, 1.45), accentMat);
    centerStripe.position.y = 0.054;
    gearPivot.add(centerStripe);
  } else {
    const isFur = boardId === 'fur_ski';
    const skiMat = new THREE.MeshStandardMaterial({
      color: isFur ? '#9e6b3f' : '#e64b42',
      roughness: isFur ? 0.88 : 0.28,
      metalness: isFur ? 0.0 : 0.2,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: isFur ? '#eadbc2' : '#ffffff',
      roughness: isFur ? 0.92 : 0.3,
    });
    const w = isFur ? 0.23 : 0.15;
    const len = isFur ? 2.15 : 2.05;
    for (const sx of [-0.21, 0.21]) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, len), skiMat);
      plank.position.set(sx, 0.04, 0);
      plank.castShadow = true;
      gearPivot.add(plank);

      const tip = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, 0.048, 0.32), tipMat);
      tip.position.set(sx, 0.11, -len * 0.5 - 0.08);
      tip.rotation.x = 0.45;
      gearPivot.add(tip);

      if (isFur) {
        const furStrip = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.025, len * 0.85), trimMat);
        furStrip.position.set(sx, 0.015, 0.04);
        gearPivot.add(furStrip);
      }
    }
  }

  // 2. Boots & Legs (properly aligned for snowboard front/back vs skis side-by-side!)
  const stanceRotY = isSnowboard ? 0.72 : 0;
  bodyPivot.rotation.y = stanceRotY;

  const legOffsets: Array<[number, number]> = isSnowboard
    ? [
        [-0.17, 0.02],
        [0.17, -0.02],
      ]
    : [
        [-0.18, 0],
        [0.18, 0],
      ];

  for (const [lx, lz] of legOffsets) {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.34, 6, 10), pantsMat);
    leg.position.set(lx, 0.42, lz);
    leg.castShadow = true;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.32), bootMat);
    boot.position.set(lx, 0.15, lz - 0.03);
    boot.castShadow = true;
    const bootCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.08, 10), trimMat);
    bootCuff.position.set(lx, 0.26, lz);
    bodyPivot.add(leg, boot, bootCuff);
  }

  // 3. Cute Rounded Quilted Parka / Ethnic Coat
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.4, 8, 14), jacketMat);
  torso.position.y = 0.98;
  torso.scale.set(1.04, 1.0, 0.92);
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Fluffy lower hem + ethnic trim band
  const coatSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.35, 0.28, 14), jacketMat);
  coatSkirt.position.y = 0.72;
  bodyPivot.add(coatSkirt);

  const furHem = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.055, 8, 16), trimMat);
  furHem.rotation.x = Math.PI / 2;
  furHem.position.y = 0.6;
  bodyPivot.add(furHem);

  // Decorative embroidered front placket & waist sash
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.08), accentMat);
  placket.position.set(0, 0.94, -0.25);
  bodyPivot.add(placket);

  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.305, 0.1, 14), scarfMat);
  sash.position.y = 0.86;
  bodyPivot.add(sash);

  // Cozy Scarf Collar + Dual Flowing Tails
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.075, 8, 16), scarfMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.32;
  bodyPivot.add(collar);

  const scarfTailL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.56), scarfMat);
  scarfTailL.position.set(0.12, 1.28, 0.3);
  const scarfTailR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.44), accentMat);
  scarfTailR.position.set(-0.08, 1.25, 0.26);
  bodyPivot.add(scarfTailL, scarfTailR);

  // Cute Mini Backpack (for alpine resort outfits)
  if (st.backpack) {
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.18), accentMat);
    pack.position.set(0, 1.0, 0.29);
    pack.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.06), hatMat);
    pocket.position.set(0, 0.9, 0.39);
    bodyPivot.add(pack, pocket);
  }

  // 4. Rounded Arms + Fluffy Cuffs + Mittens + Ski Poles
  const poleMat = new THREE.MeshStandardMaterial({
    color: boardId === 'fur_ski' ? '#7a4b26' : '#dce6ef',
    roughness: boardId === 'fur_ski' ? 0.88 : 0.3,
  });

  const makeArm = (sx: number, withPole: boolean, isLongStaff: boolean) => {
    const piv = new THREE.Group();
    piv.position.set(sx, 1.24, 0);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.32, 6, 10), jacketMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 10), trimMat);
    cuff.position.y = -0.37;
    const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), scarfMat);
    mitten.position.y = -0.46;
    piv.add(sleeve, cuff, mitten);

    if (withPole) {
      const len = isLongStaff ? 2.15 : 1.32;
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(isLongStaff ? 0.032 : 0.017, isLongStaff ? 0.034 : 0.015, len, 7),
        poleMat
      );
      pole.position.set(0, -0.45, 0.28);
      pole.rotation.x = 0.68;
      const basket = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 6, 12), accentMat);
      basket.position.set(0, -0.92, 0.68);
      basket.rotation.x = Math.PI / 2 + 0.68;
      piv.add(pole, basket);
    }
    return piv;
  };

  const leftArm = makeArm(-0.31, boardId === 'ski', false);
  const rightArm = makeArm(0.31, boardId === 'ski' || boardId === 'fur_ski', boardId === 'fur_ski');
  bodyPivot.add(leftArm, rightArm);

  // 5. Expressive Cute Chibi Head (facing -Z!)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);
  bodyPivot.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), skinMat);
  head.scale.set(1.03, 0.96, 0.98);
  head.castShadow = true;
  headGroup.add(head);

  // Cute Hair Cap tilted BACK (+Z) via positive X rotation so the entire front face & glossy eyes are 100% clear!
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.292, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.54),
    hairMat
  );
  hairCap.rotation.x = 0.62;
  hairCap.position.set(0, 0.02, 0.04);
  headGroup.add(hairCap);

  // Cute curved hair sideburns framing the cheeks
  for (const sx of [-0.24, 0.24]) {
    const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.13, 5, 8), hairMat);
    lock.position.set(sx, -0.02, -0.02);
    headGroup.add(lock);
  }

  // Glossy Eyes + Specular Sparkles + Rosy Cheeks (on -Z front face!)
  for (const ex of [-0.095, 0.095]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), eyeMat);
    eye.position.set(ex, 0.005, -0.258);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), eyeShineMat);
    shine.position.set(ex + 0.013, 0.022, -0.292);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), cheekMat);
    cheek.scale.set(1.25, 0.68, 0.36);
    cheek.position.set(ex * 1.55, -0.062, -0.236);
    headGroup.add(eye, shine, cheek);
  }
  // Cute tiny smile
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 10, Math.PI), eyeMat);
  smile.position.set(0, -0.075, -0.262);
  smile.rotation.z = Math.PI;
  headGroup.add(smile);

  // Distinct Ethnic / Resort Headwear
  if (st.hatStyle === 'tuva_fur') {
    const brim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.085, 8, 16), trimMat);
    brim.rotation.x = Math.PI / 2;
    brim.position.y = 0.14;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.24, 12), hatMat);
    crown.position.y = 0.28;
    const jewel = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), accentMat);
    jewel.position.set(0, 0.42, 0);
    // Cute fur earflaps
    for (const sx of [-0.27, 0.27]) {
      const flap = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 5, 8), trimMat);
      flap.position.set(sx, -0.02, 0.02);
      headGroup.add(flap);
    }
    headGroup.add(brim, crown, jewel);
  } else if (st.hatStyle === 'kazakh_plume') {
    const furBand = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.075, 8, 16), trimMat);
    furBand.rotation.x = Math.PI / 2;
    furBand.position.y = 0.15;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.44, 12), hatMat);
    cone.position.y = 0.36;
    const goldBand = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 14), accentMat);
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = 0.28;
    // Iconic traditional fluffy white owl-feather plume (үкі) on top!
    for (let p = 0; p < 3; p++) {
      const feather = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.2, 6), trimMat);
      feather.position.set((p - 1) * 0.04, 0.62, (p === 1 ? -0.02 : 0.02));
      feather.rotation.z = (p - 1) * -0.28;
      headGroup.add(feather);
    }
    headGroup.add(furBand, cone, goldBand);
  } else if (st.hatStyle === 'helmet') {
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hatMat
    );
    shell.position.y = 0.03;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.46), jacketMat);
    stripe.position.set(0, 0.2, 0.02);
    headGroup.add(shell, stripe);
  } else {
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hatMat
    );
    beanie.position.y = 0.04;
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 16), trimMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = 0.12;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), trimMat);
    pom.position.y = 0.37;
    headGroup.add(beanie, cuff, pom);
  }

  // Glossy Ski Goggles (worn on forehead in alpine styles so cute eyes stay visible!)
  if (st.goggles) {
    const gogFrame = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.12), goggleFrameMat);
    gogFrame.position.set(0, 0.16, -0.25);
    gogFrame.rotation.x = -0.22;
    const gogLens = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.1, 0.04), goggleMat);
    gogLens.position.set(0, 0.16, -0.3);
    gogLens.rotation.x = -0.22;
    headGroup.add(gogFrame, gogLens);
  }

  // Optional floating overhead indicator diamond for P1 / P2 / AI identification in races
  if (badgeColor) {
    const marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: badgeColor })
    );
    marker.position.set(0, 2.48, 0);
    marker.name = 'racerMarker';
    root.add(marker);
  }

  // Soft Ground Contact Shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.82, 20),
    new THREE.MeshBasicMaterial({ color: '#395b70', transparent: true, opacity: 0.24, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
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
    speedNorm: number,
    isLobby = false
  ) => {
    smoothLean += (steer - smoothLean) * Math.min(1, dt * 10);
    smoothDuck += ((isDucking ? 1 : 0) - smoothDuck) * Math.min(1, dt * 13);

    const marker = root.getObjectByName('racerMarker');
    if (marker) {
      marker.rotation.y = elapsed * 2.5;
      marker.position.y = 2.48 + Math.sin(elapsed * 4.5) * 0.08;
    }

    if (isLobby) {
      // Friendly breathing + cheerful gentle wave toward camera!
      gearPivot.rotation.set(0, 0, 0);
      bodyPivot.scale.set(1, 1, 1);
      bodyPivot.position.y = Math.sin(elapsed * 2.6) * 0.025;
      bodyPivot.rotation.set(0, stanceRotY * 0.45, Math.sin(elapsed * 1.4) * 0.03);
      headGroup.rotation.set(Math.sin(elapsed * 1.8) * 0.04, Math.sin(elapsed * 1.1) * 0.14, 0);
      leftArm.rotation.set(0, 0, -0.26 + Math.sin(elapsed * 2.2) * 0.05);
      // Cute subtle wave on right hand when not holding long pole
      rightArm.rotation.set(0, 0, 0.26 + Math.sin(elapsed * 3.0) * 0.08);
      scarfTailL.rotation.set(0.18 + Math.sin(elapsed * 3.5) * 0.1, 0, 0);
      scarfTailR.rotation.set(0.15 + Math.cos(elapsed * 3.2) * 0.1, 0, 0);
      return;
    }

    // Active Skiing Carving & Tuck Physics
    gearPivot.rotation.z = -smoothLean * 0.28;
    gearPivot.rotation.y = -smoothLean * 0.18;
    bodyPivot.rotation.z = -smoothLean * 0.34;
    bodyPivot.scale.y = 1 - smoothDuck * 0.38;
    bodyPivot.rotation.x = -0.14 - smoothDuck * 0.48 - speedNorm * 0.1;
    bodyPivot.position.y = -smoothDuck * 0.08;
    headGroup.rotation.set(smoothDuck * 0.22, -smoothLean * 0.2, 0);

    if (isJumping) {
      const spin = isSnowboard ? Math.sin(Math.min(airTime * 4.2, Math.PI)) * 0.85 : 0;
      bodyPivot.rotation.y = stanceRotY + spin;
      gearPivot.rotation.x = 0.22;
      leftArm.rotation.z = -0.92;
      rightArm.rotation.z = 0.92;
    } else {
      bodyPivot.rotation.y = stanceRotY - smoothLean * 0.16;
      gearPivot.rotation.x = 0;
      const swing = Math.sin(elapsed * (6 + speedNorm * 5)) * 0.22;
      leftArm.rotation.x = swing - smoothDuck * 0.5;
      rightArm.rotation.x = -swing - smoothDuck * 0.5;
      leftArm.rotation.z = -0.24 - Math.abs(smoothLean) * 0.22;
      rightArm.rotation.z = 0.24 + Math.abs(smoothLean) * 0.22;
    }

    scarfTailL.rotation.x = 0.2 + Math.sin(elapsed * (9 + speedNorm * 10)) * 0.18;
    scarfTailL.rotation.y = -smoothLean * 0.3;
    scarfTailR.rotation.x = 0.18 + Math.cos(elapsed * (8 + speedNorm * 9)) * 0.16;
    scarfTailR.rotation.y = -smoothLean * 0.25;
  };

  return {
    root,
    bodyPivot,
    gearPivot,
    headGroup,
    scarfTailL,
    scarfTailR,
    leftArm,
    rightArm,
    boardId,
    costumeId,
    updatePose,
  };
}
