import * as THREE from 'three';
import { TextureBundle } from './textures';
import { getGroundHeight } from './terrain';
import { BoxCollider, WorldContext } from './types';

export interface CabinHandles {
  hero1DoorToggle: () => void;
  hero2DoorToggle: () => void;
  hero1Pos: THREE.Vector3;
  hero2Pos: THREE.Vector3;
  hero1FloorY: number;
  hero2FloorY: number;
}

interface CabinMaterials {
  log: THREE.MeshStandardMaterial;
  logDark: THREE.MeshStandardMaterial;
  logEnd: THREE.MeshStandardMaterial;
  plank: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  trimBlue: THREE.MeshStandardMaterial;
  trimWood: THREE.MeshStandardMaterial;
  trimPine: THREE.MeshStandardMaterial;
  snow: THREE.MeshStandardMaterial;
  glassClear: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
}

function createCabinMaterials(tex: TextureBundle): CabinMaterials {
  return {
    log: new THREE.MeshStandardMaterial({ map: tex.logWood, roughness: 0.78 }),
    logDark: new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.82 }),
    logEnd: new THREE.MeshStandardMaterial({ color: '#c89b6e', roughness: 0.85 }),
    plank: new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.82 }),
    floor: new THREE.MeshStandardMaterial({ map: tex.floorWood, roughness: 0.72 }),
    stone: new THREE.MeshStandardMaterial({ map: tex.stoneMasonry, roughness: 0.9 }),
    trimBlue: new THREE.MeshStandardMaterial({ color: '#3b7391', roughness: 0.62 }),
    trimWood: new THREE.MeshStandardMaterial({ color: '#5b371d', roughness: 0.76 }),
    trimPine: new THREE.MeshStandardMaterial({ color: '#355c47', roughness: 0.68 }),
    snow: new THREE.MeshStandardMaterial({ color: '#f6fafe', roughness: 0.82 }),
    glassClear: new THREE.MeshStandardMaterial({
      color: '#bfe3f5',
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    }),
    iron: new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.52, metalness: 0.65 }),
    brick: new THREE.MeshStandardMaterial({ color: '#8f4d3a', roughness: 0.88 }),
  };
}

/** Helper: builds a horizontal log segment along X or Z */
function addLogSegment(
  parent: THREE.Object3D,
  axis: 'x' | 'z',
  len: number,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  mat: THREE.Material,
  endMat?: THREE.Material
) {
  const geo = new THREE.CylinderGeometry(radius, radius, len, 8);
  if (axis === 'x') geo.rotateZ(Math.PI / 2);
  else geo.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, endMat ? [mat, endMat, endMat] : mat);
  mesh.position.set(cx, cy, cz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

/** Helper: adds a refined multi-pane window frame */
function addWindowFrame(
  parent: THREE.Object3D,
  w: number,
  h: number,
  trimMat: THREE.Material,
  glassMat: THREE.Material,
  pos: [number, number, number],
  rotY = 0
) {
  const wg = new THREE.Group();
  wg.position.set(...pos);
  wg.rotation.y = rotY;
  const frameT = 0.1;
  const depth = 0.38;

  // Outer 4 frame bars
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + frameT * 2, frameT, depth), trimMat);
  top.position.y = h * 0.5 + frameT * 0.5;
  const bot = new THREE.Mesh(new THREE.BoxGeometry(w + frameT * 2.4, frameT * 1.25, depth + 0.08), trimMat);
  bot.position.y = -h * 0.5 - frameT * 0.5;
  const left = new THREE.Mesh(new THREE.BoxGeometry(frameT, h + 0.02, depth), trimMat);
  left.position.x = -w * 0.5 - frameT * 0.5;
  const right = new THREE.Mesh(new THREE.BoxGeometry(frameT, h + 0.02, depth), trimMat);
  right.position.x = w * 0.5 + frameT * 0.5;
  // Cross muntins
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.08), trimMat);
  const hBar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, 0.08), trimMat);
  // Glass pane
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);

  for (const m of [top, bot, left, right, vBar, hBar]) {
    m.castShadow = true;
    wg.add(m);
  }
  wg.add(pane);
  parent.add(wg);
}

/** Helper: adds pitched wood plank roof + removable pillowy scalloped winter snow cap (matching user's ref!) */
function addPitchedRoofWithSnow(
  parent: THREE.Object3D,
  ctx: WorldContext,
  mats: CabinMaterials,
  W: number,
  D: number,
  wallTopY: number,
  ridgeH: number,
  overhangX: number,
  overhangZ: number,
  includeInteriorTrusses: boolean
) {
  const halfW = W * 0.5 + overhangX;
  const slopeLen = Math.hypot(halfW, ridgeH);
  const pitchAngle = Math.atan2(ridgeH, halfW);
  const roofLenZ = D + overhangZ * 2;

  for (const side of [-1, 1]) {
    const midX = side * halfW * 0.5;
    const midY = wallTopY + ridgeH * 0.5;

    // 1. Timber plank roof slope
    const woodRoof = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen, 0.16, roofLenZ),
      mats.plank
    );
    woodRoof.position.set(midX, midY, 0);
    woodRoof.rotation.z = -side * pitchAngle;
    woodRoof.castShadow = true;
    woodRoof.receiveShadow = true;
    parent.add(woodRoof);

    // 2. Thick pillowy winter snow cap slab (independent seasonal layer!)
    const snowGroup = new THREE.Group();
    const snowSlab = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen + 0.16, 0.32, roofLenZ + 0.16),
      mats.snow
    );
    snowSlab.position.set(midX + side * 0.05, midY + 0.22, 0);
    snowSlab.rotation.z = -side * pitchAngle;
    snowSlab.castShadow = true;
    snowSlab.receiveShadow = true;
    snowGroup.add(snowSlab);

    // Cute rounded scalloped snow drips + translucent winter icicles along lower eaves
    const eaveX = side * (halfW + 0.04);
    const eaveY = wallTopY + 0.06;
    const blobCount = Math.max(6, Math.round(roofLenZ * 1.4));
    const icicleMat = new THREE.MeshStandardMaterial({
      color: '#dff4ff',
      roughness: 0.12,
      metalness: 0.15,
      transparent: true,
      opacity: 0.78,
    });
    for (let i = 0; i < blobCount; i++) {
      const bz = -roofLenZ * 0.46 + (i / (blobCount - 1)) * (roofLenZ * 0.92);
      const r = 0.24 + ((i * 37) % 10) * 0.015;
      const blob = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), mats.snow);
      blob.scale.set(0.85, 0.72 + (i % 3) * 0.14, 1.15);
      blob.position.set(eaveX, eaveY - (i % 2) * 0.06, bz);
      blob.castShadow = true;
      snowGroup.add(blob);

      if (i % 2 === 0) {
        const icLen = 0.28 + ((i * 19) % 7) * 0.045;
        const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.035, icLen, 5), icicleMat);
        icicle.rotation.x = Math.PI;
        icicle.position.set(eaveX + side * 0.06, eaveY - 0.18 - icLen * 0.45, bz);
        snowGroup.add(icicle);
      }
    }

    parent.add(snowGroup);
    ctx.snowMeshes.push(snowGroup);
  }

  // Timber ridge beam & snow ridge cushion
  const ridgeBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, roofLenZ + 0.2, 8), mats.logDark);
  ridgeBeam.rotation.x = Math.PI / 2;
  ridgeBeam.position.set(0, wallTopY + ridgeH + 0.02, 0);
  ridgeBeam.castShadow = true;
  parent.add(ridgeBeam);

  const snowRidge = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, roofLenZ + 0.22, 8), mats.snow);
  snowRidge.rotation.x = Math.PI / 2;
  snowRidge.scale.set(1.15, 0.75, 1);
  snowRidge.position.set(0, wallTopY + ridgeH + 0.26, 0);
  parent.add(snowRidge);
  ctx.snowMeshes.push(snowRidge);

  // Gable triangles (front & back vertical wood planks closing upper triangle)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-W * 0.5, 0);
  gableShape.lineTo(W * 0.5, 0);
  gableShape.lineTo(0, ridgeH);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.22, bevelEnabled: false });
  for (const side of [-1, 1]) {
    const gable = new THREE.Mesh(gableGeo, mats.plank);
    gable.position.set(0, wallTopY, side * (D * 0.5) - (side > 0 ? 0.22 : 0));
    gable.castShadow = true;
    gable.receiveShadow = true;
    parent.add(gable);
  }

  // Small decorative attic vent window on front gable
  const ventFrame = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.28), mats.trimBlue);
  ventFrame.position.set(0, wallTopY + ridgeH * 0.44, D * 0.5 - 0.08);
  parent.add(ventFrame);
  const ventGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.46),
    new THREE.MeshStandardMaterial({
      color: '#ffcf7d',
      emissive: '#ffaa44',
      emissiveIntensity: 0.5,
      roughness: 0.3,
    })
  );
  ventGlass.position.set(0, wallTopY + ridgeH * 0.44, D * 0.5 + 0.07);
  parent.add(ventGlass);

  // Exposed interior A-frame timber roof trusses (I1 signature!)
  if (includeInteriorTrusses) {
    const trussZs = [-D * 0.26, 0, D * 0.26];
    for (const tz of trussZs) {
      // Horizontal tie beam
      const tie = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.16, 0.16), mats.logDark);
      tie.position.set(0, wallTopY + 0.05, tz);
      tie.castShadow = true;
      parent.add(tie);
      // Central king post
      const king = new THREE.Mesh(new THREE.BoxGeometry(0.14, ridgeH - 0.15, 0.14), mats.logDark);
      king.position.set(0, wallTopY + ridgeH * 0.5, tz);
      parent.add(king);
      // Diagonal struts
      for (const s of [-1, 1]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.11, ridgeH * 0.72, 0.11), mats.logDark);
        strut.position.set(s * W * 0.18, wallTopY + ridgeH * 0.32, tz);
        strut.rotation.z = s * 0.72;
        parent.add(strut);
      }
    }
    // Purlin beams running Z along roof interior
    for (const s of [-1, 1]) {
      const purlin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, D - 0.2, 6), mats.logDark);
      purlin.rotation.x = Math.PI / 2;
      purlin.position.set(s * W * 0.25, wallTopY + ridgeH * 0.46, 0);
      parent.add(purlin);
    }
  }
}

