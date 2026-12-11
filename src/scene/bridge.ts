import * as THREE from 'three';
import { TextureBundle } from './textures';
import { getGroundHeight, riverCenterX } from './terrain';
import { WorldContext } from './types';

export const BRIDGE_Z = 8.0;

/**
 * Builds the iconic Hemu Old Wooden Bridge (禾木老木桥) with curved plank arch deck,
 * heavy timber railings, and the signature west-bank curved timber archway gate.
 */
export function buildHemuBridge(ctx: WorldContext, tex: TextureBundle): THREE.Group {
  const group = new THREE.Group();
  group.name = 'HemuWoodenBridge';

  const cx = riverCenterX(BRIDGE_Z);
  const span = 12.2;
  const width = 3.4;
  const deckBaseY = 0.72;
  const archRise = 1.05;

  const logMat = new THREE.MeshStandardMaterial({
    map: tex.logWoodDark,
    roughness: 0.84,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    map: tex.plankWood,
    roughness: 0.82,
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: '#f5f9fd',
    roughness: 0.85,
  });

  const archY = (localX: number) => {
    const u = Math.max(-1, Math.min(1, localX / (span * 0.5)));
    return deckBaseY + Math.cos(u * Math.PI * 0.5) * archRise;
  };

  // 1. Arched wooden deck planks
  const plankCount = 26;
  const plankStep = span / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const lx = -span * 0.5 + (i + 0.5) * plankStep;
    const ly = archY(lx);
    const slope = (archY(lx + 0.2) - archY(lx - 0.2)) / 0.4;
    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(plankStep * 0.88, 0.14, width),
      plankMat
    );
    plank.position.set(cx + lx, ly, BRIDGE_Z);
    plank.rotation.z = Math.atan(slope);
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }

  // 2. Twin curved main support beams & stone-footed river piers
  for (const side of [-1, 1]) {
    const zOff = BRIDGE_Z + side * (width * 0.44);
    for (const px of [-3.4, 3.4]) {
      const pierTop = archY(px) - 0.1;
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, pierTop + 2.2, 8), logMat);
      pier.position.set(cx + px, (pierTop - 2.2) * 0.5, zOff);
      pier.castShadow = true;
      pier.receiveShadow = true;
      group.add(pier);
    }

    // Railing posts + handrails
    const postXs = [-5.4, -3.6, -1.8, 0, 1.8, 3.6, 5.4];
    for (let i = 0; i < postXs.length; i++) {
      const lx = postXs[i];
      const ly = archY(lx);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.05, 7), logMat);
      post.position.set(cx + lx, ly + 0.52, zOff);
      post.castShadow = true;
      group.add(post);

      // Winter snow cap on railing post
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 5), snowMat);
      cap.scale.set(1.1, 0.55, 1.1);
      cap.position.set(cx + lx, ly + 1.06, zOff);
      group.add(cap);
      ctx.snowMeshes.push(cap);

      if (i < postXs.length - 1) {
        const nx = postXs[i + 1];
        const ny = archY(nx);
        const dx = nx - lx;
        const dy = ny - ly;
        const len = Math.hypot(dx, dy);
        for (const railH of [0.46, 0.9]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, len + 0.08, 7), logMat);
          rail.position.set(cx + (lx + nx) * 0.5, (ly + ny) * 0.5 + railH, zOff);
          rail.rotation.z = Math.PI * 0.5 + Math.atan2(dy, dx);
          rail.castShadow = true;
          group.add(rail);
        }
      }
    }
  }

  // 3. Signature Hemu Bridge Timber Archway Gate (原木牌坊门架) on the West bank entrance
  const gateX = cx - span * 0.44;
  const gateBaseY = archY(-span * 0.44);
  const gateH = 3.55;
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, gateH, 8), logMat);
    pillar.position.set(gateX, gateBaseY + gateH * 0.5, BRIDGE_Z + side * (width * 0.52));
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    // Diagonal timber brace
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 6), logMat);
    brace.position.set(gateX, gateBaseY + gateH - 0.55, BRIDGE_Z + side * (width * 0.34));
    brace.rotation.x = side * 0.78;
    brace.castShadow = true;
    group.add(brace);
  }
  // Curved top crossbeam (two angled timber eaves meeting at slight peak)
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, width * 0.7, 8), logMat);
    beam.position.set(gateX, gateBaseY + gateH + 0.05, BRIDGE_Z + side * (width * 0.3));
    beam.rotation.x = Math.PI * 0.5 + side * 0.14;
    beam.castShadow = true;
    group.add(beam);

    // Thick winter snow ridge on top of archway beam
    const snowBeam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, width * 0.68), snowMat);
    snowBeam.position.set(gateX, gateBaseY + gateH + 0.18, BRIDGE_Z + side * (width * 0.3));
    snowBeam.rotation.x = side * 0.14;
    group.add(snowBeam);
    ctx.snowMeshes.push(snowBeam);
  }

  // Warm lantern hanging from bridge archway
  const lanternBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.12, 0.26, 6),
    new THREE.MeshStandardMaterial({
      color: '#ffcf7d',
      emissive: '#ff9d3b',
      emissiveIntensity: 1.4,
      roughness: 0.3,
    })
  );
  lanternBody.position.set(gateX, gateBaseY + gateH - 0.45, BRIDGE_Z);
  group.add(lanternBody);

  // Register walkable bridge deck surface
  ctx.walkableSurfaces.push({
    id: 'hemu_bridge_deck',
    getHeight: (x: number, z: number) => {
      const lx = x - cx;
      if (Math.abs(lx) <= span * 0.52 && Math.abs(z - BRIDGE_Z) <= width * 0.48) {
        return Math.max(archY(lx) + 0.08, getGroundHeight(x, z));
      }
      return null;
    },
  });

  // Side railing colliders so player doesn't accidentally slip off bridge sides
  for (const side of [-1, 1]) {
    ctx.colliders.push({
      type: 'box',
      id: `bridge_rail_${side}`,
      minX: cx - span * 0.48,
      maxX: cx + span * 0.48,
      minZ: BRIDGE_Z + side * (width * 0.5) - 0.16,
      maxZ: BRIDGE_Z + side * (width * 0.5) + 0.16,
      minY: 0,
      maxY: 4,
      enabled: true,
    });
  }

  // Cultural discovery point on the bridge archway (X6)
  ctx.interactables.push({
    id: 'info_hemu_bridge',
    position: new THREE.Vector3(gateX, gateBaseY + 1.5, BRIDGE_Z),
    radius: 3.4,
    getLabel: () => '查看风物 · 禾木老木桥',
    onInteract: () => {
      ctx.showInfoCard(
        '禾木地标',
        '禾木老木桥',
        '横跨碧蓝禾木河的原木古桥，桥头标志性的粗犷木牌坊与木板桥面连接着老村与白桦林。清晨马队与牧民踏雪过桥，是阿勒泰最具代表性的画面之一。'
      );
    },
  });

  ctx.scene.add(group);
  return group;
}
