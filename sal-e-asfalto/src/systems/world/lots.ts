/** Building plots: street-facing lots around every block, whole blocks for big landmarks, terraces on the Morro. */
import type { DistrictId, Lot, LotUse, Point2, RoadEdge } from '../../contracts/world';
import { clamp, headingOf, inPolygon } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { Roads } from '../../core/roadgraph';
import { Footprints, Grid, area, convexOverlap, segDist, type XZ } from './geom';
import { MORRO } from './natural';
import type { Terrain } from './terrain';

/** A plot set aside for a landmark before the streets fill up. */
export interface Reservation { id: string; x: number; z: number; w: number; d: number; use: LotUse }
/** A landmark that takes the whole block around (x, z), its front on the side nearest to (faceX, faceZ). */
export interface BlockClaim { id: string; x: number; z: number; faceX: number; faceZ: number; use: LotUse }

/** Angles of the stairways that climb the Morro, from its foot to the summit. */
export const STAIRS = [0.3, 1.25, 2.3, 3.35, 4.3, 5.4];
export const STAIR_FOOT = 292, STAIR_TOP = 50;

interface Side { a: XZ; b: XZ; edge: number }
interface Style { front: [number, number]; depth: [number, number]; height: [number, number]; uses: [LotUse, number][] }

const STYLES: Partial<Record<DistrictId, Style>> = {
  centro: { front: [8, 15], depth: [13, 21], height: [7, 17], uses: [['residential', 0.52], ['commercial', 0.44], ['parking', 0.02], ['plaza', 0.02]] },
  torres: { front: [24, 40], depth: [24, 36], height: [40, 90], uses: [['office', 0.72], ['commercial', 0.18], ['plaza', 0.1]] },
  orla: { front: [14, 28], depth: [17, 30], height: [10, 26], uses: [['residential', 0.55], ['commercial', 0.4], ['park', 0.05]] },
  operaria: { front: [10, 17], depth: [14, 23], height: [5, 8], uses: [['house', 0.8], ['commercial', 0.12], ['empty', 0.08]] },
  bromelia: { front: [12, 18], depth: [15, 26], height: [4, 8], uses: [['house', 0.86], ['commercial', 0.06], ['park', 0.08]] },
  cais: { front: [28, 52], depth: [22, 44], height: [8, 15], uses: [['industrial', 0.85], ['parking', 0.1], ['empty', 0.05]] },
  coroa: { front: [20, 32], depth: [18, 30], height: [6, 10], uses: [['residential', 0.6], ['park', 0.4]] },
};
const WORKS: Style = { front: [30, 46], depth: [24, 36], height: [8, 14], uses: [['industrial', 1]] };

/** The faces of the street network, each as its boundary pieces in clockwise order. */
const blocks = (roads: Roads): { edge: RoadEdge; points: XZ[] }[][] => {
  const ground = roads.edges.filter((e) => !e.elevated && e.kind !== 'runway');
  interface Half { edge: RoadEdge; from: number; to: number; points: XZ[]; angle: number; used: boolean; twin: Half }
  const out: Half[][] = roads.nodes.map(() => []);
  const halves: Half[] = [];
  for (const edge of ground) {
    const points = edge.points.map((p): XZ => [p.x, p.z]);
    const make = (from: number, to: number, pts: XZ[]): Half => {
      const [x0, z0] = pts[0], [x1, z1] = pts[Math.min(2, pts.length - 1)];
      const h = { edge, from, to, points: pts, angle: Math.atan2(z1 - z0, x1 - x0), used: false } as Half;
      out[from].push(h);
      halves.push(h);
      return h;
    };
    const a = make(edge.a, edge.b, points), b = make(edge.b, edge.a, [...points].reverse());
    a.twin = b; b.twin = a;
  }
  for (const list of out) list.sort((a, b) => a.angle - b.angle);
  const faces: { edge: RoadEdge; points: XZ[] }[][] = [];
  for (const start of halves) {
    if (start.used) continue;
    const face: Half[] = [];
    for (let h = start; !h.used;) {
      h.used = true;
      face.push(h);
      const list = out[h.to];
      h = list[(list.indexOf(h.twin) + list.length - 1) % list.length];
    }
    const outline = face.flatMap((h) => h.points.slice(0, -1));
    const size = area(outline);
    if (size > 600 && size < 130_000) faces.push(face);
  }
  return faces;
};

