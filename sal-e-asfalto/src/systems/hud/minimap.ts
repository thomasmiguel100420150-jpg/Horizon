import type { Cartography } from './cartography';
import { drawAreas, drawArrow, drawIcon, drawRoute, INK, PAPER } from './icons';
import { blipPos, type MapRuntime } from './map-service';

const SEA_COLOR = '#3f93a3';
const ICON = 15;

/** The compass in the brass porthole: the city turns under an arrow that looks where the camera does. */
export class Minimap {
  readonly el = document.createElement('div');
  private canvas = this.el.appendChild(document.createElement('canvas'));
  private size = 0;
  private resize = (): void => { this.size = 0; };

  constructor() {
    this.el.className = 'sa-port';
    addEventListener('resize', this.resize);
  }

  /** `reach` is the metres from centre to rim; `yaw` and `heading` are world headings of camera and player. */
  draw(map: MapRuntime, chart: Cartography | null, here: { x: number; z: number }, yaw: number, heading: number, reach: number): void {
    const size = this.size || (this.size = this.canvas.clientWidth);
    if (!size) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), px = Math.round(size * dpr);
    if (this.canvas.width !== px) this.canvas.width = this.canvas.height = px;
    const g = this.canvas.getContext('2d')!, r = size / 2, turn = yaw - Math.PI, zoom = r / reach;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.save();
    g.beginPath();
    g.arc(r, r, r, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = SEA_COLOR;
    g.fillRect(0, 0, size, size);

    g.save();
    g.translate(r, r);
    g.rotate(turn);
    g.scale(zoom, zoom);
    g.translate(-here.x, -here.z);
    if (chart) g.drawImage(chart.canvas, chart.minX, chart.minZ, chart.width, chart.height);
    drawAreas(g, map.blips(), blipPos);
    if (map.route) drawRoute(g, map.route, here, 4, zoom);
    g.restore();

    const cos = Math.cos(turn), sin = Math.sin(turn), rim = r - ICON * 0.6;
    const mark = (at: { x: number; z: number }, sticky: boolean, draw: (x: number, y: number) => void): void => {
      const dx = (at.x - here.x) * zoom, dz = (at.z - here.z) * zoom;
      let x = dx * cos - dz * sin, y = dx * sin + dz * cos;
      const far = Math.hypot(x, y);
      if (far > rim) {
        if (!sticky) return;
        x *= rim / far; y *= rim / far;
      }
      draw(r + x, r + y);
    };
    for (const b of map.blips()) {
      if (b.icon !== 'player') mark(blipPos(b), !!(b.sticky || b.route), (x, y) => drawIcon(g, b.icon, x, y, ICON, b.color));
    }
    if (map.waypoint) mark(map.waypoint, true, (x, y) => drawIcon(g, 'waypoint', x, y + ICON * 0.6, ICON, undefined));
    drawArrow(g, r, r, yaw - heading, 18);

    // North, pinned to the rim.
    const nx = r + sin * (r - 9), ny = r - cos * (r - 9);
    g.beginPath();
    g.arc(nx, ny, 7.5, 0, Math.PI * 2);
    g.fillStyle = INK;
    g.fill();
    g.fillStyle = PAPER;
    g.font = "11px 'Anton', Impact, sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', nx, ny + 0.5);
    g.restore();
  }

  dispose(): void {
    removeEventListener('resize', this.resize);
    this.el.remove();
  }
}
