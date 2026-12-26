import * as THREE from 'three';
import type { BlipIcon, DistrictId, GameContext, InputService, PoiKind } from '../../contracts';
import { tr } from '../../core/i18n';
import { clamp } from '../../core/math';
import type { Screen, UiRuntime } from '../ui/service';
import { drawAreas, drawArrow, drawIcon, drawRoute, ICONS, INK, PAPER } from './icons';
import { blipPos, type MapRuntime } from './map-service';

/** Screen pixels per second of the keys and stick, and one zoom press. */
const PAN = 420, STEP = 1.35;
const MAX_ZOOM = 3, DRAG = 8;
const PLACES: Partial<Record<PoiKind, BlipIcon>> = { home: 'home', garage: 'garage', hospital: 'hospital', police: 'police' };
interface Finger { x: number; y: number; x0: number; y0: number }

/** The whole city, north up. Drag, pinch or keys to look around; a tap or confirm marks a destination. */
export class FullMap implements Screen {
  readonly id = 'map';
  readonly el: HTMLElement | null = null;
  private x: number;
  private z: number;
  private zoom = 0.45;
  private age = Infinity;
  private canvas: HTMLCanvasElement | null = null;
  private fingers = new Map<number, Finger>();
  private dragged = false;
  private labels: Array<{ id: DistrictId; x: number; z: number; name: string }> = [];

  constructor(private ctx: GameContext, private map: MapRuntime, private ui: UiRuntime) {
    const here = map.here();
    this.x = here.x; this.z = here.z;
    if (!ctx.headless) {
      this.zoom = clamp(innerHeight / 800, 0.25, MAX_ZOOM);
      this.el = this.build();
      this.draw();
    }
  }

  input(input: InputService, dt: number): void {
    if (input.tapped('map') || input.tapped('back')) { this.back(); return; }
    const x = input.axis('move_x') || Number(input.down('right')) - Number(input.down('left'));
    const y = -input.axis('move_y') || Number(input.down('down')) - Number(input.down('up'));
    if (x || y) this.pan(x * PAN * dt, y * PAN * dt);
    if (input.tapped('tab_next')) this.scale(STEP);
    else if (input.tapped('tab_prev')) this.scale(1 / STEP);
    if (input.tapped('confirm')) this.mark(this.x, this.z);
  }

  /** Sets the destination there, snapping to a mark nearby; on the destination itself, clears it. */
  mark(x: number, z: number): void {
    const near = 18 / this.zoom, old = this.map.waypoint;
    this.age = Infinity;
    if (old && Math.hypot(old.x - x, old.z - z) < near) { this.map.waypoint = null; return; }
    const hit = this.map.blips().map(blipPos).find((p) => Math.hypot(p.x - x, p.z - z) < near);
    const tx = hit?.x ?? x, tz = hit?.z ?? z;
    this.map.waypoint = new THREE.Vector3(tx, this.ctx.tryGet('world')?.groundHeight(tx, tz) ?? 0, tz);
  }

  back(): void { this.ui.close(this.id); }
  closed(): void { this.el?.remove(); }

  frame(dt: number): void {
    if ((this.age += dt) > 0.12) this.draw();
  }

  private pan(dx: number, dy: number): void {
    const b = this.ctx.tryGet('world')?.layout.bounds;
    this.x = clamp(this.x + dx / this.zoom, b?.minX ?? -1e4, b?.maxX ?? 1e4);
    this.z = clamp(this.z + dy / this.zoom, b?.minZ ?? -1e4, b?.maxZ ?? 1e4);
    this.age = Infinity;
  }
  /** Zooms by `factor`, keeping the point at screen offset (sx, sy) from the centre where it is. */
  private scale(factor: number, sx = 0, sy = 0): void {
    const b = this.ctx.tryGet('world')?.layout.bounds;
    const whole = b && !this.ctx.headless ? Math.min(innerWidth / (b.maxX - b.minX), innerHeight / (b.maxZ - b.minZ)) : 0.1;
    const next = clamp(this.zoom * factor, whole, MAX_ZOOM);
    this.x += sx / this.zoom - sx / next;
    this.z += sy / this.zoom - sy / next;
    this.zoom = next;
    this.pan(0, 0);
  }