/** Douglas-Peucker: the few points that still follow a curved kerb. */
const simplify = (pts: XZ[], tolerance: number): XZ[] => {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let far = 0, index = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i][0], pts[i][1], a[0], a[1], b[0], b[1]);
    if (d > far) { far = d; index = i; }
  }
  if (far <= tolerance) return [a, b];
  return [...simplify(pts.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(pts.slice(index), tolerance)];
};

/** The buildable outline of a block: each side pushed in past carriageway and sidewalk. */
const inset = (face: { edge: RoadEdge; points: XZ[] }[]): Side[] => {
  const lines = face.flatMap(({ edge, points }) => {
    const pts = simplify(points, 2.2), push = edge.width / 2 + edge.sidewalk + 0.7;
    return pts.slice(1).map((b, i) => {
      const a = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
      return { a: [a[0] + nx * push, a[1] + nz * push] as XZ, b: [b[0] + nx * push, b[1] + nz * push] as XZ, edge: edge.id, push };
    });
  });
  const corners = lines.map((p, i): XZ => {
    const q = lines[(i + 1) % lines.length];
    const rx = p.b[0] - p.a[0], rz = p.b[1] - p.a[1], sx = q.b[0] - q.a[0], sz = q.b[1] - q.a[1];
    const den = rx * sz - rz * sx;
    const mid: XZ = [(p.b[0] + q.a[0]) / 2, (p.b[1] + q.a[1]) / 2];
    if (Math.abs(den) < 0.12 * Math.hypot(rx, rz) * Math.hypot(sx, sz)) return mid;
    const t = ((q.a[0] - p.a[0]) * sz - (q.a[1] - p.a[1]) * sx) / den;
    const hit: XZ = [p.a[0] + rx * t, p.a[1] + rz * t];
    return Math.hypot(hit[0] - mid[0], hit[1] - mid[1]) < 3 * Math.max(p.push, q.push) ? hit : mid;
  });
  return lines.map((l, i) => ({ a: corners[(i + lines.length - 1) % lines.length], b: corners[i], edge: l.edge }));
};

export interface LotContext {
  roads: Roads;
  terrain: Terrain;
  districtAt(x: number, z: number): DistrictId;
  streets: Footprints;
  decks: Footprints;
  rng: Rng;
}

const pick = (rng: Rng, uses: [LotUse, number][]): LotUse => rng.weighted(uses, (u) => u[1])[0];

