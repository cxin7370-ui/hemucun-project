import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTex(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, isSRGB = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  logWood: THREE.CanvasTexture;
  logWoodDark: THREE.CanvasTexture;
  plankWood: THREE.CanvasTexture;
  floorWood: THREE.CanvasTexture;
  birchBark: THREE.CanvasTexture;
  stoneMasonry: THREE.CanvasTexture;
  shyrdakRug: THREE.CanvasTexture;
  firewoodEnds: THREE.CanvasTexture;
  tapestry: THREE.CanvasTexture;
  mountainArt: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  warmGlow: THREE.CanvasTexture;
}

export function createTextureBundle(): TextureBundle {
  // 1. Warm honey-cedar log wood texture
  const buildWood = (baseHex: string, darkHex: string, lightHex: string) => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 120; i++) {
      const y = Math.random() * 512;
      const h = 2 + Math.random() * 6;
      ctx.fillStyle = i % 3 === 0 ? lightHex : darkHex;
      ctx.globalAlpha = 0.08 + Math.random() * 0.14;
      ctx.fillRect(0, y, 512, h);
    }
    // Subtle organic wood grain streaks
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = darkHex;
    for (let i = 0; i < 36; i++) {
      ctx.beginPath();
      const y0 = Math.random() * 512;
      ctx.lineWidth = 1 + Math.random() * 2;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(170, y0 + (Math.random() - 0.5) * 18, 340, y0 + (Math.random() - 0.5) * 18, 512, y0);
      ctx.stroke();
    }
    // Subtle wood knots
    for (let k = 0; k < 5; k++) {
      const kx = 50 + Math.random() * 412;
      const ky = 40 + Math.random() * 432;
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = darkHex;
      ctx.beginPath();
      ctx.ellipse(kx, ky, 14 + Math.random() * 10, 5 + Math.random() * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return finalizeTex(c, 1, 1, true);
  };

  const logWood = buildWood('#9c6236', '#693c1c', '#bc824e');
  const logWoodDark = buildWood('#744525', '#4c2a14', '#945d35');

  // 2. Weathered plank wood (roof / floor)
  const buildPlanks = (baseHex: string, seamHex: string, plankCount: number) => {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    const pw = 512 / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const shade = (Math.random() - 0.5) * 18;
      ctx.fillStyle = shade > 0 ? 'rgba(255,235,205,0.08)' : 'rgba(40,20,8,0.1)';
      ctx.fillRect(i * pw, 0, pw, 512);
      // Grain lines along plank
      ctx.strokeStyle = seamHex;
      ctx.globalAlpha = 0.14;
      for (let g = 0; g < 6; g++) {
        const gx = i * pw + Math.random() * pw;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + (Math.random() - 0.5) * 4, 512);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = seamHex;
      ctx.fillRect(i * pw, 0, 3, 512);
      ctx.globalAlpha = 1;
    }
    return finalizeTex(c, 2, 2, true);
  };

  const plankWood = buildPlanks('#8b5b36', '#4a2c16', 8);
  const floorWood = buildPlanks('#a87447', '#5a391e', 10);

  // 3. Altay White Birch bark texture
  const [bc, bctx] = makeCanvas(256, 512);
  const grad = bctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#f4f1ea');
  grad.addColorStop(0.75, '#ebe7dd');
  grad.addColorStop(1, '#4c463f');
  bctx.fillStyle = grad;
  bctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 85; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 440;
    const w = 14 + Math.random() * 34;
    const h = 2 + Math.random() * 4;
    bctx.fillStyle = Math.random() > 0.25 ? '#2e2b28' : '#6f675d';
    bctx.globalAlpha = 0.65 + Math.random() * 0.3;
    bctx.fillRect(x, y, w, h);
  }
  bctx.globalAlpha = 1;
  const birchBark = finalizeTex(bc, 1, 1, true);

  // 4. River cobblestone masonry (for foundation & I1 fireplace)
  const [sc, sctx] = makeCanvas(512, 512);
  sctx.fillStyle = '#5c5a55';
  sctx.fillRect(0, 0, 512, 512);
  const rows = 9;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    let x = (r % 2) * -32;
    while (x < 540) {
      const sw = 48 + Math.random() * 54;
      const sh = rh - 7;
      const v = 115 + Math.floor(Math.random() * 48);
      const warm = Math.floor(Math.random() * 14);
      sctx.fillStyle = `rgb(${v + warm}, ${v + warm * 0.5}, ${v - 4})`;
      sctx.beginPath();
      sctx.roundRect(x + 3, r * rh + 3, sw - 6, sh, 10);
      sctx.fill();
      sctx.strokeStyle = 'rgba(40,38,35,0.45)';
      sctx.lineWidth = 2;
      sctx.stroke();
      x += sw;
    }
  }
  const stoneMasonry = finalizeTex(sc, 2, 2, true);

  // 5. Vivid Xinjiang / Kazakh geometric Shyrdak felt rug (E2)
  const [rc, rctx] = makeCanvas(512, 512);
  rctx.fillStyle = '#a82328';
  rctx.fillRect(0, 0, 512, 512);
  // Outer indigo border
  rctx.strokeStyle = '#1f446b';
  rctx.lineWidth = 34;
  rctx.strokeRect(24, 24, 464, 464);
  // Golden geometric inner frame
  rctx.strokeStyle = '#e8b343';
  rctx.lineWidth = 10;
  rctx.strokeRect(52, 52, 408, 408);
  // Ivory zigzag border motifs
  rctx.strokeStyle = '#f5ead6';
  rctx.lineWidth = 5;
  for (let i = 64; i <= 448; i += 32) {
    rctx.strokeRect(i - 8, 16, 16, 16);
    rctx.strokeRect(i - 8, 480, 16, 16);
    rctx.strokeRect(16, i - 8, 16, 16);
    rctx.strokeRect(480, i - 8, 16, 16);
  }
  // Central Kazakh diamond medallions (3 medallions)
  const drawMedallion = (cx: number, cy: number, size: number) => {
    rctx.save();
    rctx.translate(cx, cy);
    rctx.fillStyle = '#1f446b';
    rctx.beginPath();
    rctx.moveTo(0, -size);
    rctx.lineTo(size, 0);
    rctx.lineTo(0, size);
    rctx.lineTo(-size, 0);
    rctx.closePath();
    rctx.fill();
    rctx.strokeStyle = '#f5ead6';
    rctx.lineWidth = 6;
    rctx.stroke();

    rctx.fillStyle = '#e8b343';
    rctx.beginPath();
    rctx.moveTo(0, -size * 0.56);
    rctx.lineTo(size * 0.56, 0);
    rctx.lineTo(0, size * 0.56);
    rctx.lineTo(-size * 0.56, 0);
    rctx.closePath();
    rctx.fill();

    rctx.fillStyle = '#b92b27';
    rctx.beginPath();
    rctx.arc(0, 0, size * 0.22, 0, Math.PI * 2);
    rctx.fill();
    rctx.restore();
  };
  drawMedallion(256, 148, 72);
  drawMedallion(256, 256, 86);
  drawMedallion(256, 364, 72);
  drawMedallion(130, 256, 46);
  drawMedallion(382, 256, 46);
  const shyrdakRug = finalizeTex(rc, 1, 1, true);

  // 6. Stacked firewood cut-ends mosaic
  const [fc, fctx] = makeCanvas(256, 256);
  fctx.fillStyle = '#3a2211';
  fctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 7; col++) {
      const cx = col * 36 + 18 + (row % 2) * 10 + (Math.random() - 0.5) * 4;
      const cy = row * 36 + 18 + (Math.random() - 0.5) * 4;
      const r = 13 + Math.random() * 4;
      fctx.fillStyle = '#5c381c';
      fctx.beginPath();
      fctx.arc(cx, cy, r, 0, Math.PI * 2);
      fctx.fill();
      fctx.fillStyle = '#d9b182';
      fctx.beginPath();
      fctx.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
      fctx.fill();
      fctx.strokeStyle = '#9c6e41';
      fctx.lineWidth = 1.5;
      fctx.beginPath();
      fctx.arc(cx, cy, r * 0.44, 0, Math.PI * 2);
      fctx.stroke();
    }
  }
  const firewoodEnds = finalizeTex(fc, 1, 1, true);

  // 7. Kazakh / Tuvan embroidered wall tapestry (民族壁挂毯)
  const [tc, tctx] = makeCanvas(512, 320);
  tctx.fillStyle = '#1b3854';
  tctx.fillRect(0, 0, 512, 320);
  // Warm crimson horizontal bands
  tctx.fillStyle = '#9e2629';
  tctx.fillRect(16, 16, 480, 288);
  tctx.strokeStyle = '#e8b343';
  tctx.lineWidth = 8;
  tctx.strokeRect(24, 24, 464, 272);
  // Repeating ram-horn / diamond step motifs across tapestry
  for (let i = 0; i < 4; i++) {
    const cx = 88 + i * 112;
    const cy = 160;
    tctx.fillStyle = '#1f446b';
    tctx.beginPath();
    tctx.moveTo(cx, cy - 68);
    tctx.lineTo(cx + 48, cy);
    tctx.lineTo(cx, cy + 68);
    tctx.lineTo(cx - 48, cy);
    tctx.closePath();
    tctx.fill();
    tctx.strokeStyle = '#f5ead6';
    tctx.lineWidth = 4;
    tctx.stroke();

    tctx.fillStyle = '#e8b343';
    tctx.beginPath();
    tctx.arc(cx, cy, 18, 0, Math.PI * 2);
    tctx.fill();
  }
  // Golden fringe tassels along bottom
  tctx.fillStyle = '#e8b343';
  for (let x = 24; x < 490; x += 14) {
    tctx.fillRect(x, 294, 5, 22);
  }
  const tapestry = finalizeTex(tc, 1, 1, true);

  // 8. Framed Altay Snow Mountain & Golden Birch Oil Painting (壁炉上方风景画)
  const [mc, mctx] = makeCanvas(384, 256);
  const sky = mctx.createLinearGradient(0, 0, 0, 150);
  sky.addColorStop(0, '#3a6a8c');
  sky.addColorStop(0.65, '#89b7cc');
  sky.addColorStop(1, '#f4d29c');
  mctx.fillStyle = sky;
  mctx.fillRect(0, 0, 384, 256);
  // Twin Altay snow peaks
  mctx.fillStyle = '#f4f8fc';
  mctx.beginPath();
  mctx.moveTo(10, 175);
  mctx.lineTo(125, 58);
  mctx.lineTo(205, 132);
  mctx.lineTo(285, 48);
  mctx.lineTo(380, 175);
  mctx.closePath();
  mctx.fill();
  // Shaded mountain flanks
  mctx.fillStyle = '#4c7591';
  mctx.beginPath();
  mctx.moveTo(125, 58);
  mctx.lineTo(175, 165);
  mctx.lineTo(205, 132);
  mctx.closePath();
  mctx.fill();
  mctx.beginPath();
  mctx.moveTo(285, 48);
  mctx.lineTo(335, 175);
  mctx.lineTo(380, 175);
  mctx.closePath();
  mctx.fill();
  // Golden birch & valley foreground
  mctx.fillStyle = '#2d593a';
  mctx.fillRect(0, 168, 384, 88);
  mctx.fillStyle = '#e6a832';
  for (let i = 0; i < 16; i++) {
    mctx.beginPath();
    mctx.arc(20 + i * 24, 184 + (i % 3) * 8, 16, 0, Math.PI * 2);
    mctx.fill();
  }
  const mountainArt = finalizeTex(mc, 1, 1, true);

  // 9. Soft radial ground contact shadow disc (AO grounding under cabins, trees, boulders)
  const [shc, shctx] = makeCanvas(128, 128);
  const sGrad = shctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(14, 30, 46, 0.56)');
  sGrad.addColorStop(0.48, 'rgba(18, 36, 54, 0.30)');
  sGrad.addColorStop(0.82, 'rgba(22, 42, 62, 0.08)');
  sGrad.addColorStop(1, 'rgba(22, 42, 62, 0)');
  shctx.fillStyle = sGrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shc);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  // 10. Soft additive warm golden halo for windows, porch lanterns & snow bonfire
  const [gc, gctx] = makeCanvas(128, 128);
  const gGrad = gctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gGrad.addColorStop(0, 'rgba(255, 224, 150, 0.95)');
  gGrad.addColorStop(0.32, 'rgba(255, 166, 68, 0.48)');
  gGrad.addColorStop(0.7, 'rgba(255, 120, 32, 0.12)');
  gGrad.addColorStop(1, 'rgba(255, 110, 20, 0)');
  gctx.fillStyle = gGrad;
  gctx.fillRect(0, 0, 128, 128);
  const warmGlow = new THREE.CanvasTexture(gc);
  warmGlow.colorSpace = THREE.SRGBColorSpace;
  warmGlow.needsUpdate = true;

  return {
    logWood,
    logWoodDark,
    plankWood,
    floorWood,
    birchBark,
    stoneMasonry,
    shyrdakRug,
    firewoodEnds,
    tapestry,
    mountainArt,
    contactShadow,
    warmGlow,
  };
}
