import type { Character, Entity, Shot, Vec3Like } from '../../contracts';
import { headingOf } from '../../core/math';
import type { ChapterApi } from '../../systems/missions/types';

/** A medium shot of a face, drifting closer. */
export const portrait = (who: Entity, seconds = 40): Shot => ({
  follow: who, from: { x: 1.1, y: 1.75, z: 3 }, to: { x: 0.6, y: 1.65, z: 2.2 }, look: { x: 0, y: 1.45, z: 0 }, seconds, fov: 42,
});
/** Three quarters of a car from the front. */
export const carShot = (car: Entity, seconds = 40): Shot => ({
  follow: car, from: { x: 4.6, y: 2.3, z: 4.6 }, to: { x: 3.4, y: 1.8, z: 5.4 }, look: { x: 0, y: 0.9, z: 0 }, seconds, fov: 46,
});

export const facing = (who: Character, at: Vec3Like): void => who.face(headingOf(at.x - who.position.x, at.z - who.position.z));

/** A point at the side of the road nearest to (x, z), clear of the traffic lane. */
export const verge = (m: ChapterApi, x: number, z: number): { x: number; y: number; z: number } => {
  const world = m.ctx.get('world');
  const on = m.place({ x, y: 0, z });
  const road = world.graph.nearest(on, 40);
  if (!road) return on;
  const aside = road.edge.width / 2 + 0.6;
  for (const side of [1, -1]) {
    const px = road.point.x - road.tangent.z * aside * side, pz = road.point.z + road.tangent.x * aside * side;
    const y = world.surfaceHeight(px, road.point.y + 1, pz);
    if (Math.abs(y - road.point.y) < 0.8) return { x: px, y, z: pz };
  }
  return { x: road.point.x, y: road.point.y, z: road.point.z };
};

/** The car park of whichever street phone is closest to the player. */
export const nearestPhone = (m: ChapterApi): string => {
  const world = m.ctx.get('world'), here = m.ctx.get('player').position;
  const phones = Array.from({ length: 8 }, (_, i) => `telefone_${i + 1}`).filter((id) => world.tryPoi(id));
  return phones.reduce((a, b) => (world.poi(b).pos.distanceToSquared(here) < world.poi(a).pos.distanceToSquared(here) ? b : a));
};
