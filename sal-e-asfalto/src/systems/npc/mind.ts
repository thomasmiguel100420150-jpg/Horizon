/** One character's brain: what it was told to do, what has interrupted that, and how each behaviour moves. */
import * as THREE from 'three';
import { Mask, archetypes, weaponSpecs, type Attitude, type BrainSpec, type Character, type Entity, type Faction, type GameContext, type Vec3Like } from '../../contracts';
import { headingOf } from '../../core/math';
import { Autopilot, driveEnv } from './drive/autopilot';
import { HURT, SCARED } from './barks';
import { Walker, halt, move, type WalkEnv, type WalkOptions } from './walk';

export interface MindEnv extends WalkEnv {
  ctx: GameContext;
  attitude(a: Faction, b: Faction): Attitude;
  setBrain(c: Character, b: BrainSpec): void;
  clearBrain(c: Character): void;
}

/** Factions that go towards trouble instead of away from it. */
const ARMED = new Set<Faction>(['police', 'crabs', 'firma']);
const eyeA = new THREE.Vector3(), eyeB = new THREE.Vector3();
const near: Entity[] = [];

const flat = (a: Vec3Like, b: Vec3Like): number => Math.hypot(a.x - b.x, a.z - b.z);
const whereIs = (x: Entity | Vec3Like): Vec3Like => ('position' in x ? x.position : x);

export class Mind {
  /** What interrupted the given behaviour, until when. */
  private interrupt: BrainSpec | null = null;
  private until = 0;
  private walker: Walker | null = null;
  pilot: Autopilot | null = null;
  private path: THREE.Vector3[] | null = null;
  private point = 0;
  private stuck = 0;
  private moving = false;
  private lost = 0;
  private readonly seen = new THREE.Vector3();
  private cooldown = 0;
  private patrolled = 0;
  private look = 0;
  private alarmAt = 0;
  private alarmNear = 1;
  private readonly alarmPos = new THREE.Vector3();
  private alarmBy: Entity | null = null;
  private dodgeUntil = 0;
  private dodgeX = 0;
  private dodgeZ = 0;
  private home: { x: number; z: number; radius: number } | undefined;
  /** Reused every time, so that walking allocates nothing. */
  private readonly walking: WalkOptions = { pace: 0, scale: 1 };
  private readonly stroll: number;
  /** Scheduling, kept by the service. */
  next = 0;
  last = 0;

  constructor(private readonly env: MindEnv, readonly c: Character, public base: BrainSpec) {
    this.stroll = env.rng.range(0.72, 1);
  }

  get active(): BrainSpec { return this.interrupt ?? this.base; }

  private get now(): number { return this.env.ctx.clock.time; }
  private get armed(): boolean { return ARMED.has(this.c.faction) || this.base.kind === 'guard' || this.base.kind === 'patrol'; }
  private get bravery(): number { return archetypes.tryGet(this.c.archetype)?.bravery ?? 0.25; }

  /** Puts the walker on a known stretch of path (used when spawning on it). */
  onLink(linkId: number, to: number): void {
    this.walker ??= new Walker(this.env);
    this.walker.follow(this.env.world.walk.links[linkId], to);
  }

  private override(spec: BrainSpec, seconds: number): void {
    this.interrupt = spec;
    this.until = this.now + seconds;
    this.reset();
  }

  private reset(): void {
    this.path = null;
    this.point = this.stuck = this.lost = 0;
    this.moving = false;
    const i = this.c.intent;
    i.aim = i.fire = false;
  }

  /** A behaviour that has run its course: back to what was asked, or to standing about. */
  private finish(then?: BrainSpec): void {
    if (this.interrupt) this.interrupt = null;
    else this.base = then ?? { kind: 'idle' };
    this.reset();
    halt(this.c);
  }

  end(): void {
    this.pilot?.release();
    this.pilot = null;
    this.reset();
    halt(this.c);
    if (this.base.kind === 'idle' && this.base.gesture) this.c.playGesture(null);
  }

  private bark(lines: ReadonlyArray<{ pt: string; en: string }>, chance: number): void {
    if (this.env.rng.chance(chance)) this.c.say(this.env.rng.pick(lines), 2.2);
  }

