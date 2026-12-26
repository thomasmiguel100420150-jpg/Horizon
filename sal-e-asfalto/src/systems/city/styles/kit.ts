/**
 * Building blocks shared by the default district styles (district artists may import them too).
 * Everything is written in the lot frame: origin at the plot centre on the ground, +Z towards the street.
 */
import * as THREE from 'three';
import type { GeometrySink, Mat, SurfacePattern } from '../../../contracts/city';
import type { Lot } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';

export type V = { x: number; y: number; z: number };
export const v = (x: number, y: number, z: number): V => ({ x, y, z });

export const TRIM = 0xf3ead7;
export const TERRACOTTA = [0xc4633c, 0xb5553a, 0xc9714a, 0xa84e36] as const;

export const mat = (pattern: SurfacePattern, color: number, extra: Omit<Mat, 'pattern' | 'color'> = {}): Mat => ({ pattern, color, ...extra });
export const plaster = (color: number, wear = 0.3): Mat => ({ pattern: 'plaster', color, wear });
export const flat = (color: number, wear = 0.15): Mat => ({ pattern: 'plain', color, wear });
export const iron = (color = 0x2c3b36): Mat => ({ pattern: 'plain', color, rough: 0.55, metal: 0.3, wear: 0.35 });

/** Runs `fn` in the lot frame with the plot's width and depth. */
export const onLot = (s: GeometrySink, lot: Lot, fn: (s: GeometrySink, w: number, d: number) => void): void =>
  s.at(v(lot.rect.x, lot.ground, lot.rect.z), lot.rect.heading, (f) => fn(f, lot.rect.width, lot.rect.depth));

export interface Faces { front?: Mat | null; right?: Mat | null; back?: Mat | null; left?: Mat | null }
/** Four walls of a box, each with its own material. "Right" is +X, the building's own left. */
export const walls = (s: GeometrySink, x: number, z: number, w: number, d: number, y0: number, y1: number, f: Faces): void => {
  const a = x - w / 2, b = x + w / 2, near = z + d / 2, far = z - d / 2;
  if (f.front) s.quad(v(a, y0, near), v(b, y0, near), v(b, y1, near), v(a, y1, near), f.front);
  if (f.right) s.quad(v(b, y0, near), v(b, y0, far), v(b, y1, far), v(b, y1, near), f.right);
  if (f.back) s.quad(v(b, y0, far), v(a, y0, far), v(a, y1, far), v(b, y1, far), f.back);
  if (f.left) s.quad(v(a, y0, far), v(a, y0, near), v(a, y1, near), v(a, y1, far), f.left);
};

export const all = (m: Mat): Faces => ({ front: m, right: m, back: m, left: m });
export const faces = (front: Mat, side: Mat, back = side): Faces => ({ front, right: side, left: side, back });

/** A horizontal rectangle seen from above. */
export const deck = (s: GeometrySink, x: number, z: number, w: number, d: number, y: number, m: Mat): void =>
  s.quad(v(x - w / 2, y, z + d / 2), v(x + w / 2, y, z + d / 2), v(x + w / 2, y, z - d / 2), v(x - w / 2, y, z - d / 2), m);

/** Flat roof with its parapet. */
export const flatRoof = (s: GeometrySink, x: number, z: number, w: number, d: number, y: number, wall: Mat, floor: Mat = mat('concrete', 0x9b948a, { wear: 0.5 }), parapet = 0.6): void => {
  deck(s, x, z, w, d, y, floor);
  if (s.lod || parapet <= 0) return;
  const t = 0.18;
  for (const side of [-1, 1]) {
    s.box(x, y, z + side * (d / 2 - t / 2), w, parapet, t, wall, { top: flat(TRIM, 0.4) });
    s.box(x + side * (w / 2 - t / 2), y, z, t, parapet, d - t * 2, wall, { top: flat(TRIM, 0.4) });
  }
};

/** A moulding round a building at height y. */
export const cornice = (s: GeometrySink, x: number, z: number, w: number, d: number, y: number, color = TRIM, out = 0.16, h = 0.18): void => {
  if (!s.lod) s.box(x, y, z, w + out * 2, h, d + out * 2, flat(color, 0.35), { bottom: true });
};