  private build(): HTMLElement {
    const el = document.createElement('div');
    el.className = 'sa-map';
    el.innerHTML = '<canvas></canvas><div class="sa-tag"><b></b><span></span></div><div class="sa-tools"></div><div class="sa-hint"></div><ul class="sa-legend"></ul>';
    this.canvas = el.querySelector('canvas')!;
    const tools = el.querySelector('.sa-tools')!;
    const tool = (className: string, text: string, label: string, run: () => void): void => {
      const b = tools.appendChild(document.createElement('button'));
      b.className = className;
      b.textContent = text;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', run);
    };
    tool('sa-close', '✕', tr({ pt: 'Fechar o mapa', en: 'Close the map' }), () => this.back());
    tool('', '+', tr({ pt: 'Aproximar', en: 'Zoom in' }), () => this.scale(STEP));
    tool('', '−', tr({ pt: 'Afastar', en: 'Zoom out' }), () => this.scale(1 / STEP));
    tool('', '◎', tr({ pt: 'Onde estou', en: 'Where I am' }), () => { const here = this.map.here(); this.x = here.x; this.z = here.z; this.age = Infinity; });
    this.listen(this.canvas);
    const world = this.ctx.tryGet('world');
    this.labels = (world?.layout.districts ?? []).filter((d) => d.id !== 'mar').map((d) => {
      // Centre of area of the polygon.
      let area = 0, x = 0, z = 0;
      d.polygon.forEach((a, i) => {
        const b = d.polygon[(i + 1) % d.polygon.length], cross = a[0] * b[1] - b[0] * a[1];
        area += cross; x += (a[0] + b[0]) * cross; z += (a[1] + b[1]) * cross;
      });
      return { id: d.id, x: x / (3 * area || 1), z: z / (3 * area || 1), name: tr(d.name) };
    });
    this.ui.layer('menu')!.appendChild(el);
    this.words(el);
    return el;
  }

  private words(el: HTMLElement): void {
    const device = this.ctx.tryGet('input')?.device ?? 'keyboard';
    el.querySelector('.sa-tag b')!.textContent = tr({ pt: 'Mapa', en: 'Map' });
    el.querySelector('.sa-tag span')!.textContent = 'Santa Maré';
    el.querySelector('.sa-hint')!.textContent = tr(
      device === 'touch' ? { pt: 'Toque para marcar o destino · arraste para mover', en: 'Tap to mark a destination · drag to move' }
        : device === 'gamepad' ? { pt: 'Ⓐ marca o destino · LB e RB aproximam · Ⓑ fecha', en: 'Ⓐ marks a destination · LB and RB zoom · Ⓑ closes' }
          : { pt: 'Clique ou ENTER marca o destino · roda do mouse aproxima · M fecha', en: 'Click or ENTER marks a destination · wheel zooms · M closes' });
    const world = this.ctx.tryGet('world');
    const kinds = new Set<BlipIcon>(this.map.blips().map((b) => b.icon));
    for (const [kind, icon] of Object.entries(PLACES)) if (world?.layout.pois.some((p) => p.kind === kind)) kinds.add(icon);
    if (this.map.waypoint) kinds.add('waypoint');
    el.querySelector('.sa-legend')!.replaceChildren(...[...kinds].slice(0, 8).map((kind) => {
      const li = document.createElement('li'), c = li.appendChild(document.createElement('canvas'));
      c.width = c.height = 36;
      const g = c.getContext('2d')!;
      drawIcon(g, kind, 18, kind === 'waypoint' ? 31 : 18, kind === 'waypoint' ? 22 : 28);
      li.appendChild(document.createElement('span')).textContent = tr(ICONS[kind].name);
      return li;
    }));
  }

