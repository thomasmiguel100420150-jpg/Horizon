/** What is underfoot everywhere: a 2 m grid for the ground, plus an index of the decks above it. */
import type { DistrictId, Lot, RoadEdge, SurfaceKind } from '../../contracts/world';
import { fbm2, hash2 } from '../../core/math';
import { Grid, segDist } from './geom';
import { BEACH, ROCK, SALT, shoreAt } from './natural';
import type { Terrain } from './terrain';

const KINDS: SurfaceKind[] = ['asphalt', 'concrete', 'cobble', 'sidewalk', 'sand', 'wetsand', 'grass', 'dirt', 'mud', 'salt', 'rock', 'wood', 'metal', 'water'];
const id = (k: SurfaceKind): number => KINDS.indexOf(k);

/** Width of the wave-pattern promenade between the seafront sidewalk and the sand. */
export const PROMENADE = 9;

/** Brine ponds among the salt pans, between the dikes. */
export const brineAt = (x: number, z: number): boolean => {
  if (x < 432 || z > -380) return false;
  const col = Math.floor((x - 560) / 138), row = Math.floor((z + 1000) / 160);
  const u = (x - 560) / 138 - col, v = (z + 1000) / 160 - row;
  // Rounded ponds with ragged banks, not tiles.
  const bank = 0.82 + 0.36 * fbm2(x / 23, z / 23, 2, 13);
  return hash2(col, row, 7) < 0.34 && ((u - 0.5) / 0.4) ** 4 + ((v - 0.5) / 0.4) ** 4 < bank;
};

/** Natural ground cover before roads and plazas. */
export const coverAt = (x: number, z: number, h: number, slope: number, district: DistrictId): SurfaceKind => {
  if (h < -0.08) return 'water';
  // Low ground this far in is the city plain, nowhere near a shore.
  if (h < 3.7 && !(z < 400 && x > -1000 && x < 700)) {
    const shore = shoreAt(x, z);
    if (shore.type === BEACH && shore.d < 9) return 'wetsand';
    if (shore.type === BEACH && shore.d < 76 && h < 3.25) return 'sand';
    if (shore.type === ROCK && shore.d < 13) return 'rock';
    if (shore.type === SALT && shore.d < 24) return 'sand';
  }
  switch (district) {
    case 'morro': return slope > 0.9 ? 'rock' : fbm2(x / 34, z / 34, 3, 2) > 0.52 ? 'grass' : 'dirt';
    case 'mata': return slope > 0.82 ? 'rock' : fbm2(x / 55, z / 55, 3, 4) > 0.66 ? 'dirt' : 'grass';
    // The salt does not start on a straight line: a ragged margin of bare earth meets the forest.
    case 'salinas': return x < 436 + 44 * fbm2(z / 55, 3, 3, 8) ? 'dirt' : brineAt(x, z) ? 'mud' : 'salt';
    case 'bromelia': case 'coroa': return 'grass';
    case 'operaria': return fbm2(x / 45, z / 45, 3, 6) > 0.6 ? 'dirt' : 'concrete';
    case 'mar': return 'sand';
    default: return 'concrete';
  }
};

const CELL = 2, N = 1300;
const cellOf = (v: number): number => Math.min(N - 1, Math.max(0, ((v + 1300) / CELL) | 0));

/** Ground surface lookup at 2 m resolution. */
export class SurfaceMap {
  private readonly cells = new Uint8Array(N * N);
  /** The ground before roads were laid, for colouring the terrain. */
  private natural = this.cells;

  constructor(terrain: Terrain, district: (x: number, z: number) => DistrictId) {
    for (let i = 0; i < N; i += 2) {
      for (let j = 0; j < N; j += 2) {
        const x = j * CELL - 1298, z = i * CELL - 1298;
        const h = terrain.heightAt(x, z);
        const slope = Math.hypot(terrain.heightAt(x + 3, z) - h, terrain.heightAt(x, z + 3) - h) / 3;
        const k = id(coverAt(x, z, h, slope, district(x, z)));
        this.cells[i * N + j] = this.cells[i * N + j + 1] = this.cells[(i + 1) * N + j] = this.cells[(i + 1) * N + j + 1] = k;
      }
    }
  }

