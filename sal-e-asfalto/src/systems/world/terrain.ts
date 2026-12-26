/** The height grid: natural land with roads and a few plazas cut into it. */
import type * as THREE from 'three';
import type { RoadEdge } from '../../contracts/world';
import { clamp, smoothstep } from '../../core/math';
import { naturalHeight } from './natural';

export const CELL = 4;
export const COUNT = 652;
/** Off round numbers, so that queries at whole coordinates never fall exactly on a seam of the collider. */
export const ORIGIN = -1300.217;

/** A level rectangle (plaza, apron, lookout) with a soft rim. */
export interface Flat { x: number; z: number; hw: number; hd: number; y?: number }

export class Terrain {
  readonly cell = CELL;
  readonly count = COUNT;
  readonly origin = ORIGIN;
  /** `heights[row * count + column]`: rows run south (+z), columns east (+x). `paved` marks vertices under a road. */
  constructor(readonly heights: Float32Array, readonly paved: Uint8Array) {}

  /** Same two triangles per cell as the physics heightfield, so lookups and wheels agree. */
  heightAt(x: number, z: number): number {
    let u = (x - ORIGIN) / CELL, v = (z - ORIGIN) / CELL;
    u = u < 0 ? 0 : u > COUNT - 1.001 ? COUNT - 1.001 : u;
    v = v < 0 ? 0 : v > COUNT - 1.001 ? COUNT - 1.001 : v;
    const j = u | 0, i = v | 0, k = i * COUNT + j, h = this.heights;
    u -= j; v -= i;
    if (u + v <= 1) return h[k] + (h[k + 1] - h[k]) * u + (h[k + COUNT] - h[k]) * v;
    const far = h[k + COUNT + 1];
    return far + (h[k + COUNT] - far) * (1 - u) + (h[k + 1] - far) * (1 - v);
  }

  normalAt(x: number, z: number, out: THREE.Vector3): THREE.Vector3 {
    const dx = this.heightAt(x + 1.5, z) - this.heightAt(x - 1.5, z);
    const dz = this.heightAt(x, z + 1.5) - this.heightAt(x, z - 1.5);
    return out.set(-dx, 3, -dz).normalize();
  }
}

let current: Terrain | null = null;
/** The city's terrain, once the world system has started. */
export const getTerrain = (): Terrain => {
  if (!current) throw new Error('The terrain is not built yet: get it in init or later, after the world system.');
  return current;
};

/** Calls fn for every grid vertex inside the box. */
const vertices = (x0: number, z0: number, x1: number, z1: number, fn: (k: number, x: number, z: number) => void): void => {
  const j0 = Math.max(0, Math.ceil((x0 - ORIGIN) / CELL)), j1 = Math.min(COUNT - 1, Math.floor((x1 - ORIGIN) / CELL));
  const i0 = Math.max(0, Math.ceil((z0 - ORIGIN) / CELL)), i1 = Math.min(COUNT - 1, Math.floor((z1 - ORIGIN) / CELL));
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) fn(i * COUNT + j, ORIGIN + j * CELL, ORIGIN + i * CELL);
};

interface Carve {
  /** Weighted road height for vertices under a road. */ sum: Float32Array; weight: Float32Array;
  /** Distance past the nearest road's flat core, and that road's height. */ past: Float32Array; side: Float32Array;
  /** Highest the ground may be under an elevated deck. */ roof: Float32Array;
  paved: Uint8Array;
}

