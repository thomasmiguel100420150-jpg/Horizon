/** Small 2D geometry on the ground plane (x east, z south) and a uniform hash grid. */
export type XZ = [x: number, z: number];

export const segT = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => {
  const dx = bx - ax, dz = bz - az;
  const t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1);
  return t < 0 ? 0 : t > 1 ? 1 : t;
};

export const segDist = (x: number, z: number, ax: number, az: number, bx: number, bz: number): number => {
  const t = segT(x, z, ax, az, bx, bz);
  const ex = ax + (bx - ax) * t - x, ez = az + (bz - az) * t - z;
  // Math.sqrt, not Math.hypot: this runs millions of times while the city is built.
  return Math.sqrt(ex * ex + ez * ez);
};

/** Shoelace area. Positive means clockwise seen from above (x right, z down). */
export const area = (poly: ReadonlyArray<readonly [number, number]>): number => {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % poly.length];
    s += ax * bz - bx * az;
  }
  return s / 2;
};

/** Separating axis test for two convex polygons, each shrunk by `gap`. */
export const convexOverlap = (a: ReadonlyArray<Readonly<XZ>>, b: ReadonlyArray<Readonly<XZ>>, gap = 0): boolean => {
  for (const [p, q] of [[a, b], [b, a]]) {
    for (let i = 0; i < p.length; i++) {
      const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length];
      const len = Math.hypot(x1 - x0, z1 - z0) || 1;
      const nx = (z1 - z0) / len, nz = -(x1 - x0) / len;
      let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
      for (const [x, z] of p) { const d = x * nx + z * nz; minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
      for (const [x, z] of q) { const d = x * nx + z * nz; minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
      if (maxA - gap <= minB || maxB - gap <= minA) return false;
    }
  }
  return true;
};

const HALF = 1500;

/** Items bucketed by the cells their bounding box touches. Covers the whole map. */
export class Grid<T> {
  private readonly n: number;
  private readonly cells: (T[] | undefined)[];
  constructor(readonly size: number) {
    this.n = Math.ceil((HALF * 2) / size) + 1;
    this.cells = new Array<T[] | undefined>(this.n * this.n);
  }
  private idx(v: number): number {
    const i = Math.floor((v + HALF) / this.size);
    return i < 0 ? 0 : i >= this.n ? this.n - 1 : i;
  }
  add(x0: number, z0: number, x1: number, z1: number, item: T): void {
    const i1 = this.idx(Math.max(x0, x1)), j1 = this.idx(Math.max(z0, z1));
    for (let i = this.idx(Math.min(x0, x1)); i <= i1; i++) {
      for (let j = this.idx(Math.min(z0, z1)); j <= j1; j++) (this.cells[j * this.n + i] ??= []).push(item);
    }
  }
  at(x: number, z: number): readonly T[] | undefined { return this.cells[this.idx(z) * this.n + this.idx(x)]; }
  /** Items of every cell touching the box. An item spanning several cells is visited once per cell. */
  forBox(x0: number, z0: number, x1: number, z1: number, fn: (item: T) => void): void {
    const i1 = this.idx(x1), j1 = this.idx(z1);
    for (let i = this.idx(x0); i <= i1; i++) {
      for (let j = this.idx(z0); j <= j1; j++) { const c = this.cells[j * this.n + i]; if (c) for (const t of c) fn(t); }
    }
  }
}

/** Road-like segments with a half width, for "how far is the nearest paved edge" queries. */
export class Footprints {
  private grid = new Grid<[number, number, number, number, number]>(32);
  add(ax: number, az: number, bx: number, bz: number, half: number): void {
    const r = half + 8;
    this.grid.add(Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r, [ax, az, bx, bz, half]);
  }
  /** Distance from the point to the nearest footprint edge: negative inside, 8 or more when nothing is near. */
  clearance(x: number, z: number): number {
    let best = 8;
    for (const [ax, az, bx, bz, half] of this.grid.at(x, z) ?? []) best = Math.min(best, segDist(x, z, ax, az, bx, bz) - half);
    return best;
  }
}
