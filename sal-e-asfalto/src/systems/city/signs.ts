/** Every sign of the city painted into one canvas, so sign quads are part of the chunk mesh. */
import * as THREE from 'three';
import type { SignSpec } from '../../contracts/city';
import { Rng } from '../../core/rng';

export interface AtlasRect { u0: number; v0: number; u1: number; v1: number }

const hex = (c: number): string => `#${c.toString(16).padStart(6, '0')}`;
const FACES = {
  painted: "'Bowlby One', 'Arial Black', sans-serif",
  poster: "'Anton', Impact, 'Arial Narrow', sans-serif",
  neon: "'Barlow Condensed', 'Arial Narrow', sans-serif",
  plate: "'Barlow Condensed', 'Arial Narrow', sans-serif",
} as const;

/** Loads the lettering before the first sign is painted. */
export const loadSignFonts = async (): Promise<void> => {
  if (typeof document === 'undefined' || !document.fonts) return;
  const wanted = ["40px 'Bowlby One'", "40px 'Anton'", "700 40px 'Barlow Condensed'", "500 40px 'Barlow Condensed'"];
  await Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => [])));
};

/** Text shrunk until it fits `width`. */
const fit = (g: CanvasRenderingContext2D, text: string, font: string, size: number, width: number, weight = ''): number => {
  g.font = `${weight} ${size}px ${font}`;
  const measured = g.measureText(text).width;
  const px = measured > width ? Math.max(6, Math.floor((size * width) / measured)) : size;
  g.font = `${weight} ${px}px ${font}`;
  return px;
};

const paint = (g: CanvasRenderingContext2D, s: SignSpec, w: number, h: number): void => {
  const rng = new Rng(`${s.text}|${s.style}`);
  const font = FACES[s.style], fg = hex(s.fg), bg = hex(s.bg);
  const main = s.sub ? h * 0.52 : h * 0.66, y = s.sub ? h * 0.4 : h * 0.53;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  if (s.style === 'neon') {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.strokeStyle = fg;
    g.shadowColor = fg;
    const tube = (draw: () => void): void => {
      for (const [blur, width, style] of [[h * 0.22, h * 0.07, fg], [h * 0.08, h * 0.045, fg], [0, h * 0.016, '#fffbe8']] as const) {
        g.shadowBlur = blur; g.lineWidth = width; g.strokeStyle = style; draw();
      }
    };
    fit(g, s.text, font, main, w * 0.86, '700');
    tube(() => g.strokeText(s.text, w / 2, y));
    if (s.sub) { fit(g, s.sub, font, h * 0.24, w * 0.8, '500'); tube(() => g.strokeText(s.sub!, w / 2, h * 0.78)); }
    else tube(() => { g.beginPath(); g.roundRect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8, h * 0.18); g.stroke(); });
    g.shadowBlur = 0;
    return;
  }

  // Grime and brush strokes so no board is a flat fill.
  for (let i = 0; i < 130; i++) {
    g.fillStyle = rng.chance(0.5) ? 'rgba(255,250,235,0.07)' : 'rgba(30,20,12,0.08)';
    g.fillRect(rng.range(-20, w), rng.range(0, h), rng.range(4, w * 0.3), rng.range(1, h * 0.1));
  }

  if (s.style === 'painted') {
    g.strokeStyle = fg;
    g.lineWidth = Math.max(2, h * 0.035);
    g.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h * 0.82);
    fit(g, s.text, font, main, w * 0.86);
    // Hand lettering: each letter sits a little off.
    const total = g.measureText(s.text).width;
    let x = w / 2 - total / 2;
    g.textAlign = 'left';
    g.fillStyle = 'rgba(20,14,10,0.45)';
    g.fillText(s.text, x + h * 0.035, y + h * 0.035);
    g.fillStyle = fg;
    for (const ch of s.text) {
      g.save();
      g.translate(x, y + rng.range(-0.018, 0.018) * h);
      g.rotate(rng.range(-0.045, 0.045));
      g.fillText(ch, 0, 0);
      g.restore();
      x += g.measureText(ch).width;
    }
    g.textAlign = 'center';
    if (s.sub) { fit(g, s.sub, FACES.plate, h * 0.24, w * 0.8, '700'); g.fillText(s.sub, w / 2, h * 0.77); }
  } else if (s.style === 'poster') {
    const tall = h > w * 0.9;
    const words = tall ? s.text.split(' ') : [s.text];
    const size = tall ? (h * (s.sub ? 0.62 : 0.8)) / words.length : main;
    words.forEach((word, i) => {
      const wy = tall ? h * 0.1 + size * (i + 0.5) : y;
      fit(g, word, font, size, w * 0.88);
      g.fillStyle = 'rgba(216,56,43,0.55)';
      g.fillText(word, w / 2 + h * 0.012, wy + h * 0.01);
      g.fillStyle = fg;
      g.fillText(word, w / 2, wy);
    });
    if (s.sub) {
      g.fillStyle = fg;
      g.fillRect(w * 0.08, h * 0.74, w * 0.84, h * 0.016);
      fit(g, s.sub, FACES.plate, h * (tall ? 0.11 : 0.22), w * 0.84, '700');
      g.fillText(s.sub, w / 2, h * 0.85);
    }
    // Torn paper edges.
    g.fillStyle = 'rgba(70,58,48,0.9)';
    for (let x = 0; x < w; x += 6) {
      g.fillRect(x, 0, 7, rng.range(0, h * 0.025));
      g.fillRect(x, h - rng.range(0, h * 0.04), 7, h * 0.05);
    }
  } else {
    g.strokeStyle = fg;
    g.lineWidth = Math.max(2, h * 0.05);
    g.beginPath(); g.roundRect(h * 0.07, h * 0.07, w - h * 0.14, h * 0.86, h * 0.1); g.stroke();
    g.fillStyle = fg;
    fit(g, s.text, font, main, w * 0.86, '700');
    g.fillText(s.text, w / 2, y);
    if (s.sub) { fit(g, s.sub, font, h * 0.24, w * 0.8, '500'); g.fillText(s.sub, w / 2, h * 0.76); }
  }
};

