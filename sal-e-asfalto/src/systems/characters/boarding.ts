import * as THREE from 'three';
import { Layer, type Vehicle, type Vec3Like } from '../../contracts';
import { smoothstep, turnTowards } from '../../core/math';
import type { CharacterImpl } from './character';
import { fits, floorBelow, playSound, type Env } from './env';
import { locomote, type Steer } from './motor';
import { goLimp } from './ragdoll';
import { ALIGHT_SECONDS, BAIL_SPEED, BOARD_SECONDS, SEAT_DROP, SKIN } from './tuning';

/** Getting into a vehicle (walk to the door, climb in) or out of it. */
export interface Boarding {
  phase: 'walk' | 'board' | 'alight';
  v: Vehicle;
  seat: number;
  steal: boolean;
  /** Somebody was thrown out to make room. */
  stolen: boolean;
  t: number;
  /** Door used and the way to it, in vehicle space, so both travel with the car. */
  door: THREE.Vector3;
  path: THREE.Vector3[];
  next: number;
  stalled: number;
  /** World positions of the feet when getting out. */
  from: THREE.Vector3;
  to: THREE.Vector3;
}

const tmp = new THREE.Vector3();
const chest = new THREE.Vector3();
const steer: Steer = { x: 0, z: 0, pace: 1, jump: false, crouch: false };

/** World position on the ground at a point given in vehicle space. */
const groundAt = (env: Env, v: Vehicle, local: Vec3Like, out: THREE.Vector3): THREE.Vector3 => {
  v.toWorld(local, out);
  const floor = floorBelow(env, out.x, out.y + 1.2, out.z, 3, v.body);
  if (floor !== null) out.y = floor + SKIN;
  return out;
};

const hip = { x: 0, y: 0, z: 0 };
const seatFeet = (v: Vehicle, seat: number, out: THREE.Vector3): THREE.Vector3 => {
  const s = v.spec.seats[seat];
  hip.x = s.x; hip.y = s.y - SEAT_DROP; hip.z = s.z;
  return v.toWorld(hip, out);
};

const pickSeat = (env: Env, c: CharacterImpl, v: Vehicle, seat: number | undefined, steal: boolean): number => {
  const claimed = (i: number): boolean =>
    env.list.some((o) => o !== c && o.boarding?.v === v && o.boarding.seat === i && o.boarding.phase !== 'alight');
  const open = (i: number): boolean => !claimed(i) && (steal || !v.occupants[i]);
  const count = v.spec.seats.length;
  if (seat !== undefined) return seat >= 0 && seat < count && open(seat) ? seat : -1;
  if (count && open(0)) return 0;
  for (let i = 1; i < count; i++) if (!v.occupants[i] && !claimed(i)) return i;
  return -1;
};

/** The seat's own door, or the one across the car when something is in the way. */
const freeDoor = (env: Env, c: CharacterImpl, v: Vehicle, seat: number): THREE.Vector3 | null => {
  const d = v.spec.seats[seat].door;
  for (const x of [d.x, -d.x]) {
    const local = new THREE.Vector3(x, 0, d.z);
    if (fits(env, c, groundAt(env, v, local, tmp), c.appearance.height)) return local;
  }
  return null;
};

/** Does the segment pass through the box |x| < hw, |z| < hl? */
const crosses = (ax: number, az: number, bx: number, bz: number, hw: number, hl: number): boolean => {
  let t0 = 0, t1 = 1;
  for (const [a, d, h] of [[ax, bx - ax, hw], [az, bz - az, hl]]) {
    if (Math.abs(d) < 1e-6) {
      if (Math.abs(a) > h) return false;
      continue;
    }
    const u = (-h - a) / d, w = (h - a) / d;
    t0 = Math.max(t0, Math.min(u, w));
    t1 = Math.min(t1, Math.max(u, w));
    if (t0 > t1) return false;
  }
  return true;
};

/** Waypoints to the door that go round the bodywork instead of through it. */
const routeTo = (v: Vehicle, from: Vec3Like, door: THREE.Vector3): THREE.Vector3[] => {
  const at = v.toLocal(from, new THREE.Vector3());
  const hw = v.spec.size.width / 2 + 0.4, hl = v.spec.size.length / 2 + 0.4;
  if (!crosses(at.x, at.z, door.x, door.z, hw - 0.1, hl - 0.1)) return [door];
  const end = at.z + door.z >= 0 ? hl : -hl;
  const a = new THREE.Vector3(Math.sign(at.x || door.x) * hw, 0, end);
  const b = new THREE.Vector3(Math.sign(door.x) * hw, 0, end);
  return a.x === b.x ? [a, door] : [a, b, door];
};

