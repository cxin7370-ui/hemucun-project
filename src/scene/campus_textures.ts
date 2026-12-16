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

export interface CampusTextureBundle {
  sandstoneFacade: THREE.CanvasTexture;
  sandstoneGlow: THREE.CanvasTexture;
  terracottaFacade: THREE.CanvasTexture;
  terracottaGlow: THREE.CanvasTexture;
  rotundaFacade: THREE.CanvasTexture;
  rotundaGlow: THREE.CanvasTexture;
  dormFacade: THREE.CanvasTexture;
  dormGlow: THREE.CanvasTexture;
  slateRoof: THREE.CanvasTexture;
  plazaPaver: THREE.CanvasTexture;
  campusGround: THREE.CanvasTexture;
  trackSurface: THREE.CanvasTexture;
  turfGrass: THREE.CanvasTexture;
  courtAcrylic: THREE.CanvasTexture;
  concreteSteps: THREE.CanvasTexture;
  gatePlaque: THREE.CanvasTexture;
  rostrumBanner: THREE.CanvasTexture;
  birchBark: THREE.CanvasTexture;
}

export function createCampusTextures(): CampusTextureBundle {
  // 1. Flagship Warm Sandstone & Architectural Window Grid + Paired Night Emissive Window Mask
  const buildFacadePair = (
    wallHex: string,
    bandHex: string,
    winGlassHex: string,
    mullionHex: string,
    cols: number,
    rows: number,
    brickJoints: boolean,
    seed: number
  ): [THREE.CanvasTexture, THREE.CanvasTexture] => {
    const [c, ctx] = makeCanvas(512, 512);
    const [ec, ectx] = makeCanvas(512, 512);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = wallHex;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle masonry / panel grain
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.06)' : 'rgba(60,42,26,0.05)';
      ctx.fillRect(x, y, 8 + Math.random() * 18, 3 + Math.random() * 6);
    }

    if (brickJoints) {
      ctx.strokeStyle = 'rgba(72,44,28,0.12)';
      ctx.lineWidth = 1;
      for (let y = 0; y < 512; y += 16) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
    }

    const rowH = 512 / rows;
    const colW = 512 / cols;

    for (let r = 0; r < rows; r++) {
      const y0 = r * rowH;
      // Floor stringcourse / cornice band
      ctx.fillStyle = bandHex;
      ctx.fillRect(0, y0, 512, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(0, y0 + 10, 512, 3);
      ctx.fillStyle = 'rgba(35,28,22,0.14)';
      ctx.fillRect(0, y0 + rowH - 5, 512, 5);

      // Rhythmic architectural windows + organic per-room night glow variation
      for (let col = 0; col < cols; col++) {
        const wx = col * colW + colW * 0.14;
        const ww = colW * 0.72;
        const wy = y0 + rowH * 0.2;
        const wh = rowH * 0.58;

        // Recessed shadow surround
        ctx.fillStyle = 'rgba(30,26,22,0.34)';
        ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

        // Glass gradient (sky reflection top -> warm deep interior bottom)
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, winGlassHex);
        g.addColorStop(0.55, '#3b586e');
        g.addColorStop(1, '#25394a');
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);

        // Subtle diagonal specular reflection
        ctx.fillStyle = 'rgba(215,238,255,0.18)';
        ctx.beginPath();
        ctx.moveTo(wx + 3, wy + 3);
        ctx.lineTo(wx + ww * 0.55, wy + 3);
        ctx.lineTo(wx + 3, wy + wh * 0.55);
        ctx.closePath();
        ctx.fill();

        // Crisp bronze/slate mullions
        ctx.strokeStyle = mullionHex;
        ctx.lineWidth = 4;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(wx + ww * 0.5, wy);
        ctx.lineTo(wx + ww * 0.5, wy + wh);
        ctx.moveTo(wx, wy + wh * 0.36);
        ctx.lineTo(wx + ww, wy + wh * 0.36);
        ctx.stroke();

        // Stone window sill
        ctx.fillStyle = '#efe7da';
        ctx.fillRect(wx - 4, wy + wh + 2, ww + 8, 5);

        // Paired night glow mask (72% lit classrooms/dorms with warm golden brightness variation!)
        const hVal = Math.abs(Math.sin((r * 13.7 + col * 29.3 + seed * 7.1) * 43.23)) % 1;
        if (hVal > 0.24) {
          const lum = hVal > 0.62 ? '#ffcf78' : '#d69546';
          ectx.fillStyle = lum;
          ectx.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
          // Re-draw dark mullions on emissive mask so window panes stay razor sharp at night!
          ectx.fillStyle = '#000000';
          ectx.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
          ectx.fillRect(wx, wy + wh * 0.36 - 2, ww, 4);
        }
      }
    }
    return [finalizeTex(c, 1, 1, true), finalizeTex(ec, 1, 1, true)];
  };

  const [sandstoneFacade, sandstoneGlow] = buildFacadePair('#e6dac6', '#c59c72', '#6fa0bd', '#5a4a3c', 4, 4, false, 1);
  const [terracottaFacade, terracottaGlow] = buildFacadePair('#c97a5b', '#e7dac7', '#6794b0', '#4f3a30', 4, 4, true, 2);
  const [dormFacade, dormGlow] = buildFacadePair('#e4c8ad', '#ba6f53', '#6b97b3', '#524036', 5, 4, false, 3);

  // 2. Rotunda Alabaster & Silk-Road Teal Glazed Band + Paired Night Glow (TJ-B-01)
  const [rc, rctx] = makeCanvas(512, 512);
  const [rec, rectx] = makeCanvas(512, 512);
  rectx.fillStyle = '#000000';
  rectx.fillRect(0, 0, 512, 512);

  rctx.fillStyle = '#f0ebe0';
  rctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    rctx.fillStyle = 'rgba(130,118,100,0.14)';
    rctx.fillRect(x, 0, 4, 512);
    rctx.fillStyle = 'rgba(255,255,255,0.28)';
    rctx.fillRect(x + 4, 0, 3, 512);
  }
  for (let band = 0; band < 2; band++) {
    const by = band * 256 + 68;
    rctx.fillStyle = '#2d6e78';
    rctx.fillRect(0, by, 512, 86);
    const cg = rctx.createLinearGradient(0, by, 0, by + 86);
    cg.addColorStop(0, '#59a6b0');
    cg.addColorStop(0.5, '#2d6e78');
    cg.addColorStop(1, '#1d4c56');
    rctx.fillStyle = cg;
    rctx.fillRect(0, by + 6, 512, 74);

    rectx.fillStyle = '#75d8d2';
    rectx.fillRect(0, by + 8, 512, 70);

    for (let x = 0; x < 512; x += 32) {
      rctx.fillStyle = '#e5dccb';
      rctx.fillRect(x, by - 4, 7, 94);
      rectx.fillStyle = '#000000';
      rectx.fillRect(x, by - 4, 7, 94);
    }
    rctx.fillStyle = '#cca05b';
    rctx.fillRect(0, by - 10, 512, 7);
    rctx.fillRect(0, by + 86, 512, 6);
  }
  const rotundaFacade = finalizeTex(rc, 1, 1, true);
  const rotundaGlow = finalizeTex(rec, 1, 1, true);

  // 3. Standing-Seam Architectural Slate Roof
  const [slc, slctx] = makeCanvas(512, 512);
  slctx.fillStyle = '#4f5d6b';
  slctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 24) {
    slctx.fillStyle = 'rgba(255,255,255,0.08)';
    slctx.fillRect(x, 0, 3, 512);
    slctx.fillStyle = 'rgba(15,22,30,0.22)';
    slctx.fillRect(x + 3, 0, 2, 512);
  }
  for (let y = 0; y < 512; y += 64) {
    slctx.fillStyle = 'rgba(20,28,36,0.12)';
    slctx.fillRect(0, y, 512, 2);
  }
  const slateRoof = finalizeTex(slc, 1, 1, true);

  // 4. Warm Granite Plaza Paving
  const [pc, pctx] = makeCanvas(512, 512);
  pctx.fillStyle = '#d3cec2';
  pctx.fillRect(0, 0, 512, 512);
  const tile = 64;
  for (let y = 0; y < 512; y += tile) {
    for (let x = 0; x < 512; x += tile) {
      const v = 198 + Math.floor((Math.random() - 0.5) * 20);
      pctx.fillStyle = `rgb(${v + 4}, ${v}, ${v - 8})`;
      pctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }
  const plazaPaver = finalizeTex(pc, 1, 1, true);

  // 5. Campus Courtyard & Road Ground Texture
  const [gc, gctx] = makeCanvas(512, 512);
  gctx.fillStyle = '#c9c4b8';
  gctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    for (let x = 0; x < 512; x += 32) {
      const v = 192 + Math.floor((Math.random() - 0.5) * 14);
      gctx.fillStyle = `rgb(${v + 2}, ${v}, ${v - 6})`;
      gctx.fillRect(x + 1, y + 1, 30, 30);
    }
  }
  const campusGround = finalizeTex(gc, 1, 1, true);

  // 6. Athletic Tartan Running Track Surface
  const [tc, tctx] = makeCanvas(512, 512);
  tctx.fillStyle = '#b94b3b';
  tctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    tctx.fillStyle = i % 2 === 0 ? 'rgba(255,210,190,0.08)' : 'rgba(60,15,10,0.09)';
    tctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  for (let y = 32; y < 512; y += 64) {
    tctx.fillStyle = 'rgba(255,250,245,0.45)';
    tctx.fillRect(0, y, 512, 3);
  }
  const trackSurface = finalizeTex(tc, 1, 1, true);

  // 7. Mowed Striped Football Turf
  const [tfc, tfctx] = makeCanvas(512, 512);
  for (let i = 0; i < 8; i++) {
    tfctx.fillStyle = i % 2 === 0 ? '#4d984c' : '#438a43';
    tfctx.fillRect(i * 64, 0, 64, 512);
  }
  for (let i = 0; i < 2400; i++) {
    tfctx.fillStyle = i % 2 === 0 ? 'rgba(180,235,140,0.07)' : 'rgba(20,55,20,0.07)';
    tfctx.fillRect(Math.random() * 512, Math.random() * 512, 4, 4);
  }
  const turfGrass = finalizeTex(tfc, 1, 1, true);

  // 8. Championship Blue Acrylic Basketball Court
  const [cc, cctx] = makeCanvas(512, 512);
  cctx.fillStyle = '#3b74a8';
  cctx.fillRect(0, 0, 512, 512);
  cctx.strokeStyle = 'rgba(255,255,255,0.22)';
  cctx.lineWidth = 6;
  cctx.strokeRect(14, 14, 484, 484);
  for (let i = 0; i < 1600; i++) {
    cctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(12,35,60,0.05)';
    cctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 3);
  }
  const courtAcrylic = finalizeTex(cc, 1, 1, true);

  // 9. Grandstand Tiered Concrete Steps
  const [stc, stctx] = makeCanvas(512, 512);
  stctx.fillStyle = '#b9b4aa';
  stctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    stctx.fillStyle = '#c8c3b8';
    stctx.fillRect(0, y, 512, 22);
    stctx.fillStyle = '#8b4338';
    stctx.fillRect(0, y + 22, 512, 6);
    stctx.fillStyle = 'rgba(25,25,25,0.25)';
    stctx.fillRect(0, y + 28, 512, 4);
  }
  const concreteSteps = finalizeTex(stc, 1, 1, true);

  // 10. Main Gate Gold-on-Granite Plaque ("团结路校区")
  const [gpc, gpctx] = makeCanvas(1024, 256);
  const gpGrad = gpctx.createLinearGradient(0, 0, 0, 256);
  gpGrad.addColorStop(0, '#2a3744');
  gpGrad.addColorStop(1, '#1c2630');
  gpctx.fillStyle = gpGrad;
  gpctx.fillRect(0, 0, 1024, 256);
  gpctx.strokeStyle = '#e5bd6c';
  gpctx.lineWidth = 10;
  gpctx.strokeRect(18, 18, 988, 220);
  gpctx.fillStyle = '#f4d284';
  gpctx.font = '700 108px "Noto Serif SC", "Songti SC", Georgia, serif';
  gpctx.textAlign = 'center';
  gpctx.textBaseline = 'middle';
  gpctx.fillText('团 结 路 校 区', 512, 114);
  gpctx.fillStyle = '#b9d4e3';
  gpctx.font = '600 28px "Inter", sans-serif';
  gpctx.fillText('TUANJIELU CAMPUS · 3D MICRO-DIORAMA', 512, 198);
  const gatePlaque = finalizeTex(gpc, 1, 1, true);
  gatePlaque.wrapS = THREE.ClampToEdgeWrapping;
  gatePlaque.wrapT = THREE.ClampToEdgeWrapping;

  // 11. North Stadium Rostrum Banner
  const [rbc, rbctx] = makeCanvas(1024, 192);
  rbctx.fillStyle = '#9e2b25';
  rbctx.fillRect(0, 0, 1024, 192);
  rbctx.strokeStyle = '#f2cc73';
  rbctx.lineWidth = 8;
  rbctx.strokeRect(12, 12, 1000, 168);
  rbctx.fillStyle = '#ffebb3';
  rbctx.font = '700 66px "Noto Sans SC", sans-serif';
  rbctx.textAlign = 'center';
  rbctx.textBaseline = 'middle';
  rbctx.fillText('团 结  ·  勤 奋  ·  敬 业  ·  尚 美', 512, 98);
  const rostrumBanner = finalizeTex(rbc, 1, 1, true);
  rostrumBanner.wrapS = THREE.ClampToEdgeWrapping;
  rostrumBanner.wrapT = THREE.ClampToEdgeWrapping;

  // 12. Xinjiang Silver Birch / Poplar Bark
  const [bc, bctx] = makeCanvas(256, 512);
  const bgrad = bctx.createLinearGradient(0, 0, 0, 512);
  bgrad.addColorStop(0, '#ebe7dd');
  bgrad.addColorStop(0.7, '#d8d2c5');
  bgrad.addColorStop(1, '#585148');
  bctx.fillStyle = bgrad;
  bctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 65; i++) {
    bctx.fillStyle = i % 3 === 0 ? '#6f675d' : '#3a352f';
    bctx.globalAlpha = 0.55;
    bctx.fillRect(Math.random() * 256, Math.random() * 440, 14 + Math.random() * 32, 2 + Math.random() * 3);
  }
  bctx.globalAlpha = 1;
  const birchBark = finalizeTex(bc, 1, 1, true);

  return {
    sandstoneFacade,
    sandstoneGlow,
    terracottaFacade,
    terracottaGlow,
    rotundaFacade,
    rotundaGlow,
    dormFacade,
    dormGlow,
    slateRoof,
    plazaPaver,
    campusGround,
    trackSurface,
    turfGrass,
    courtAcrylic,
    concreteSteps,
    gatePlaque,
    rostrumBanner,
    birchBark,
  };
}
