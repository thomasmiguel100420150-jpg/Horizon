/** Turns the road plan into a graph: smooth lines, junctions where they cross, heights within grade limits. */
import * as THREE from 'three';
import type { DistrictId, RoadEdge, RoadNode } from '../../contracts/world';
import { clamp, lerp } from '../../core/math';
import { Roads, measureEdge } from '../../core/roadgraph';
import { segDist, Grid, segT } from './geom';
import { naturalHeight } from './natural';
import { DECK_Y, type RoadDef } from './roadDefs';

/** y is NaN while the height is still free. */
interface Pt { x: number; z: number; y: number }
interface Line { def: RoadDef; pts: Pt[]; s: number[] }
interface Draft { def: RoadDef; a: number; b: number; pts: Pt[] }
interface Junction { x: number; z: number; weight: number }
interface Candidate { x: number; z: number; deck: boolean; weight: number; refs: [line: number, s: number][] }

const MERGE = 16, SNAP = 12, MIN_EDGE = 27, STUB = 85, SPACING = 7, MIN_RADIUS = 15;

const arc = (pts: Pt[]): number[] => {
  const s = [0];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  return s;
};

/** Centripetal Catmull-Rom between p1 and p2: no overshoot at unevenly spaced anchors. */
const catmull = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): [number, number] => {
  const knot = (a: Pt, b: Pt): number => Math.max(0.01, Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)));
  const t1 = knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const mix = (ax: number, bx: number, ta: number, tb: number): number => ax + ((bx - ax) * (u - ta)) / (tb - ta);
  const axis = (a: number, b: number, c: number, d: number): number => {
    const a1 = mix(a, b, 0, t1), a2 = mix(b, c, t1, t2), a3 = mix(c, d, t2, t3);
    return mix(mix(a1, a2, 0, t2), mix(a2, a3, t1, t3), t1, t2);
  };
  return [axis(p0.x, p1.x, p2.x, p3.x), axis(p0.z, p1.z, p2.z, p3.z)];
};

const densify = (def: RoadDef): Line => {
  const c: Pt[] = def.pts.map(([x, z, y]) => ({ x, z, y: y ?? NaN }));
  const pts: Pt[] = [c[0]];
  for (let i = 0; i + 1 < c.length; i++) {
    const p1 = c[i], p2 = c[i + 1];
    const p0 = c[i - 1] ?? { x: 2 * p1.x - p2.x, z: 2 * p1.z - p2.z, y: NaN };
    const p3 = c[i + 2] ?? { x: 2 * p2.x - p1.x, z: 2 * p2.z - p1.z, y: NaN };
    const n = Math.max(1, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / 4));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const [x, z] = def.curve ? catmull(p0, p1, p2, p3, t) : [lerp(p1.x, p2.x, t), lerp(p1.z, p2.z, t)];
      pts.push({ x, z, y: k === n ? p2.y : NaN });
    }
  }
  const s = arc(pts);
  // Fill in heights between fixed points.
  let last = -1;
  for (let i = 0; i < pts.length; i++) {
    if (Number.isNaN(pts[i].y)) continue;
    if (last >= 0) for (let k = last + 1; k < i; k++) pts[k].y = lerp(pts[last].y, pts[i].y, (s[k] - s[last]) / (s[i] - s[last]));
    last = i;
  }
  return { def, pts, s };
};

const sample = (l: { pts: Pt[]; s: number[] }, s: number): Pt => {
  let lo = 0, hi = l.s.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (l.s[m] <= s) lo = m; else hi = m - 1; }
  const a = l.pts[lo], b = l.pts[lo + 1], t = clamp((s - l.s[lo]) / (l.s[lo + 1] - l.s[lo] || 1), 0, 1);
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t) };
};

/** Where two segments cross, as fractions along each, or null. */
const crossing = (a: Pt, b: Pt, c: Pt, d: Pt): [number, number] | null => {
  const rx = b.x - a.x, rz = b.z - a.z, qx = d.x - c.x, qz = d.z - c.z;
  const den = rx * qz - rz * qx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * qz - (c.z - a.z) * qx) / den, u = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
};

const rank = (def: RoadDef): number =>
  def.elevated === 'ramp' ? 20 : def.style.kind === 'avenue' || def.elevated ? 4 : def.style.kind === 'dirt' ? 0.5 : 1;