/**
 * Helper: builds an elevated wooden porch + railings + 3 walkable steps in front (+Z)
 */
function addFrontPorch(
  parent: THREE.Object3D,
  ctx: WorldContext,
  mats: CabinMaterials,
  W: number,
  D: number,
  floorY: number,
  porchDepth: number,
  stairWidth: number
) {
  const porchZStart = D * 0.5;
  const porchZCenter = porchZStart + porchDepth * 0.5;

  // Porch wooden deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.16, porchDepth), mats.floor);
  deck.position.set(0, floorY - 0.08, porchZCenter);
  deck.castShadow = true;
  deck.receiveShadow = true;
  parent.add(deck);

  // Corner stilts supporting elevated porch
  for (const sx of [-W * 0.48, -stairWidth * 0.55, stairWidth * 0.55, W * 0.48]) {
    const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, floorY + 0.6, 7), mats.logDark);
    stilt.position.set(sx, (floorY - 0.6) * 0.5, porchZStart + porchDepth - 0.14);
    stilt.castShadow = true;
    parent.add(stilt);
  }

  // Porch railings (left and right of center stairs)
  const railH = 0.88;
  for (const side of [-1, 1]) {
    const innerX = side * (stairWidth * 0.55);
    const outerX = side * (W * 0.48);
    const segLen = Math.abs(outerX - innerX);
    const midX = (innerX + outerX) * 0.5;
    const frontZ = porchZStart + porchDepth - 0.12;

    // Front posts & rails
    for (const px of [innerX, outerX]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, railH, 0.12), mats.logDark);
      post.position.set(px, floorY + railH * 0.5, frontZ);
      post.castShadow = true;
      parent.add(post);
    }
    for (const ry of [0.32, 0.84]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.08, 0.09), mats.logDark);
      rail.position.set(midX, floorY + ry, frontZ);
      rail.castShadow = true;
      parent.add(rail);
    }
    // Snow strip along front handrail
    const snowRail = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.09, 0.13), mats.snow);
    snowRail.position.set(midX, floorY + 0.91, frontZ);
    parent.add(snowRail);
    ctx.snowMeshes.push(snowRail);

    // Side railing back to cabin wall
    for (const ry of [0.32, 0.84]) {
      const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, porchDepth), mats.logDark);
      sRail.position.set(outerX, floorY + ry, porchZCenter);
      sRail.castShadow = true;
      parent.add(sRail);
    }
    // Porch roof support columns at outer front corners
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.7, 7), mats.logDark);
    col.position.set(outerX, floorY + 1.35, frontZ);
    col.castShadow = true;
    parent.add(col);
  }

  // 3 Walkable wooden stairs descending from porch front
  const stepCount = 3;
  const stepDepth = 0.34;
  for (let s = 0; s < stepCount; s++) {
    const sy = floorY - ((s + 1) / (stepCount + 0.4)) * floorY;
    const sz = porchZStart + porchDepth + (s + 0.5) * stepDepth;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(stairWidth, 0.12, stepDepth * 0.94), mats.plank);
    tread.position.set(0, sy, sz);
    tread.castShadow = true;
    tread.receiveShadow = true;
    parent.add(tread);
  }
}

/** Helper: converts a cabin-local AABB into a world BoxCollider (exact when rotY is 0, ±90°, 180°) */
function addLocalBoxCollider(
  ctx: WorldContext,
  id: string,
  origin: THREE.Vector3,
  rotY: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number
): BoxCollider {
  const corners = [
    new THREE.Vector3(minX, 0, minZ),
    new THREE.Vector3(maxX, 0, minZ),
    new THREE.Vector3(minX, 0, maxZ),
    new THREE.Vector3(maxX, 0, maxZ),
  ];
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  let wMinX = Infinity,
    wMaxX = -Infinity,
    wMinZ = Infinity,
    wMaxZ = -Infinity;
  for (const c of corners) {
    const wx = origin.x + c.x * cos + c.z * sin;
    const wz = origin.z - c.x * sin + c.z * cos;
    wMinX = Math.min(wMinX, wx);
    wMaxX = Math.max(wMaxX, wx);
    wMinZ = Math.min(wMinZ, wz);
    wMaxZ = Math.max(wMaxZ, wz);
  }
  const col: BoxCollider = {
    type: 'box',
    id,
    minX: wMinX,
    maxX: wMaxX,
    minZ: wMinZ,
    maxZ: wMaxZ,
    minY: origin.y + minY,
    maxY: origin.y + maxY,
    enabled: true,
  };
  ctx.colliders.push(col);
  return col;
}

