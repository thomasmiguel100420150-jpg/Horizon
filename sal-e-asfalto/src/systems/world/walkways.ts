/** Pavements, crossings, the promenade, the Morro stairs, piers and footpaths, all in one connected graph. */
import * as THREE from 'three';
import type { Poi, RoadEdge, WalkLink, WalkNode } from '../../contracts/world';
import { Walks } from '../../core/roadgraph';
import type { Roads } from '../../core/roadgraph';
import { Grid } from './geom';
import { STAIRS, STAIR_FOOT, STAIR_TOP } from './lots';
import { MORRO } from './natural';
import { PROMENADE, type DeckPoint } from './surface';

export interface WalkContext {
  roads: Roads;
  pois: readonly Poi[];
  piers: readonly (readonly DeckPoint[])[];
  height(x: number, y: number, z: number): number;
}

class Builder {
  readonly nodes: WalkNode[] = [];
  readonly links: WalkLink[] = [];
  private readonly grid = new Grid<WalkNode>(24);
  private readonly streets = new Grid<{ edge: RoadEdge; i: number }>(24);

  constructor(private readonly ctx: WalkContext) {
    for (const edge of ctx.roads.edges) {
      if (edge.elevated) continue;
      for (let i = 1; i < edge.points.length; i++) {
        const a = edge.points[i - 1], b = edge.points[i];
        this.streets.add(a.x, a.z, b.x, b.z, { edge, i });
      }
    }
  }

  node(x: number, z: number, y = this.ctx.height(x, 500, z)): WalkNode {
    const n: WalkNode = { id: this.nodes.length, pos: new THREE.Vector3(x, y, z), links: [] };
    this.nodes.push(n);
    this.grid.add(x, z, x, z, n);
    return n;
  }

  /** The road a straight step would cross, if any. */
  private crossed(a: WalkNode, b: WalkNode): RoadEdge | null {
    let found: RoadEdge | null = null;
    const p = a.pos, q = b.pos;
    this.streets.forBox(Math.min(p.x, q.x), Math.min(p.z, q.z), Math.max(p.x, q.x), Math.max(p.z, q.z), ({ edge, i }) => {
      const c = edge.points[i - 1], d = edge.points[i];
      const side = (ax: number, az: number, bx: number, bz: number, x: number, z: number): number => Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax));
      if (side(c.x, c.z, d.x, d.z, p.x, p.z) !== side(c.x, c.z, d.x, d.z, q.x, q.z) && side(p.x, p.z, q.x, q.z, c.x, c.z) !== side(p.x, p.z, q.x, q.z, d.x, d.z)) found = edge;
    });
    return found;
  }

  link(a: WalkNode, b: WalkNode, road?: { node?: number; edge: number }): void {
    if (a === b) return;
    const over = road ? null : this.crossed(a, b);
    const l: WalkLink = {
      id: this.links.length, a: a.id, b: b.id, length: a.pos.distanceTo(b.pos),
      crossing: !!road || !!over, roadNode: road?.node ?? null, roadEdge: road?.edge ?? over?.id ?? null,
    };
    this.links.push(l);
    a.links.push(l.id);
    b.links.push(l.id);
  }

  chain(points: [x: number, z: number, y?: number][]): WalkNode[] {
    const out = points.map(([x, z, y]) => this.node(x, z, y));
    for (let i = 1; i < out.length; i++) this.link(out[i - 1], out[i]);
    return out;
  }

  nearest(x: number, z: number, max: number, skip: (n: WalkNode) => boolean): WalkNode | null {
    let best: WalkNode | null = null, d = max;
    this.grid.forBox(x - max, z - max, x + max, z + max, (n) => {
      const e = Math.hypot(n.pos.x - x, n.pos.z - z);
      if (e < d && !skip(n)) { d = e; best = n; }
    });
    return best;
  }
}