/** Every place where lines cross, end, or end against another line. */
const candidates = (lines: Line[]): Candidate[] => {
  const grid = new Grid<[number, number]>(32);
  lines.forEach((l, li) => {
    if (l.def.elevated) return;
    for (let i = 0; i + 1 < l.pts.length; i++) grid.add(l.pts[i].x, l.pts[i].z, l.pts[i + 1].x, l.pts[i + 1].z, [li, i]);
  });
  const out: Candidate[] = [];
  const seen = new Set<string>();
  lines.forEach((l, li) => {
    if (l.def.elevated) return;
    for (let i = 0; i + 1 < l.pts.length; i++) {
      const a = l.pts[i], b = l.pts[i + 1];
      grid.forBox(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), ([lj, j]) => {
        if (lj <= li) return;
        const o = lines[lj], hit = crossing(a, b, o.pts[j], o.pts[j + 1]);
        if (!hit) return;
        const key = `${li}:${lj}:${i}:${j}`;
        if (seen.has(key)) return;
        seen.add(key);
        out.push({
          x: lerp(a.x, b.x, hit[0]), z: lerp(a.z, b.z, hit[0]), deck: false, weight: rank(l.def) + rank(o.def),
          refs: [[li, lerp(l.s[i], l.s[i + 1], hit[0])], [lj, lerp(o.s[j], o.s[j + 1], hit[1])]],
        });
      });
    }
  });
  lines.forEach((l, li) => {
    for (const end of [0, 1]) {
      const p = l.pts[end ? l.pts.length - 1 : 0];
      const reach = l.def.elevated ? 3 : SNAP;
      let best = reach, ref: [number, number] | null = null;
      grid.forBox(p.x - reach, p.z - reach, p.x + reach, p.z + reach, ([lj, j]) => {
        if (lj === li) return;
        const o = lines[lj], a = o.pts[j], b = o.pts[j + 1], t = segT(p.x, p.z, a.x, a.z, b.x, b.z);
        const d = Math.hypot(lerp(a.x, b.x, t) - p.x, lerp(a.z, b.z, t) - p.z);
        if (d < best) { best = d; ref = [lj, lerp(o.s[j], o.s[j + 1], t)]; }
      });
      const c: Candidate = { x: p.x, z: p.z, deck: !!l.def.elevated && !ref, weight: rank(l.def), refs: [[li, end ? l.s[l.s.length - 1] : 0]] };
      if (ref) c.refs.push(ref);
      out.push(c);
    }
  });
  return out;
};

/** Candidates close together become one junction. */
const cluster = (list: Candidate[]): { nodes: Junction[]; of: number[] } => {
  const parent = list.map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const grid = new Grid<number>(32);
  list.forEach((c, i) => {
    const r = c.deck ? 1 : MERGE;
    grid.forBox(c.x - r, c.z - r, c.x + r, c.z + r, (j) => {
      const o = list[j];
      if (o.deck === c.deck && Math.hypot(o.x - c.x, o.z - c.z) <= r) parent[find(i)] = find(j);
    });
    grid.add(c.x, c.z, c.x, c.z, i);
  });
  const nodes: Junction[] = [], ids = new Map<number, number>(), of: number[] = [];
  list.forEach((c, i) => {
    const root = find(i);
    let id = ids.get(root);
    if (id === undefined) { ids.set(root, (id = nodes.length)); nodes.push({ x: 0, z: 0, weight: 0 }); }
    const n = nodes[id];
    n.x += c.x * c.weight; n.z += c.z * c.weight; n.weight += c.weight;
    of[i] = id;
  });
  for (const n of nodes) { n.x /= n.weight; n.z /= n.weight; }
  return { nodes, of };
};

/** Pulls the end of a line onto its node, fading the correction out over 30 m. */
const pull = (pts: Pt[], node: Junction, atStart: boolean): void => {
  const n = pts.length - 1;
  const end = pts[atStart ? 0 : n];
  const dx = node.x - end.x, dz = node.z - end.z;
  let run = 0, prev = end;
  for (let k = 0; k < n; k++) {
    const i = atStart ? k : n - k, p = pts[i];
    run += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
    const f = Math.max(0, 1 - run / 30) ** 2;
    if (f === 0) break;
    pts[i] = { x: p.x + dx * f, z: p.z + dz * f, y: p.y };
  }
};