export const buildLots = (ctx: LotContext, claims: readonly BlockClaim[], reservations: readonly Reservation[]): Lot[] => {
  const { rng, terrain } = ctx;
  const lots: Lot[] = [];
  const taken = new Grid<XZ[]>(48);

  const overlaps = (quad: XZ[]): boolean => {
    let hit = false;
    const xs = quad.map((p) => p[0]), zs = quad.map((p) => p[1]);
    taken.forBox(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (o) => { hit ||= convexOverlap(quad, o, 0.15); });
    return hit;
  };
  /** Dry, off every road and deck, and not on top of another plot. */
  const free = (quad: XZ[], margin = 0): boolean => {
    const cx = (quad[0][0] + quad[2][0]) / 2, cz = (quad[0][1] + quad[2][1]) / 2;
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = quad[i], [x1, z1] = quad[(i + 1) % 4];
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4);
      for (let k = 0; k < n; k++) {
        const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n;
        if (ctx.streets.clearance(x, z) < margin || ctx.decks.clearance(x, z) < 0.5 || terrain.heightAt(x, z) < 0.7) return false;
      }
    }
    return ctx.streets.clearance(cx, cz) >= margin && terrain.heightAt(cx, cz) > 0.7 && !overlaps(quad);
  };

  /** A rectangle from its street side a-b, going `depth` metres back. */
  const quadOf = (a: XZ, b: XZ, depth: number): XZ[] => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    return [a, b, [b[0] + nx * depth, b[1] + nz * depth], [a[0] + nx * depth, a[1] + nz * depth]];
  };
  const add = (quad: XZ[], edge: number, block: number, use: LotUse, maxHeight: number, corner: boolean, reserved?: string): Lot => {
    const [a, b, , d] = quad;
    const width = Math.hypot(b[0] - a[0], b[1] - a[1]), depth = Math.hypot(d[0] - a[0], d[1] - a[1]);
    const out: Point2 = [(a[0] - d[0]) / depth, (a[1] - d[1]) / depth];
    const x = (quad[0][0] + quad[2][0]) / 2, z = (quad[0][1] + quad[2][1]) / 2;
    const levels = quad.map((p) => terrain.heightAt(p[0], p[1]));
    const district = ctx.districtAt(x, z);
    // On the hillside houses stand on their low side and dig into the slope.
    const ground = district === 'morro' ? Math.min(...levels) : (levels[0] + levels[1] + levels[2] + levels[3]) / 4;
    const lot: Lot = {
      id: lots.length, block, district, polygon: quad, front: { a, b, out, edge },
      rect: { x, z, width, depth, heading: headingOf(out[0], out[1]) }, ground, use, maxHeight, corner,
      seed: rng.int(1, 0x7fffffff), ...(reserved ? { reserved } : {}),
    };
    lots.push(lot);
    taken.add(Math.min(...quad.map((p) => p[0])), Math.min(...quad.map((p) => p[1])), Math.max(...quad.map((p) => p[0])), Math.max(...quad.map((p) => p[1])), quad);
    return lot;
  };

  const nearestStreet = (x: number, z: number): { edge: number; tx: number; tz: number; px: number; pz: number } => {
    const hit = ctx.roads.nearest({ x, y: terrain.heightAt(x, z), z }, 300, (e) => !e.elevated && e.kind !== 'runway')!;
    return { edge: hit.edge.id, tx: hit.tangent.x, tz: hit.tangent.z, px: hit.point.x, pz: hit.point.z };
  };
  for (const r of reservations) {
    // Square to the street it faces.
    const s = nearestStreet(r.x, r.z), len = Math.hypot(s.tx, s.tz) || 1;
    let ux = s.tx / len, uz = s.tz / len;
    if ((s.px - r.x) * uz - (s.pz - r.z) * ux < 0) { ux = -ux; uz = -uz; }
    const a: XZ = [r.x - (ux * r.w) / 2 + (uz * r.d) / 2, r.z - (uz * r.w) / 2 - (ux * r.d) / 2];
    const b: XZ = [a[0] + ux * r.w, a[1] + uz * r.w];
    add(quadOf(a, b, r.d), s.edge, -1, r.use, 12, false, r.id);
  }

  /** The biggest tidy rectangle of a block, facing the side nearest to the anchor. */
  const claim = (c: BlockClaim, sides: Side[], block: number): void => {
    const long = sides.reduce((a, b) => (Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1]) >= Math.hypot(b.b[0] - b.a[0], b.b[1] - b.a[1]) ? a : b));
    const len = Math.hypot(long.b[0] - long.a[0], long.b[1] - long.a[1]) || 1;
    const ux = (long.b[0] - long.a[0]) / len, uz = (long.b[1] - long.a[1]) / len;
    const pts = sides.map((s) => [s.a[0] * ux + s.a[1] * uz, -s.a[0] * uz + s.a[1] * ux]);
    let u0 = Math.min(...pts.map((p) => p[0])), u1 = Math.max(...pts.map((p) => p[0]));
    let v0 = Math.min(...pts.map((p) => p[1])), v1 = Math.max(...pts.map((p) => p[1]));
    const world = (u: number, v: number): XZ => [u * ux - v * uz, u * uz + v * ux];
    for (let i = 0; i < 60 && u1 - u0 > 14 && v1 - v0 > 14; i++) {
      const corners = [world(u0, v0), world(u1, v0), world(u1, v1), world(u0, v1)];
      if (free(corners, 0.3)) break;
      u0 += 0.6; u1 -= 0.6; v0 += 0.6; v1 -= 0.6;
    }
    const q = [world(u0, v0), world(u1, v0), world(u1, v1), world(u0, v1)];
    let best = 0, near = Infinity;
    for (let i = 0; i < 4; i++) {
      const d = Math.hypot((q[i][0] + q[(i + 1) % 4][0]) / 2 - c.faceX, (q[i][1] + q[(i + 1) % 4][1]) / 2 - c.faceZ);
      if (d < near) { near = d; best = i; }
    }
    const a = q[best], b = q[(best + 1) % 4], back = q[(best + 2) % 4];
    const quad = quadOf(a, b, Math.hypot(back[0] - b[0], back[1] - b[1]));
    add(quad, nearestStreet((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).edge, block, c.use, c.use === 'office' || c.use === 'landmark' ? 40 : 14, true, c.id);
  };

  const faces = blocks(ctx.roads);
  const open = new Set(claims);
  faces.forEach((face, block) => {
    const sides = inset(face);
    const outline = sides.map((s) => s.a);
    if (area(outline) < 150) return;
    for (const c of open) {
      if (!inPolygon(c.x, c.z, outline)) continue;
      claim(c, sides, block);
      open.delete(c);
      return;
    }
    const cx = outline.reduce((s, p) => s + p[0], 0) / outline.length, cz = outline.reduce((s, p) => s + p[1], 0) / outline.length;
    const district = ctx.districtAt(cx, cz);
    let style = STYLES[district];
    if (!style) return;
    if (district === 'operaria' && rng.chance(0.35)) style = WORKS;
    const length = (s: Side): number => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
    for (const side of [...sides].sort((a, b) => length(b) - length(a))) {
      const len = length(side), [minFront, maxFront] = style.front;
      if (len < minFront) continue;
      const ux = (side.b[0] - side.a[0]) / len, uz = (side.b[1] - side.a[1]) / len;
      const at = (t: number): XZ => [side.a[0] + ux * t, side.a[1] + uz * t];
      for (let t = 0; len - t >= minFront - 0.01;) {
        let w = rng.range(minFront, maxFront);
        if (len - t - w < minFront) w = Math.min(maxFront, len - t);
        const depth = rng.range(style.depth[0], style.depth[1]);
        const fit = [depth, depth * 0.72, Math.max(8, depth * 0.5)].map((d) => quadOf(at(t), at(t + w), d))
          .find((q) => q.every((p) => inPolygon(p[0] + (cx - p[0]) * 0.02, p[1] + (cz - p[1]) * 0.02, outline)) && free(q));
        if (!fit) { t += 4; continue; }
        let [low, high] = style.height;
        // The bank towers rise toward the middle of their district.
        if (district === 'torres') high = 45 + 110 * clamp(1 - Math.hypot(cx - 210, cz - 165) / 270, 0, 1);
        const use = pick(rng, style.uses);
        add(fit, side.edge, block, use, use === 'park' || use === 'plaza' || use === 'parking' || use === 'empty' ? 0 : rng.range(low, Math.max(low, high)),
          t < 1 || len - t - w < 1);
        t += w + (district === 'bromelia' || district === 'coroa' ? 1.2 : 0);
      }
    }
  });
  // A claim with no block around it still needs its plot.
  for (const c of open) {
    const s = nearestStreet(c.x, c.z);
    add(quadOf([c.x - 11, c.z - 11], [c.x + 11, c.z - 11], 22), s.edge, -1, c.use, 14, false, c.id);
  }
  shacks(ctx, free, add);
  return lots;
};

