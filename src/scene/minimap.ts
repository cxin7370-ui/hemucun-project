import { ISLAND_RADIUS, riverCenterX } from './terrain';
import { BRIDGE_Z } from './bridge';
import { Season } from './types';

export interface MapMarker {
  id: string;
  label: string;
  x: number;
  z: number;
  color: string;
  poi?: string;
  dx?: number;
  dy?: number;
}

const LANDMARKS: MapMarker[] = [
  { id: 'hero1', label: '图瓦老屋', x: -14.5, z: 6.5, color: '#e69d45', poi: 'cabin1_in', dx: 0, dy: -8 },
  { id: 'hero2', label: '河畔茶屋', x: 24.5, z: 11.5, color: '#5fb2d4', poi: 'cabin2_in', dx: 4, dy: -8 },
  { id: 'bridge', label: '禾木老桥', x: riverCenterX(BRIDGE_Z), z: BRIDGE_Z, color: '#f2c166', poi: 'bridge', dx: 0, dy: 14 },
  { id: 'bonfire', label: '篝火', x: -5.5, z: 14.5, color: '#ff6d2b', poi: 'bonfire', dx: -4, dy: 14 },
  { id: 'horses', label: '雪地马厩', x: -24.0, z: 3.5, color: '#d4b483', poi: 'cabin1', dx: -10, dy: 14 },
  { id: 'view', label: '哈登观景台', x: -28.0, z: -18.0, color: '#8ad49e', poi: 'viewpoint', dx: 6, dy: -8 },
];

const STD_CABINS: Array<[number, number]> = [
  [-24.5, 21.0],
  [-11.0, 25.5],
  [-12.0, -9.5],
  [2.5, -17.5],
  [18.5, -6.5],
  [28.5, 24.5],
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

      // Snap to nearest landmark if clicked close to one
      for (const lm of LANDMARKS) {
        if (Math.hypot(wx - lm.x, wz - lm.z) < 7.5 && lm.poi) {
          onTeleport(lm.poi);
          return;
        }
      }
      // Otherwise teleport to clicked walkable coordinate inside island
      if (Math.hypot(wx, wz) < ISLAND_RADIUS - 5 && wz > -24) {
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

    // 1. Island Disc Base
    const baseFill: Record<Season, string> = {
      winter: '#dce8f2',
      autumn: '#b99c5e',
      spring: '#7fb364',
      summer: '#5e944d',
    };
    ctx.beginPath();
    ctx.arc(S * 0.5, S * 0.5, S * 0.44, 0, Math.PI * 2);
    ctx.fillStyle = baseFill[season];
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 2. Northern Altay Twin Mountain Peaks Contour
    ctx.fillStyle = 'rgba(46, 82, 62, 0.42)';
    ctx.beginPath();
    ctx.ellipse(this.worldToPx(-20), this.worldToPx(-37), 20, 11, -0.2, 0, Math.PI * 2);
    ctx.ellipse(this.worldToPx(20), this.worldToPx(-38), 21, 12, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '600 8.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('阿勒泰雪山', S * 0.5, this.worldToPx(-41));

    // 3. Winding Hemu River
    ctx.beginPath();
    for (let z = -26; z <= 52; z += 4) {
      const x = riverCenterX(z);
      const px = this.worldToPx(x);
      const py = this.worldToPx(z);
      if (z === -26) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = season === 'winter' ? '#7ac6df' : '#3296a8';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 4. Village Main Street & Bridge Cross-Road
    ctx.strokeStyle = 'rgba(84, 96, 108, 0.52)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    for (let z = -20; z <= 38; z += 4) {
      const mx = -10.2 + Math.sin(z * 0.065) * 3.8;
      if (z === -20) ctx.moveTo(this.worldToPx(mx), this.worldToPx(z));
      else ctx.lineTo(this.worldToPx(mx), this.worldToPx(z));
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(this.worldToPx(-18), this.worldToPx(BRIDGE_Z));
    ctx.lineTo(this.worldToPx(25), this.worldToPx(BRIDGE_Z + 1.5));
    ctx.stroke();

    // 5. Standard Cabins
    ctx.fillStyle = '#7d4d2a';
    for (const [cx, cz] of STD_CABINS) {
      ctx.fillRect(this.worldToPx(cx) - 3, this.worldToPx(cz) - 2.5, 6, 5);
    }

    // 6. Interactive Landmark Pins + Clean Non-Overlapping Labels
    for (const lm of LANDMARKS) {
      const px = this.worldToPx(lm.x);
      const py = this.worldToPx(lm.z);
      ctx.beginPath();
      ctx.arc(px, py, 3.8, 0, Math.PI * 2);
      ctx.fillStyle = lm.color;
      ctx.fill();
      ctx.strokeStyle = '#141e26';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.fillStyle = '#101d28';
      ctx.font = '700 8px sans-serif';
      ctx.fillText(lm.label, px + (lm.dx || 0), py + (lm.dy || -7));
    }

    // 7. Live Player Arrow
    const ppx = this.worldToPx(playerX);
    const ppy = this.worldToPx(playerZ);
    ctx.save();
    ctx.translate(ppx, ppy);
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#d93829';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4, 4);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();
  }
}
