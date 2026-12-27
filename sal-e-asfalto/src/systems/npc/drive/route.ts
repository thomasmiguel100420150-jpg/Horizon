/** Choosing where to drive at each junction. */
import * as THREE from 'three';
import type { RoadEdge, RoadGraph } from '../../../contracts';
import { angleDelta, headingOf } from '../../../core/math';
import type { Rng } from '../../../core/rng';

export interface Step { edge: RoadEdge; dir: 1 | -1 }

const p = new THREE.Vector3(), t = new THREE.Vector3();

export const stateOf = (s: Step): number => s.edge.id * 2 + (s.dir === 1 ? 0 : 1);
export const endNode = (s: Step): number => (s.dir === 1 ? s.edge.b : s.edge.a);

/** Heading of travel where the step begins or ends. */
export const headingAt = (graph: RoadGraph, step: Step, end: boolean): number => {
  const { edge, dir } = step;
  const s = end ? edge.length - 6 : 6;
  graph.pointAt(edge, dir === 1 ? s : edge.length - s, p, t);
  return headingOf(t.x * dir, t.z * dir);
};
/** Radians turned going from one step to the next, positive to the left. */
export const turnOf = (graph: RoadGraph, from: Step, to: Step): number => angleDelta(headingAt(graph, from, true), headingAt(graph, to, false));

/** 1 for every (edge, direction) from which all ways end in a cul-de-sac. */
export const deadStates = (graph: RoadGraph): Uint8Array => {
  const dead = new Uint8Array(graph.edges.length * 2);
  for (let changed = true; changed;) {
    changed = false;
    for (const edge of graph.edges) {
      for (const dir of [1, -1] as const) {
        const step = { edge, dir };
        if (dead[stateOf(step)] || (dir === -1 && edge.oneWay)) continue;
        if (graph.exits(edge, dir).some((x) => x.edge !== edge && !dead[stateOf(x)])) continue;
        dead[stateOf(step)] = 1;
        changed = true;
      }
    }
  }
  return dead;
};

/** A way out of the junction at the end of `from`: mostly straight on, rarely into a dead end. */
export const pickExit = (graph: RoadGraph, from: Step, rng: Rng, dead: Uint8Array, bias?: (s: Step) => number): Step | null => {
  const exits = graph.exits(from.edge, from.dir);
  if (!exits.length) return null;
  if (exits.length === 1) return exits[0];
  return rng.weighted(exits, (s) => {
    const turn = Math.abs(turnOf(graph, from, s));
    let w = turn < 0.5 ? 3 : turn < 2.2 ? 1 : 0.05;
    if (s.edge.kind === 'runway') return 0.001;
    if (s.edge.kind === 'dirt' && from.edge.kind !== 'dirt') w *= 0.15;
    if (s.edge.kind === 'mountain' && from.edge.kind !== 'mountain') w *= 0.3;
    if (s.edge.kind === 'alley') w *= 0.3;
    if (dead[stateOf(s)]) w *= 0.03;
    return bias ? w * bias(s) : w;
  });
};

/** Lane to use on a step, given the turn that follows it. Lane 0 is next to the centre line. */
export const laneFor = (edge: RoadEdge, nextTurn: number, current: number, rng: Rng): number => {
  if (edge.lanes <= 1) return 0;
  if (nextTurn > 0.6) return 0;
  if (nextTurn < -0.6) return edge.lanes - 1;
  return rng.chance(0.15) ? rng.int(0, edge.lanes - 1) : Math.min(current, edge.lanes - 1);
};