/** Sloped canopy over a shop front or a porch, at the wall plane z. */
export const awning = (s: GeometrySink, x: number, y: number, z: number, w: number, out: number, color: number, stripe = TRIM): void => {
  if (s.lod) return;
  const cloth = mat('fabric', color, { accent: stripe, wear: 0.25 }), a = x - w / 2, b = x + w / 2, low = y - out * 0.42;
  s.quad(v(a, low, z + out), v(b, low, z + out), v(b, y, z), v(a, y, z), cloth, { doubleSided: true });
  s.quad(v(a, low - 0.22, z + out), v(b, low - 0.22, z + out), v(b, low, z + out), v(a, low, z + out), cloth, { doubleSided: true });
};

/** A thin upright seen from the street: one face is all a post needs, at a fifth of the triangles of a box. */
export const bar = (s: GeometrySink, x: number, y: number, z: number, w: number, h: number, m: Mat): void =>
  s.quad(v(x - w / 2, y, z), v(x + w / 2, y, z), v(x + w / 2, y + h, z), v(x - w / 2, y + h, z), m);

/** Iron balcony: slab, posts and handrail, from the wall plane z outwards. */
export const balcony = (s: GeometrySink, x: number, y: number, z: number, w: number, out: number, rail: Mat = iron(), slab: Mat = flat(TRIM, 0.4)): void => {
  if (s.lod) return;
  s.box(x, y - 0.14, z + out / 2, w, 0.14, out, slab, { bottom: true });
  const edge = z + out - 0.04;
  s.box(x, y + 0.98, edge, w, 0.06, 0.06, rail);
  for (const side of [-1, 1]) s.box(x + side * (w / 2 - 0.03), y + 0.98, z + out / 2, 0.06, 0.06, out - 0.06, rail);
  const n = Math.max(2, Math.round(w / 0.45));
  for (let i = 0; i <= n; i++) bar(s, x - w / 2 + 0.03 + (i * (w - 0.06)) / n, y, edge, 0.04, 1, rail);
};

/** Plank door in a pale frame, on the wall plane z. */
export const door = (s: GeometrySink, x: number, z: number, w: number, h: number, color: number, frame = TRIM): void => {
  if (s.lod) return;
  const q = (x0: number, x1: number, y1: number, depth: number, m: Mat): void =>
    s.quad(v(x0, 0, z + depth), v(x1, 0, z + depth), v(x1, y1, z + depth), v(x0, y1, z + depth), m);
  q(x - w / 2 - 0.14, x + w / 2 + 0.14, h + 0.14, 0.025, flat(frame, 0.3));
  q(x - w / 2, x + w / 2, h, 0.05, mat('wood', color, { wear: 0.4, scale: 1.3 }));
};

/** Blue water tank on two sleepers: every flat roof in Santa Maré has one. */
export const waterTank = (s: GeometrySink, x: number, y: number, z: number, r = 0.65): void => {
  if (s.lod) return;
  s.box(x, y, z, r * 2, 0.16, r * 2, flat(0x7d766c));
  s.cylinder(x, y + 0.16, z, r, r * 1.25, flat(0x2f74bd, 0.25), { sides: 10, top: r * 0.92 });
  s.cylinder(x, y + 0.16 + r * 1.25, z, r * 0.95, 0.12, flat(0x255f9c), { sides: 10, top: r * 0.2 });
};

export const antenna = (s: GeometrySink, x: number, y: number, z: number, h = 2.2): void => {
  if (s.lod) return;
  s.box(x, y, z, 0.05, h, 0.05, iron(0x55585c));
  for (const [dy, len] of [[h - 0.05, 1], [h - 0.3, 0.75], [h - 0.55, 0.55]]) s.box(x, y + dy, z, len, 0.03, 0.03, iron(0x8b9096));
};

export const clothesline = (s: GeometrySink, x: number, y: number, z: number, w: number, rng: Rng): void => {
  if (s.lod) return;
  for (const side of [-1, 1]) s.box(x + (side * w) / 2, y, z, 0.05, 1.5, 0.05, iron());
  s.tube([v(x - w / 2, y + 1.45, z), v(x, y + 1.35, z), v(x + w / 2, y + 1.45, z)], 0.01, flat(0x555555), 3);
  for (let at = -w / 2 + 0.4; at < w / 2 - 0.3; at += rng.range(0.55, 0.85)) {
    const half = rng.range(0.18, 0.3), drop = rng.range(0.45, 0.8), top = y + 1.36;
    s.quad(v(x + at - half, top - drop, z), v(x + at + half, top - drop, z), v(x + at + half, top, z), v(x + at - half, top, z),
      flat(rng.pick([0xd8382b, 0xf3ead7, 0x2f6f9f, 0xf2b632, 0x4fb3a5, 0xe5688a]), 0.1), { doubleSided: true });
  }
};

