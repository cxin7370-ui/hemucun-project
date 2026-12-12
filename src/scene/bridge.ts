import * as THREE from 'three';
import { TextureBundle } from './textures';
import { getGroundHeight, getRiverQuery, HEMU_GEO } from './terrain';
import { batchStaticObjects } from './batcher';
import { WorldContext } from './types';

export const MAIN_BRIDGE_CENTER: [number, number] = [
  HEMU_GEO.bridge.main.center[0],
  HEMU_GEO.bridge.main.center[1],
];
export const MAIN_BRIDGE_ANGLE: number = HEMU_GEO.bridge.main.angle;
export const BRIDGE_Z = MAIN_BRIDGE_CENTER[1];

/**
 * Helper to build a walkable, rotated wooden arch bridge anchored directly at its
 * real OpenStreetMap center & azimuth across the carved Hemu River channel.
 */
function buildRotatedTimberBridge(
  ctx: WorldContext,
  tex: TextureBundle,
  opts: {
    id: string;
    name: string;
    cx: number;
    cz: number;
    angle: number; // Direction in XZ from start -> end (atan2(dz, dx))
    span: number;
    width: number;
    archRise: number;
    hasArchGate: boolean;
    infoTitle: string;
    infoBody: string;
  }
): THREE.Group {
  const { id, cx, cz, angle, span, width, archRise, hasArchGate, infoTitle, infoBody } = opts;
  const group = new THREE.Group();
  group.name = id;

  // Compute natural deck base height right above the real river water surface & bank elevation
  const rq = getRiverQuery(cx, cz);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const bank0Y = getGroundHeight(cx - cosA * (span * 0.52), cz - sinA * (span * 0.52));
  const bank1Y = getGroundHeight(cx + cosA * (span * 0.52), cz + sinA * (span * 0.52));
  const deckBaseY = Math.max(rq.waterY + 0.82, Math.min(bank0Y, bank1Y) + 0.1);

  group.position.set(cx, 0, cz);
  // Local +X points along (cosA, 0, sinA) -> Three.js Y-rotation is -angle!
  group.rotation.y = -angle;

  const logMat = new THREE.MeshStandardMaterial({ map: tex.logWoodDark, roughness: 0.84 });
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.plankWood, roughness: 0.82 });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f5f9fd', roughness: 0.85 });

  const archY = (lx: number) => {
    const u = Math.max(-1, Math.min(1, lx / (span * 0.5)));
    return deckBaseY + Math.cos(u * Math.PI * 0.5) * archRise;
  };

  // 1. Arched wooden deck planks
  const plankCount = Math.round(span * 2.2);
  const plankStep = span / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const lx = -span * 0.5 + (i + 0.5) * plankStep;
    const ly = archY(lx);
    const slope = (archY(lx + 0.2) - archY(lx - 0.2)) / 0.4;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(plankStep * 0.88, 0.14, width), plankMat);
    plank.position.set(lx, ly, 0);
    plank.rotation.z = Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }

  // 2. River piers & timber railings with winter snow caps
  const postSteps = 6;
  const postXs: number[] = [];
  for (let i = 0; i <= postSteps; i++) {
    postXs.push(-span * 0.46 + (i / postSteps) * (span * 0.92));
  }

  for (const side of [-1, 1]) {
    const zOff = side * (width * 0.44);
    for (const px of [-span * 0.28, span * 0.28]) {
      const pierTop = archY(px) - 0.1;
      const pierH = pierTop - (rq.waterY - 2.0);
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, pierH, 8), logMat);
      pier.position.set(px, pierTop - pierH * 0.5, zOff);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);
    }

    for (let i = 0; i < postXs.length; i++) {
      const lx = postXs[i];
      const ly = archY(lx);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 1.0, 7), logMat);
      post.position.set(lx, ly + 0.5, zOff);
      post.castShadow = true;
      group.add(post);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), snowMat);
      cap.scale.set(1.1, 0.55, 1.1);
      cap.position.set(lx, ly + 1.02, zOff);
      group.add(cap);
      ctx.snowMeshes.push(cap);

      if (i < postXs.length - 1) {
        const nx = postXs[i + 1];
        const ny = archY(nx);
        const dx = nx - lx;
        const dy = ny - ly;
        const len = Math.hypot(dx, dy);
        for (const railH of [0.44, 0.86]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len + 0.08, 7), logMat);
          rail.position.set((lx + nx) * 0.5, (ly + ny) * 0.5 + railH, zOff);
          rail.rotation.z = Math.PI * 0.5 + Math.atan2(dy, dx);
          rail.castShadow = true;
          group.add(rail);
        }
      }
    }
  }

  // 3. Signature Hemu Bridge Timber Archway Gate (原木牌坊门架)
  const gateLx = -span * 0.42;
  const gateBaseY = archY(gateLx);
  if (hasArchGate) {
    const gateH = 3.45;
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, gateH, 8), logMat);
      pillar.position.set(gateLx, gateBaseY + gateH * 0.5, side * (width * 0.52));
      pillar.castShadow = true;
      pillar.receiveShadow = true;
      group.add(pillar);

      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.95, 6), logMat);
      brace.position.set(gateLx, gateBaseY + gateH - 0.52, side * (width * 0.34));
      brace.rotation.x = side * 0.78;
      brace.castShadow = true;
      group.add(brace);

      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, width * 0.68, 8), logMat);
      beam.position.set(gateLx, gateBaseY + gateH + 0.05, side * (width * 0.3));
      beam.rotation.x = Math.PI * 0.5 + side * 0.14;
      beam.castShadow = true;
      group.add(beam);

      const snowBeam = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, width * 0.66), snowMat);
      snowBeam.position.set(gateLx, gateBaseY + gateH + 0.18, side * (width * 0.3));
      snowBeam.rotation.x = side * 0.14;
      group.add(snowBeam);
      ctx.snowMeshes.push(snowBeam);
    }

    const lanternBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.11, 0.25, 6),
      new THREE.MeshStandardMaterial({
        color: '#ffcf7d',
        emissive: '#ff9d3b',
        emissiveIntensity: 1.4,
        roughness: 0.3,
      })
    );
    lanternBody.position.set(gateLx, gateBaseY + gateH - 0.44, 0);
    group.add(lanternBody);
  }

  // 4. Rotated walkable bridge deck surface (plus gentle earth ramp approach at both ends!)
  ctx.walkableSurfaces.push({
    id: `${id}_deck`,
    getHeight: (x: number, z: number) => {
      const dx = x - cx;
      const dz = z - cz;
      // Rotate into bridge local space (lx along span, lz across width)
      const lx = dx * cosA + dz * sinA;
      const lz = -dx * sinA + dz * cosA;
      if (Math.abs(lx) <= span * 0.58 && Math.abs(lz) <= width * 0.56) {
        return Math.max(archY(lx) + 0.08, getGroundHeight(x, z));
      }
      return null;
    },
  });

  // 5. Cultural discovery point at bridge entrance
  const gateWorld = new THREE.Vector3(gateLx, gateBaseY + 1.4, 0)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), -angle)
    .add(new THREE.Vector3(cx, 0, cz));
  ctx.interactables.push({
    id: `info_${id}`,
    position: gateWorld,
    radius: 3.6,
    getLabel: () => `查看公共设施 · ${infoTitle}`,
    onInteract: () => ctx.showInfoCard('E 类 · 公共设施', infoTitle, infoBody),
  });

  ctx.scene.add(group);
  return group;
}

