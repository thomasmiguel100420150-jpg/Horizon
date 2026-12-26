/**
 * The city's own street furniture, planned once over the whole road graph: lamps, traffic lights and
 * phone booths always; benches, bins and the like until a district style brings its own `dress`.
 */
import * as THREE from 'three';
import type { DistrictId, RoadEdge, WorldService } from '../../contracts/world';
import { headingOf } from '../../core/math';
import { Rng } from '../../core/rng';
import { footwayClearance } from './footway';

export interface Furniture {
  id: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  /** Decoration that a district style's own dress replaces. */
  decor: boolean;
  district: DistrictId;
  signal?: { node: number; edge: number };
}

const LAMP_SPACING: Partial<Record<RoadEdge['kind'], number>> = { avenue: 26, street: 30, alley: 24, highway: 40, bridge: 32, ramp: 36 };

type Decor = [prop: string, chance: number, inner: boolean];
/** Half depth of what backs onto a building, to place it flush and keep the footway free. */
const HALF_DEPTH: Partial<Record<string, number>> = { planter: 0.6, bench: 0.3, crate: 0.45, barrel: 0.31 };
/** What stands about on the pavements of each district; `inner` things back onto the buildings. */
const DECOR: Partial<Record<DistrictId, Decor[]>> = {
  centro: [['bin', 0.13, false], ['planter', 0.06, true], ['bench', 0.05, true]],
  orla: [['bench', 0.22, true], ['bin', 0.14, false], ['planter', 0.05, true]],
  torres: [['planter', 0.22, true], ['bin', 0.1, false], ['bench', 0.09, true]],
  cais: [['barrel', 0.09, true], ['cone', 0.08, false], ['crate', 0.07, true]],
  operaria: [['bin', 0.08, false], ['barrel', 0.05, true], ['cone', 0.03, false]],
  bromelia: [['bin', 0.08, false], ['planter', 0.06, true]],
  morro: [['barrel', 0.06, true], ['crate', 0.05, true]],
  coroa: [['planter', 0.22, true], ['bench', 0.12, true]],
};

export const planStreets = (world: WorldService): Furniture[] => {
  const out: Furniture[] = [];
  const graph = world.graph;
  const p = new THREE.Vector3(), t = new THREE.Vector3();
  const reserved = [...world.layout.pois.map((q) => q.pos), ...world.layout.parking.map((q) => q.pos)];
  const taken = (x: number, z: number, r: number): boolean => reserved.some((q) => Math.abs(q.x - x) < r && Math.abs(q.z - z) < r);
  const clear = footwayClearance(world.walk);

  /** A spot beside an edge: `side` +1 right of a→b, `off` metres from the centreline. Null if it lands on another road. */
  const beside = (edge: RoadEdge, s: number, side: number, off: number): { x: number; y: number; z: number; face: number } | null => {
    graph.pointAt(edge, s, p, t);
    const len = Math.hypot(t.x, t.z) || 1, rx = (-t.z / len) * side, rz = (t.x / len) * side;
    const x = p.x + rx * off, z = p.z + rz * off;
    if (!edge.elevated) {
      if (world.isWater(x, z)) return null;
      const other = graph.nearest({ x, y: p.y, z }, 12, (e) => e !== edge && !e.elevated);
      if (other && other.distance < other.edge.width / 2 + 0.4) return null;
    }
    return { x, y: edge.elevated ? p.y : world.groundHeight(x, z), z, face: headingOf(-rx, -rz) };
  };
  const add = (id: string, x: number, y: number, z: number, heading: number, decor: boolean, signal?: Furniture['signal']): void => {
    out.push({ id, x, y, z, heading, decor, district: world.districtAt(x, z).id, ...(signal ? { signal } : {}) });
  };

  for (const edge of graph.edges) {
    const spacing = LAMP_SPACING[edge.kind];
    if (!spacing) continue;
    const from = graph.nodes[edge.a].radius + 3, to = edge.length - graph.nodes[edge.b].radius - 3;
    const curb = edge.width / 2;
    if (edge.sidewalk > 0 || edge.elevated || edge.kind === 'highway') {
      const off = edge.elevated ? curb + edge.sidewalk - 0.35 : curb + (edge.sidewalk > 0 ? Math.min(0.55, edge.sidewalk * 0.3) : 0.9);
      let side = edge.id % 2 ? 1 : -1;
      for (let s = from + (edge.id * 7.3) % (spacing * 0.6); s <= to; s += spacing, side = -side) {
        const at = beside(edge, s, side, off);
        if (at && !taken(at.x, at.z, 2.2)) add('street_lamp', at.x, at.y, at.z, at.face, false);
      }
    }
    if (edge.elevated || edge.sidewalk < 1.6) continue;
    const rng = new Rng(`street:${edge.id}`);
    for (const side of [1, -1]) {
      for (let s = from + rng.range(2, 9); s <= to - 2; s += rng.range(8, 15)) {
        const roll = rng.next(), probe = beside(edge, s, side, curb + edge.sidewalk * 0.5);
        if (!probe) continue;
        let acc = 0;
        for (const [id, chance, inner] of DECOR[world.districtAt(probe.x, probe.z).id] ?? []) {
          acc += chance;
          if (roll >= acc) continue;
          const half = HALF_DEPTH[id] ?? 0.3;
          const at = beside(edge, s, side, inner ? curb + edge.sidewalk - half - 0.05 : curb + 0.45);
          if (at && !taken(at.x, at.z, 2.5) && clear(at.x, at.z, half + 0.4)) add(id, at.x, at.y, at.z, id === 'crate' || id === 'barrel' ? rng.range(0, 6.28) : at.face, true);
          break;
        }
      }
      // Bollards guard the corners of the old town and the tower plazas.
      for (const s of [from, to]) {
        for (let k = 0; k < 3; k++) {
          const at = beside(edge, s + (s === from ? k : -k) * 1.5, side, curb + 0.3);
          if (!at) continue;
          const id = world.districtAt(at.x, at.z).id;
          if ((id === 'centro' || id === 'torres') && !taken(at.x, at.z, 2) && clear(at.x, at.z, 0.55)) add('bollard', at.x, at.y, at.z, at.face, true);
        }
      }
    }
  }

  for (const node of graph.nodes) {
    if (!node.signal) continue;
    for (const id of node.edges) {
      const edge = graph.edges[id];
      const forward = edge.b === node.id;
      if (edge.elevated || (edge.oneWay && !forward) || edge.length < node.radius * 2 + 4) continue;
      const back = node.radius + 1.2;
      graph.pointAt(edge, forward ? edge.length - back : back, p, t);
      const len = (Math.hypot(t.x, t.z) || 1) * (forward ? 1 : -1), tx = t.x / len, tz = t.z / len;
      // Right-hand side of the traffic coming in, facing it.
      const off = edge.width / 2 + 0.45, x = p.x - tz * off, z = p.z + tx * off;
      const other = graph.nearest({ x, y: p.y, z }, 12, (e) => e !== edge && !e.elevated);
      if (other && other.distance < other.edge.width / 2 + 0.4) continue;
      add('traffic_light', x, world.groundHeight(x, z), z, headingOf(-tx, -tz), false, { node: node.id, edge: edge.id });
    }
  }

  for (const poi of world.poisOf('phone')) {
    const x = poi.pos.x + Math.sin(poi.heading) * 0.75, z = poi.pos.z + Math.cos(poi.heading) * 0.75;
    add('phone_booth', x, poi.pos.y, z, poi.heading + Math.PI, false);
  }
  return out;
};
