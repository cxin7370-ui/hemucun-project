import { CAMPUS_BUILDINGS, CAMPUS_CATEGORIES } from '../data/campus_buildings';
import { CAMPUS_HALF_X, CAMPUS_HALF_Z, ISLAND_RADIUS } from './campus_terrain';
import { Season } from './types';

interface MapPin {
  label: string;
  x: number;
  z: number;
  poi: string;
  dx?: number;
  dy?: number;
}

const KEY_PINS: MapPin[] = [
  { label: '田径操场', x: 10.2, z: -30.7, poi: 'stadium', dx: 0, dy: 2 },
  { label: '篮球场', x: 7.2, z: -14.6, poi: 'basketball', dx: 18, dy: 3 },
  { label: '西北公寓', x: -28.2, z: -22.0, poi: 'dorms', dx: -4, dy: -6 },
  { label: 'U形教学楼', x: 18.0, z: 9.0, poi: 'u_complex', dx: 3, dy: 2 },
  { label: '文化长廊', x: -7.5, z: 3.0, poi: 'corridor', dx: -16, dy: -4 },
  { label: '综合主楼', x: -25.4, z: 31.3, poi: 'main_building', dx: -6, dy: 2 },
  { label: '圆形剧场', x: 4.5, z: 32.6, poi: 'rotunda', dx: 8, dy: -7 },
  { label: '团结路校门', x: 10.0, z: 46.0, poi: 'main_gate', dx: 0, dy: 14 },
];

export class CampusMinimap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private size = 190;

  constructor(canvas: HTMLCanvasElement, onTeleport: (poi: string, x?: number, z?: number) => void) {
    this.canvas = canvas;
    this.canvas.width = this.size * 2;
    this.canvas.height = this.size * 2;
    this.ctx = canvas.getContext('2d')!;
    this.ctx.scale(2, 2);

    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * this.size;
      const py = ((e.clientY - rect.top) / rect.height) * this.size;
      const wx = this.pxToWorld(px);
      const wz = this.pxToWorld(py);

      for (const lm of KEY_PINS) {
        if (Math.hypot(wx - lm.x, wz - lm.z) < 9.5) {
          onTeleport(lm.poi);
          return;
        }
      }
      if (Math.hypot(wx, wz) < ISLAND_RADIUS - 5) {
        onTeleport('custom', wx, wz);
      }
    });
  }

  private worldToPx(v: number): number {
    return this.size * 0.5 + (v / (ISLAND_RADIUS * 1.1)) * (this.size * 0.46);
  }

  private pxToWorld(p: number): number {
    return ((p - this.size * 0.5) / (this.size * 0.46)) * (ISLAND_RADIUS * 1.1);
  }

  public render(playerX: number, playerZ: number, playerYaw: number, season: Season) {
    const ctx = this.ctx;
    const S = this.size;
    ctx.clearRect(0, 0, S, S);

    const discFill: Record<Season, string> = {
      autumn: '#b8aa75',
      winter: '#dce8f2',
      spring: '#87b870',
      summer: '#679c59',
    };

    ctx.save();
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = discFill[season];
    ctx.fill();
    ctx.clip();

    // Northern Tianshan snow ridge shading
    ctx.fillStyle = season === 'winter' ? 'rgba(255,255,255,0.65)' : 'rgba(42,76,58,0.34)';
    ctx.fillRect(0, 0, S, this.worldToPx(-54));

    // Tuanjielu Boulevard band
    ctx.fillStyle = 'rgba(65,75,86,0.68)';
    ctx.fillRect(this.worldToPx(-60), this.worldToPx(57.2), this.worldToPx(60) - this.worldToPx(-60), 6.5);

    // Campus rectangular footprint
    const cx0 = this.worldToPx(-CAMPUS_HALF_X);
    const cz0 = this.worldToPx(-CAMPUS_HALF_Z);
    const cw = this.worldToPx(CAMPUS_HALF_X) - cx0;
    const ch = this.worldToPx(CAMPUS_HALF_Z) - cz0;
    ctx.fillStyle = season === 'winter' ? '#e9f1f7' : '#ded8ca';
    ctx.fillRect(cx0, cz0, cw, ch);
    ctx.strokeStyle = 'rgba(45,56,66,0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx0, cz0, cw, ch);

    // Oval track & green football pitch
    const tx = this.worldToPx(10.2);
    const ty = this.worldToPx(-30.7);
    const rx = (24.5 / (ISLAND_RADIUS * 1.1)) * (S * 0.46);
    const ry = (13.4 / (ISLAND_RADIUS * 1.1)) * (S * 0.46);
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#c45b48';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(tx, ty, rx * 0.82, ry * 0.74, 0, 0, Math.PI * 2);
    ctx.fillStyle = season === 'winter' ? '#b8d3c3' : '#4f994d';
    ctx.fill();

    // Twin blue basketball courts
    ctx.fillStyle = '#3d79b0';
    ctx.fillRect(this.worldToPx(-1.4), this.worldToPx(-16.7), this.worldToPx(15.7) - this.worldToPx(-1.4), 4.2);

    // Color-coded A–E campus buildings
    for (const b of CAMPUS_BUILDINGS) {
      if (b.id === 'TJ-D-01' || b.id === 'TJ-D-03') continue;
      const bx = this.worldToPx(b.x);
      const bz = this.worldToPx(b.z);
      const bw = Math.max(4.5, (b.footprintW / (ISLAND_RADIUS * 1.1)) * (S * 0.46));
      const bd = Math.max(4.0, (b.footprintD / (ISLAND_RADIUS * 1.1)) * (S * 0.46));
      ctx.fillStyle = CAMPUS_CATEGORIES[b.category].color;
      ctx.fillRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
      ctx.strokeStyle = '#141e26';
      ctx.lineWidth = 0.65;
      ctx.strokeRect(bx - bw * 0.5, bz - bd * 0.5, bw, bd);
    }

    // Landmark labels
    ctx.textAlign = 'center';
    ctx.font = '700 7.8px sans-serif';
    for (const lm of KEY_PINS) {
      const px = this.worldToPx(lm.x);
      const py = this.worldToPx(lm.z);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(lm.label, px + (lm.dx || 0) + 0.5, py + (lm.dy || 0) + 0.5);
      ctx.fillStyle = '#101d28';
      ctx.fillText(lm.label, px + (lm.dx || 0), py + (lm.dy || 0));
    }

    // North badge
    ctx.fillStyle = 'rgba(16, 29, 40, 0.78)';
    ctx.font = '700 8px sans-serif';
    ctx.fillText('N ↑', S * 0.5, 22);

    // Live player directional arrow
    const ppx = this.worldToPx(playerX);
    const ppy = this.worldToPx(playerZ);
    ctx.save();
    ctx.translate(ppx, ppy);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#d93829';
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(3.8, 3.8);
    ctx.lineTo(0, 1.8);
    ctx.lineTo(-3.8, 3.8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.0;
    ctx.stroke();
    ctx.restore();

    ctx.restore();

    // Outer ring border
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.44, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.52)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
