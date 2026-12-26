/**
 * Keeps the world's footpaths walkable: some graze or clip a plot (verges of roads without pavements,
 * the Morro's terraces) and turn corners where street furniture would stand.
 */
import type { Lot, WalkGraph } from '../../contracts/world';

/** Metres a walker's centre needs from a wall. */
const CLEAR = 0.5;
/** A path deeper than this goes right through the plot. */
const MAX_TRIM = 3;
const CELL = 40;

type Sides = [front: number, plusX: number, minusX: number, back: number];

/** Points every `step` metres along every footpath. */
const along = (walk: WalkGraph, step: number, crossings: boolean, fn: (x: number, z: number) => void): void => {
  for (const link of walk.links) {
    if (link.crossing && !crossings) continue;
    const a = walk.nodes[link.a].pos, b = walk.nodes[link.b].pos, n = Math.max(1, Math.ceil(link.length / step));
    for (let k = 0; k <= n; k++) fn(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n);
  }
};

/** Whether no footpath passes within `room` metres (at most 2) of a point. */
export const footwayClearance = (walk: WalkGraph): ((x: number, z: number, room: number) => boolean) => {
  const points = new Map<number, number[]>();
  const key = (i: number, j: number): number => (i + 4096) * 8192 + (j + 4096);
  along(walk, 0.3, true, (x, z) => {
    const k = key(Math.floor(x / 2), Math.floor(z / 2)), list = points.get(k);
    if (list) list.push(x, z);
    else points.set(k, [x, z]);
  });
  return (x, z, room) => {
    const i = Math.floor(x / 2), j = Math.floor(z / 2);
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        const list = points.get(key(a, b));
        for (let n = 0; list && n < list.length; n += 2) if ((list[n] - x) ** 2 + (list[n + 1] - z) ** 2 < room * room) return false;
      }
    }
    return true;
  };
};

/**
 * Smaller copies of the plots a footpath runs into, by lot id; null for a plot it cuts through,
 * which is left open. Squares and parks are meant to be walked across.
 */
export const trimForFootways = (walk: WalkGraph, lots: readonly Lot[]): Map<number, Lot | null> => {
  const cells = new Map<string, Lot[]>();
  for (const lot of lots) {
    const key = `${Math.floor(lot.rect.x / CELL)}:${Math.floor(lot.rect.z / CELL)}`;
    const list = cells.get(key);
    if (list) list.push(lot);
    else cells.set(key, [lot]);
  }
  const trims = new Map<Lot, Sides>(), crossed = new Set<Lot>();
  const check = (x: number, z: number): void => {
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        for (const lot of cells.get(`${a}:${b}`) ?? []) {
          const { rect } = lot, cos = Math.cos(rect.heading), sin = Math.sin(rect.heading);
          const lx = (x - rect.x) * cos - (z - rect.z) * sin, lz = (x - rect.x) * sin + (z - rect.z) * cos;
          const need: Sides = [rect.depth / 2 + CLEAR - lz, rect.width / 2 + CLEAR - lx, rect.width / 2 + CLEAR + lx, rect.depth / 2 + CLEAR + lz];
          const least = Math.min(...need);
          if (least > MAX_TRIM && !lot.reserved && lot.use !== 'plaza' && lot.use !== 'park') crossed.add(lot);
          if (least <= 0 || least > MAX_TRIM) continue;
          const side = need.indexOf(least), trim = trims.get(lot) ?? [0, 0, 0, 0];
          trim[side] = Math.max(trim[side], least);
          trims.set(lot, trim);
        }
      }
    }
  };
  along(walk, 0.75, false, check);
  const out = new Map<number, Lot | null>();
  for (const [lot, [front, plusX, minusX, back]] of trims) {
    const { rect } = lot, cos = Math.cos(rect.heading), sin = Math.sin(rect.heading);
    const dx = (minusX - plusX) / 2, dz = (back - front) / 2;
    out.set(lot.id, {
      ...lot,
      rect: {
        ...rect, x: rect.x + dx * cos + dz * sin, z: rect.z - dx * sin + dz * cos,
        width: Math.max(3, rect.width - plusX - minusX), depth: Math.max(3, rect.depth - front - back),
      },
    });
  }
  for (const lot of crossed) out.set(lot.id, null);
  return out;
};