/**
 * Builds an enterable Hero Tuvan Log Cabin.
 * - `mode === 'hearth_I1'`: Hero Cabin 1 (图瓦火炉老屋) with full I1 hard-finish + cobblestone fireplace + Altay fur skis + Shyrdak rug + armchairs + kettle!
 * - `mode === 'teahouse_empty'`: Hero Cabin 2 (河畔茶屋 · 待填充硬装版) with clean hollow log walls, exposed roof beams, river-view windows, open floor ready for future custom furnishing!
 */
function buildHeroCabin(
  ctx: WorldContext,
  tex: TextureBundle,
  mats: CabinMaterials,
  opts: {
    id: string;
    name: string;
    x: number;
    z: number;
    rotY: number; // Must be multiple of PI/2 for razor-sharp AABB door colliders
    W: number;
    D: number;
    mode: 'hearth_I1' | 'teahouse_empty';
  }
): { toggleDoor: () => void; floorWorldY: number; worldPos: THREE.Vector3 } {
  const { id, name, x, z, rotY, W, D, mode } = opts;
  // Sample center & all 4 rotated corners so terrain slope NEVER pokes into the interior floor!
  const halfR = Math.max(W, D) * 0.55;
  const baseY = Math.max(
    getGroundHeight(x, z),
    getGroundHeight(x - halfR, z - halfR),
    getGroundHeight(x + halfR, z - halfR),
    getGroundHeight(x - halfR, z + halfR),
    getGroundHeight(x + halfR, z + halfR)
  );
  const floorH = 0.72;
  const wallH = 3.05;
  const wallTopY = floorH + wallH;
  const ridgeH = 2.25;
  const porchDepth = 1.65;
  const doorW = 1.12;
  const doorH = 2.18;
  const logR = 0.155;
  const logStep = 0.275;
  const cornerProtrude = 0.28;

  const group = new THREE.Group();
  group.name = id;
  group.position.set(x, baseY, z);
  group.rotation.y = rotY;

  // 1. Stone foundation plinth (extends deep into hillside slope) & solid warm timber floorboard slab
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(W + 0.16, floorH + 1.8, D + 0.16),
    mats.stone
  );
  foundation.position.set(0, (floorH - 1.8) * 0.5, 0);
  foundation.castShadow = true;
  foundation.receiveShadow = true;
  group.add(foundation);

  const interiorFloor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.14, 0.18, D - 0.14), mats.floor);
  interiorFloor.position.set(0, floorH - 0.04, 0);
  interiorFloor.receiveShadow = true;
  group.add(interiorFloor);

  // Seamless interior wooden baseboards (踢脚线) sealing all 4 wall-floor seams cleanly
  const bbH = 0.16;
  const bbThick = 0.1;
  const bbBack = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, bbH, bbThick), mats.logDark);
  bbBack.position.set(0, floorH + bbH * 0.5, -D * 0.5 + 0.14);
  group.add(bbBack);
  for (const s of [-1, 1]) {
    const bbSide = new THREE.Mesh(new THREE.BoxGeometry(bbThick, bbH, D - 0.2), mats.logDark);
    bbSide.position.set(s * (W * 0.5 - 0.14), floorH + bbH * 0.5, 0);
    group.add(bbSide);
    const frontSpan = (W - doorW) * 0.5 - 0.16;
    const bbFront = new THREE.Mesh(new THREE.BoxGeometry(frontSpan, bbH, bbThick), mats.logDark);
    bbFront.position.set(s * (doorW * 0.5 + frontSpan * 0.5 + 0.04), floorH + bbH * 0.5, D * 0.5 - 0.14);
    group.add(bbFront);
  }

  // 2. Interlocking Horizontal Log Walls with Clean Door & Window Openings!
  const logRows = Math.round(wallH / logStep);
  const winBottom = floorH + 0.88;
  const winTop = floorH + 2.04;
  const winW = 1.25;
  const winH = winTop - winBottom;
  const winPad = 0.09; // Extra clearance so rounded log ends never poke inside blue jambs!

  for (let r = 0; r < logRows; r++) {
    const ly = floorH + logR + r * logStep;
    const inDoorBand = ly < floorH + doorH + 0.04;
    const inWinBand = ly > winBottom - 0.04 && ly < winTop + 0.04;

    // Back wall (-Z): solid interlocking logs (or big rear river window on teahouse)
    if (mode === 'teahouse_empty' && inWinBand) {
      const segW = (W - (1.8 + winPad * 2)) * 0.5 + cornerProtrude;
      addLogSegment(group, 'x', segW, -W * 0.5 - cornerProtrude + segW * 0.5, ly, -D * 0.5, logR, mats.log, mats.logEnd);
      addLogSegment(group, 'x', segW, W * 0.5 + cornerProtrude - segW * 0.5, ly, -D * 0.5, logR, mats.log, mats.logEnd);
    } else {
      addLogSegment(group, 'x', W + cornerProtrude * 2, 0, ly, -D * 0.5, logR, mats.log, mats.logEnd);
    }

    // Front wall (+Z): split around central doorway AND twin front windows
    if (inDoorBand) {
      const sideFull = W * 0.5 - doorW * 0.5;
      if (inWinBand && sideFull > 1.8) {
        const winCenterX = doorW * 0.5 + sideFull * 0.52;
        const innerSeg = Math.max(0.18, winCenterX - (winW * 0.5 + winPad) - doorW * 0.5);
        const outerSeg = Math.max(0.18, W * 0.5 + cornerProtrude - (winCenterX + winW * 0.5 + winPad));
        for (const s of [-1, 1]) {
          addLogSegment(group, 'x', innerSeg, s * (doorW * 0.5 + innerSeg * 0.5), ly, D * 0.5, logR, mats.log, mats.logEnd);
          addLogSegment(group, 'x', outerSeg, s * (W * 0.5 + cornerProtrude - outerSeg * 0.5), ly, D * 0.5, logR, mats.log, mats.logEnd);
        }
      } else {
        const seg = sideFull + cornerProtrude;
        for (const s of [-1, 1]) {
          addLogSegment(group, 'x', seg, s * (doorW * 0.5 + seg * 0.5), ly, D * 0.5, logR, mats.log, mats.logEnd);
        }
      }
    } else {
      addLogSegment(group, 'x', W + cornerProtrude * 2, 0, ly, D * 0.5, logR, mats.log, mats.logEnd);
    }

    // Side walls (-X and +X): offset half a log height for authentic interlocking corner joints!
    const sideY = ly + logStep * 0.45;
    if (sideY < wallTopY + 0.08) {
      const sideInWin = sideY > winBottom - 0.04 && sideY < winTop + 0.04;
      for (const sx of [-1, 1]) {
        if (sideInWin) {
          const halfSpan = (D - (winW + winPad * 2)) * 0.5 + cornerProtrude;
          addLogSegment(group, 'z', halfSpan, sx * W * 0.5, sideY, -D * 0.5 - cornerProtrude + halfSpan * 0.5, logR, mats.log, mats.logEnd);
          addLogSegment(group, 'z', halfSpan, sx * W * 0.5, sideY, D * 0.5 + cornerProtrude - halfSpan * 0.5, logR, mats.log, mats.logEnd);
        } else {
          addLogSegment(group, 'z', D + cornerProtrude * 2, sx * W * 0.5, sideY, 0, logR, mats.log, mats.logEnd);
        }
      }
    }
  }

  // 3. Blue-Painted Timber Window Frames + Decorative Wooden Shutters + Deep Interior Sills
  const sideFull = W * 0.5 - doorW * 0.5;
  const frontWinX = doorW * 0.5 + sideFull * 0.52;
  const winMidY = (winBottom + winTop) * 0.5;
  const shutterMat = new THREE.MeshStandardMaterial({ color: '#2e5d78', roughness: 0.65 });
  const addShutters = (wx: number, wy: number, wz: number, rotYWin: number, spanW: number, outSign: number) => {
    const sg = new THREE.Group();
    sg.position.set(wx, wy, wz);
    sg.rotation.y = rotYWin;
    for (const s of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.32, winH + 0.08, 0.05), shutterMat);
      sh.position.set(s * (spanW * 0.5 + 0.25), 0, outSign * 0.21);
      sh.castShadow = true;
      sg.add(sh);
    }
    group.add(sg);
  };

  for (const s of [-1, 1]) {
    addWindowFrame(group, winW, winH, mats.trimBlue, mats.glassClear, [s * frontWinX, winMidY, D * 0.5], 0);
    addShutters(s * frontWinX, winMidY, D * 0.5, 0, winW, 1);
    addWindowFrame(group, winW, winH, mats.trimBlue, mats.glassClear, [s * W * 0.5, winMidY, 0], Math.PI / 2);
    addShutters(s * W * 0.5, winMidY, 0, Math.PI / 2, winW, s);
  }
  if (mode === 'teahouse_empty') {
    addWindowFrame(group, 1.8, winH, mats.trimBlue, mats.glassClear, [0, winMidY, -D * 0.5], 0);
    addShutters(0, winMidY, -D * 0.5, 0, 1.8, -1);
  }

  // Warm Glowing Porch Wall Lantern beside Front Entrance Door
  const porchLampBulb = new THREE.MeshStandardMaterial({
    color: '#ffdf9e',
    emissive: '#ff9f3b',
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });
  ctx.windowGlowMaterials.push(porchLampBulb);
  const pBracket = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.26), mats.iron);
  pBracket.position.set(doorW * 0.5 + 0.28, floorH + 1.98, D * 0.5 + 0.24);
  const pLantern = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.2, 6), porchLampBulb);
  pLantern.position.set(doorW * 0.5 + 0.28, floorH + 1.86, D * 0.5 + 0.34);
  group.add(pBracket, pLantern);

  // 4. Door Frame & Interactive Hinged Wooden Door (X1)
  const doorFrameTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.22, 0.14, 0.34), mats.trimBlue);
  doorFrameTop.position.set(0, floorH + doorH + 0.05, D * 0.5);
  group.add(doorFrameTop);
  for (const s of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH, 0.34), mats.trimBlue);
    jamb.position.set(s * (doorW * 0.5 + 0.05), floorH + doorH * 0.5, D * 0.5);
    group.add(jamb);
  }

  const doorPivot = new THREE.Group();
  doorPivot.position.set(-doorW * 0.48, floorH, D * 0.5);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.96, doorH - 0.04, 0.1), mats.plank);
  doorPanel.position.set(doorW * 0.48, doorH * 0.5, 0);
  doorPanel.castShadow = true;
  doorPanel.receiveShadow = true;
  doorPivot.add(doorPanel);

  // Decorative diagonal Z-brace & iron door handle
  const brace = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.78, 0.1, 0.13), mats.logDark);
  brace.position.set(doorW * 0.48, doorH * 0.5, 0);
  brace.rotation.z = 0.78;
  doorPivot.add(brace);
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mats.iron);
  handle.position.set(doorW * 0.84, doorH * 0.48, 0.08);
  doorPivot.add(handle);
  const handleIn = handle.clone();
  handleIn.position.z = -0.08;
  doorPivot.add(handleIn);
  group.add(doorPivot);

  // 5. Pitched Plank Roof + Exposed Interior Trusses + Removable Thick Snow Roof
  addPitchedRoofWithSnow(group, ctx, mats, W, D, wallTopY, ridgeH, 0.65, 0.72, true);
  // Porch roof canopy over front porch
  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.8, 0.14, porchDepth + 0.5), mats.plank);
  porchRoof.position.set(0, wallTopY + 0.1, D * 0.5 + porchDepth * 0.5);
  porchRoof.rotation.x = 0.18;
  porchRoof.castShadow = true;
  group.add(porchRoof);
  const porchSnow = new THREE.Mesh(new THREE.BoxGeometry(W + 0.92, 0.24, porchDepth + 0.58), mats.snow);
  porchSnow.position.set(0, wallTopY + 0.26, D * 0.5 + porchDepth * 0.5);
  porchSnow.rotation.x = 0.18;
  group.add(porchSnow);
  ctx.snowMeshes.push(porchSnow);

  // 6. Brick / Stone Chimney (aligned with interior hearth!)
  const chimX = mode === 'hearth_I1' ? 0 : -W * 0.28;
  const chimZ = mode === 'hearth_I1' ? -D * 0.34 : -D * 0.22;
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.7, 0.82), mode === 'hearth_I1' ? mats.stone : mats.brick);
  chim.position.set(chimX, wallTopY + ridgeH - 0.15, chimZ);
  chim.castShadow = true;
  group.add(chim);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.96), mats.iron);
  chimCap.position.set(chimX, wallTopY + ridgeH + 0.72, chimZ);
  group.add(chimCap);

  // Register chimney smoke world position
  const smokeWorld = new THREE.Vector3(chimX, wallTopY + ridgeH + 0.95, chimZ);
  smokeWorld.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY).add(group.position);
  ctx.chimneyPositions.push(smokeWorld);

  // 7. Front Elevated Wooden Porch & 3 Walkable Steps
  addFrontPorch(group, ctx, mats, W, D, floorH, porchDepth, 1.5);

  // Exterior stacked firewood pile under front-left window (F4)
  const fwMat = new THREE.MeshStandardMaterial({ map: tex.firewoodEnds, roughness: 0.9 });
  const woodPile = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.65, 0.5), [mats.logDark, mats.logDark, mats.logDark, mats.logDark, fwMat, fwMat]);
  woodPile.position.set(-W * 0.32, floorH + 0.32, D * 0.5 + 0.38);
  woodPile.castShadow = true;
  group.add(woodPile);

  // 8. Warm Hanging Interior Lantern (toggleable X4!)
  let lanternOn = true;
  const lanternBulbMat = new THREE.MeshStandardMaterial({
    color: '#ffe0a3',
    emissive: '#ffaa3b',
    emissiveIntensity: 1.8,
    roughness: 0.25,
  });
  const lanternChain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 5), mats.iron);
  lanternChain.position.set(0, wallTopY + ridgeH - 0.7, 0.25);
  group.add(lanternChain);
  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.32, 6), lanternBulbMat);
  lanternGlass.position.set(0, wallTopY + ridgeH - 1.38, 0.25);
  group.add(lanternGlass);
  const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 6), mats.iron);
  lanternCap.position.set(0, wallTopY + ridgeH - 1.18, 0.25);
  group.add(lanternCap);

  const interiorLight = new THREE.PointLight('#ffbe73', 5.2, 11, 1.6);
  interiorLight.position.set(0, wallTopY + 0.35, 0.25);
  group.add(interiorLight);

  // =========================================================================
  // 9. INTERIOR CONTENT: Hero 1 = Full I1 Hard-Finish + Cozy Furnishings;
  //                      Hero 2 = Clean Unfurnished Shell Ready for Filling!
  // =========================================================================
  if (mode === 'hearth_I1') {
    // A. Cobblestone Fireplace (I1 centerpiece against back wall!)
    const fpGroup = new THREE.Group();
    fpGroup.position.set(0, floorH, -D * 0.5 + 0.68);
    // Stone hearth base
    const hearthPad = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 1.25), mats.stone);
    hearthPad.position.set(0, 0.07, 0.12);
    hearthPad.receiveShadow = true;
    fpGroup.add(hearthPad);
    // Lower cheeks around firebox
    for (const s of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.25, 0.92), mats.stone);
      cheek.position.set(s * 0.72, 0.74, -0.05);
      cheek.castShadow = true;
      fpGroup.add(cheek);
    }
    // Back firebox stone wall & dark soot interior
    const fbBack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.26), new THREE.MeshStandardMaterial({ color: '#272320', roughness: 0.95 }));
    fbBack.position.set(0, 0.74, -0.34);
    fpGroup.add(fbBack);
    // Upper tapered cobblestone chimney breast rising into roof truss
    const breast = new THREE.Mesh(new THREE.BoxGeometry(1.55, wallH + ridgeH - 1.5, 0.78), mats.stone);
    breast.position.set(0, 1.38 + (wallH + ridgeH - 1.5) * 0.5, -0.1);
    breast.castShadow = true;
    fpGroup.add(breast);
    // Chunky timber fireplace mantel shelf
    const mantel = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.16, 0.42), mats.logDark);
    mantel.position.set(0, 1.44, 0.34);
    mantel.castShadow = true;
    fpGroup.add(mantel);

    // Firewood logs & glowing dynamic fire inside fireplace (X2!)
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.58, 6), mats.logDark);
      log.position.set((i - 1) * 0.12, 0.22 + (i === 1 ? 0.06 : 0), 0.04);
      log.rotation.z = Math.PI * 0.5 + (i - 1) * 0.24;
      log.rotation.y = (i - 1) * 0.3;
      fpGroup.add(log);
    }
    const flameGroup = new THREE.Group();
    flameGroup.position.set(0, 0.34, 0.04);
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.56, 7),
      new THREE.MeshBasicMaterial({ color: '#ff6d1f', transparent: true, opacity: 0.88 })
    );
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.38, 6),
      new THREE.MeshBasicMaterial({ color: '#ffe169', transparent: true, opacity: 0.95 })
    );
    innerFlame.position.y = -0.05;
    flameGroup.add(outerFlame, innerFlame);
    fpGroup.add(flameGroup);

    const hearthLight = new THREE.PointLight('#ff7d2c', 6.5, 9, 1.7);
    hearthLight.position.set(0, 0.65, 0.48);
    fpGroup.add(hearthLight);

    let hearthStoked = true;
    ctx.updatables.push((_dt, elapsed) => {
      flameGroup.visible = hearthStoked;
      if (hearthStoked) {
        const f = 1 + Math.sin(elapsed * 11) * 0.12 + Math.cos(elapsed * 17.3) * 0.08;
        flameGroup.scale.set(0.95 + Math.sin(elapsed * 8) * 0.07, f, 0.95);
        hearthLight.intensity = 5.8 + Math.sin(elapsed * 12) * 1.1;
      } else {
        hearthLight.intensity = 0;
      }
    });

    // B. Wall-Mounted Altay Fur Skis & Wooden Snowshoes above Fireplace Mantel (I1 iconic detail!)
    const skiMat = new THREE.MeshStandardMaterial({ color: '#b57b42', roughness: 0.7 });
    const furMat = new THREE.MeshStandardMaterial({ color: '#dfd7ca', roughness: 0.95 });
    for (const s of [-1, 1]) {
      const ski = new THREE.Group();
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.75, 0.04), skiMat);
      const furBack = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.02), furMat);
      furBack.position.z = -0.025;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.04), skiMat);
      tip.position.set(0, 0.94, 0.05);
      tip.rotation.x = -0.45;
      ski.add(board, furBack, tip);
      ski.position.set(0, 2.38, 0.34);
      ski.rotation.z = s * 1.05;
      fpGroup.add(ski);
    }
    // Pair of vintage woven snowshoes flanking skis
    for (const s of [-1, 1]) {
      const shoe = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14), mats.logDark);
      shoe.scale.set(0.72, 1.35, 1);
      shoe.position.set(s * 0.95, 2.22, 0.32);
      shoe.rotation.z = s * 0.22;
      fpGroup.add(shoe);
    }
    group.add(fpGroup);

    // C. Vivid Xinjiang / Kazakh Geometric Shyrdak Felt Rug on Floor (E2)
    const rug = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.03, 2.3),
      new THREE.MeshStandardMaterial({ map: tex.shyrdakRug, roughness: 0.92 })
    );
    rug.position.set(0, floorH + 0.035, 0.35);
    rug.receiveShadow = true;
    group.add(rug);

    // D. Low Wooden Tea Table + Copper Milk-Tea Kettle + Bowls + Naan Bread
    const table = new THREE.Group();
    table.position.set(0, floorH, 0.38);
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.78), mats.plank);
    tTop.position.y = 0.56;
    tTop.castShadow = true;
    tTop.receiveShadow = true;
    table.add(tTop);
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.08), mats.logDark);
        leg.position.set(lx, 0.27, lz);
        table.add(leg);
      }
    }
    // Copper milk-tea kettle
    const copperMat = new THREE.MeshStandardMaterial({ color: '#c9783e', roughness: 0.32, metalness: 0.75 });
    const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.22, 10), copperMat);
    kettle.position.set(-0.22, 0.71, -0.05);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.16, 6), copperMat);
    spout.position.set(-0.08, 0.74, -0.05);
    spout.rotation.z = -0.85;
    table.add(kettle, spout);
    // Two wooden milk-tea bowls + golden naan disc
    const bowlMat = new THREE.MeshStandardMaterial({ color: '#8f4b23', roughness: 0.55 });
    for (const bx of [0.18, 0.36]) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.045, 0.06, 10), bowlMat);
      bowl.position.set(bx, 0.63, 0.12);
      table.add(bowl);
    }
    const naan = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 12), new THREE.MeshStandardMaterial({ color: '#d99b43', roughness: 0.85 }));
    naan.position.set(0.12, 0.62, -0.14);
    table.add(naan);
    group.add(table);

    // E. Two Rustic Timber Armchairs Facing Fireplace (I1)
    const cushionMat = new THREE.MeshStandardMaterial({ color: '#9e2e2b', roughness: 0.9 });
    for (const s of [-1, 1]) {
      const chair = new THREE.Group();
      chair.position.set(s * 1.45, floorH, 0.18);
      chair.rotation.y = -s * 1.15;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.72), mats.plank);
      seat.position.y = 0.44;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 0.64), cushionMat);
      pad.position.y = 0.52;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.66, 0.1), mats.logDark);
      back.position.set(0, 0.78, -0.32);
      chair.add(seat, pad, back);
      for (const lx of [-0.32, 0.32]) {
        for (const lz of [-0.28, 0.28]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.07), mats.logDark);
          leg.position.set(lx, 0.22, lz);
          chair.add(leg);
        }
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.7), mats.logDark);
        arm.position.set(lx, 0.68, 0);
        chair.add(arm);
      }
      group.add(chair);
    }

    // F. Wooden Sideboard Cabinet + Stacked Colorful Quilts + Wall Shelf with Ceramic Jars (right wall)
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.05, 1.65), mats.logDark);
    cab.position.set(W * 0.5 - 0.55, floorH + 0.525, -1.25);
    cab.castShadow = true;
    group.add(cab);
    const quiltColors = ['#c43b31', '#265c80', '#e0a93b'];
    quiltColors.forEach((qc, qi) => {
      const q = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.14, 0.68),
        new THREE.MeshStandardMaterial({ color: qc, roughness: 0.92 })
      );
      q.position.set(W * 0.5 - 0.55, floorH + 1.12 + qi * 0.145, -1.45);
      q.rotation.y = (qi - 1) * 0.08;
      group.add(q);
    });
    // Wall shelf above sideboard with ceramic bowls & brass pitcher
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 1.45), mats.plank);
    shelf.position.set(W * 0.5 - 0.36, floorH + 1.92, -1.25);
    group.add(shelf);
    const ceramicMat = new THREE.MeshStandardMaterial({ color: '#d8cfc0', roughness: 0.45 });
    for (let j = 0; j < 3; j++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, 0.18 + j * 0.04, 9), j === 1 ? copperMat : ceramicMat);
      jar.position.set(W * 0.5 - 0.36, floorH + 2.04 + j * 0.02, -1.65 + j * 0.36);
      group.add(jar);
    }

    // G. Mantel Decor (Framed Altay Snow Mountain Oil Painting + Glowing Brass Oil Lamp + Mugs)
    const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.58, 0.05), mats.logDark);
    frameMesh.position.set(-0.62, floorH + 1.8, -D * 0.5 + 1.03);
    const artMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.48),
      new THREE.MeshStandardMaterial({ map: tex.mountainArt, roughness: 0.65 })
    );
    artMesh.position.set(-0.62, floorH + 1.8, -D * 0.5 + 1.06);
    group.add(frameMesh, artMesh);

    const oilLampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 8), copperMat);
    oilLampBase.position.set(0.75, floorH + 1.58, -D * 0.5 + 1.06);
    const oilLampGlow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.065, 0.16, 8),
      new THREE.MeshStandardMaterial({ color: '#ffe4a8', emissive: '#ffaa3b', emissiveIntensity: 1.6, roughness: 0.2 })
    );
    oilLampGlow.position.set(0.75, floorH + 1.72, -D * 0.5 + 1.06);
    group.add(oilLampBase, oilLampGlow);

    // H. Wrought-Iron Fireplace Tool Stand & Woven Birch Firewood Basket beside Hearth
    const basket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.22, 0.34, 10),
      new THREE.MeshStandardMaterial({ color: '#7a5430', roughness: 0.92 })
    );
    basket.position.set(-1.38, floorH + 0.17, -D * 0.5 + 0.78);
    group.add(basket);
    for (let k = 0; k < 4; k++) {
      const splitLog = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.36, 6), mats.log);
      splitLog.position.set(-1.38 + (k - 1.5) * 0.07, floorH + 0.38, -D * 0.5 + 0.78 + ((k % 2) - 0.5) * 0.08);
      splitLog.rotation.z = (k - 1.5) * 0.18;
      group.add(splitLog);
    }
    const pokerStand = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 8), mats.iron);
    pokerStand.position.set(1.36, floorH + 0.02, -D * 0.5 + 0.82);
    const pokerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.72, 6), mats.iron);
    pokerRod.position.set(1.36, floorH + 0.38, -D * 0.5 + 0.82);
    group.add(pokerStand, pokerRod);

    // I. Kazakh / Tuvan Embroidered Wall Tapestry (挂毯) hung cleanly above bed behind left side window
    const tapRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.62, 6), mats.logDark);
    tapRod.rotation.x = Math.PI / 2;
    tapRod.position.set(-W * 0.5 + 0.24, floorH + 2.32, -1.78);
    const tapMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 0.96),
      new THREE.MeshStandardMaterial({ map: tex.tapestry, roughness: 0.92 })
    );
    tapMesh.rotation.y = Math.PI / 2;
    tapMesh.position.set(-W * 0.5 + 0.24, floorH + 1.82, -1.78);
    group.add(tapRod, tapMesh);

    // J. Cozy Timber Sleeping Kang / Bed Corner (图瓦暖床/炕角 in back-left corner)
    const bedGroup = new THREE.Group();
    bedGroup.position.set(-W * 0.5 + 1.08, floorH, -D * 0.5 + 1.18);
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.36, 1.95), mats.logDark);
    bedFrame.position.y = 0.22;
    bedFrame.castShadow = true;
    const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.88, 0.1), mats.logDark);
    headboard.position.set(0, 0.54, -0.94);
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(1.54, 0.18, 1.84),
      new THREE.MeshStandardMaterial({ color: '#f2ece1', roughness: 0.95 })
    );
    mattress.position.y = 0.48;
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.14, 1.2),
      new THREE.MeshStandardMaterial({ color: '#9c2c28', roughness: 0.92 })
    );
    blanket.position.set(0, 0.55, 0.28);
    const pillow1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.16, 0.38),
      new THREE.MeshStandardMaterial({ color: '#265878', roughness: 0.9 })
    );
    pillow1.position.set(-0.36, 0.63, -0.66);
    const pillow2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.16, 0.38),
      new THREE.MeshStandardMaterial({ color: '#e2aa3b', roughness: 0.9 })
    );
    pillow2.position.set(0.36, 0.63, -0.66);
    bedGroup.add(bedFrame, headboard, mattress, blanket, pillow1, pillow2);
    group.add(bedGroup);

    // K. Rustic Wooden Coat Pegs + Scarf by Front Door & Potted Pine on Window Sill
    const pegBar = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.1, 0.05), mats.logDark);
    pegBar.position.set(-1.35, floorH + 1.65, D * 0.5 - 0.22);
    const hangScarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.68, 0.08),
      new THREE.MeshStandardMaterial({ color: '#d99a32', roughness: 0.92 })
    );
    hangScarf.position.set(-1.45, floorH + 1.32, D * 0.5 - 0.26);
    group.add(pegBar, hangScarf);

    // Subtle rising steam wisps above the copper milk-tea kettle!
    const steamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
    const steamWisps: THREE.Mesh[] = [];
    for (let sw = 0; sw < 3; sw++) {
      const wisp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), steamMat);
      wisp.position.set(-0.18, floorH + 0.86 + sw * 0.14, 0.33);
      group.add(wisp);
      steamWisps.push(wisp);
    }
    ctx.updatables.push((_dt, elapsed) => {
      steamWisps.forEach((w, idx) => {
        const phase = (elapsed * 0.55 + idx * 0.33) % 1;
        w.position.y = floorH + 0.82 + phase * 0.58;
        w.position.x = -0.18 + Math.sin(elapsed * 2 + idx * 2) * 0.04;
        w.scale.setScalar(0.55 + Math.sin(phase * Math.PI) * 1.1);
      });
    });

    // Interactions inside Hero Cabin 1:
    // X2: Fireplace fire stoke/toggle
    const hearthWorldPos = new THREE.Vector3(0, floorH + 0.9, -D * 0.5 + 1.1)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(group.position);
    ctx.interactables.push({
      id: `${id}_fireplace`,
      position: hearthWorldPos,
      radius: 2.3,
      getLabel: () => (hearthStoked ? '熄灭壁炉炭火' : '点燃壁炉柴火'),
      onInteract: () => {
        hearthStoked = !hearthStoked;
        ctx.showToast(hearthStoked ? '壁炉重新燃起温暖柴火 🔥' : '壁炉炭火已熄灭');
      },
    });

    // X3: Sit by the fireplace & sip warm milk tea
    const seatWorld = new THREE.Vector3(-1.35, floorH + 1.15, 0.25)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(group.position);
    const lookWorld = new THREE.Vector3(0.15, floorH + 0.95, -D * 0.5 + 0.9)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(group.position);
    const exitWorld = new THREE.Vector3(0, floorH + 0.05, 1.3)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(group.position);
    ctx.interactables.push({
      id: `${id}_sit`,
      position: seatWorld.clone().setY(floorH + 0.8),
      radius: 1.9,
      getLabel: () => '落座烤火喝咸奶茶',
      onInteract: () => {
        ctx.enterSeat({
          id: `${id}_seat`,
          label: '正在图瓦老屋围炉烤火',
          seatPos: seatWorld,
          lookAt: lookWorld,
          exitPos: exitWorld,
        });
      },
    });

    // X6: Altay Fur Skis Cultural Card
    const skiWorld = new THREE.Vector3(1.1, floorH + 1.6, -D * 0.5 + 1.2)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(group.position);
    ctx.interactables.push({
      id: `${id}_skis_info`,
      position: skiWorld,
      radius: 2.1,
      getLabel: () => '查看风物 · 阿勒泰古老毛皮滑雪板',
      onInteract: () => {
        ctx.showInfoCard(
          '非遗风物',
          '阿勒泰毛皮滑雪板与木刻楞',
          '阿勒泰被公认为人类滑雪起源地。图瓦人用红松削板、底面蒙上马腿毛皮（上坡逆毛防滑、下坡顺毛疾行），冬季踏雪穿行林海；屋内壁炉配花毡与咸奶茶，便是抵御零下三十度严寒的温暖港湾。'
        );
      },
    });
  } else {
    // Hero Cabin 2: Clean unfurnished hard-shell Tea House ready for future custom furnishing!
    // Deep interior wooden window sills across rear & side river-view windows
    const rearLedge = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 0.34), mats.plank);
    rearLedge.position.set(0, winBottom + 0.02, -D * 0.5 + 0.24);
    group.add(rearLedge);
    for (const s of [-1, 1]) {
      const sideLedge = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, winW + 0.3), mats.plank);
      sideLedge.position.set(s * (W * 0.5 - 0.24), winBottom + 0.02, 0);
      group.add(sideLedge);
    }

    // Reserved river-stone hearth base pad & ceiling flue collar in back-left corner for future stove/fireplace!
    const reservedPad = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.1, 1.35), mats.stone);
    reservedPad.position.set(-W * 0.28, floorH + 0.05, -D * 0.28);
    reservedPad.receiveShadow = true;
    const flueCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.14, 10), mats.iron);
    flueCollar.position.set(-W * 0.28, wallTopY + ridgeH * 0.48, -D * 0.28);
    group.add(reservedPad, flueCollar);

    const emptyNoticePos = new THREE.Vector3(0, floorH + 1.1, 0)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
      .add(group.position);
    ctx.interactables.push({
      id: `${id}_empty_info`,
      position: emptyNoticePos,
      radius: 2.6,
      getLabel: () => '查看空间 · 河畔茶屋（待填充硬装版）',
      onInteract: () => {
        ctx.showInfoCard(
          '待填充空间',
          '河畔茶屋 · 精装毛坯空间',
          '已为你搭好原木内墙、实木地板、露明人字木屋架、通透蓝框观景窗与顶灯。这里刻意留白未放家具，随时可以按你的想法补充卡座、吧台、壁炉或民俗陈设！'
        );
      },
    });
  }

  // X4: Interior lantern toggle near doorway inside
  const switchWorld = new THREE.Vector3(doorW * 0.85, floorH + 1.3, D * 0.5 - 0.35)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
    .add(group.position);
  ctx.interactables.push({
    id: `${id}_lamp`,
    position: switchWorld,
    radius: 1.15,
    getLabel: () => (lanternOn ? '关闭屋内暖灯' : '点亮屋内暖灯'),
    onInteract: () => {
      lanternOn = !lanternOn;
      interiorLight.intensity = lanternOn ? 5.2 : 0;
      lanternBulbMat.emissiveIntensity = lanternOn ? 1.8 : 0.08;
      ctx.showToast(lanternOn ? '已点亮屋内暖光吊灯 💡' : '已关闭屋内吊灯');
    },
  });

  // =========================================================================
  // 10. COLLIDERS & WALKABLE SURFACES (Porch, Stairs, Interior Floor, Walls, Door)
  // =========================================================================
  const origin = group.position;
  const wallThick = 0.42;
  // Back wall
  addLocalBoxCollider(ctx, `${id}_back`, origin, rotY, -W * 0.5 - 0.1, W * 0.5 + 0.1, -D * 0.5 - 0.15, -D * 0.5 + wallThick, 0, wallTopY);
  // Left & Right walls
  addLocalBoxCollider(ctx, `${id}_left`, origin, rotY, -W * 0.5 - 0.15, -W * 0.5 + wallThick, -D * 0.5, D * 0.5, 0, wallTopY);
  addLocalBoxCollider(ctx, `${id}_right`, origin, rotY, W * 0.5 - wallThick, W * 0.5 + 0.15, -D * 0.5, D * 0.5, 0, wallTopY);
  // Front wall split around doorway!
  addLocalBoxCollider(ctx, `${id}_front_l`, origin, rotY, -W * 0.5, -doorW * 0.52, D * 0.5 - wallThick, D * 0.5 + 0.15, 0, wallTopY);
  addLocalBoxCollider(ctx, `${id}_front_r`, origin, rotY, doorW * 0.52, W * 0.5, D * 0.5 - wallThick, D * 0.5 + 0.15, 0, wallTopY);
  // Toggleable Door Collider
  const doorCollider = addLocalBoxCollider(ctx, `${id}_door`, origin, rotY, -doorW * 0.52, doorW * 0.52, D * 0.5 - 0.18, D * 0.5 + 0.18, 0, floorH + doorH);

  // Door Open/Close Animation & Interaction (X1)
  let doorOpen = false;
  let doorAngle = 0;
  const toggleDoor = () => {
    doorOpen = !doorOpen;
    doorCollider.enabled = !doorOpen;
    ctx.showToast(doorOpen ? `推开了「${name}」木门` : `关上了「${name}」木门`);
  };
  ctx.updatables.push((dt) => {
    const target = doorOpen ? -Math.PI * 0.54 : 0;
    doorAngle += (target - doorAngle) * Math.min(1, dt * 7);
    doorPivot.rotation.y = doorAngle;
  });

  const doorWorldPos = new THREE.Vector3(0, floorH + 1.1, D * 0.5 + 0.4)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
    .add(origin);
  ctx.interactables.push({
    id: `${id}_door_interact`,
    position: doorWorldPos,
    radius: 1.4,
    getLabel: () => (doorOpen ? `关闭${name}大门` : `推开${name}大门`),
    onInteract: toggleDoor,
  });

  // Walkable surface for interior floor + front porch + 3 front steps!
  const cos = Math.cos(-rotY);
  const sin = Math.sin(-rotY);
  ctx.walkableSurfaces.push({
    id: `${id}_walkable`,
    getHeight: (wx: number, wz: number) => {
      const dx = wx - origin.x;
      const dz = wz - origin.z;
      const lx = dx * cos + dz * sin;
      const lz = -dx * sin + dz * cos;

      // Inside cabin + front porch
      if (Math.abs(lx) <= W * 0.52 && lz >= -D * 0.5 && lz <= D * 0.5 + porchDepth + 0.08) {
        return origin.y + floorH + 0.02;
      }
      // Front stairs ramp
      const stairStart = D * 0.5 + porchDepth;
      const stairEnd = stairStart + 1.18;
      if (Math.abs(lx) <= 0.85 && lz > stairStart && lz <= stairEnd) {
        const t = 1 - (lz - stairStart) / (stairEnd - stairStart);
        return Math.max(getGroundHeight(wx, wz), origin.y + floorH * t);
      }
      return null;
    },
  });

  ctx.scene.add(group);
  return {
    toggleDoor,
    floorWorldY: origin.y + floorH + 0.02,
    worldPos: origin.clone(),
  };
}