/** A line of nodes beside an edge, `offset` metres to the right of a→b (negative: left). */
const beside = (b: Builder, roads: Roads, e: RoadEdge, offset: number, step: number): WalkNode[] => {
  const trim = (n: number): number => Math.min(roads.nodes[n].radius + 2.5, e.length * 0.4);
  const from = trim(e.a), to = e.length - trim(e.b);
  const count = Math.max(1, Math.ceil((to - from) / step));
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  return b.chain(Array.from({ length: count + 1 }, (_, i): [number, number, number] => {
    roads.pointAt(e, from + ((to - from) * i) / count, p, t);
    const len = Math.hypot(t.x, t.z) || 1;
    return [p.x - (t.z / len) * offset, p.z + (t.x / len) * offset, p.y];
  }));
};

/** Both sidewalks of every street, joined round the corners, with a crossing over each mouth. */
const pavements = (b: Builder, roads: Roads): void => {
  const sides = new Map<number, [right: WalkNode[], left: WalkNode[]]>();
  for (const e of roads.edges) {
    if (!e.sidewalk) continue;
    const off = e.width / 2 + e.sidewalk * 0.55;
    sides.set(e.id, [beside(b, roads, e, off, 15), beside(b, roads, e, -off, 15)]);
  }
  for (const n of roads.nodes) {
    const all = n.edges.map((id) => {
      const e = roads.edges[id], p = e.a === n.id ? e.points[1] : e.points[e.points.length - 2];
      return { e, angle: Math.atan2(p.z - n.pos.z, p.x - n.pos.x) };
    }).sort((p, q) => p.angle - q.angle);
    const paved = all.filter((s) => sides.has(s.e.id));
    /** The walk node at this junction on the side turned toward rising (+1) or falling angle. */
    const end = (e: RoadEdge, turn: 1 | -1): WalkNode => {
      const [right, left] = sides.get(e.id)!;
      const atA = e.a === n.id;
      const list = (atA ? turn : -turn) === 1 ? right : left;
      return list[atA ? 0 : list.length - 1];
    };
    paved.forEach((s, i) => {
      const next = paved[(i + 1) % paved.length];
      b.link(end(s.e, 1), end(next.e, -1));
      if (all.length > 2 || (all.length === 2 && i === 0)) b.link(end(s.e, 1), end(s.e, -1), { node: n.id, edge: s.e.id });
    });
  }
};

const promenade = (b: Builder, roads: Roads): void => {
  for (const e of roads.edges) {
    if (e.name !== 'Avenida Beira-Sal') continue;
    const dir = e.points[e.points.length - 1].x > e.points[0].x ? 1 : -1;
    const walk = beside(b, roads, e, dir * (e.width / 2 + e.sidewalk + PROMENADE / 2), 14);
    for (let i = 0; i < walk.length; i += 4) {
      const to = b.nearest(walk[i].pos.x, walk[i].pos.z, 14, (n) => walk.includes(n));
      if (to) b.link(walk[i], to);
    }
  }
};

/** Stairways up the Morro, a summit ring and level paths between the terraces. */
const stairs = (b: Builder): void => {
  const at = (angle: number, r: number): [number, number] => [MORRO.x + r * Math.cos(angle), MORRO.z + r * Math.sin(angle)];
  const flights = STAIRS.map((angle) => {
    const n = Math.ceil((STAIR_FOOT - STAIR_TOP) / 8);
    return b.chain(Array.from({ length: n + 1 }, (_, i) => at(angle, STAIR_FOOT - ((STAIR_FOOT - STAIR_TOP) * i) / n)));
  });
  const arc = (from: number, to: number, r: number, a: WalkNode, z: WalkNode): void => {
    const sweep = (to - from + Math.PI * 2) % (Math.PI * 2);
    const n = Math.ceil((sweep * r) / 11);
    const path = b.chain(Array.from({ length: n - 1 }, (_, i) => at(from + (sweep * (i + 1)) / n, r)));
    b.link(a, path[0]);
    b.link(path[path.length - 1], z);
  };
  STAIRS.forEach((angle, i) => {
    const next = (i + 1) % STAIRS.length;
    const rung = (r: number, j: number): WalkNode => flights[j][Math.round(((STAIR_FOOT - r) / (STAIR_FOOT - STAIR_TOP)) * (flights[j].length - 1))];
    arc(angle, STAIRS[next], STAIR_TOP, flights[i][flights[i].length - 1], flights[next][flights[next].length - 1]);
    for (const r of [103, 153, 203]) arc(angle, STAIRS[next], r, rung(r, i), rung(r, next));
  });
  for (const f of flights) {
    const foot = f[0], own = new Set(f);
    const to = b.nearest(foot.pos.x, foot.pos.z, 130, (n) => own.has(n) || Math.hypot(n.pos.x - MORRO.x, n.pos.z - MORRO.z) < STAIR_FOOT - 4);
    if (to) b.link(foot, to);
  }
};

