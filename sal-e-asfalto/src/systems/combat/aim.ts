/** Who a swing or an assisted shot is meant for. */
import * as THREE from 'three';
import { Mask, type Character, type Entity, type GameContext, type Vec3Like } from '../../contracts';
import { clamp } from '../../core/math';

/** The crew and their allies: never assisted onto and never hurt by the crew's own blows. */
export const isFriend = (e: Entity): boolean => e.faction === 'player' || e.faction === 'ally' || e.tags.has('crew');

/** Gangs and police do not hurt their own; passers-by have no side. */
export const sameSide = (a: Entity, b: Entity): boolean => a.faction === b.faction && a.faction !== 'civilian' && a.faction !== 'neutral';

export const chestOf = (e: Entity, out: THREE.Vector3): THREE.Vector3 =>
  out.copy(e.position).setY(e.position.y + (e.kind === 'character' ? 1.1 : 0.75));

export interface Cone {
  from: Vec3Like;
  /** Unit vector down the middle. */
  dir: THREE.Vector3;
  /** Half angle, radians. */
  angle: number;
  range: number;
  /** Judge the angle on the ground plane only. */
  flat?: boolean;
}

const near: Entity[] = [];
const to = new THREE.Vector3(), mid = new THREE.Vector3(), chest = new THREE.Vector3();

/** The person closest to the middle of the cone that `eye` can see and `accept` wants, or null. */
export const pickInCone = (ctx: GameContext, cone: Cone, eye: THREE.Vector3, self: Character, accept: (c: Character) => boolean): Character | null => {
  mid.copy(cone.dir);
  if (cone.flat) mid.y = 0;
  mid.normalize();
  near.length = 0;
  let best: Character | null = null, score = Infinity;
  const phys = ctx.get('physics');
  for (const e of ctx.entities.near(cone.from, cone.range, 'character', near)) {
    const c = e as Character;
    if (c === self || !c.alive || c.vehicle || isFriend(c) || !accept(c)) continue;
    chestOf(c, chest);
    to.set(chest.x - cone.from.x, cone.flat ? 0 : chest.y - cone.from.y, chest.z - cone.from.z);
    const d = to.length();
    if (d < 0.2) continue;
    const angle = Math.acos(clamp(to.dot(mid) / d, -1, 1));
    const rank = angle + (d / cone.range) * 0.6;
    if (angle > cone.angle || rank >= score || phys.blocked(eye, chest, { mask: Mask.GROUND })) continue;
    best = c;
    score = rank;
  }
  return best;
};