/**
 * Builds a refined Standard Village Tuvan Log Cabin (same visual craft as Hero cabins,
 * with glowing warm winter windows and compact bounding collider).
 */
function buildStandardCabin(
  ctx: WorldContext,
  tex: TextureBundle,
  mats: CabinMaterials,
  opts: {
    id: string;
    x: number;
    z: number;
    rotY: number;
    W: number;
    D: number;
    trim: 'blue' | 'wood' | 'pine';
    hasFirewood?: boolean;
  }
) {
  const { id, x, z, rotY, W, D, trim, hasFirewood = true } = opts;
  const baseY = getGroundHeight(x, z);
  const floorH = 0.55;
  const wallH = 2.45;
  const wallTopY = floorH + wallH;
  const ridgeH = 1.95;
  const porchDepth = 1.35;
  const logR = 0.145;
  const logStep = 0.26;
  const protrude = 0.24;

  const trimMat = trim === 'blue' ? mats.trimBlue : trim === 'pine' ? mats.trimPine : mats.trimWood;

  const group = new THREE.Group();
  group.name = id;
  group.position.set(x, baseY, z);
  group.rotation.y = rotY;

  // Stone base
  const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, floorH + 0.9, D + 0.12), mats.stone);
  stoneBase.position.set(0, (floorH - 0.9) * 0.5, 0);
  stoneBase.castShadow = true;
  stoneBase.receiveShadow = true;
  group.add(stoneBase);

  // Core timber wall box + protruding interlocking log ribs (great balance of detail & 60 FPS!)
  const core = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, wallH, D - 0.12), mats.log);
  core.position.set(0, floorH + wallH * 0.5, 0);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  const rows = Math.round(wallH / logStep);
  for (let r = 0; r < rows; r++) {
    const ly = floorH + logR + r * logStep;
    for (const sz of [-1, 1]) {
      addLogSegment(group, 'x', W + protrude * 2, 0, ly, sz * D * 0.5, logR, mats.log, mats.logEnd);
    }
    const sy = ly + logStep * 0.45;
    if (sy < wallTopY + 0.05) {
      for (const sx of [-1, 1]) {
        addLogSegment(group, 'z', D + protrude * 2, sx * W * 0.5, sy, 0, logR, mats.log, mats.logEnd);
      }
    }
  }

  // Warm glowing winter/night window material (shared for dynamic time-of-day glow!)
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#ffd485',
    emissive: '#ff9d36',
    emissiveIntensity: 0.95,
    roughness: 0.28,
  });
  ctx.windowGlowMaterials.push(glowMat);

  // Front wooden door + warm glowing windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.92, 0.14), mats.plank);
  door.position.set(0, floorH + 0.96, D * 0.5 + 0.08);
  group.add(door);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 2.04, 0.1), trimMat);
  doorFrame.position.set(0, floorH + 1.0, D * 0.5 + 0.05);
  group.add(doorFrame);

  for (const s of [-1, 1]) {
    addWindowFrame(group, 0.92, 0.92, trimMat, glowMat, [s * (W * 0.31), floorH + 1.32, D * 0.5 + 0.08], 0);
    addWindowFrame(group, 1.0, 0.92, trimMat, glowMat, [s * (W * 0.5 + 0.08), floorH + 1.32, 0], Math.PI / 2);
  }

  // Pitched roof + scalloped winter snow cap
  addPitchedRoofWithSnow(group, ctx, mats, W, D, wallTopY, ridgeH, 0.58, 0.65, false);

  // Chimney + smoke
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.5, 0.68), mats.brick);
  chim.position.set(W * 0.22, wallTopY + ridgeH - 0.15, -D * 0.18);
  chim.castShadow = true;
  group.add(chim);
  const smokeWorld = new THREE.Vector3(W * 0.22, wallTopY + ridgeH + 0.72, -D * 0.18)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY)
    .add(group.position);
  ctx.chimneyPositions.push(smokeWorld);

  // Front elevated wooden porch & stairs (matching user's attached reference!)
  addFrontPorch(group, ctx, mats, W, D, floorH, porchDepth, 1.25);

  if (hasFirewood) {
    const fwMat = new THREE.MeshStandardMaterial({ map: tex.firewoodEnds, roughness: 0.9 });
    const pile = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.58, 0.48), [mats.logDark, mats.logDark, mats.logDark, mats.logDark, fwMat, fwMat]);
    pile.position.set(-W * 0.34, floorH + 0.29, D * 0.5 + 0.32);
    pile.castShadow = true;
    group.add(pile);
  }

  // Bounding cylinder collider for smooth walking deflection around rotated cabins
  ctx.colliders.push({
    type: 'cylinder',
    id: `${id}_col`,
    x,
    z,
    radius: Math.hypot(W * 0.5, D * 0.5) + 0.35,
    minY: baseY - 1,
    maxY: baseY + wallTopY + 2,
    enabled: true,
  });

  ctx.scene.add(group);
}

