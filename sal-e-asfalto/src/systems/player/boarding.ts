import * as THREE from 'three';
import type { Character, GameContext, Vehicle } from '../../contracts';

/** Cars faster than this cannot be caught; above the walk limit they can only be grabbed at the door. */
const CATCH = 6, WALK_LIMIT = 2.5, GRAB = 1.8, REACH = 6;
const door = new THREE.Vector3();

const speedOf = (v: Vehicle): number => Math.hypot(v.velocity.x, v.velocity.z);

/** Metres from the person to the nearest door, counting the driver's as closest. */
const doorDistance = (v: Vehicle, c: Character): number => {
  let best = Infinity;
  v.spec.seats.forEach((seat, i) => {
    v.toWorld({ x: seat.door.x, y: 0, z: seat.door.z }, door);
    best = Math.min(best, Math.hypot(door.x - c.position.x, door.z - c.position.z) + (i ? 0.8 : 0));
  });
  return best;
};

/** The vehicle a person means when they press the button: close, ahead of them, and still enough. */
export const bestVehicle = (ctx: GameContext, c: Character, ahead: THREE.Vector3): { vehicle: Vehicle; distance: number } | null => {
  let best: Vehicle | null = null, bestScore = Infinity, bestDistance = 0;
  for (const v of ctx.tryGet('vehicles')?.list() ?? []) {
    if (!v.alive || v.wrecked || v.onFire || Math.abs(v.position.y - c.position.y) > 3) continue;
    const dx = v.position.x - c.position.x, dz = v.position.z - c.position.z, away = Math.hypot(dx, dz);
    if (away > v.spec.size.length / 2 + REACH) continue;
    const distance = doorDistance(v, c), speed = speedOf(v);
    if (distance > REACH || speed > CATCH || (speed > WALK_LIMIT && distance > GRAB)) continue;
    const facing = away > 0.1 ? (dx * ahead.x + dz * ahead.z) / away : 1;
    const score = distance + (1 - facing) * 1.3 + (v.locked ? 3 : 0);
    if (score < bestScore) { best = v; bestScore = score; bestDistance = distance; }
  }
  return best ? { vehicle: best, distance: bestDistance } : null;
};

/** Gets in: beside a friend, or at the wheel, throwing out whoever sits there. */
export const board = (c: Character, v: Vehicle): boolean => {
  const driver = v.driver;
  if (driver && driver.faction === 'ally') {
    const seat = v.freeSeat();
    return seat > 0 && c.enter(v, seat);
  }
  return c.enter(v, 0, { steal: true, instant: speedOf(v) > WALK_LIMIT });
};

export const leave = (c: Character): void => {
  const v = c.vehicle;
  c.exit({ bail: !!v && (speedOf(v) > 8 || v.airborne) });
};