/** Verges of the roads without sidewalks, so that the whole country can be walked. */
const trails = (b: Builder, roads: Roads): void => {
  const bare = roads.edges.filter((e) => !e.sidewalk && !e.elevated && e.kind !== 'runway');
  const ends = bare.map((e) => {
    const walk = beside(b, roads, e, e.width / 2 + 1.1, 22);
    return { e, walk };
  });
  const own = new Set(ends.flatMap((t) => t.walk));
  for (const n of roads.nodes) {
    const here = ends.filter((t) => t.e.a === n.id || t.e.b === n.id).map((t) => (t.e.a === n.id ? t.walk[0] : t.walk[t.walk.length - 1]));
    if (!here.length) continue;
    for (let i = 1; i < here.length; i++) b.link(here[i - 1], here[i]);
    // Where a footpath meets the pavements.
    if (n.edges.some((id) => roads.edges[id].sidewalk > 0)) {
      const to = b.nearest(here[0].pos.x, here[0].pos.z, 30, (m) => own.has(m));
      if (to) b.link(here[0], to);
    }
  }
};

/** Bridges any gap left between separate pieces of the graph to the nearest node of the largest one. */
const join = (b: Builder): void => {
  for (let pass = 0; pass < 4; pass++) {
    const root = b.nodes.map((_, i) => i);
    const find = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    for (const l of b.links) root[find(l.a)] = find(l.b);
    const size = new Map<number, number>();
    for (const n of b.nodes) size.set(find(n.id), (size.get(find(n.id)) ?? 0) + 1);
    if (size.size === 1) return;
    const main = [...size].sort((p, q) => q[1] - p[1])[0][0];
    const best = new Map<number, { a: WalkNode; z: WalkNode; d: number }>();
    for (const n of b.nodes) {
      const part = find(n.id);
      if (part === main) continue;
      const to = b.nearest(n.pos.x, n.pos.z, 40 + pass * 80, (m) => find(m.id) !== main);
      const d = to ? to.pos.distanceTo(n.pos) : Infinity;
      if (to && d < (best.get(part)?.d ?? Infinity)) best.set(part, { a: n, z: to, d });
    }
    for (const { a, z } of best.values()) b.link(a, z);
  }
};

export const buildWalk = (ctx: WalkContext): Walks => {
  const b = new Builder(ctx);
  pavements(b, ctx.roads);
  promenade(b, ctx.roads);
  stairs(b);
  trails(b, ctx.roads);
  for (const line of ctx.piers) {
    const points: [number, number, number][] = [];
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1], q = line[i], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 10));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) points.push([p.x + ((q.x - p.x) * k) / n, p.z + ((q.z - p.z) * k) / n, p.y + ((q.y - p.y) * k) / n]);
    }
    const walk = b.chain(points);
    const own = new Set(walk);
    const to = b.nearest(walk[0].pos.x, walk[0].pos.z, 40, (n) => own.has(n));
    if (to) b.link(walk[0], to);
  }
  join(b);
  // A doorstep at every place, tied to the nearest path.
  for (const poi of ctx.pois) {
    const step = b.node(poi.pos.x, poi.pos.z, poi.pos.y);
    const to = b.nearest(poi.pos.x, poi.pos.z, 150, (n) => n === step || Math.abs(n.pos.y - poi.pos.y) > 12) ??
      b.nearest(poi.pos.x, poi.pos.z, 600, (n) => n === step);
    if (to) b.link(step, to);
  }
  return new Walks(b.nodes, b.links);
};
