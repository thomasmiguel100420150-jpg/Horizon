/**
 * Who is sent after the player: patrol cars by level (fewer on a weak phone), roadblocks from level 4, the
 * arrest itself, and standing everyone down once the heat is gone.
 */
import * as THREE from 'three';
import { Mask, type Character, type Entity, type GameContext, type QualityTier, type Vec3Like } from '../../contracts';
import { clamp, headingOf } from '../../core/math';
import type { Rng } from '../../core/rng';
import { NAVY, OFFICER, PATROL_CAR } from './content';
import { catchable, dismount, driveUnit, footUnit, holdLine, type Beat } from './orders';
import { roadAhead } from './roadblock';
import type { Unit } from './unit';

const WANTED = [0, 1, 2, 2, 3, 4];
const CARS: Record<QualityTier, number> = { low: 2, medium: 3, high: 4, ultra: 4 };
/** Seconds an officer needs beside the player to make the arrest. */
const PATIENCE = [0, 1.4, 1.4, 1.2, 1, 1];
/** Seconds before the first car is sent. */
const REACTION = 3;
const THINK = 0.2;

const eyes = new THREE.Vector3(), chest = new THREE.Vector3();
const flat = (a: Vec3Like, b: Vec3Like): number => Math.hypot(a.x - b.x, a.z - b.z);
const anyUp = (u: Unit): boolean => u.officers.some((o) => o.c.alive);

export class Police {
  private readonly units: Unit[] = [];
  private readonly beat: Beat;
  private readonly rng: Rng;
  private readonly offs: (() => void)[];
  private nextId = 1;
  private wait = REACTION;
  private think = 0;
  private hold = 0;
  private quiet = 0;
  private nextBlock = 0;
  private hostile = false;

  constructor(private readonly ctx: GameContext) {
    this.rng = ctx.rng.fork('police');
    this.beat = {
      ctx, heat: ctx.get('heat'), player: ctx.get('player'), npcs: ctx.get('npcs'),
      shout: (c, line) => {
        if (ctx.clock.time < this.quiet) return;
        this.quiet = ctx.clock.time + 4;
        c.say(line, 2);
      },
    };
    this.offs = [ctx.events.on('entity:removed', ({ entity }) => this.lose(entity))];
  }

  step(dt: number): void {
    const { heat, player } = this.beat, level = heat.level;
    if (!player.character) return;
    this.temper(level);
    this.dispatch(level, dt);
    if ((this.think -= dt) <= 0) {
      this.think = THINK;
      for (let i = this.units.length - 1; i >= 0; i--) this.tend(this.units[i], level, THINK);
      if (level >= 4) this.barricade();
    }
    this.arrest(level, dt);
  }

  dispose(): void {
    for (const off of this.offs) off();
    while (this.units.length) this.remove(this.units[this.units.length - 1]);
    this.temper(0);
  }

  private temper(level: number): void {
    const hostile = level >= 3;
    if (hostile === this.hostile) return;
    this.hostile = hostile;
    this.beat.npcs.setAttitude('police', 'player', hostile ? 'hostile' : 'neutral');
  }

  // ───── who is sent
  private dispatch(level: number, dt: number): void {
    if (!level) {
      this.wait = REACTION;
      return;
    }
    if ((this.wait -= dt) > 0) return;
    let cars = 0;
    for (const u of this.units) if (u.leaving < 0 && !u.block) cars++;
    const wanted = Math.min(WANTED[level], CARS[this.ctx.tryGet('render')?.quality.tier ?? 'high']);
    this.wait = cars < wanted && !this.send() ? 1 : level >= 5 ? 2.5 : 4;
  }

  /** A car from out of sight, on a road near where the player was last known to be. */
  private send(): boolean {
    const { heat, player } = this.beat, world = this.ctx.tryGet('world');
    const around = heat.seen || !heat.lastKnown ? player.position : heat.lastKnown;
    for (let tries = 0; world && tries < 12; tries++) {
      const p = world.randomRoadPose(this.rng, around, 60, 130);
      if (!p || flat(p.pos, player.position) < 45 || !this.ctx.get('vehicles').clearAt(p.pos, 5)) continue;
      // The first tries insist on being unseen and on a lane that heads this way.
      const towards = Math.sin(p.heading) * (around.x - p.pos.x) + Math.cos(p.heading) * (around.z - p.pos.z) > 0;
      if (tries < 8 && (!towards || this.inView(p.pos))) continue;
      this.patrol(p.pos, p.heading, 2, null);
      return true;
    }
    return false;
  }