  // ───── what happens to them
  /** Something loud or frightening nearby; `closeness` 0 at the spot, 1 at the edge of hearing. */
  hear(pos: Vec3Like, closeness: number, source: Entity | null): void {
    const k = this.active.kind;
    if (k === 'drive' || k === 'follow' || k === 'attack') return;
    if (this.alarmAt && closeness >= this.alarmNear) return;
    this.alarmAt = this.now + this.env.rng.range(0.15, 0.55);
    this.alarmNear = closeness;
    this.alarmPos.set(pos.x, pos.y, pos.z);
    this.alarmBy = source;
  }

  private startle(): void {
    this.alarmAt = 0;
    const { c, env } = this, by = this.alarmBy;
    if (this.armed) {
      if (by?.kind === 'character' && env.attitude(c.faction, by.faction) === 'hostile') this.override({ kind: 'attack', target: by }, 20);
      else this.override({ kind: 'goto', target: this.alarmPos.clone(), pace: 1 }, 9);
      return;
    }
    if (this.interrupt?.kind === 'flee') { this.until = Math.max(this.until, this.now + 6); return; }
    if (this.alarmNear < 0.7 || this.bravery < 0.2) {
      this.override({ kind: 'flee', from: this.alarmPos.clone() }, env.rng.range(6, 13));
      c.playGesture(null);
      this.bark(SCARED, 0.3);
    } else {
      this.override({ kind: 'idle' }, env.rng.range(2, 4));
      c.face(headingOf(this.alarmPos.x - c.position.x, this.alarmPos.z - c.position.z));
      if (env.rng.chance(0.4)) c.playGesture('point', { seconds: 2 });
    }
  }

  /** Hit by someone or something. */
  hurt(source: Entity | null, byVehicle: boolean): void {
    const k = this.base.kind;
    if (k === 'drive' || !source) return;
    this.alarmAt = 0;
    const brave = this.bravery + this.env.rng.range(0, 0.3);
    if (!byVehicle && source.kind === 'character' && (this.armed || k === 'follow' || brave > 0.75)) this.override({ kind: 'attack', target: source }, 15);
    else if (!this.armed && k !== 'follow') this.override({ kind: 'flee', from: source.position.clone() }, this.env.rng.range(8, 16));
    this.bark(HURT, 0.7);
  }

  /** A horn or a shout: stop and look. */
  glance(pos: Vec3Like): void {
    if (this.interrupt || this.base.kind !== 'wander') return;
    this.override({ kind: 'idle' }, this.env.rng.range(0.8, 1.8));
    this.c.face(headingOf(pos.x - this.c.position.x, pos.z - this.c.position.z));
  }

  /** Get out of the way of something coming: sideways, fast. */
  dodge(x: number, z: number, seconds = 0.6): void {
    this.dodgeX = x;
    this.dodgeZ = z;
    this.dodgeUntil = this.now + seconds;
    this.next = 0;
  }

  // ───── doing
  update(dt: number): void {
    const { c } = this;
    if (!c.alive) return;
    const spec = this.active;
    if (c.vehicle) {
      if (spec.kind === 'drive') this.drive(spec, dt);
      else if (spec.kind === 'follow') this.accompany(spec, dt);
      return;
    }
    if (c.state !== 'ground' && c.state !== 'air' && c.state !== 'swim') return halt(c);
    if (this.alarmAt && this.now >= this.alarmAt) this.startle();
    if (this.interrupt && this.now >= this.until) this.finish();
    if (this.now < this.dodgeUntil) return move(c, this.dodgeX, this.dodgeZ, 2);
    this.act(this.active, dt);
  }

  private act(spec: BrainSpec, dt: number): void {
    const { c } = this;
    switch (spec.kind) {
      case 'idle':
        halt(c);
        if (spec.gesture && c.gesture !== spec.gesture && c.speed < 0.3) c.playGesture(spec.gesture);
        return;
      case 'wander': {
        this.walker ??= new Walker(this.env);
        const o = this.walking;
        o.pace = c.archetype === 'civ_jogger' ? 1 : 0;
        o.scale = this.stroll;
        o.away = undefined;
        o.home = spec.radius ? (this.home ??= { x: c.position.x, z: c.position.z, radius: spec.radius }) : undefined;
        this.walker.step(c, dt, o);
        return;
      }
      case 'flee': return this.flee(spec.from, dt);
      case 'goto':
        if (this.travel(spec.target, spec.pace ?? 1, dt)) {
          if (!this.interrupt && spec.then) this.env.setBrain(c, spec.then);
          else this.finish();
        }
        return;
      case 'follow': return this.accompany(spec, dt);
      case 'guard': return this.guard(spec, dt);
      case 'patrol': return this.patrol(spec, dt);
      case 'attack': return this.attack(spec.target, dt);
      case 'drive': return this.drive(spec, dt);
    }
  }