/** Stacked houses in rows that follow the slope, leaving room for the road and the stairways. */
const shacks = (
  ctx: LotContext, free: (q: XZ[], margin?: number) => boolean,
  add: (quad: XZ[], edge: number, block: number, use: LotUse, maxHeight: number, corner: boolean) => Lot,
): void => {
  const { rng } = ctx;
  let row = 0;
  for (let r = 58; r < 280; r += 12.5) {
    row++;
    for (let a = rng.range(0, 0.1); a < Math.PI * 2; a += 9.4 / r) {
      const ox = Math.cos(a), oz = Math.sin(a), radius = r + rng.range(-1.2, 1.2);
      const x = MORRO.x + ox * radius, z = MORRO.z + oz * radius;
      if (rng.chance(0.2) || ctx.districtAt(x, z) !== 'morro') continue;
      if (STAIRS.some((s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s))) * radius < 7)) continue;
      const w = rng.range(5.8, 8.2), d = rng.range(5.5, 8);
      const front: XZ = [x + (ox * d) / 2, z + (oz * d) / 2];
      const quad: XZ[] = [
        [front[0] + (oz * w) / 2, front[1] - (ox * w) / 2], [front[0] - (oz * w) / 2, front[1] + (ox * w) / 2],
        [x - (ox * d) / 2 - (oz * w) / 2, z - (oz * d) / 2 + (ox * w) / 2], [x - (ox * d) / 2 + (oz * w) / 2, z - (oz * d) / 2 - (ox * w) / 2],
      ];
      if (!free(quad, 1)) continue;
      const hit = ctx.roads.nearest({ x, y: ctx.terrain.heightAt(x, z), z }, 120, (e) => !e.elevated);
      add(quad, hit?.edge.id ?? 0, 10_000 + row, 'shack', rng.range(4.5, 8.5), false);
    }
  }
};