/**
 * Builds both real OpenStreetMap Hemu River crossings:
 * 1. Main Hemu Wooden Bridge (禾木桥, OSM way/80111959)
 * 2. Northern Pedestrian Footbridge (禾木河人行桥, OSM way/1467196277)
 */
export function buildHemuBridge(ctx: WorldContext, tex: TextureBundle): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.name = 'HemuBridges';

  const mb = HEMU_GEO.bridge.main;
  const mainBridge = buildRotatedTimberBridge(ctx, tex, {
    id: 'HM-E-01',
    name: '禾木桥',
    cx: mb.center[0],
    cz: mb.center[1],
    angle: mb.angle,
    span: 10.6,
    width: 3.1,
    archRise: 0.92,
    hasArchGate: true,
    infoTitle: '禾木桥（HM-E-01）',
    infoBody:
      '依据 OpenStreetMap 实测位置（way/80111959）复现的禾木老木桥，斜跨东北—西南向禾木河，东南端衔接美丽峰路进入禾木老村，西北端衔接马队售票处与登往哈登观景台的山林步道。',
  });
  wrapper.add(mainBridge);

  const fb = HEMU_GEO.bridge.foot;
  if (fb) {
    const footBridge = buildRotatedTimberBridge(ctx, tex, {
      id: 'HM-E-07',
      name: '禾木河人行桥',
      cx: fb.center[0],
      cz: fb.center[1],
      angle: fb.angle,
      span: 10.2,
      width: 2.1,
      archRise: 0.68,
      hasArchGate: false,
      infoTitle: '禾木河人行桥（HM-E-07）',
      infoBody:
        '依据 OpenStreetMap 实测位置（way/1467196277）复现的河岸人行木桥，连接老村沿河木栈道与北岸白桦林步道，是冬季观赏禾木河冰凌与村落倒影的极佳步行节点。',
    });
    wrapper.add(footBridge);
  }

  ctx.scene.add(wrapper);
  batchStaticObjects([wrapper], ctx, 'BatchedBridges');
  return wrapper;
}