  /** Heads for a point, along the pavements when it is far. True on arrival. */
  private travel(target: Vec3Like, pace: 0 | 1 | 2, dt: number, within = 0.6): boolean {
    const { c } = this;
    if (flat(c.position, target) < within) {
      halt(c);
      this.path = null;
      return true;
    }
    if (!this.path || flat(this.path[this.path.length - 1], target) > 3) {
      this.path = this.plot(target);
      this.point = 0;
    }
    const last = this.point >= this.path.length - 1;
    const goal = last ? target : this.path[this.point];
    const dx = goal.x - c.position.x, dz = goal.z - c.position.z;
    if (!last && Math.hypot(dx, dz) < 1) {
      this.point++;
      return false;
    }
    move(c, dx, dz, last && Math.hypot(dx, dz) < 1.5 ? 0 : pace);
    this.stuck = c.speed < 0.25 ? this.stuck + dt : 0;
    if (this.stuck > 1) c.intent.jump = true;
    if (this.stuck > 2.5) {
      this.stuck = 0;
      if (last) this.path = null;
      else this.point++;
    }
    return false;
  }

  /** Waypoints to a place: straight there when near, else by the pavements without doubling back at either end. */
  private plot(target: Vec3Like): THREE.Vector3[] {
    const from = this.c.position;
    const path = (flat(from, target) > 25 && this.env.world.walk.route(from, target)) || [new THREE.Vector3(target.x, target.y, target.z)];
    const back = (a: Vec3Like, b: Vec3Like, c: Vec3Like): boolean => (b.x - a.x) * (c.x - b.x) + (b.z - a.z) * (c.z - b.z) < 0;
    while (path.length > 1 && back(from, path[0], path[1])) path.shift();
    while (path.length > 1 && back(path.length > 2 ? path[path.length - 3] : from, path[path.length - 2], path[path.length - 1])) path.splice(path.length - 2, 1);
    return path;
  }

  private flee(from: Entity | Vec3Like, dt: number): void {
    const { c, env } = this, threat = whereIs(from);
    const d = flat(c.position, threat);
    if (d > 70 && !this.interrupt) return this.finish();
    this.walker ??= new Walker(env);
    if (this.walker.attached || this.walker.attach(c)) {
      const o = this.walking;
      o.pace = d < 18 ? 2 : 1;
      o.scale = 1;
      o.away = threat;
      o.home = undefined;
      this.walker.step(c, dt, o);
    } else move(c, c.position.x - threat.x, c.position.z - threat.z, 2);
  }

  private accompany(spec: Extract<BrainSpec, { kind: 'follow' }>, dt: number): void {
    const { c } = this, { leader } = spec, keep = spec.distance ?? 2.5;
    const v = leader.vehicle;
    if (c.vehicle) {
      if (c.vehicle !== v && Math.abs(c.vehicle.speed) < 3) c.exit();
      return;
    }
    if (v) {
      const seat = v.freeSeat();
      if (seat > 0 && flat(c.position, v.position) < 7 && Math.abs(v.speed) < 2 && c.state === 'ground') c.enter(v, seat);
      else if (seat > 0) this.travel(v.position, 2, dt, 2);
      else halt(c);
      return;
    }
    const d = flat(c.position, leader.position);
    if (d > 70) {
      c.teleport({ x: leader.position.x - Math.sin(leader.heading) * keep, y: leader.position.y, z: leader.position.z - Math.cos(leader.heading) * keep });
      return;
    }
    this.moving = this.moving ? d > keep : d > keep + 1.2;
    if (spec.combat && this.watch(16, 360, dt)) return;
    if (!this.moving) return halt(c);
    this.travel(leader.position, d > 9 || leader.speed > 4.5 ? 2 : d > 4.5 || leader.speed > 2.2 ? 1 : 0, dt, keep);
  }