export const enterVehicle = (env: Env, c: CharacterImpl, v: Vehicle, seat?: number, opts?: { instant?: boolean; steal?: boolean }): boolean => {
  if (!c.alive || c.vehicle || (c.state !== 'ground' && c.state !== 'air' && c.state !== 'swim')) return false;
  if (!v.alive || v.wrecked || v.locked) return false;
  const steal = opts?.steal ?? false;
  const s = pickSeat(env, c, v, seat, steal);
  const door = s < 0 ? null : freeDoor(env, c, v, s);
  if (!door) return false;
  const b: Boarding = {
    phase: 'walk', v, seat: s, steal, stolen: false, t: 0, door, path: [], next: 0, stalled: 0, from: new THREE.Vector3(), to: new THREE.Vector3(),
  };
  if (opts?.instant) {
    const holder = v.occupants[s] as CharacterImpl | null;
    if (holder) dragOut(env, holder, v);
    takeSeat(env, c, v, s, !!holder);
    return true;
  }
  v.toWorld(door, tmp);
  const far = Math.hypot(tmp.x - c.position.x, tmp.z - c.position.z);
  // Swimmers reach for a boat; on land people are willing to walk a few metres.
  if (far > (c.state === 'swim' ? 3.5 : 12)) return false;
  b.path = routeTo(v, c.position, door);
  c.boarding = b;
  c.gesture = null;
  const swimming = c.state === 'swim';
  c.state = 'entering';
  if (swimming) beginBoarding(env, c);
  return true;
};

const beginBoarding = (env: Env, c: CharacterImpl): void => {
  const b = c.boarding!;
  const holder = b.v.occupants[b.seat] as CharacterImpl | null;
  if (holder && holder !== c) {
    if (!b.steal) return cancelBoarding(c);
    dragOut(env, holder, b.v);
    b.stolen = true;
  }
  b.phase = 'board';
  b.t = 0;
  b.from.copy(c.position);
  c.collider.setEnabled(false);
  c.motion.vx = c.motion.vz = c.motion.vy = 0;
  c.motion.platform = null;
  playSound(env, 'char_door', c.position, 0.8);
};

export const stepBoarding = (env: Env, c: CharacterImpl, dt: number): void => {
  const b = c.boarding!, v = b.v, p = c.position;
  if (b.phase !== 'alight' && (!v.alive || v.wrecked)) return cancelBoarding(c);
  if (b.phase === 'walk') {
    b.t += dt;
    const changedMind = c.isPlayer && Math.hypot(c.intent.moveX, c.intent.moveZ) > 0.5;
    if (changedMind || v.locked || b.t > 8 || Math.hypot(v.velocity.x, v.velocity.z) > 2.5) return cancelBoarding(c);
    v.toWorld(b.path[b.next], tmp);
    const dx = tmp.x - p.x, dz = tmp.z - p.z, d = Math.hypot(dx, dz);
    const last = b.next === b.path.length - 1;
    b.stalled = c.speed < 0.3 ? b.stalled + dt : 0;
    if (d < (last ? 0.25 : 0.5) || (last && d < 0.7 && b.stalled > 0.35)) {
      if (last) beginBoarding(env, c);
      else b.next++;
      return;
    }
    if (b.stalled > 1.2) return cancelBoarding(c);
    const push = (last ? Math.min(1, 0.35 + d) : 1) / Math.max(d, 1e-4);
    steer.x = dx * push; steer.z = dz * push; steer.pace = d > 2.5 ? 2 : 1;
    locomote(env, c, steer, dt);
    if (c.state !== 'entering') c.boarding = null;
    return;
  }
  b.t = Math.min(1, b.t + dt / (b.phase === 'board' ? BOARD_SECONDS : ALIGHT_SECONDS));
  if (b.phase === 'board') {
    groundAt(env, v, b.door, b.from);
    seatFeet(v, b.seat, b.to);
    c.setHeading(turnTowards(c.heading, v.heading, 9 * dt));
  }
  tmp.copy(p);
  p.lerpVectors(b.from, b.to, smoothstep(0, 1, b.t));
  p.y += Math.sin(Math.PI * b.t) * 0.12;
  c.velocity.subVectors(p, tmp).divideScalar(dt);
  c.speed = 0;
  c.body.setNextKinematicTranslation(p);
  if (b.t < 1) return;
  if (b.phase === 'board') return takeSeat(env, c, v, b.seat, b.stolen);
  c.boarding = null;
  c.collider.setEnabled(true);
  c.state = 'ground';
  c.grounded = true;
  c.motion.peak = p.y;
};

/** Calls off getting in or out; someone half way in is left standing at the door. */
export const cancelBoarding = (c: CharacterImpl): void => {
  const b = c.boarding;
  if (!b) return;
  c.boarding = null;
  c.collider.setEnabled(true);
  if (c.state === 'entering') c.state = 'ground';
  if (b.phase === 'walk') return;
  groundAt(c.env, b.v, b.door, tmp);
  c.place(tmp.x, tmp.y, tmp.z);
};

const takeSeat = (env: Env, c: CharacterImpl, v: Vehicle, seat: number, stolen: boolean): void => {
  const m = c.motion;
  c.boarding = null;
  c.vehicle = v;
  c.seat = seat;
  v.occupants[seat] = c;
  c.state = 'vehicle';
  c.grounded = false;
  c.gesture = null;
  if (c.crouching) { c.crouching = false; c.resize(); }
  c.collider.setEnabled(false);
  m.vx = m.vz = m.vy = 0;
  m.push.set(0, 0);
  m.platform = null;
  followSeat(c);
  c.prevPosition.copy(c.position);
  c.prevQuaternion.copy(c.quaternion);
  env.ctx.events.emit('character:entered', { character: c, vehicle: v, seat, stolen });
};