  private patrol(pos: Vec3Like, heading: number, crew: number, block: Unit['block']): void {
    const car = this.ctx.get('vehicles').spawn(PATROL_CAR, { pos, heading, paint: NAVY, role: 'police', persistent: true, engineOn: true, tags: ['police'] });
    car.siren = true;
    const u: Unit = {
      id: this.nextId++, car, officers: [], block, afoot: !!block, order: '', until: 0, aim: new THREE.Vector3(), waiting: 0, stuck: 0, leaving: -1,
    };
    for (let seat = 0; seat < crew; seat++) {
      // Behind the barrier, or beside the car until seated.
      const at = block ? car.position.clone().addScaledVector(block.along, 3.2) : car.toWorld({ x: seat ? -2 : 2, y: 0, z: 0 }, new THREE.Vector3());
      const facing = block ? headingOf(-block.along.x, -block.along.z) : heading;
      const c = this.ctx.get('characters').spawn({ pos: at, heading: facing, archetype: OFFICER, faction: 'police', persistent: true, tags: ['police'] });
      u.officers.push({ c, order: '', still: 0, goal: new THREE.Vector3() });
      if (block) {
        c.weapon = 'pistol';
        this.beat.npcs.setBrain(c, { kind: 'guard', pos: at, heading: facing, radius: 30, sight: 45, fovDeg: 220 });
      } else c.enter(car, seat, { instant: true });
    }
    if (block) car.controls.handbrake = 1;
    this.units.push(u);
    this.mark(u);
  }

  private mark(u: Unit): void {
    if (u.car) this.ctx.tryGet('map')?.set({ id: `cop-${u.id}`, at: u.car, icon: 'cop' });
  }

  /** Two cars across the road the player is about to drive down. */
  private barricade(): void {
    const v = this.beat.player.character.vehicle, now = this.ctx.clock.time;
    if (!v || Math.abs(v.speed) < 6 || now < this.nextBlock || this.units.some((u) => u.block && u.leaving < 0)) return;
    this.nextBlock = now + 4;
    const world = this.ctx.tryGet('world');
    const spot = world && roadAhead(world, v.position, v.velocity, 115);
    if (!spot || flat(spot.at, v.position) < 60 || !this.ctx.get('vehicles').clearAt(spot.at, 4)) return;
    this.nextBlock = now + 25;
    const across = new THREE.Vector3(-spot.along.z, 0, spot.along.x);
    // Wide avenues keep a gap in the middle for a steady hand.
    const offset = clamp(spot.half / 2, 2.3, 4.5);
    for (const side of [1, -1]) {
      const at = spot.at.clone().addScaledVector(across, side * offset);
      this.patrol(at, headingOf(-side * across.x, -side * across.z), 1, { at: spot.at, along: spot.along });
    }
  }

  private inView(at: Vec3Like): boolean {
    const camera = this.ctx.tryGet('camera');
    if (!camera) return false;
    chest.set(at.x, at.y + 1, at.z);
    const dx = at.x - camera.position.x, dz = at.z - camera.position.z, d = Math.hypot(dx, dz);
    return d < 200 && dx * camera.forward.x + dz * camera.forward.z > d * 0.5
      && !this.ctx.get('physics').blocked(camera.position, chest, { mask: Mask.GROUND });
  }

