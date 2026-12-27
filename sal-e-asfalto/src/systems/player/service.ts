import * as THREE from 'three';
import type { Character, DistrictId, GameContext, InputContext, PlayerService, Poi, Vec3Like, Vehicle, WorldService } from '../../contracts';
import { rightOf } from '../../core/math';
import { board, bestVehicle, leave } from './boarding';
import { Buttons } from './buttons';
import { CAST } from './cast';
import { Controls } from './controls';
import { Downed } from './downed';
import { Partner } from './partner';

/** Contexts in which the input moves the player. 'menu', 'minigame' and 'none' belong to others. */
const OURS: InputContext[] = ['foot', 'vehicle', 'boat', 'heli'];
const SWITCH_WAIT = 0.9;
const tmp = new THREE.Vector3(), side = new THREE.Vector3();

export class PlayerRuntime implements PlayerService {
  lastVehicle: Vehicle | null = null;
  private crew: Character[] = [];
  private active = 0;
  private blocks = new Set<string>();
  private reading = false;
  private switchWait = 0;
  private district: DistrictId | null = null;
  private safe = new THREE.Vector3();
  private buttons: Buttons;
  private controls: Controls;
  private partner: Partner;
  private downed: Downed;
  private offs: Array<() => void>;

  constructor(private ctx: GameContext) {
    this.buttons = new Buttons(ctx);
    this.controls = new Controls(ctx, this.buttons);
    this.partner = new Partner(ctx);
    this.spawn();
    this.downed = new Downed(ctx, {
      character: () => this.character,
      block: (r) => this.block(r),
      unblock: (r) => this.unblock(r),
      respawn: (k) => this.respawn(k),
    });
    this.offs = [
      ctx.events.on('character:entered', ({ character, vehicle }) => { if (character === this.character) this.lastVehicle = vehicle; }),
      ctx.events.on('flow:changed', ({ to }) => {
        // Cutscenes and knock-outs take control at once; a pause keeps everything as it was.
        if (to === 'playing') this.buttons.rearm(); else if (to !== 'paused') this.letGo();
      }),
    ];
  }

  private spawn(): void {
    const world = this.ctx.tryGet('world'), characters = this.ctx.get('characters');
    const home = world?.tryPoi('casa_jo');
    const at = home?.pos ?? world?.randomRoadPose(this.ctx.rng.fork('player'))?.pos ?? new THREE.Vector3();
    const heading = home?.heading ?? 0;
    this.ctx.tryGet('city')?.ensure(at);
    CAST.forEach((who, i) => {
      const pos = rightOf(heading, side).multiplyScalar(-1.3 * i).add(at).clone();
      if (world) pos.y = world.surfaceHeight(pos.x, at.y + 1, pos.z);
      this.crew.push(characters.spawn({
        pos, heading, archetype: who.archetype, name: who.name, appearance: who.look, faction: 'player',
        isPlayer: true, persistent: true, tags: ['crew'],
      }));
    });
    this.safe.copy(this.character.position);
  }

  // ───── service
  get character(): Character { return this.crew[this.active]; }
  private get other(): Character { return this.crew[1 - this.active]; }
  get vehicle(): Vehicle | null { return this.character.vehicle; }
  get position(): THREE.Vector3 { return (this.character.vehicle ?? this.character).position; }
  get velocity(): THREE.Vector3 { return (this.character.vehicle ?? this.character).velocity; }
  get controllable(): boolean { return !this.blocks.size && this.ctx.flow.state === 'playing' && this.character.alive; }

  block(reason: string): void {
    this.blocks.add(reason);
    // At once, so that whatever the blocker writes afterwards stays.
    this.letGo();
  }
  unblock(reason: string): void { this.blocks.delete(reason); }

  teleport(pos: Vec3Like, heading?: number): void {
    this.ctx.tryGet('city')?.ensure(pos);
    const c = this.character, v = c.vehicle, to = this.inBounds(pos, new THREE.Vector3());
    if (v && v.driver === c) v.setPose(to, heading ?? v.heading);
    else {
      if (v || c.state === 'entering') c.exit({ instant: true });
      c.teleport(to, heading ?? c.heading);
    }
    const mate = this.other;
    if (!(v && mate.vehicle === v) && !mate.tags.has('solo')) this.partner.bring(to, heading ?? c.heading, mate);
    this.safe.copy(to);
    this.ctx.events.emit('player:teleported', { pos: to });
  }

  respawn(kind: 'hospital' | 'police'): void {
    const world = this.ctx.tryGet('world'), c = this.character;
    const spot = world && this.wakeUpPlace(world, kind);
    if (c.vehicle || c.state === 'entering') c.exit({ instant: true });
    if (!c.alive) c.revive(); else c.heal(c.maxHealth);
    if (!this.other.alive) this.other.revive();
    if (spot) this.teleport(spot.pos, spot.heading);
    this.ctx.events.emit('player:respawned', { kind });
    this.ctx.tryGet('camera')?.reset();
  }
  private wakeUpPlace(world: WorldService, kind: 'hospital' | 'police'): Poi | undefined {
    const here = this.position;
    const nearest = [...world.poisOf(kind)].sort((a, b) => a.pos.distanceToSquared(here) - b.pos.distanceToSquared(here))[0];
    return nearest ?? world.tryPoi(kind === 'hospital' ? 'hospital' : 'delegacia');
  }