const split = (lines: Line[], list: Candidate[], of: number[], nodes: Junction[]): Draft[] => {
  const cuts: { s: number; node: number }[][] = lines.map(() => []);
  list.forEach((c, i) => { for (const [li, s] of c.refs) cuts[li].push({ s, node: of[i] }); });
  const drafts: Draft[] = [];
  lines.forEach((l, li) => {
    const list2 = cuts[li].sort((a, b) => a.s - b.s);
    let prev = list2[0];
    for (let k = 1; k < list2.length; k++) {
      const next = list2[k];
      if (next.node === prev.node) continue;
      const span = next.s - prev.s;
      const n = Math.max(1, Math.round(span / (l.def.jumps.length ? 3.5 : l.def.style.maxGrade > 0.1 ? 5 : SPACING)));
      const pts = Array.from({ length: n + 1 }, (_, i) => sample(l, prev.s + (span * i) / n));
      pull(pts, nodes[prev.node], true);
      pull(pts, nodes[next.node], false);
      drafts.push({ def: l.def, a: prev.node, b: next.node, pts });
      prev = next;
    }
  });
  return drafts;
};

const lengthOf = (d: Draft): number => { const s = arc(d.pts); return s[s.length - 1]; };
const degrees = (drafts: Draft[]): Map<number, Draft[]> => {
  const out = new Map<number, Draft[]>();
  for (const d of drafts) for (const n of [d.a, d.b]) { const l = out.get(n); if (l) l.push(d); else out.set(n, [d]); }
  return out;
};

/** Drops loops and doubled edges. */
const dedupe = (drafts: Draft[]): Draft[] => {
  const byPair = new Map<string, Draft[]>();
  return drafts.filter((d) => {
    if (d.a === d.b && lengthOf(d) < 200) return false;
    const key = d.a < d.b ? `${d.a}:${d.b}` : `${d.b}:${d.a}`;
    const others = byPair.get(key) ?? [];
    const mid = d.pts[d.pts.length >> 1];
    if (others.some((o) => o.pts.some((p) => Math.hypot(p.x - mid.x, p.z - mid.z) < 11))) return false;
    others.push(d);
    byPair.set(key, others);
    return true;
  });
};

const trimStubs = (drafts: Draft[]): Draft[] => {
  for (;;) {
    const deg = degrees(drafts);
    const next = drafts.filter((d) => d.def.keep || d.def.elevated || (deg.get(d.a)!.length > 1 && deg.get(d.b)!.length > 1) || lengthOf(d) > STUB);
    if (next.length === drafts.length) return next;
    drafts = next;
  }
};

/** Removes edges too short to drive by joining their two junctions. */
const contract = (drafts: Draft[], nodes: Junction[]): Draft[] => {
  for (;;) {
    const short = drafts.find((d) => !d.def.elevated && lengthOf(d) < MIN_EDGE);
    if (!short) return drafts;
    const deg = degrees(drafts);
    const fixed = (n: number): number => (deg.get(n)!.some((d) => d.def.elevated) ? 1e6 : nodes[n].weight);
    const keep = fixed(short.a) >= fixed(short.b) ? short.a : short.b;
    const drop = keep === short.a ? short.b : short.a;
    for (const d of deg.get(drop)!) {
      if (d === short) continue;
      if (d.a === drop) { d.a = keep; pull(d.pts, nodes[keep], true); }
      if (d.b === drop) { d.b = keep; pull(d.pts, nodes[keep], false); }
    }
    drafts = dedupe(drafts.filter((d) => d !== short));
  }
};

/** Joins the two halves of a road where nothing else meets it. */
const join = (drafts: Draft[]): Draft[] => {
  for (;;) {
    const used = new Set<Draft>(), gone = new Set<Draft>();
    for (const [node, list] of degrees(drafts)) {
      if (list.length !== 2) continue;
      const [p, q] = list;
      if (p === q || used.has(p) || used.has(q) || p.def.elevated || q.def.elevated) continue;
      if (p.def.name !== q.def.name || p.def.style !== q.def.style || p.def.oneWay !== q.def.oneWay) continue;
      const head = p.b === node ? p : q.b === node ? q : p;
      const tail = head === p ? q : p;
      if (head.b !== node) { if (head.def.oneWay) continue; head.pts.reverse(); [head.a, head.b] = [head.b, head.a]; }
      if (tail.a !== node) { if (tail.def.oneWay) continue; tail.pts.reverse(); [tail.a, tail.b] = [tail.b, tail.a]; }
      if (head.a === tail.b) continue;
      head.pts.push(...tail.pts.slice(1));
      head.b = tail.b;
      used.add(head).add(tail);
      gone.add(tail);
    }
    if (!gone.size) return drafts;
    drafts = drafts.filter((d) => !gone.has(d));
  }
};