export const followSeat = (c: CharacterImpl): void => {
  const v = c.vehicle!;
  seatFeet(v, c.seat, c.position);
  c.quaternion.copy(v.quaternion);
  c.heading = v.heading;
  c.velocity.copy(v.velocity);
  c.speed = Math.hypot(v.velocity.x, v.velocity.z);
  c.body.setTranslation(c.position, false);
};

export const leaveSeat = (env: Env, c: CharacterImpl): void => {
  const v = c.vehicle;
  if (!v) return;
  if (v.occupants[c.seat] === c) v.occupants[c.seat] = null;
  c.vehicle = null;
  c.seat = -1;
  c.collider.setEnabled(true);
  c.state = c.alive ? 'ground' : 'dead';
  c.grounded = true;
  c.face(v.heading);
  c.motion.spare = v;
  c.motion.spareUntil = env.ctx.clock.time + 1;
  env.ctx.events.emit('character:exited', { character: c, vehicle: v });
};

/** First clear place beside the car for someone getting out of `seat`; the roof if it is boxed in. */
const exitSpot = (env: Env, c: CharacterImpl, v: Vehicle, seat: number, out: THREE.Vector3): THREE.Vector3 => {
  const s = v.spec.seats[seat], d = s.door, { length, height } = v.spec.size;
  const spots = [
    [d.x, d.z], [-d.x, d.z], [d.x, d.z - length * 0.35], [-d.x, d.z - length * 0.35], [0, -length / 2 - 0.6], [0, length / 2 + 0.6],
  ];
  v.toWorld({ x: s.x, y: Math.max(s.y, 0.9), z: s.z }, chest);
  for (const [x, z] of spots) {
    groundAt(env, v, { x, y: 0, z }, out);
    if (!fits(env, c, out, c.appearance.height)) continue;
    const walls = { mask: Layer.TERRAIN | Layer.STATIC, excludeBody: v.body };
    if (!env.phys.blocked(chest, { x: out.x, y: out.y + 0.9, z: out.z }, walls)) return out;
  }
  return v.toWorld({ x: 0, y: height + 0.05, z: 0 }, out);
};

export const exitVehicle = (env: Env, c: CharacterImpl, opts?: { instant?: boolean; bail?: boolean }): void => {
  if (c.boarding) {
    if (c.boarding.phase !== 'alight') cancelBoarding(c);
    return;
  }
  const v = c.vehicle;
  if (!v) return;
  const seat = c.seat;
  const speed = Math.hypot(v.velocity.x, v.velocity.z);
  const to = exitSpot(env, c, v, seat, new THREE.Vector3());
  const from = c.position.clone();
  leaveSeat(env, c);
  if (!c.alive) {
    c.place(to.x, to.y, to.z);
    goLimp(env, c, 0);
  } else if (opts?.bail || speed > BAIL_SPEED) {
    // Jumping clear: most of the car's speed, plus a shove away from it.
    const away = tmp.subVectors(to, v.position).setY(0).normalize();
    const velocity = { x: v.velocity.x * 0.8 + away.x * 2.5, y: v.velocity.y + 1.8, z: v.velocity.z * 0.8 + away.z * 2.5 };
    c.place(to.x, to.y + 0.3, to.z);
    goLimp(env, c, 1.1, { velocity });
    if (speed > 10) c.applyDamage({ amount: (speed - 10) * 2, kind: 'fall' });
  } else if (opts?.instant) {
    c.place(to.x, to.y, to.z);
  } else {
    c.boarding = {
      phase: 'alight', v, seat, steal: false, stolen: false, t: 0, door: new THREE.Vector3(), path: [], next: 0, stalled: 0, from, to,
    };
    c.state = 'entering';
    c.collider.setEnabled(false);
    playSound(env, 'char_door', c.position, 0.8);
  }
};

/** A driver being pulled out of their seat. */
const dragOut = (env: Env, c: CharacterImpl, v: Vehicle): void => {
  const to = exitSpot(env, c, v, c.seat, new THREE.Vector3());
  leaveSeat(env, c);
  const away = tmp.subVectors(to, v.position).setY(0).normalize();
  const velocity = { x: away.x * 2, y: 1, z: away.z * 2 };
  c.place(to.x, to.y, to.z);
  goLimp(env, c, 0.8, { velocity });
};

/** Every step while seated: the seat can be taken away by others, or the vehicle can sink. */
export const stepSeated = (env: Env, c: CharacterImpl): void => {
  const v = c.vehicle!;
  if (v.occupants[c.seat] !== c) {
    const to = exitSpot(env, c, v, c.seat, new THREE.Vector3());
    leaveSeat(env, c);
    c.place(to.x, to.y, to.z);
  } else if (v.submerged && c.alive) exitVehicle(env, c, { instant: true });
};
