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
}

const LANDMARKS: MapMarker[] = [
  { id: 'hero1', label: '图瓦老屋', x: -14.5, z: 6.5, color: '#e69d45', poi: 'cabin1_in' },
  { id: 'hero2', label: '河畔茶屋', x: 24.5, z: 11.5, color: '#5fb2d4', poi: 'cabin2_in' },
  { id: 'bridge', label: '禾木老桥', x: riverCenterX(BRIDGE_Z), z: BRIDGE_Z, color: '#f2c166', poi: 'bridge' },
  { id: 'bonfire', label: '篝火广场', x: -5.5, z: 14.5, color: '#ff6d2b', poi: 'bonfire' },
  { id: 'horses', label: '雪地马厩', x: -24.0, z: 3.5, color: '#d4b483', poi: 'cabin1' },
  { id: 'view', label: '哈登观景台', x: -28.0, z: -18.0, color: '#8ad49e', poi: 'viewpoint' },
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
  private size = 210;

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
    ctx.arc(S * 0.5, S * 0.5, S * 0.43, 0, Math.PI * 2);
    ctx.fillStyle = baseFill[season];
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 2. Northern Altay Twin Mountain Peaks Contour
    ctx.fillStyle = 'rgba(46, 82, 62, 0.42)';
    ctx.beginPath();
    ctx.ellipse(this.worldToPx(-20), this.worldToPx(-37), 22, 13, -0.2, 0, Math.PI * 2);
    ctx.ellipse(this.worldToPx(20), this.worldToPx(-38), 23, 14, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 9px sans-serif';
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
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.stroke();

    // 4. Village Main Street & Bridge Cross-Road
    ctx.strokeStyle = 'rgba(84, 96, 108, 0.55)';
    ctx.lineWidth = 3;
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

    // 5. Standard Cabins (small warm wooden squares)
    ctx.fillStyle = '#7d4d2a';
    for (const [cx, cz] of STD_CABINS) {
      ctx.fillRect(this.worldToPx(cx) - 3.5, this.worldToPx(cz) - 3, 7, 6);
    }

    // 6. Interactive Landmark Pins + Labels
    for (const lm of LANDMARKS) {
      const px = this.worldToPx(lm.x);
      const py = this.worldToPx(lm.z);
      ctx.beginPath();
      ctx.arc(px, py, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = lm.color;
      ctx.fill();
      ctx.strokeStyle = '#141e26';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#12202b';
      ctx.font = '700 8.5px sans-serif';
      ctx.fillText(lm.label, px, py - 6.5);
    }

    // 7. Live Player Arrow + Direction Cone
    const ppx = this.worldToPx(playerX);
    const ppy = this.worldToPx(playerZ);
    ctx.save();
    ctx.translate(ppx, ppy);
    // In Three.js yaw=0 faces +Z (down on map), yaw=PI/2 faces +X (right on map)
    ctx.rotate(-playerYaw + Math.PI);
    ctx.fillStyle = '#d93829';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 4.5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}