/** Smooth start and end with a constant grade in the middle. */
const softRamp = (t: number, r = 0.2): number => {
  t = clamp(t, 0, 1);
  if (t < r) return (t * t) / (2 * r * (1 - r));
  if (t > 1 - r) return 1 - ((1 - t) * (1 - t)) / (2 * r * (1 - r));
  return (t - r / 2) / (1 - r);
};

/** How far from one end an elevated road still lies over the roads it leaves, and so must stay level with them. */
const overlap = (d: Draft, fromStart: boolean, others: readonly Draft[]): number => {
  const s = arc(d.pts), len = s[s.length - 1], n = d.pts.length;
  let flat = 0;
  for (let k = 0; k < n; k++) {
    const i = fromStart ? k : n - 1 - k, p = d.pts[i];
    const near = others.some((o) => o.pts.some((q, j) => j > 0 &&
      segDist(p.x, p.z, o.pts[j - 1].x, o.pts[j - 1].z, q.x, q.z) < (o.def.style.width + d.def.style.width) / 2 + 0.6));
    if (!near) break;
    flat = fromStart ? s[i] : len - s[i];
  }
  return Math.min(flat, len * 0.3);
};

/** `left` and `right` are the roads the first and last points must stay level with. */
const elevatedProfile = (d: Draft, ya: number, yb: number, left: readonly Draft[], right: readonly Draft[]): void => {
  const s = arc(d.pts), len = s[s.length - 1];
  const flat = overlap(d, true, left), run = len - flat - overlap(d, false, right);
  d.pts.forEach((p, i) => {
    const u = clamp(s[i] - flat, 0, run), t = u / run;
    if (d.def.elevated === 'rise') p.y = lerp(ya, DECK_Y, softRamp(u / 138));
    else if (d.def.elevated === 'fall') p.y = lerp(DECK_Y, yb, softRamp((u - (run - 138)) / 138));
    else if (d.def.elevated === 'ramp') p.y = lerp(ya, yb, softRamp(t, 0.1));
    else if (d.def.elevated === 'bridge') p.y = lerp(ya, yb, t) + 15 * softRamp(2 * Math.min(t, 1 - t), 0.3);
    else p.y = DECK_Y;
  });
};

/** Pulls points in until no bend is tighter than a car can take. Ends stay put. */
const ease = (pts: Pt[]): void => {
  for (let pass = 0, tight = 1; tight && pass < 400; pass++) {
    tight = 0;
    for (let i = 1; i + 1 < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], c = pts[i + 1];
      const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      const sides = Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) * Math.hypot(c.x - a.x, c.z - a.z);
      // Circumradius of the three points.
      if (sides >= MIN_RADIUS * 2 * cross) continue;
      b.x += ((a.x + c.x) / 2 - b.x) * 0.5;
      b.z += ((a.z + c.z) / 2 - b.z) * 0.5;
      tight++;
    }
  }
};

/** Keeps a road within its grade between two junction heights, flat across the junctions themselves. */
const groundProfile = (d: Draft, ya: number, yb: number, fa: number, fb: number): void => {
  const s = arc(d.pts), len = s[s.length - 1], grade = d.def.style.maxGrade * 0.93;
  const target = d.pts.map((p) => (Number.isNaN(p.y) ? naturalHeight(p.x, p.z) : p.y));
  const bound = (v: number, i: number): number => {
    const u = Math.max(0, s[i] - fa), w = Math.max(0, len - fb - s[i]);
    const lo = Math.max(ya - grade * u, yb - grade * w), hi = Math.min(ya + grade * u, yb + grade * w);
    return lo <= hi ? clamp(v, lo, hi) : lerp(ya, yb, clamp((s[i] - fa) / Math.max(1, len - fa - fb), 0, 1));
  };
  let y = target.map(bound);
  for (let pass = 0; pass < 8; pass++) y = y.map((v, i) => (i === 0 || i === y.length - 1 ? v : bound((y[i - 1] + 2 * v + y[i + 1]) / 4, i)));
  // Limit each step, then fit between both ends again: both bounds are within grade, so the result is too.
  for (let i = 1; i < y.length; i++) y[i] = clamp(y[i], y[i - 1] - grade * (s[i] - s[i - 1]), y[i - 1] + grade * (s[i] - s[i - 1]));
  y = y.map(bound);
  d.pts.forEach((p, i) => { p.y = y[i]; });
  for (const [jx, jz, h, half] of d.def.jumps) {
    const at = d.pts.findIndex((p) => Math.hypot(p.x - jx, p.z - jz) < 6);
    if (at >= 0) d.pts.forEach((p, i) => { p.y += h * Math.max(0, 1 - ((s[i] - s[at]) / half) ** 2) ** 2; });
  }
};

