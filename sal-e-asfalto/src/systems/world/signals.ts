/** Two-phase traffic lights: green 12 s, yellow 3 s, 1 s all red, then the crossing direction. */
import type { GameClock } from '../../contracts/core';
import type { RoadGraph, SignalColor, SignalService } from '../../contracts/world';

const HALF = 16, CYCLE = HALF * 2;

export const createSignals = (roads: RoadGraph, clock: GameClock): SignalService => {
  /** Key node * 65536 + edge → 0 or 1. */
  const phase = new Map<number, number>();
  for (const n of roads.nodes) {
    if (!n.signal) continue;
    const list = n.edges.map((id) => roads.edges[id]);
    const axis = (e: (typeof list)[number]): number => {
      const p = e.a === n.id ? e.points[Math.min(2, e.points.length - 1)] : e.points[Math.max(0, e.points.length - 3)];
      return Math.atan2(p.z - n.pos.z, p.x - n.pos.x);
    };
    const main = axis(list.reduce((a, b) => (b.width > a.width ? b : a)));
    for (const e of list) {
      const turn = Math.abs(Math.atan2(Math.sin((axis(e) - main) * 2), Math.cos((axis(e) - main) * 2))) / 2;
      phase.set(n.id * 65536 + e.id, turn < Math.PI / 4 ? 0 : 1);
    }
  }
  /** Seconds into this approach's own cycle: it turns green at 0. */
  const local = (node: number, edge: number): number =>
    (clock.time + node * 7.3 + (phase.get(node * 65536 + edge) ?? 0) * HALF) % CYCLE;
  const forCar = (node: number, edge: number): SignalColor => {
    if (!roads.nodes[node]?.signal) return 'green';
    const t = local(node, edge);
    return t < 12 ? 'green' : t < 15 ? 'yellow' : 'red';
  };
  return {
    forCar,
    walkOpen: (node, edge) => {
      if (!roads.nodes[node]?.signal) return true;
      const t = local(node, edge);
      // Only while the other direction is green, with time left to get across.
      return t >= HALF && t < HALF + 10;
    },
  };
};