  // ───── loop
  step(dt: number): void {
    this.downed.step(dt);
    this.syncContext();
    const reading = this.listens();
    if (reading !== this.reading) { if (reading) this.buttons.rearm(); else this.letGo(); }
    this.reading = reading;
    this.switchWait = Math.max(0, this.switchWait - dt);
    if (reading) { this.buttons.step(dt); this.act(dt); }
    if (this.controllable) this.partner.step(dt, this.character, this.other); else this.partner.hold(this.other);
    this.keepInWorld();
    if (this.ctx.clock.tick % 30 === 1) this.notice();
  }

  private syncContext(): void {
    const input = this.ctx.tryGet('input');
    if (!input || !OURS.includes(input.context)) return;
    const sim = this.vehicle?.spec.sim;
    input.context = !sim ? 'foot' : sim === 'boat' ? 'boat' : sim === 'heli' ? 'heli' : 'vehicle';
  }
  private listens(): boolean {
    const input = this.ctx.tryGet('input');
    return this.controllable && !!input && OURS.includes(input.context) && !this.ctx.tryGet('ui')?.menuOpen;
  }
  private letGo(): void {
    if (!this.reading) return;
    this.reading = false;
    this.controls.release(this.character);
  }

  private act(dt: number): void {
    if (this.buttons.pressed('special')) this.switchOver();
    const c = this.character;
    if (this.buttons.pressed('enter')) this.enterOrLeave(c);
    const v = c.vehicle;
    if (!v) this.controls.walk(c);
    else if (v.driver === c) this.controls.drive(v, dt);
  }

  private enterOrLeave(c: Character): void {
    if (c.vehicle || c.state === 'entering') { leave(c); return; }
    if (c.state !== 'ground' && c.state !== 'air' && c.state !== 'swim') return;
    const ahead = this.ctx.tryGet('camera')?.forward ?? tmp.set(Math.sin(c.heading), 0, Math.cos(c.heading));
    const found = bestVehicle(this.ctx, c, ahead);
    if (!found) return;
    if (found.vehicle.locked) { this.ctx.tryGet('ui')?.toast({ pt: 'Está trancado', en: 'It is locked' }, { seconds: 1.5 }); return; }
    if (!board(c, found.vehicle)) return;
    this.lastVehicle = found.vehicle;
    this.controls.boarding();
  }

  /** Hands the controls to the partner. Only between two people standing around on foot. */
  private switchOver(): void {
    const from = this.character, to = this.other;
    if (this.switchWait > 0) return;
    if (from.vehicle || to.vehicle) {
      this.ctx.tryGet('ui')?.toast({ pt: 'Só dá para trocar a pé', en: 'Switch on foot only' }, { seconds: 1.5 });
      return;
    }
    if (from.state !== 'ground' || to.state !== 'ground' || !to.alive) return;
    this.switchWait = SWITCH_WAIT;
    this.controls.release(from);
    this.active = 1 - this.active;
    this.partner.reset(from);
    this.buttons.rearm();
    if (to.name) this.ctx.tryGet('ui')?.toast(to.name, { seconds: 1.6 });
  }

  private inBounds(pos: Vec3Like, out: THREE.Vector3): THREE.Vector3 {
    const b = this.ctx.tryGet('world')?.layout.bounds;
    out.set(pos.x, pos.y, pos.z);
    if (b) out.set(THREE.MathUtils.clamp(pos.x, b.minX + 1, b.maxX - 1), pos.y, THREE.MathUtils.clamp(pos.z, b.minZ + 1, b.maxZ - 1));
    return out;
  }
  /** The map has edges, and a floor that must not be fallen through. */
  private keepInWorld(): void {
    const b = this.ctx.tryGet('world')?.layout.bounds, p = this.position;
    if (p.y < -30) { this.teleport(this.safe); return; }
    if (!b || (p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ)) return;
    const c = this.character, v = c.vehicle, to = this.inBounds(p, tmp);
    if (!v) { c.teleport(to, c.heading); return; }
    const speed = v.body.linvel();
    v.body.setLinvel({ x: to.x === p.x ? speed.x : 0, y: speed.y, z: to.z === p.z ? speed.z : 0 }, true);
    v.body.setTranslation({ x: to.x, y: v.body.translation().y, z: to.z }, true);
  }
  /** Twice a second: the district walked into, and the last dry, solid spot. */
  private notice(): void {
    const world = this.ctx.tryGet('world'), c = this.character, p = this.position;
    if (!world) return;
    const district = world.districtAt(p.x, p.z);
    if (district.id !== this.district) {
      this.district = district.id;
      this.ctx.events.emit('district:entered', { district });
    }
    if (!c.vehicle && c.state === 'ground' && !world.isWater(p.x, p.z)) this.safe.copy(p);
  }

  dispose(): void {
    this.offs.forEach((off) => off());
    this.downed.dispose();
  }
}
