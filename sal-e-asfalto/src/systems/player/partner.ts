import * as THREE from 'three';
import { Mask, type Character, type GameContext, type Vehicle } from '../../contracts';

/** Follow distances in metres: start walking, close enough to the place, give up and reappear close by. */
const START = 3.2, ARRIVED = 0.4, LOST = 34;
/** Takes the passenger seat when the other one drives off within this distance. */
const RIDE = 6;
/** A knocked-out partner gets up again after this long. */
const RECOVER = 8;

const spot = new THREE.Vector3(), eye = new THREE.Vector3();

/**
 * The protagonist not being played: keeps close on foot, rides along, and steps aside while someone else
 * (a mission, an AI brain) writes their intent. Tag them 'solo' to leave them where they are.
 */
export class Partner {
  private wrote = { x: 0, z: 0 };
  private yielded = 0;
  private stuck = 0;
  private moving = false;
  private down = 0;
  /** The car we boarded to ride along: only from that one do we get out on our own. */
  private ride: Vehicle | null = null;

  constructor(private ctx: GameContext) {}

  step(dt: number, leader: Character, self: Character): void {
    if (!self.alive) { this.recover(dt, leader, self); return; }
    this.down = 0;
    const v = leader.vehicle;
    if (self.vehicle) {
      if (!v && self.vehicle === this.ride) self.exit();
      this.hold(self);
      return;
    }
    if (self.state === 'entering') { this.hold(self); this.catchUp(leader, self); return; }
    this.ride = null;
    if (self.tags.has('solo') || this.driven(dt, self)) return;
    if (v) this.board(leader, self, v); else this.follow(dt, leader, self);
  }

  /** Stands still (once); scripts may take over. */
  hold(self: Character): void {
    const i = self.intent;
    if (i.moveX === this.wrote.x && i.moveZ === this.wrote.z) this.write(self, 0, 0, 1);
    this.moving = false;
    this.stuck = 0;
  }
  /** Someone else is writing the intent: leave it to them for a while. */
  private driven(dt: number, self: Character): boolean {
    const i = self.intent;
    if (i.moveX !== this.wrote.x || i.moveZ !== this.wrote.z) this.yielded = 1.5;
    this.wrote.x = i.moveX; this.wrote.z = i.moveZ;
    this.yielded = Math.max(0, this.yielded - dt);
    return this.yielded > 0;
  }
  private write(self: Character, x: number, z: number, pace: 0 | 1 | 2): void {
    const i = self.intent;
    i.moveX = this.wrote.x = x;
    i.moveZ = this.wrote.z = z;
    i.pace = pace;
    i.jump = i.fire = i.aim = i.melee = i.reload = false;
  }

  private board(leader: Character, self: Character, v: Vehicle): void {
    const dx = v.position.x - self.position.x, dz = v.position.z - self.position.z, away = Math.hypot(dx, dz);
    const distance = away - v.spec.size.width / 2;
    const seat = leader.seat === 0 ? v.freeSeat() : -1;
    this.write(self, 0, 0, 1);
    if (seat <= 0) return;
    if (Math.hypot(v.velocity.x, v.velocity.z) > 2) return this.catchUp(leader, self);
    if (distance <= RIDE + 3) { if (self.enter(v, seat)) this.ride = v; }
    // The car waits: jog over to it.
    else if (away < LOST) this.write(self, dx / away, dz / away, 2);
  }
  /** The car is leaving: whoever is close enough hops in. */
  private catchUp(leader: Character, self: Character): void {
    const v = leader.vehicle;
    if (!v || self.vehicle || Math.hypot(v.velocity.x, v.velocity.z) < 1.5) return;
    if (Math.hypot(self.position.x - v.position.x, self.position.z - v.position.z) - v.spec.size.width / 2 > RIDE) return;
    const seat = v.freeSeat();
    if (seat <= 0) return;
    if (self.state === 'entering') self.exit();
    if (self.enter(v, seat, { instant: true })) this.ride = v;
  }