export function buildAllCabins(ctx: WorldContext, tex: TextureBundle): CabinHandles {
  const mats = createCabinMaterials(tex);

  // Hero Cabin 1: 图瓦火炉老屋 (West Bank, facing East toward Bonfire & Hemu Bridge!)
  const hero1 = buildHeroCabin(ctx, tex, mats, {
    id: 'hero_cabin_1',
    name: '图瓦火炉老屋',
    x: -14.5,
    z: 6.5,
    rotY: Math.PI / 2,
    W: 7.4,
    D: 5.6,
    mode: 'hearth_I1',
  });

  // Hero Cabin 2: 河畔茶屋 · 待填充硬装空间 (East Bank cleanly east of Hemu Bridge, facing West toward River & Bridge!)
  const hero2 = buildHeroCabin(ctx, tex, mats, {
    id: 'hero_cabin_2',
    name: '河畔茶屋',
    x: 24.5,
    z: 11.5,
    rotY: -Math.PI / 2,
    W: 6.8,
    D: 5.2,
    mode: 'teahouse_empty',
  });

  // 6 Standard Village Cabins echoing the clustered snow-mountain village rhythm!
  const standardSpecs: Array<{
    id: string;
    x: number;
    z: number;
    rotY: number;
    W: number;
    D: number;
    trim: 'blue' | 'wood' | 'pine';
  }> = [
    { id: 'std_cabin_1', x: -24.5, z: 21.0, rotY: 0.58, W: 5.8, D: 4.6, trim: 'blue' },
    { id: 'std_cabin_2', x: -11.0, z: 25.5, rotY: -0.22, W: 6.0, D: 4.8, trim: 'wood' },
    { id: 'std_cabin_3', x: -12.0, z: -9.5, rotY: 0.92, W: 5.6, D: 4.5, trim: 'pine' },
    { id: 'std_cabin_4', x: 2.5, z: -17.5, rotY: 0.15, W: 6.2, D: 4.8, trim: 'blue' },
    { id: 'std_cabin_5', x: 18.5, z: -6.5, rotY: -1.15, W: 5.8, D: 4.6, trim: 'wood' },
    { id: 'std_cabin_6', x: 28.5, z: 24.5, rotY: -0.78, W: 5.5, D: 4.4, trim: 'blue' },
  ];

  for (const s of standardSpecs) {
    buildStandardCabin(ctx, tex, mats, s);
  }

  return {
    hero1DoorToggle: hero1.toggleDoor,
    hero2DoorToggle: hero2.toggleDoor,
    hero1Pos: hero1.worldPos,
    hero2Pos: hero2.worldPos,
    hero1FloorY: hero1.floorWorldY,
    hero2FloorY: hero2.floorWorldY,
  };
}