/** Collects what each road wants of the vertices around it: one vote per road, from its nearest point. */
const collect = (edges: readonly RoadEdge[]): Carve => {
  const n = COUNT * COUNT;
  const c: Carve = {
    sum: new Float32Array(n), weight: new Float32Array(n), past: new Float32Array(n).fill(1e9), side: new Float32Array(n),
    roof: new Float32Array(n).fill(1e9), paved: new Uint8Array(n),
  };
  /** Per vertex, for the road being collected: squared distance to it and a sharply weighted mean of its heights. */
  const dist = new Float32Array(n).fill(1e9), mean = new Float32Array(n), total = new Float32Array(n);
  const touched: number[] = [];
  for (const e of edges) {
    const pavedHalf = e.width / 2 + e.sidewalk;
    // A vertex a cell's diagonal beyond the pavement still shapes the triangles under it.
    const core = e.elevated ? e.width / 2 + CELL : pavedHalf + CELL * 1.5;
    const reach = e.elevated ? core : core + 14;
    for (let s = 0; s + 1 < e.points.length; s++) {
      const a = e.points[s], b = e.points[s + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz || 1;
      vertices(Math.min(a.x, b.x) - reach, Math.min(a.z, b.z) - reach, Math.max(a.x, b.x) + reach, Math.max(a.z, b.z) + reach, (k, x, z) => {
        const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / len2, 0, 1);
        const ex = a.x + dx * t - x, ez = a.z + dz * t - z, d = ex * ex + ez * ez;
        if (d > reach * reach) return;
        if (dist[k] === 1e9) touched.push(k);
        if (d < dist[k]) dist[k] = d;
        // Nearly the nearest point's height, but without a step where two parts of a bend are equally near.
        const w = 1 / (d + 0.25) ** 3;
        mean[k] += (a.y + (b.y - a.y) * t) * w;
        total[k] += w;
      });
    }
    for (const k of touched) {
      const d = Math.sqrt(dist[k]), h = mean[k] / total[k];
      dist[k] = 1e9;
      mean[k] = total[k] = 0;
      if (e.elevated) { c.roof[k] = Math.min(c.roof[k], h - 0.05); continue; }
      if (d <= pavedHalf) c.paved[k] = 1;
      if (d <= core) {
        // The nearest road rules, so that a neighbour at another height does not bend its surface.
        const w = 1 / (d * d + 0.5) ** 2;
        c.sum[k] += h * w;
        c.weight[k] += w;
      } else if (d - core < c.past[k]) { c.past[k] = d - core; c.side[k] = h; }
    }
    touched.length = 0;
  }
  return c;
};

/** Natural land sampled every 8 m, and exactly only where it steps into the sea. */
const sampleNatural = (h: Float32Array): void => {
  const exact = (i: number, j: number): number => naturalHeight(ORIGIN + j * CELL, ORIGIN + i * CELL);
  for (let i = 0; i < COUNT; i += 2) for (let j = 0; j < COUNT; j += 2) h[i * COUNT + j] = exact(i, j);
  const between = (i: number, j: number, di: number, dj: number): void => {
    const k = i * COUNT + j, step = di * COUNT + dj;
    const a = h[k - step], b = h[k + step];
    const inside = i + di < COUNT && j + dj < COUNT;
    h[k] = inside && !(Math.abs(a - b) > 2 && Math.min(a, b) < 1.5) ? (a + b) / 2 : exact(i, j);
  };
  for (let i = 1; i < COUNT; i += 2) for (let j = 0; j < COUNT; j += 2) between(i, j, 1, 0);
  for (let i = 0; i < COUNT; i++) for (let j = 1; j < COUNT; j += 2) between(i, j, 0, 1);
};

export const buildTerrain = (edges: readonly RoadEdge[], flats: readonly Flat[]): Terrain => {
  const heights = new Float32Array(COUNT * COUNT);
  sampleNatural(heights);
  for (const f of flats) {
    const y = f.y ?? naturalHeight(f.x, f.z), rim = 10;
    vertices(f.x - f.hw - rim, f.z - f.hd - rim, f.x + f.hw + rim, f.z + f.hd + rim, (k, x, z) => {
      const d = Math.hypot(Math.max(0, Math.abs(x - f.x) - f.hw), Math.max(0, Math.abs(z - f.z) - f.hd));
      heights[k] += (y - heights[k]) * (1 - smoothstep(0, rim, d));
    });
  }
  const c = collect(edges);
  for (let k = 0; k < heights.length; k++) {
    if (c.weight[k] > 0) heights[k] = c.sum[k] / c.weight[k];
    else if (c.past[k] < 14) {
      const blend = clamp(Math.abs(heights[k] - c.side[k]) * 1.6, 6, 14);
      heights[k] = c.side[k] + (heights[k] - c.side[k]) * smoothstep(0, blend, c.past[k]);
    }
    // Where a ramp meets a street, the street's level wins.
    if (heights[k] > c.roof[k] && c.weight[k] === 0) heights[k] = c.roof[k];
  }
  return (current = new Terrain(heights, c.paved));
};
