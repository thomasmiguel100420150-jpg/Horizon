import * as THREE from 'three';
import type { Vec3Like } from '../contracts/core';
import type { RoadEdge, RoadGraph, RoadHit, RoadKind, RoadNode, RoadRoute, RouteStep, WalkGraph, WalkLink, WalkNode } from '../contracts/world';

const CELL = 40;
const cellKey = (cx: number, cz: number): number => (cx + 2048) * 4096 + (cz + 2048);

/** Fills dist and length from points. */
export const measureEdge = (e: Omit<RoadEdge, 'dist' | 'length'> & Partial<Pick<RoadEdge, 'dist' | 'length'>>): RoadEdge => {
  const dist = new Float32Array(e.points.length);
  for (let i = 1; i < e.points.length; i++) dist[i] = dist[i - 1] + e.points[i].distanceTo(e.points[i - 1]);
  return { ...e, dist, length: dist[dist.length - 1] } as RoadEdge;
};

class Heap {
  private a: { id: number; f: number }[] = [];
  get size(): number { return this.a.length; }
  push(id: number, f: number): void {
    const a = this.a; a.push({ id, f });
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop(): number {
    const a = this.a; const top = a[0]; const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) {
        let m = i; const l = 2 * i + 1, r = l + 1;
        if (l < a.length && a[l].f < a[m].f) m = l;
        if (r < a.length && a[r].f < a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top.id;
  }
}

/** Shared road network queries. The real city and the flat test world both use it. */
export class Roads implements RoadGraph {
  private grid = new Map<number, { e: RoadEdge; i: number }[]>();
  private tmp = new THREE.Vector3();
  constructor(readonly nodes: RoadNode[], readonly edges: RoadEdge[]) {
    for (const e of edges) for (let i = 0; i + 1 < e.points.length; i++) {
      const p = e.points[i], q = e.points[i + 1];
      const x0 = Math.floor(Math.min(p.x, q.x) / CELL), x1 = Math.floor(Math.max(p.x, q.x) / CELL);
      const z0 = Math.floor(Math.min(p.z, q.z) / CELL), z1 = Math.floor(Math.max(p.z, q.z) / CELL);
      for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
        const k = cellKey(cx, cz); const c = this.grid.get(k);
        if (c) c.push({ e, i }); else this.grid.set(k, [{ e, i }]);
      }
    }
  }
  pointAt(e: RoadEdge, s: number, out: THREE.Vector3, tangent?: THREE.Vector3): THREE.Vector3 {
    s = Math.min(Math.max(s, 0), e.length);
    let lo = 0, hi = e.dist.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (e.dist[m] <= s) lo = m; else hi = m - 1; }
    const a = e.points[lo], b = e.points[lo + 1];
    const seg = e.dist[lo + 1] - e.dist[lo] || 1;
    if (tangent) tangent.subVectors(b, a).divideScalar(seg);
    return out.lerpVectors(a, b, (s - e.dist[lo]) / seg);
  }
  laneAt(e: RoadEdge, dir: 1 | -1, lane: number, s: number, out: THREE.Vector3, tangent?: THREE.Vector3): THREE.Vector3 {
    const t = tangent ?? this.tmp;
    this.pointAt(e, dir === 1 ? s : e.length - s, out, t);
    if (dir === -1) t.negate();
    const off = e.oneWay ? (lane + 0.5 - e.lanes / 2) * e.laneWidth : e.median / 2 + (lane + 0.5) * e.laneWidth;
    const len = Math.hypot(t.x, t.z) || 1;
    out.x += (-t.z / len) * off;
    out.z += (t.x / len) * off;
    return out;
  }
  nearest(pos: Vec3Like, maxDist = 120, filter?: (e: RoadEdge) => boolean): RoadHit | null {
    const rings = Math.ceil(maxDist / CELL);
    const cx = Math.floor(pos.x / CELL), cz = Math.floor(pos.z / CELL);
    let best = maxDist, be: RoadEdge | null = null, bi = 0, bt = 0;
    for (let r = 0; r <= rings; r++) {
      if (be && (r - 1) * CELL > best) break;
      for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
        if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
        const cell = this.grid.get(cellKey(ix, iz));
        if (cell) for (const { e, i } of cell) {
          if (filter && !filter(e)) continue;
          const a = e.points[i], b = e.points[i + 1];
          const dx = b.x - a.x, dz = b.z - a.z;
          const t = Math.min(1, Math.max(0, ((pos.x - a.x) * dx + (pos.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
          // Height counts a little so that a viaduct and the street below are told apart.
          const dy = (a.y + (b.y - a.y) * t - pos.y) * 0.75;
          const d = Math.hypot(a.x + dx * t - pos.x, a.z + dz * t - pos.z, dy);
          if (d < best) { best = d; be = e; bi = i; bt = t; }
        }
      }
    }
    if (!be) return null;
    const s = be.dist[bi] + (be.dist[bi + 1] - be.dist[bi]) * bt;
    const tangent = new THREE.Vector3();
    const point = this.pointAt(be, s, new THREE.Vector3(), tangent);
    return { edge: be, s, point, tangent, distance: Math.hypot(point.x - pos.x, point.z - pos.z) };
  }
  exits(e: RoadEdge, dir: 1 | -1): RouteStep[] {
    const node = dir === 1 ? e.b : e.a;
    const out: RouteStep[] = [];
    for (const id of this.nodes[node].edges) {
      const o = this.edges[id];
      if (o === e) continue;
      if (o.a === node) out.push({ edge: o, dir: 1 });
      if (o.b === node && !o.oneWay) out.push({ edge: o, dir: -1 });
    }
    if (!out.length && !e.oneWay) out.push({ edge: e, dir: dir === 1 ? -1 : 1 });
    return out;
  }
  route(from: Vec3Like, to: Vec3Like, opts: { avoid?: RoadKind[]; ignoreOneWay?: boolean } = {}): RoadRoute | null {
    const ok = (e: RoadEdge): boolean => !opts.avoid?.includes(e.kind);
    const A = this.nearest(from, 600, ok), B = this.nearest(to, 600, ok);
    if (!A || !B) return null;
    const can = (e: RoadEdge, dir: 1 | -1): boolean => dir === 1 || !e.oneWay || !!opts.ignoreOneWay;
    const cost = (e: RoadEdge, len: number): number => len / Math.max(4, e.speed);
    const build = (steps: RouteStep[]): RoadRoute => {
      const pts: THREE.Vector3[] = [];
      let length = 0;
      steps.forEach((st, i) => {
        const L = st.edge.length;
        const s0 = i === 0 ? (st.dir === 1 ? A.s : L - A.s) : 0;
        const s1 = i === steps.length - 1 ? (st.dir === 1 ? B.s : L - B.s) : L;
        length += Math.max(0, s1 - s0);
        const list = st.dir === 1 ? st.edge.points.map((p, j) => [p, st.edge.dist[j]] as const) : st.edge.points.map((p, j) => [p, L - st.edge.dist[j]] as const).reverse();
        const at = (s: number): THREE.Vector3 => this.pointAt(st.edge, st.dir === 1 ? s : L - s, new THREE.Vector3());
        pts.push(at(s0));
        for (const [p, s] of list) if (s > s0 + 0.5 && s < s1 - 0.5) pts.push(p.clone());
        pts.push(at(s1));
      });
      return { steps, length, points: pts.filter((p, i) => i === 0 || p.distanceToSquared(pts[i - 1]) > 0.04) };
    };
    if (A.edge === B.edge) {
      const dir = B.s >= A.s ? 1 : -1;
      if (can(A.edge, dir)) return build([{ edge: A.edge, dir }]);
    }
    const n = this.nodes.length;
    const g = new Float64Array(n).fill(Infinity);
    const prev: (RouteStep & { from: number } | null)[] = new Array(n).fill(null);
    const closed = new Uint8Array(n);
    const h = (id: number): number => Math.hypot(this.nodes[id].pos.x - to.x, this.nodes[id].pos.z - to.z) / 28;
    const heap = new Heap();
    const relax = (id: number, c: number, step: RouteStep, fromNode: number): void => {
      if (c < g[id]) { g[id] = c; prev[id] = { ...step, from: fromNode }; heap.push(id, c + h(id)); }
    };
    if (can(A.edge, 1)) relax(A.edge.b, cost(A.edge, A.edge.length - A.s), { edge: A.edge, dir: 1 }, -1);
    if (can(A.edge, -1)) relax(A.edge.a, cost(A.edge, A.s), { edge: A.edge, dir: -1 }, -1);
    let best = Infinity, last: RouteStep | null = null, lastNode = -1;
    while (heap.size) {
      const id = heap.pop();
      if (closed[id]) continue;
      closed[id] = 1;
      if (g[id] >= best) break;
      if (B.edge.a === id && can(B.edge, 1) && g[id] + cost(B.edge, B.s) < best) { best = g[id] + cost(B.edge, B.s); last = { edge: B.edge, dir: 1 }; lastNode = id; }
      if (B.edge.b === id && can(B.edge, -1) && g[id] + cost(B.edge, B.edge.length - B.s) < best) { best = g[id] + cost(B.edge, B.edge.length - B.s); last = { edge: B.edge, dir: -1 }; lastNode = id; }
      for (const eid of this.nodes[id].edges) {
        const e = this.edges[eid];
        if (!ok(e)) continue;
        if (e.a === id && can(e, 1)) relax(e.b, g[id] + cost(e, e.length), { edge: e, dir: 1 }, id);
        if (e.b === id && can(e, -1)) relax(e.a, g[id] + cost(e, e.length), { edge: e, dir: -1 }, id);
      }
    }
    if (!last) return null;
    const steps: RouteStep[] = [last];
    for (let id = lastNode; id >= 0;) { const p = prev[id]!; steps.push({ edge: p.edge, dir: p.dir }); id = p.from; }
    return build(steps.reverse());
  }
}

export class Walks implements WalkGraph {
  private grid = new Map<number, WalkNode[]>();
  constructor(readonly nodes: WalkNode[], readonly links: WalkLink[]) {
    for (const n of nodes) { const k = cellKey(Math.floor(n.pos.x / CELL), Math.floor(n.pos.z / CELL)); const c = this.grid.get(k); if (c) c.push(n); else this.grid.set(k, [n]); }
  }
  nearest(pos: Vec3Like, maxDist = 80): WalkNode | null {
    const rings = Math.ceil(maxDist / CELL), cx = Math.floor(pos.x / CELL), cz = Math.floor(pos.z / CELL);
    let best = maxDist, bn: WalkNode | null = null;
    for (let r = 0; r <= rings; r++) {
      if (bn && (r - 1) * CELL > best) break;
      for (let ix = cx - r; ix <= cx + r; ix++) for (let iz = cz - r; iz <= cz + r; iz++) {
        if (Math.max(Math.abs(ix - cx), Math.abs(iz - cz)) !== r) continue;
        for (const n of this.grid.get(cellKey(ix, iz)) ?? []) { const d = Math.hypot(n.pos.x - pos.x, n.pos.z - pos.z, (n.pos.y - pos.y) * 0.75); if (d < best) { best = d; bn = n; } }
      }
    }
    return bn;
  }
  route(from: Vec3Like, to: Vec3Like): THREE.Vector3[] | null {
    const a = this.nearest(from, 200), b = this.nearest(to, 200);
    if (!a || !b) return null;
    const g = new Map<number, number>([[a.id, 0]]), prev = new Map<number, number>(), closed = new Set<number>();
    const heap = new Heap(); heap.push(a.id, 0);
    while (heap.size) {
      const id = heap.pop();
      if (id === b.id) {
        const pts = [new THREE.Vector3(to.x, to.y, to.z)];
        for (let n: number | undefined = id; n !== undefined; n = prev.get(n)) pts.push(this.nodes[n].pos.clone());
        return pts.reverse();
      }
      if (closed.has(id)) continue;
      closed.add(id);
      for (const lid of this.nodes[id].links) {
        const l = this.links[lid]; const o = l.a === id ? l.b : l.a;
        const c = g.get(id)! + l.length * (l.crossing ? 1.4 : 1);
        if (c < (g.get(o) ?? Infinity)) { g.set(o, c); prev.set(o, id); heap.push(o, c + this.nodes[o].pos.distanceTo(b.pos)); }
      }
    }
    return null;
  }
}