const heights = (drafts: Draft[], nodes: Junction[]): { y: number[]; radius: number[] } => {
  const deg = degrees(drafts);
  const y: number[] = [], pinned: boolean[] = [], radius: number[] = [];
  nodes.forEach((n, i) => {
    const list = deg.get(i) ?? [];
    const half = Math.max(0, ...list.map((d) => d.def.style.width / 2));
    radius[i] = list.length > 2 ? half + 1 : half;
    let sum = 0, count = 0;
    for (const d of list) {
      const p = d.a === i ? d.pts[0] : d.pts[d.pts.length - 1];
      if (!d.def.elevated && !Number.isNaN(p.y)) { sum += p.y; count++; }
    }
    const onDeck = list.length > 0 && list.every((d) => d.def.elevated);
    pinned[i] = count > 0 || onDeck;
    y[i] = onDeck ? DECK_Y : count ? sum / count : naturalHeight(n.x, n.z);
  });
  const spans = drafts.filter((d) => !d.def.elevated).map((d) => {
    const len = lengthOf(d);
    const flat = (n: number): number => Math.min(deg.get(n)!.length > 2 ? radius[n] : 2, len * 0.3);
    const fa = flat(d.a), fb = flat(d.b);
    return { d, fa, fb, rise: d.def.style.maxGrade * 0.9 * Math.max(1, len - fa - fb) };
  });
  for (let pass = 0; pass < 600; pass++) {
    let worst = 0;
    for (const { d, rise } of spans) {
      const diff = y[d.b] - y[d.a], over = Math.abs(diff) - rise;
      if (over <= 0.01) continue;
      worst = Math.max(worst, over);
      const c = over * Math.sign(diff);
      if (!pinned[d.a] && !pinned[d.b]) { y[d.a] += c / 2; y[d.b] -= c / 2; }
      else if (!pinned[d.a]) y[d.a] += c;
      else if (!pinned[d.b]) y[d.b] -= c;
    }
    if (worst < 0.02) break;
  }
  for (const { d, fa, fb } of spans) groundProfile(d, y[d.a], y[d.b], fa, fb);
  const through = drafts.filter((d) => d.def.elevated && d.def.elevated !== 'ramp');
  for (const d of drafts) {
    if (!d.def.elevated) continue;
    /** The streets meeting at an end; for the raised end of a ramp, the decks it branches from. */
    const beside = (node: number, raised: boolean): Draft[] =>
      raised ? through : (deg.get(node) ?? []).filter((o) => !o.def.elevated);
    const ramp = d.def.elevated === 'ramp';
    elevatedProfile(d, y[d.a], y[d.b], beside(d.a, ramp && y[d.a] > y[d.b]), beside(d.b, ramp && y[d.b] > y[d.a]));
  }
  return { y, radius };
};

/** States are (edge, direction). Returns the strongly connected component of each. */
const components = (roads: Roads): Int32Array => {
  const count = roads.edges.length * 2;
  const next = (v: number): number[] => {
    const e = roads.edges[v >> 1], dir = v & 1 ? -1 : 1;
    return roads.exits(e, dir).map((s) => s.edge.id * 2 + (s.dir === 1 ? 0 : 1));
  };
  const index = new Int32Array(count).fill(-1), low = new Int32Array(count), comp = new Int32Array(count).fill(-1);
  const stack: number[] = [], onStack = new Uint8Array(count);
  let time = 0, comps = 0;
  for (let root = 0; root < count; root++) {
    if (index[root] >= 0 || (root & 1 && roads.edges[root >> 1].oneWay)) continue;
    const work: { v: number; out: number[]; i: number }[] = [];
    const open = (v: number): void => {
      index[v] = low[v] = time++;
      stack.push(v); onStack[v] = 1;
      work.push({ v, out: next(v), i: 0 });
    };
    open(root);
    while (work.length) {
      const f = work[work.length - 1];
      if (f.i < f.out.length) {
        const w = f.out[f.i++];
        if (index[w] < 0) open(w);
        else if (onStack[w]) low[f.v] = Math.min(low[f.v], index[w]);
        continue;
      }
      work.pop();
      const parent = work[work.length - 1];
      if (parent) low[parent.v] = Math.min(low[parent.v], low[f.v]);
      if (low[f.v] !== index[f.v]) continue;
      for (;;) { const w = stack.pop()!; onStack[w] = 0; comp[w] = comps; if (w === f.v) break; }
      comps++;
    }
  }
  return comp;
};