export class SignAtlas {
  readonly texture: THREE.CanvasTexture;
  private canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private slots = new Map<string, AtlasRect>();
  private shelves: { y: number; h: number; x: number }[] = [];
  private bottom = 0;
  private full = false;

  constructor(private size = 2048) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.g = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  get(s: SignSpec): AtlasRect {
    const key = `${s.style}|${s.bg}|${s.fg}|${s.width}|${s.height}|${s.text}|${s.sub ?? ''}`;
    let rect = this.slots.get(key);
    if (rect) return rect;
    const ratio = s.width / Math.max(0.05, s.height);
    // About 90 px a metre, within what stays legible and what the atlas can hold.
    let h = Math.round(Math.min(256, Math.max(48, s.height * 90) * (this.size / 2048)));
    let w = Math.round(h * ratio);
    const widest = this.size / 2;
    if (w > widest) { h = Math.round((h * widest) / w); w = widest; }
    w = Math.max(8, w); h = Math.max(8, h);
    const spot = this.place(w + 4, h + 4);
    if (!spot) {
      if (!this.full) console.warn('[city] sign atlas is full: reusing a sign');
      this.full = true;
      return this.slots.values().next().value!;
    }
    const [x, y] = spot;
    this.g.save();
    this.g.translate(x + 2, y + 2);
    this.g.beginPath(); this.g.rect(-2, -2, w + 4, h + 4); this.g.clip();
    paint(this.g, s, w, h);
    this.g.restore();
    const n = this.size;
    rect = { u0: (x + 2) / n, v0: 1 - (y + 2 + h) / n, u1: (x + 2 + w) / n, v1: 1 - (y + 2) / n };
    this.slots.set(key, rect);
    this.texture.needsUpdate = true;
    return rect;
  }

  /** Shelf packing: the first shelf of a close height with room, else a new shelf. */
  private place(w: number, h: number): [number, number] | null {
    let shelf = this.shelves.find((s) => h <= s.h && s.h <= h * 1.35 && s.x + w <= this.size);
    if (!shelf) {
      if (this.bottom + h > this.size || w > this.size) return null;
      shelf = { y: this.bottom, h, x: 0 };
      this.shelves.push(shelf);
      this.bottom += h;
    }
    const at: [number, number] = [shelf.x, shelf.y];
    shelf.x += w;
    return at;
  }

  dispose(): void { this.texture.dispose(); }
}