  // ───── each patrol
  private tend(u: Unit, level: number, dt: number): void {
    const { player } = this.beat, car = u.car;
    if (car && (!car.alive || car.driver?.isPlayer)) {
      // Taken: whoever is still inside gets out, and the car is no longer ours to remove.
      for (const o of u.officers) if (o.c.vehicle === car) o.c.exit();
      this.ctx.tryGet('map')?.remove(`cop-${u.id}`);
      u.car = null;
      u.afoot = true;
    }
    if (!level || !anyUp(u)) this.standDown(u);
    else if (u.leaving >= 0 && !u.block) this.recall(u);
    const at = u.car?.position ?? u.officers[0]?.c.position;
    if (!at) return this.remove(u);
    const d = flat(at, player.position);
    if (u.leaving >= 0) {
      u.leaving += dt;
      if (d > 90 || u.leaving > 45 || (d > 35 && !this.inView(at))) this.remove(u);
      return;
    }
    // Hopelessly far or stuck: this one is replaced by another. Cars searching where the player was lost stay.
    const { seen, lastKnown } = this.beat.heat;
    const strayed = d > 220 && (seen || !lastKnown || flat(at, lastKnown) > 150);
    if ((strayed || (d > 60 && (u.stuck > 8 || u.waiting > 8))) && !this.inView(at)) return this.remove(u);
    if (u.block) {
      const passed = (player.position.x - u.block.at.x) * u.block.along.x + (player.position.z - u.block.at.z) * u.block.along.z > 25;
      // Useless once driven past or left far behind.
      if (passed || level < 4 || flat(player.position, u.block.at) > 170) this.standDown(u);
      else holdLine(this.beat, u, dt);
    } else if (u.afoot) footUnit(this.beat, u, dt);
    else driveUnit(this.beat, u, dt);
  }

  private standDown(u: Unit): void {
    if (u.leaving >= 0) return;
    u.leaving = 0;
    const car = u.car;
    if (car) car.siren = false;
    for (const o of u.officers) {
      const c = o.c;
      o.order = '';
      if (!c.alive) continue;
      c.weapon = 'fists';
      if (!c.vehicle) this.beat.npcs.setBrain(c, { kind: 'wander', radius: 10 });
      else if (car && car.driver === c) this.beat.npcs.setBrain(c, { kind: 'drive', vehicle: car, plan: { kind: 'cruise' } });
    }
    this.ctx.tryGet('map')?.remove(`cop-${u.id}`);
  }

  private recall(u: Unit): void {
    u.leaving = -1;
    u.order = '';
    if (u.car) u.car.siren = true;
    this.mark(u);
    if (!u.car || u.officers.some((o) => o.c.alive && o.c.vehicle !== u.car)) dismount(this.beat, u);
    else u.afoot = false;
  }

  private remove(u: Unit): void {
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
    for (const o of u.officers) {
      this.beat.npcs.clearBrain(o.c);
      o.c.dispose();
    }
    if (u.car && !u.car.driver) u.car.dispose();
    this.ctx.tryGet('map')?.remove(`cop-${u.id}`);
  }

  /** Something of ours was removed by somebody else. */
  private lose(entity: Entity): void {
    for (const u of this.units) {
      if (u.car === entity) {
        u.car = null;
        u.afoot = true;
      }
      const i = u.officers.findIndex((o) => o.c === entity);
      if (i >= 0) u.officers.splice(i, 1);
    }
  }

  // ───── arrest
  private reaches(c: Character, p: Character): boolean {
    if (!c.alive || c.vehicle || c.state !== 'ground' || Math.abs(c.position.y - p.position.y) > 1.6) return false;
    const v = p.vehicle;
    if (v) {
      const at = v.toLocal(c.position, chest), { width, length } = v.spec.size;
      if (Math.hypot(Math.max(0, Math.abs(at.x) - width / 2), Math.max(0, Math.abs(at.z) - length / 2)) > 1.4) return false;
    } else if (flat(c.position, p.position) > 1.9) return false;
    chest.copy(p.position).y += 1;
    return !this.ctx.get('physics').blocked(c.eye(eyes), chest, { mask: Mask.GROUND });
  }

  private arrest(level: number, dt: number): void {
    const p = this.beat.player.character;
    if (!level || !p.alive || this.ctx.flow.state !== 'playing') {
      this.hold = 0;
      return;
    }
    let officer: Character | null = null;
    if (catchable(p)) {
      for (const u of this.units) {
        if (u.leaving >= 0) continue;
        for (const o of u.officers) if (!officer && this.reaches(o.c, p)) officer = o.c;
      }
    }
    const downed = p.state === 'ragdoll' || p.state === 'getup';
    this.hold = officer ? this.hold + dt * (downed ? 2 : 1) : Math.max(0, this.hold - dt * 2);
    if (!officer || this.hold < PATIENCE[level]) return;
    this.hold = 0;
    officer.say({ pt: 'Tá em cana!', en: "You're under arrest!" }, 2.5);
    p.playGesture('cuffed', { seconds: 4 });
    this.ctx.tryGet('progress')?.bump('busted');
    this.ctx.events.emit('player:busted', {});
  }
}
