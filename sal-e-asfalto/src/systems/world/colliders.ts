/** Static physics of the city: the terrain heightfield, decks with barriers, pillars and the edge of the map. */
import type RAPIER from '@dimforge/rapier3d-simd-compat';
import { Groups, type PhysicsService } from '../../contracts/physics';
import type { City } from './generate';
import { BARRIER_HEIGHT, DECK_THICKNESS, barrierRuns, pillars, pylons, strip, underside, type Post } from './structures';
import { CELL, COUNT, ORIGIN, type Terrain } from './terrain';

const heightfield = (physics: PhysicsService, terrain: Terrain): RAPIER.Collider => {
  // Rapier wants the matrix column by column, rows running along z.
  const h = new Float32Array(COUNT * COUNT);
  for (let i = 0; i < COUNT; i++) for (let j = 0; j < COUNT; j++) h[i + j * COUNT] = terrain.heights[i * COUNT + j];
  const size = (COUNT - 1) * CELL, { R, world } = physics;
  return world.createCollider(
    R.ColliderDesc.heightfield(COUNT - 1, COUNT - 1, h, { x: size, y: 1, z: size }, R.HeightFieldFlags.FIX_INTERNAL_EDGES)
      .setTranslation(ORIGIN + size / 2, 0, ORIGIN + size / 2)
      .setCollisionGroups(Groups.TERRAIN)
      .setFriction(1),
  );
};

const post = (physics: PhysicsService, p: Post): RAPIER.Collider =>
  physics.addBox({ x: p.x, y: (p.y0 + p.y1) / 2, z: p.z }, { x: p.w / 2, y: (p.y1 - p.y0) / 2, z: p.d / 2 },
    { x: 0, y: Math.sin(p.heading / 2), z: 0, w: Math.cos(p.heading / 2) });

export const buildColliders = (physics: PhysicsService, city: City): RAPIER.Collider[] => {
  const out = [heightfield(physics, city.terrain)];
  const ground = (x: number, z: number): number => city.terrain.heightAt(x, z);
  const deck = { groups: Groups.TERRAIN, friction: 1 };

  for (const e of city.roads.edges) {
    if (!e.elevated) continue;
    const half = e.width / 2 + e.sidewalk;
    const mesh = strip(e.points, half, -half, (p) => p.y, underside(ground));
    out.push(physics.addTrimesh(mesh.vertices, mesh.indices, deck));
  }
  for (const pier of city.piers) {
    const mesh = strip(pier.line, pier.width / 2, -pier.width / 2, (p) => p.y, (p) => p.y - 0.4);
    out.push(physics.addTrimesh(mesh.vertices, mesh.indices, deck));
    if (!pier.rails) continue;
    for (const side of [1, -1]) {
      const at = (pier.width / 2 - 0.15) * side;
      const rail = strip(pier.line, at + 0.1, at - 0.1, (p) => p.y + 1, (p) => p.y - 0.2);
      out.push(physics.addTrimesh(rail.vertices, rail.indices, { groups: Groups.THIN }));
    }
  }
  for (const run of barrierRuns(city.roads)) {
    const wall = strip(run, 0.18, -0.18, (p) => p.y + BARRIER_HEIGHT, (p) => p.y - DECK_THICKNESS * 0.5);
    out.push(physics.addTrimesh(wall.vertices, wall.indices, { groups: Groups.STATIC, friction: 0.3 }));
  }
  for (const p of pillars(city)) out.push(post(physics, p));
  for (const tower of pylons(city)) for (const leg of tower.legs) out.push(post(physics, leg));

  // Invisible walls at the edge of the map.
  const edge = { groups: Groups.BOUNDS };
  for (const s of [-1, 1]) {
    out.push(physics.addBox({ x: s * 1299, y: 150, z: 0 }, { x: 2, y: 200, z: 1300 }, undefined, edge));
    out.push(physics.addBox({ x: 0, y: 150, z: s * 1299 }, { x: 1300, y: 200, z: 2 }, undefined, edge));
  }
  return out;
};