const BLOB = [new THREE.IcosahedronGeometry(1, 1), new THREE.IcosahedronGeometry(1, 0)] as const;
const FOLIAGE = [[0x6f9a3e, 0x2f5d3a], [0x7d9150, 0x35543a], [0x5d8a3c, 0x27492f]] as const;

/** A lumpy clump of leaves. */
export const bush = (s: GeometrySink, x: number, y: number, z: number, rx: number, ry: number, rz: number, tone = 0): void => {
  const [color, accent] = FOLIAGE[tone % FOLIAGE.length];
  s.mesh(BLOB[s.lod], mat('foliage', color, { accent }), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(rx, ry, rz)));
};

/** A round-crowned street tree. */
export const tree = (s: GeometrySink, x: number, z: number, h: number, rng: Rng): void => {
  const tone = rng.int(0, 2), r = h * rng.range(0.28, 0.36);
  s.cylinder(x, 0, z, 0.18, h * 0.55, mat('wood', 0x6b4f37, { wear: 0.3 }), { sides: 6, top: 0.1, collide: true });
  bush(s, x, h * 0.72, z, r, r * 0.82, r, tone);
  if (s.lod) return;
  bush(s, x + r * 0.55, h * 0.62, z + r * 0.2, r * 0.66, r * 0.55, r * 0.66, tone + 1);
  bush(s, x - r * 0.45, h * 0.66, z - r * 0.4, r * 0.7, r * 0.6, r * 0.7, tone);
};

/** A leaning coconut palm with a crown of drooping fronds. */
export const palm = (s: GeometrySink, x: number, z: number, h: number, rng: Rng): void => {
  const lean = rng.range(0, Math.PI * 2), bend = h * rng.range(0.06, 0.14);
  const at = (t: number): V => v(x + Math.cos(lean) * bend * t * t, h * t, z + Math.sin(lean) * bend * t * t);
  s.collideBox(x, 0, z, 0.36, h * 0.9, 0.36);
  const trunk = mat('wood', 0x8a6f4f, { wear: 0.3, scale: 0.6 });
  if (s.lod) s.cylinder(x, 0, z, 0.2, h, trunk, { sides: 4, top: 0.14 });
  else s.tube([at(0), at(0.34), at(0.68), at(1)], 0.15, trunk, 6);
  const top = at(1), leaf = mat('foliage', 0x6f9a3e, { accent: 0x2f5d3a }), n = s.lod ? 5 : 8;
  for (let i = 0; i < n; i++) {
    const a = lean + (i / n) * Math.PI * 2, len = h * 0.34 + rng.range(-0.3, 0.3), dx = Math.cos(a), dz = Math.sin(a);
    const mid = v(top.x + dx * len * 0.55, top.y + 0.35, top.z + dz * len * 0.55);
    const tip = v(top.x + dx * len, top.y - len * 0.32, top.z + dz * len);
    const left = v(mid.x - dz * 0.45, mid.y - 0.18, mid.z + dx * 0.45), right = v(mid.x + dz * 0.45, mid.y - 0.18, mid.z - dx * 0.45);
    for (const [p, q, r] of [[top, left, mid], [top, mid, right], [mid, left, tip], [mid, tip, right]]) {
      s.tri(p, q, r, leaf);
      s.tri(p, r, q, leaf);
    }
  }
};

/** A low garden wall along x at the plane z, with a gap for the gate. */
export const gardenWall = (s: GeometrySink, w: number, z: number, m: Mat, gate: number, h = 0.9): void => {
  for (const [x0, x1] of [[-w / 2, gate - 0.7], [gate + 0.7, w / 2]]) {
    if (x1 - x0 < 0.3) continue;
    s.box((x0 + x1) / 2, 0, z, x1 - x0, h, 0.22, m, { collide: true, top: flat(TRIM, 0.4) });
    if (s.lod) continue;
    for (let x = x0 + 0.15; x < x1; x += 0.36) bar(s, x, h, z, 0.045, 0.55, iron());
    s.box((x0 + x1) / 2, h + 0.48, z, x1 - x0, 0.05, 0.05, iron());
  }
};
