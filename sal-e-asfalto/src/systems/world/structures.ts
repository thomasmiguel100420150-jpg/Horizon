/** Where the solid parts of the elevated roads and piers are: deck shells, side barriers, pillars and pylons. */
import type { RoadEdge } from '../../contracts/world';
import type { Roads } from '../../core/roadgraph';
import type { City } from './generate';
import type { DeckPoint } from './surface';

export const DECK_THICKNESS = 1;
export const BARRIER_HEIGHT = 0.95;

export interface Mesh { vertices: Float32Array; indices: Uint32Array }
export interface Post { x: number; z: number; y0: number; y1: number; w: number; d: number; heading: number }

/** Unit vector to the right of a→b at point i of a line (averaged at joints). */
export const sideways = (line: readonly DeckPoint[], i: number): [number, number] => {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
  const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  return [-(b.z - a.z) / len, (b.x - a.x) / len];
};

/**
 * A closed, outward-facing strip: cross-sections of four corners (top right, top left, bottom left, bottom right)
 * joined along the line. Wheels roll on one continuous surface.
 */
export const strip = (line: readonly DeckPoint[], right: number, left: number, top: (p: DeckPoint) => number, bottom: (p: DeckPoint) => number): Mesh => {
  const n = line.length;
  const vertices = new Float32Array(n * 12);
  line.forEach((p, i) => {
    const [nx, nz] = sideways(line, i);
    const yt = top(p), yb = bottom(p);
    vertices.set([
      p.x + nx * right, yt, p.z + nz * right, p.x + nx * left, yt, p.z + nz * left,
      p.x + nx * left, yb, p.z + nz * left, p.x + nx * right, yb, p.z + nz * right,
    ], i * 12);
  });
  const indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number): void => { indices.push(a, b, c, a, c, d); };
  for (let i = 0; i + 1 < n; i++) {
    const a = i * 4, b = a + 4;
    for (let side = 0; side < 4; side++) quad(a + side, b + side, b + ((side + 1) % 4), a + ((side + 1) % 4));
  }
  quad(0, 1, 2, 3);
  const e = (n - 1) * 4;
  quad(e, e + 3, e + 2, e + 1);
  return { vertices, indices: new Uint32Array(indices) };
};

/** Underside of an elevated road: solid down into the ground where it is too low to pass under. */
export const underside = (ground: (x: number, z: number) => number) => (p: DeckPoint): number => {
  const g = ground(p.x, p.z);
  return p.y - g < 3 ? Math.min(g, p.y) - 0.6 : p.y - DECK_THICKNESS;
};

const insideDeck = (e: RoadEdge, x: number, y: number, z: number): boolean => {
  const half = e.width / 2 + e.sidewalk + 0.2;
  for (let i = 1; i < e.points.length; i++) {
    const a = e.points[i - 1], b = e.points[i], dx = b.x - a.x, dz = b.z - a.z;
    const t = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1);
    if (t < 0 || t > 1) continue;
    if (Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < half && Math.abs(a.y + (b.y - a.y) * t - y) < 1.8) return true;
  }
  return false;
};

/** Is a point on or beside a ground road? With a height, only if that road is at about the same level. */
const onStreet = (roads: Roads, x: number, z: number, margin: number, level?: number): boolean => {
  const hit = roads.nearest({ x, y: level ?? 4, z }, 60, (e) => !e.elevated);
  if (!hit || (level !== undefined && Math.abs(hit.point.y - level) > 1)) return false;
  return hit.distance < hit.edge.width / 2 + hit.edge.sidewalk + margin;
};

/** Barrier lines along both sides of every elevated road, open where ramps merge and at ground junctions. */
export const barrierRuns = (roads: Roads): DeckPoint[][] => {
  const elevated = roads.edges.filter((e) => e.elevated);
  const runs: DeckPoint[][] = [];
  const groundNodes = roads.nodes.filter((n) => n.edges.some((id) => !roads.edges[id].elevated));
  for (const e of elevated) {
    const half = e.width / 2 + e.sidewalk - 0.2;
    for (const side of [1, -1]) {
      let run: DeckPoint[] = [];
      const flush = (): void => { if (run.length > 1) runs.push(run); run = []; };
      e.points.forEach((p, i) => {
        const [nx, nz] = sideways(e.points, i);
        const q = { x: p.x + nx * half * side, y: p.y, z: p.z + nz * half * side };
        const open = elevated.some((o) => o !== e && insideDeck(o, q.x, q.y, q.z)) || onStreet(roads, q.x, q.z, 0.4, q.y) ||
          groundNodes.some((n) => Math.hypot(n.pos.x - q.x, n.pos.z - q.z) < n.radius + 7 && q.y - n.pos.y < 0.8);
        if (open) flush();
        else run.push(q);
      });
      flush();
    }
  }
  return runs;
};

/** Columns under the decks, moved along when one would stand on a street. */
export const pillars = (city: City): Post[] => {
  const out: Post[] = [];
  const { roads, terrain } = city;
  for (const e of roads.edges) {
    if (!e.elevated) continue;
    const spacing = e.kind === 'bridge' ? 42 : 30;
    for (let s = spacing / 2; s < e.length - 6; s += spacing) {
      for (const shift of [0, -7, 7, -12, 12]) {
        const at = Math.min(e.length - 1, Math.max(1, s + shift));
        let i = 1;
        while (i < e.points.length - 1 && e.dist[i] < at) i++;
        const a = e.points[i - 1], b = e.points[i], t = (at - e.dist[i - 1]) / (e.dist[i] - e.dist[i - 1] || 1);
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t;
        const ground = terrain.heightAt(x, z);
        if (y - ground < 3) break;
        const width = e.kind === 'ramp' ? 1.3 : 2.2;
        if (onStreet(roads, x, z, width)) continue;
        // Ramps leave the deck alongside it: no column may poke up through another road.
        if (roads.edges.some((o) => o !== e && o.elevated && insideDeck(o, x, y - 2.5, z))) continue;
        out.push({ x, z, y0: ground - 1, y1: y - DECK_THICKNESS + 0.05, w: width, d: width, heading: Math.atan2(b.x - a.x, b.z - a.z) });
        break;
      }
    }
  }
  return out;
};

export const PYLON_HEIGHT = 38;
/** The two H-shaped towers of the cable-stayed bridge: the legs of each, beside the deck. */
export const pylons = (city: City): { legs: Post[]; deck: DeckPoint; s: number; edge: RoadEdge }[] => {
  const bridge = city.roads.edges.find((e) => e.kind === 'bridge');
  if (!bridge) return [];
  return [0.36, 0.64].map((t) => {
    const s = bridge.length * t;
    let i = 1;
    while (i < bridge.points.length - 1 && bridge.dist[i] < s) i++;
    const p = bridge.points[i];
    const [nx, nz] = sideways(bridge.points, i);
    const off = bridge.width / 2 + bridge.sidewalk + 1.4;
    const legs = [1, -1].map((side) => {
      const x = p.x + nx * off * side, z = p.z + nz * off * side;
      return { x, z, y0: city.terrain.heightAt(x, z) - 1, y1: p.y + PYLON_HEIGHT, w: 2, d: 2.6, heading: Math.atan2(-nz, nx) };
    });
    return { legs, deck: { x: p.x, y: p.y, z: p.z }, s: bridge.dist[i], edge: bridge };
  });
};
