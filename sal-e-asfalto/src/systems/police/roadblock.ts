/** Finds the stretch of road a fleeing driver is about to reach, following the straightest way. */
import * as THREE from 'three';
import type { RouteStep, Vec3Like, WorldService } from '../../contracts';
import { clamp } from '../../core/math';

export interface RoadSpot {
  at: THREE.Vector3;
  /** Unit vector in the direction of travel. */
  along: THREE.Vector3;
  /** Half the carriageway, metres. */
  half: number;
}

/** Metres kept between a barrier and the ends of its block, clear of the junctions. */
const CLEAR = 14;

export const roadAhead = (world: WorldService, from: Vec3Like, going: Vec3Like, distance: number): RoadSpot | null => {
  const { graph } = world;
  const hit = graph.nearest(from, 15);
  if (!hit) return null;
  let { edge, s } = hit;
  let dir: 1 | -1 = hit.tangent.x * going.x + hit.tangent.z * going.z >= 0 ? 1 : -1;
  let left = distance;
  const point = new THREE.Vector3(), heading = new THREE.Vector3(), turn = new THREE.Vector3();
  for (let hop = 0; hop < 8; hop++) {
    const room = dir > 0 ? edge.length - s : s;
    if (left <= room) break;
    left -= room;
    graph.pointAt(edge, dir > 0 ? edge.length : 0, point, heading);
    heading.multiplyScalar(dir);
    let best: RouteStep | null = null, straightest = -Infinity;
    for (const step of graph.exits(edge, dir)) {
      graph.pointAt(step.edge, step.edge.length / 2, point, turn);
      const straight = turn.dot(heading) * step.dir;
      if (straight > straightest) { straightest = straight; best = step; }
    }
    if (!best) return null;
    ({ edge, dir } = best);
    s = dir > 0 ? 0 : edge.length;
  }
  if (edge.length < CLEAR * 2) return null;
  const at = new THREE.Vector3(), along = new THREE.Vector3();
  graph.pointAt(edge, clamp(s + dir * left, CLEAR, edge.length - CLEAR), at, along);
  along.multiplyScalar(dir).setY(0).normalize();
  return { at, along, half: edge.width / 2 };
};
