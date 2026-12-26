/** The services other systems use: queries over the generated city. */
import * as THREE from 'three';
import type { Vec3Like } from '../../contracts/core';
import type { Poi, RoadEdge, WorldService } from '../../contracts/world';
import { headingOf } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { City } from './generate';
import { Grid } from './geom';

interface Sample<T> { x: number; z: number; weight: number; at: T }

/** Random points along lines, filtered by distance from a point and weighted by district. */
class Scatter<T> {
  private readonly grid = new Grid<Sample<T>>(100);
  private readonly all: Sample<T>[] = [];
  private readonly pool: Sample<T>[] = [];

  add(x: number, z: number, weight: number, at: T): void {
    if (weight <= 0) return;
    const s = { x, z, weight, at };
    this.all.push(s);
    this.grid.add(x, z, x, z, s);
  }

  pick(rng: Rng, near: Vec3Like | undefined, minDist: number, maxDist: number): T | null {
    let list = this.all;
    if (near) {
      const reach = Math.min(maxDist, 3600);
      this.pool.length = 0;
      const collect = (s: Sample<T>): void => {
        const d = Math.hypot(s.x - near.x, s.z - near.z);
        if (d >= minDist && d <= maxDist) this.pool.push(s);
      };
      if (reach < 600) this.grid.forBox(near.x - reach, near.z - reach, near.x + reach, near.z + reach, collect);
      else for (const s of this.all) collect(s);
      list = this.pool;
    }
    if (!list.length) return null;
    // Rejection sampling keeps the choice allocation free; weights are at most 1.
    for (let i = 0; i < 12; i++) {
      const s = list[rng.int(0, list.length - 1)];
      if (rng.next() < s.weight) return s.at;
    }
    return list[rng.int(0, list.length - 1)].at;
  }
}

export const createWorld = (city: City): WorldService => {
  const { roads, walk, terrain, layout, decks, surface } = city;
  const byId = new Map<string, Poi>(layout.pois.map((p) => [p.id, p]));

  const lanes = new Scatter<{ edge: RoadEdge; s: number }>();
  const p = new THREE.Vector3();
  for (const edge of roads.edges) {
    if (edge.kind === 'runway' || edge.kind === 'ramp') continue;
    const margin = Math.min(roads.nodes[edge.a].radius + 6, edge.length / 2);
    for (let s = margin; s <= edge.length - margin + 0.01; s += 11) {
      roads.pointAt(edge, s, p);
      lanes.add(p.x, p.z, Math.max(0.12, city.districtAt(p.x, p.z).traffic), { edge, s });
    }
  }
  const paths = new Scatter<{ a: THREE.Vector3; b: THREE.Vector3 }>();
  for (const l of walk.links) {
    if (l.crossing) continue;
    const a = walk.nodes[l.a].pos, b = walk.nodes[l.b].pos;
    const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    paths.add(x, z, city.districtAt(x, z).peds, { a, b });
  }

  const surfaceHeight = (x: number, y: number, z: number): number => decks.top(x, y, z, terrain.heightAt(x, z));
  return {
    layout,
    graph: roads,
    walk,
    groundHeight: (x, z) => terrain.heightAt(x, z),
    groundNormal: (x, z, out) => terrain.normalAt(x, z, out),
    surfaceHeight,
    surfaceAt: (x, y, z) => {
      decks.top(x, y, z, terrain.heightAt(x, z));
      return decks.found ?? surface.at(x, z);
    },
    districtAt: city.districtAt,
    isWater: (x, z) => terrain.heightAt(x, z) < 0,
    poi: (id) => {
      const found = byId.get(id);
      if (!found) throw new Error(`Unknown place "${id}"`);
      return found;
    },
    tryPoi: (id) => byId.get(id),
    poisOf: (kind) => layout.pois.filter((q) => q.kind === kind),
    randomRoadPose(rng, near, minDist = 0, maxDist = Infinity) {
      const hit = lanes.pick(rng, near, minDist, maxDist);
      if (!hit) return null;
      const { edge } = hit;
      const dir = edge.oneWay ? 1 : rng.sign();
      const lane = rng.int(0, edge.lanes - 1);
      const s = dir === 1 ? hit.s : edge.length - hit.s;
      const tangent = new THREE.Vector3();
      const pos = roads.laneAt(edge, dir, lane, s, new THREE.Vector3(), tangent);
      return { pos, heading: headingOf(tangent.x, tangent.z), edge, dir, lane, s };
    },
    randomWalkPoint(rng, near, minDist = 0, maxDist = Infinity) {
      const hit = paths.pick(rng, near, minDist, maxDist);
      return hit ? new THREE.Vector3().lerpVectors(hit.a, hit.b, rng.next()) : null;
    },
  };
};