/** Makes one-way streets two-way where they would leave traffic unable to get somewhere. */
const connect = (roads: Roads): void => {
  for (let pass = 0; pass < 60; pass++) {
    const comp = components(roads);
    const size = new Map<number, number>();
    for (const c of comp) if (c >= 0) size.set(c, (size.get(c) ?? 0) + 1);
    if (size.size <= 1) return;
    const main = [...size].sort((a, b) => b[1] - a[1])[0][0];
    const stray = roads.edges.filter((e) => e.oneWay && comp[e.id * 2] !== main);
    const touching = stray.find((e) => [e.a, e.b].some((n) => roads.nodes[n].edges.some((id) => comp[id * 2] === main || comp[id * 2 + 1] === main)));
    const fix = touching ?? roads.edges.find((e) => e.oneWay && [e.a, e.b].some((n) => roads.nodes[n].edges.some((id) => comp[id * 2] !== main)));
    if (!fix) return;
    fix.oneWay = false;
  }
};

/** Traffic lights where busy roads meet, spaced out so that driving keeps flowing. */
const placeSignals = (nodes: RoadNode[], edges: RoadEdge[]): void => {
  const score = (n: RoadNode): number => {
    const list = n.edges.map((id) => edges[id]);
    if (list.length < 3 || n.pos.y > 8) return 0;
    const avenues = list.filter((e) => e.kind === 'avenue').length;
    const ramps = list.filter((e) => e.kind === 'ramp').length;
    const wide = list.filter((e) => e.kind === 'street' && e.lanes >= 2).length;
    const town = list.filter((e) => e.kind === 'street').length;
    return avenues >= 2 && town + ramps >= 1 ? 5 : avenues >= 1 && ramps >= 1 ? 4 : avenues >= 2 ? 3 : wide >= 3 && list.length >= 4 ? 2 : 0;
  };
  const taken: RoadNode[] = [];
  for (const n of [...nodes].sort((a, b) => score(b) - score(a) || a.id - b.id)) {
    if (!score(n)) break;
    if (taken.some((t) => t.pos.distanceTo(n.pos) < (score(n) >= 4 ? 45 : 95))) continue;
    n.signal = true;
    taken.push(n);
  }
};

export const buildRoads = (defs: RoadDef[], districtAt: (x: number, z: number) => DistrictId): Roads => {
  const lines = defs.map(densify);
  const list = candidates(lines);
  const { nodes: junctions, of } = cluster(list);
  let drafts = dedupe(split(lines, list, of, junctions));
  drafts = trimStubs(contract(trimStubs(drafts), junctions));
  drafts = join(drafts);
  for (const d of drafts) ease(d.pts);
  const { y, radius } = heights(drafts, junctions);

  const ids = new Map<number, number>();
  const nodes: RoadNode[] = [], edges: RoadEdge[] = [];
  const nodeFor = (j: number): number => {
    let id = ids.get(j);
    if (id === undefined) {
      ids.set(j, (id = nodes.length));
      nodes.push({ id, pos: new THREE.Vector3(junctions[j].x, y[j], junctions[j].z), edges: [], radius: radius[j], signal: false });
    }
    return id;
  };
  for (const d of drafts) {
    const s = d.def.style, mid = d.pts[d.pts.length >> 1];
    const a = nodeFor(d.a), b = nodeFor(d.b);
    const points = d.pts.map((p) => new THREE.Vector3(p.x, p.y, p.z));
    points[0].y = nodes[a].pos.y;
    points[points.length - 1].y = nodes[b].pos.y;
    const e = measureEdge({
      id: edges.length, a, b, kind: s.kind, name: d.def.name, lanes: s.lanes, oneWay: d.def.oneWay, laneWidth: s.laneWidth,
      median: s.median, width: s.width, sidewalk: s.sidewalk, speed: s.speed, points, elevated: !!d.def.elevated,
      surface: s.surface, district: districtAt(mid.x, mid.z),
    });
    edges.push(e);
    nodes[a].edges.push(e.id);
    nodes[b].edges.push(e.id);
  }
  const roads = new Roads(nodes, edges);
  connect(roads);
  placeSignals(nodes, edges);
  return roads;
};