  private sees(target: Entity, range: number, fov: number): boolean {
    const { c } = this;
    const dx = target.position.x - c.position.x, dz = target.position.z - c.position.z, d = Math.hypot(dx, dz);
    if (d > range) return false;
    if (d > 2.5 && fov < 360 && (dx * Math.sin(c.heading) + dz * Math.cos(c.heading)) / d < Math.cos((fov * Math.PI) / 360)) return false;
    c.eye(eyeA);
    eyeB.copy(target.position).y += 1.3;
    return !this.env.ctx.get('physics').blocked(eyeA, eyeB, { mask: Mask.GROUND });
  }

  /** Looks for an enemy a few times a second and goes for the nearest one seen. */
  private watch(sight: number, fov: number, dt: number): boolean {
    if ((this.look -= dt) > 0) return false;
    this.look = 0.25;
    const { c, env } = this;
    near.length = 0;
    let found: Entity | null = null, best = Infinity;
    for (const e of env.ctx.entities.near(c.position, sight, 'character', near)) {
      if (e === c || !e.alive || env.attitude(c.faction, e.faction) !== 'hostile') continue;
      const d = flat(c.position, e.position);
      if (d < best && this.sees(e, sight, fov)) { best = d; found = e; }
    }
    if (!found) return false;
    this.override({ kind: 'attack', target: found }, 60);
    return true;
  }

  private guard(spec: Extract<BrainSpec, { kind: 'guard' }>, dt: number): void {
    if (this.watch(spec.sight ?? 18, spec.fovDeg ?? 120, dt)) return;
    if (this.travel(spec.pos, 0, dt, 0.8) && spec.heading !== undefined) this.c.face(spec.heading);
  }

  private patrol(spec: Extract<BrainSpec, { kind: 'patrol' }>, dt: number): void {
    if (!spec.points.length || this.watch(spec.sight ?? 18, spec.fovDeg ?? 120, dt)) return;
    const i = this.patrolled % spec.points.length;
    if (this.travel(spec.points[i], 0, dt, 1)) this.patrolled = i + 1;
  }

  private attack(target: Entity, dt: number): void {
    const { c } = this;
    if (!target.alive || !c.alive) return this.finish();
    const visible = this.sees(target, 60, 360);
    if (visible || this.lost === 0) this.seen.copy(target.position);
    this.lost = visible ? 0.001 : this.lost + dt;
    // Gives up on someone long out of sight, or too far from the post being guarded.
    const post = this.base.kind === 'guard' ? this.base : null;
    if (this.lost > 6 || (post?.radius && flat(c.position, post.pos) > post.radius)) return this.finish();
    const weapon = weaponSpecs.tryGet(c.weapon), gun = !!weapon && !['fists', 'melee', 'tool'].includes(weapon.class);
    const reach = gun ? Math.min(weapon.range * 0.6, 20) : 1.25;
    const d = flat(c.position, this.seen);
    const i = c.intent;
    i.aim = i.fire = false;
    if (d > reach || !visible) {
      this.travel(this.seen, d > 4 ? 2 : 1, dt, gun ? 2 : 0.9);
      return;
    }
    halt(c);
    const dx = target.position.x - c.position.x, dz = target.position.z - c.position.z;
    c.face(headingOf(dx, dz));
    this.cooldown -= dt;
    if (gun) {
      c.eye(eyeA);
      eyeB.copy(target.position).y += 1.2;
      eyeB.sub(eyeA).normalize();
      i.lookX = eyeB.x; i.lookY = eyeB.y; i.lookZ = eyeB.z;
      i.aim = true;
      if (this.cooldown <= 0) this.cooldown = this.env.rng.range(0.9, 1.8);
      // Short bursts with a breath between them.
      i.fire = this.cooldown > 0.6;
    } else if (this.cooldown <= 0) {
      i.melee = true;
      this.cooldown = this.env.rng.range(0.7, 1.3);
    }
  }

  private drive(spec: Extract<BrainSpec, { kind: 'drive' }>, dt: number): void {
    const { c, env } = this, v = spec.vehicle;
    if (!v.alive || v.wrecked) return env.clearBrain(c);
    if (c.vehicle !== v) {
      this.pilot?.release();
      this.pilot = null;
      if (c.vehicle) c.exit();
      else if (c.state === 'ground' && !(flat(c.position, v.position) < 9 && c.enter(v, 0))) this.travel(v.position, 1, dt, 2);
      return;
    }
    if (c.seat !== 0) return;
    if (!this.pilot) {
      this.pilot = new Autopilot(driveEnv(env.ctx), v, spec.plan);
      this.pilot.join();
    }
    this.pilot.drive(dt);
  }
}