  private listen(canvas: HTMLCanvasElement): void {
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      if (!this.fingers.size) this.dragged = false; else this.dragged = true;
      this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
    });
    canvas.addEventListener('pointermove', (e) => {
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y;
      if (this.fingers.size === 1) {
        if (Math.hypot(e.clientX - f.x0, e.clientY - f.y0) > DRAG) this.dragged = true;
        if (this.dragged) this.pan(-dx, -dy);
      } else {
        // Pinch: the two fingers' midpoint stays on the same spot of the city.
        const other = [...this.fingers.values()].find((o) => o !== f)!;
        const before = Math.hypot(f.x - other.x, f.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        this.pan(-dx / 2, -dy / 2);
        if (before > 10) this.scale(after / before, (e.clientX + other.x) / 2 - innerWidth / 2, (e.clientY + other.y) / 2 - innerHeight / 2);
      }
      f.x = e.clientX; f.y = e.clientY;
    });
    const lift = (e: PointerEvent): void => {
      if (!this.fingers.delete(e.pointerId) || this.dragged || e.type !== 'pointerup') return;
      this.mark(this.x + (e.clientX - innerWidth / 2) / this.zoom, this.z + (e.clientY - innerHeight / 2) / this.zoom);
      this.draw();
    };
    canvas.addEventListener('pointerup', lift);
    canvas.addEventListener('pointercancel', lift);
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.scale(e.deltaY < 0 ? STEP : 1 / STEP, e.clientX - innerWidth / 2, e.clientY - innerHeight / 2);
    }, { passive: false });
  }

  private draw(): void {
    const canvas = this.canvas;
    if (!canvas) return;
    this.age = 0;
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const g = canvas.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#3f93a3';
    g.fillRect(0, 0, w, h);
    const chart = this.map.chart(), here = this.map.here();
    // Opening the map is worth finishing the print at once.
    chart?.paint(Infinity);

    g.save();
    g.translate(w / 2, h / 2);
    g.scale(this.zoom, this.zoom);
    g.translate(-this.x, -this.z);
    if (chart) g.drawImage(chart.canvas, chart.minX, chart.minZ, chart.width, chart.height);
    drawAreas(g, this.map.blips(), blipPos);
    if (this.map.route) drawRoute(g, this.map.route, here, 5, this.zoom);
    g.restore();

    const sx = (x: number): number => w / 2 + (x - this.x) * this.zoom, sz = (z: number): number => h / 2 + (z - this.z) * this.zoom;
    const write = (text: string, x: number, y: number, size: number): void => {
      g.font = `${size}px 'Anton', Impact, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 4;
      g.lineJoin = 'round';
      g.strokeStyle = PAPER;
      g.strokeText(text, x, y);
      g.fillStyle = INK;
      g.fillText(text, x, y);
    };
    for (const d of this.labels) write(d.name.toUpperCase(), sx(d.x), sz(d.z), clamp(this.zoom * 30, 11, 20));
    for (const poi of this.ctx.tryGet('world')?.layout.pois ?? []) {
      const icon = PLACES[poi.kind];
      if (icon) drawIcon(g, icon, sx(poi.pos.x), sz(poi.pos.z), 17);
    }
    for (const b of this.map.blips()) {
      if (b.icon === 'player') continue;
      const at = blipPos(b);
      drawIcon(g, b.icon, sx(at.x), sz(at.z), 22, b.color);
      if (b.label) write(tr(b.label), sx(at.x), sz(at.z) + 21, 13);
    }
    const mark = this.map.waypoint;
    if (mark) drawIcon(g, 'waypoint', sx(mark.x), sz(mark.z), 24);
    const player = this.ctx.tryGet('player');
    drawArrow(g, sx(here.x), sz(here.z), Math.PI - (player?.vehicle?.heading ?? player?.character.heading ?? Math.PI), 22);
    // Without a pointer, the centre of the screen is the cursor.
    if (this.ctx.tryGet('input')?.device !== 'touch') {
      g.strokeStyle = INK;
      g.lineWidth = 2;
      g.beginPath();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(w / 2 + dx * 6, h / 2 + dy * 6); g.lineTo(w / 2 + dx * 15, h / 2 + dy * 15); }
      g.stroke();
    }
  }

  render(): void {
    if (!this.el) return;
    this.words(this.el);
    this.draw();
  }
}
