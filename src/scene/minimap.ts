import { HEMU_GEO, ISLAND_RADIUS, sampleDemHeight } from './terrain';
import { BUILDING_CATEGORIES, HEMU_BUILDINGS } from '../data/hemu_buildings';
import { Season } from './types';

interface MapPin {
  id: string;
  label: string;
  x: number;
  z: number;
  color: string;
  poi?: string;
  dx?: number;
  dy?: number;
}

const KEY_PINS: MapPin[] = [
  { id: 'HM-E-02', label: '哈登观景台', x: -16.92, z: -47.59, color: '#38bdf8', poi: 'viewpoint', dx: 6, dy: -8 },
  { id: 'HM-E-01', label: '禾木桥', x: -10.84, z: 17.71, color: '#f2c166', poi: 'bridge', dx: -16, dy: -6 },
  { id: 'HM-C-01', label: '河畔茶屋', x: 12.6, z: 12.8, color: '#f472b6', poi: 'cabin2_in', dx: 12, dy: -7 },
  { id: 'HM-A-01', label: '图瓦老屋', x: 9.5, z: 29.8, color: '#e69d45', poi: 'cabin1_in', dx: 0, dy: 14 },
  { id: 'HM-B-01', label: '民宿区', x: 41.8, z: 20.2, color: '#60a5fa', poi: 'building:HM-B-01', dx: 2, dy: -8 },
  { id: 'HM-D-01', label: '马厩', x: -25.8, z: 7.2, color: '#a3e635', poi: 'building:HM-D-01', dx: -12, dy: -7 },
];

export class VillageMinimap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private size = 184;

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
        if (Math.hypot(wx - lm.x, wz - lm.z) < 9.5 && lm.poi) {
          onTeleport(lm.poi);
          return;
        }
      }
      if (Math.hypot(wx, wz) < ISLAND_RADIUS - 6) {
        onTeleport('custom', wx, wz);
      }
    });
  }

  private worldToPx(v: number): number {
    return this.size * 0.5 + (v / (ISLAND_RADIUS * 1.12)) * (this.size * 0.46);
  }

  private pxToWorld(p: number): number {
    return ((p - this.size * 0.5) / (this.size * 0.46)) * (ISLAND_RADIUS * 1.12);
  }

  public render(playerX: number, playerZ: number, playerYaw: number, season: Season) {
    const ctx = this.ctx;
    const S = this.size;
    ctx.clearRect(0, 0, S, S);

    // 1. Circular Exhibition Disc Base
    const baseFill: Record<Season, string> = {
      winter: '#dce8f2',
      autumn: '#b99c5e',
      spring: '#7fb364',
      summer: '#5e944d',
    };
    ctx.save();
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = baseFill[season];
    ctx.fill();
    ctx.clip();

    // 2. Real Copernicus DEM High-Ground Ridge Shading (NW/N slopes above +4.5 units)
    ctx.fillStyle = 'rgba(46, 82, 62, 0.28)';
    for (let z = -72; z <= 72; z += 6) {
      for (let x = -72; x <= 72; x += 6) {
        const h = sampleDemHeight(x, z);
        if (h > 4.8) {
          const alpha = Math.min(0.45, (h - 4.8) * 0.032);
          ctx.fillStyle = `rgba(42, 76, 58, ${alpha.toFixed(2)})`;
          ctx.fillRect(this.worldToPx(x) - 3.5, this.worldToPx(z) - 3.5, 7, 7);
        }
      }
    }

    // 3. Real OSM Hemu River (Main + Western Braided Channel)
    const drawPoly = (pts: number[][], stroke: string, width: number) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      pts.forEach(([x, z], idx) => {
        const px = this.worldToPx(x);
        const py = this.worldToPx(z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    };
    const riverColor = season === 'winter' ? '#6fc0da' : '#2f93a8';
    drawPoly(HEMU_GEO.river.main, riverColor, 6.2);
    drawPoly(HEMU_GEO.river.branch, riverColor, 3.2);

    // 4. Real OSM Main Roads & Footpaths
    for (const r of HEMU_GEO.roads.main) {
      drawPoly(r.pts, 'rgba(72, 84, 96, 0.55)', 1.7);
    }
    for (const bw of HEMU_GEO.roads.boardwalk) {
      drawPoly(bw.pts, 'rgba(138, 92, 46, 0.65)', 1.2);
    }

    // 5. Real OSM Context Cabins (subtle dark timber dots showing actual Old Village fabric)
    ctx.fillStyle = 'rgba(110, 68, 38, 0.52)';
    for (const b of HEMU_GEO.contextBuildings) {
      ctx.fillRect(this.worldToPx(b.x) - 1.5, this.worldToPx(b.z) - 1.5, 3, 3);
    }

    // 6. All 25 Five-Category (A–E) Archived Buildings Color-Coded
    for (const b of HEMU_BUILDINGS) {
      const px = this.worldToPx(b.x);
      const py = this.worldToPx(b.z);
      ctx.beginPath();
      ctx.arc(px, py, 2.7, 0, Math.PI * 2);
      ctx.fillStyle = BUILDING_CATEGORIES[b.category].color;
      ctx.fill();
      ctx.strokeStyle = '#141e26';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    // 7. Key Landmark Labels
    ctx.textAlign = 'center';
    for (const lm of KEY_PINS) {
      const px = this.worldToPx(lm.x);
      const py = this.worldToPx(lm.z);
      ctx.fillStyle = '#0e1922';
      ctx.font = '700 8px sans-serif';
      ctx.fillText(lm.label, px + (lm.dx || 0), py + (lm.dy || -7));
    }

    // North Compass Badge
    ctx.fillStyle = 'rgba(16, 29, 40, 0.72)';
    ctx.font = '700 8px sans-serif';
    ctx.fillText('N ↑', S * 0.5, 22);

    // 8. Live Player Arrow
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

    // Outer Exhibition Disc Ring Border
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.44, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