  /** Paints every cell whose centre passes the test inside the box. */
  private paint(x0: number, z0: number, x1: number, z1: number, kind: SurfaceKind, inside: (x: number, z: number) => boolean): void {
    const k = id(kind);
    for (let i = cellOf(z0); i <= cellOf(z1); i++) {
      for (let j = cellOf(x0); j <= cellOf(x1); j++) if (inside(j * CELL - 1299, i * CELL - 1299)) this.cells[i * N + j] = k;
    }
  }
  private stroke(ax: number, az: number, bx: number, bz: number, half: number, kind: SurfaceKind): void {
    this.paint(Math.min(ax, bx) - half, Math.min(az, bz) - half, Math.max(ax, bx) + half, Math.max(az, bz) + half, kind,
      (x, z) => segDist(x, z, ax, az, bx, bz) <= half);
  }

  roads(edges: readonly RoadEdge[], nodes: readonly { pos: { x: number; z: number }; radius: number }[]): void {
    const ground = edges.filter((e) => !e.elevated);
    // All sidewalks first, so that no sidewalk covers a crossing carriageway.
    for (const e of ground) if (e.sidewalk) for (let i = 1; i < e.points.length; i++) this.stroke(e.points[i - 1].x, e.points[i - 1].z, e.points[i].x, e.points[i].z, e.width / 2 + e.sidewalk, 'sidewalk');
    for (const e of ground) for (let i = 1; i < e.points.length; i++) this.stroke(e.points[i - 1].x, e.points[i - 1].z, e.points[i].x, e.points[i].z, e.width / 2, e.surface);
    for (const e of ground) {
      for (const n of [nodes[e.a], nodes[e.b]]) this.stroke(n.pos.x, n.pos.z, n.pos.x, n.pos.z, Math.min(n.radius, e.width / 2), e.surface);
    }
  }

  /** A strip beside a road, on the side whose normal points to the sea (+z). */
  promenade(edge: RoadEdge): void {
    const off = edge.width / 2 + edge.sidewalk + PROMENADE / 2;
    for (let i = 1; i < edge.points.length; i++) {
      const a = edge.points[i - 1], b = edge.points[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      let nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
      if (nz < 0) { nx = -nx; nz = -nz; }
      this.stroke(a.x + nx * off, a.z + nz * off, b.x + nx * off, b.z + nz * off, PROMENADE / 2, 'sidewalk');
    }
  }

  lots(lots: readonly Lot[]): void {
    const kind: Partial<Record<Lot['use'], SurfaceKind>> = { plaza: 'cobble', park: 'grass', parking: 'asphalt' };
    for (const lot of lots) {
      const k = kind[lot.use];
      if (!k) continue;
      const poly = lot.polygon;
      const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
      // Convex and clockwise: inside means on the right of every side.
      this.paint(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), k, (x, z) => poly.every((a, i) => {
        const b = poly[(i + 1) % poly.length];
        return (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]) >= 0;
      }));
    }
  }

  keepNatural(): void { this.natural = this.cells.slice(); }
  at(x: number, z: number): SurfaceKind { return KINDS[this.cells[cellOf(z) * N + cellOf(x)]]; }
  naturalAt(x: number, z: number): SurfaceKind { return KINDS[this.natural[cellOf(z) * N + cellOf(x)]]; }
}

export interface DeckPoint { x: number; y: number; z: number }
interface Span { ax: number; ay: number; az: number; bx: number; by: number; bz: number; half: number; kind: SurfaceKind; first: boolean; last: boolean }

/** Bridges, viaducts, ramps and piers. */
export class Decks {
  private readonly grid = new Grid<Span>(24);
  /** Surface of the deck found by the last call to `top`, or null for bare ground. */
  found: SurfaceKind | null = null;

  add(line: readonly DeckPoint[], width: number, kind: SurfaceKind): void {
    const half = width / 2;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      this.grid.add(Math.min(a.x, b.x) - half, Math.min(a.z, b.z) - half, Math.max(a.x, b.x) + half, Math.max(a.z, b.z) + half,
        { ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z, half, kind, first: i === 1, last: i === line.length - 1 });
    }
  }

  /** Highest surface at or just below y (1.5 m of tolerance), given the ground under it. */
  top(x: number, y: number, z: number, ground: number): number {
    let best = ground;
    this.found = null;
    const cell = this.grid.at(x, z);
    if (!cell) return best;
    for (const s of cell) {
      const dx = s.bx - s.ax, dz = s.bz - s.az;
      let t = ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1);
      // Deck ends are square; joints between pieces are round so curves have no gaps.
      if ((t < -0.01 && s.first) || (t > 1.01 && s.last)) continue;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = s.ax + dx * t - x, ez = s.az + dz * t - z;
      if (ex * ex + ez * ez > s.half * s.half) continue;
      const h = s.ay + (s.by - s.ay) * t;
      if (h >= best - 0.06 && h <= y + 1.5) { best = Math.max(h, best); this.found = s.kind; }
    }
    return best;
  }
}