  private follow(dt: number, leader: Character, self: Character): void {
    const dx = leader.position.x - self.position.x, dz = leader.position.z - self.position.z;
    const away = Math.hypot(dx, dz);
    if (away > LOST || Math.abs(leader.position.y - self.position.y) > 12) { this.reappear(leader, self); return; }
    // A place at the leader's left side: the camera looks over the right shoulder.
    const h = leader.heading;
    const tx = leader.position.x + Math.cos(h) * 1.2 - Math.sin(h) * 0.3 - self.position.x;
    const tz = leader.position.z - Math.sin(h) * 1.2 - Math.cos(h) * 0.3 - self.position.z;
    const len = Math.hypot(tx, tz) || 1;
    this.moving = this.moving ? len > ARRIVED : away > START;
    // The place may be taken (a wall): near enough will do.
    if (this.stuck > 0.8 && away < START) this.moving = false;
    if (!this.moving || self.state === 'ragdoll' || self.state === 'getup') { this.hold(self); self.intent.crouch = leader.crouching; return; }
    const pace = away > 9 || leader.speed > 5 ? 2 : away > 4.5 || leader.speed > 2.2 ? 1 : 0;
    this.write(self, tx / len, tz / len, pace);
    self.intent.crouch = leader.crouching;
    this.stuck = self.speed < 0.4 && self.state === 'ground' ? this.stuck + dt : 0;
    if (this.stuck > 0.5 && this.stuck - dt <= 0.5) self.intent.jump = true;
    if (this.stuck > 3 && away > 6) this.reappear(leader, self);
  }

  private recover(dt: number, leader: Character, self: Character): void {
    this.down += dt;
    if (this.down < RECOVER || leader.vehicle) return;
    this.down = 0;
    self.revive();
    this.reappear(leader, self);
  }

  /** Shows up just behind the camera, where nobody sees it happen. */
  private reappear(leader: Character, self: Character): void {
    const forward = this.ctx.tryGet('camera')?.forward;
    const yaw = forward ? Math.atan2(forward.x, forward.z) : leader.heading;
    this.place(leader.position, yaw, [[-4.5, 1.2], [-4.5, -1.2], [-2, 1.5], [-2, -1.5], [0, 1.2], [0, -1.2]], self);
  }
  /** Stays beside the leader across a teleport. */
  bring(to: THREE.Vector3, heading: number, self: Character): void {
    this.place(to, heading, [[-0.4, -1.3], [-0.4, 1.3], [-1.6, 0], [1.6, 0]], self);
    this.ride = null;
  }
  /** The first of the offsets (ahead, right) with a clear line from `origin`. */
  private place(origin: THREE.Vector3, yaw: number, offsets: ReadonlyArray<readonly [number, number]>, self: Character): void {
    const world = this.ctx.tryGet('world'), physics = this.ctx.tryGet('physics');
    eye.set(origin.x, origin.y + 1, origin.z);
    for (const [ahead, side] of offsets) {
      spot.set(origin.x + Math.sin(yaw) * ahead - Math.cos(yaw) * side, origin.y, origin.z + Math.cos(yaw) * ahead + Math.sin(yaw) * side);
      if (world) spot.y = world.surfaceHeight(spot.x, origin.y + 0.5, spot.z);
      if (Math.abs(spot.y - origin.y) < 2 && !physics?.blocked(eye, { x: spot.x, y: spot.y + 1, z: spot.z }, { mask: Mask.SOLID })) break;
      spot.copy(origin);
    }
    self.teleport(spot, yaw);
    this.write(self, 0, 0, 1);
    this.stuck = 0;
    this.moving = false;
  }

  /** The roles swapped: whoever becomes the partner starts from a standstill. */
  reset(self: Character): void {
    this.write(self, 0, 0, 1);
    self.intent.crouch = false;
    this.yielded = this.stuck = this.down = 0;
    this.moving = false;
    this.ride = null;
  }
}
