/**
 * Fighting for everyone with an `intent`: punch combos, the oar, salt guns with reload and spread, weapon
 * switching and the player's aim help. Damage goes through `applyDamage`, so knock-outs, reactions and
 * the law follow from the usual events.
 */
import * as THREE from 'three';
import {
  Mask, weaponSpecs, type Character, type CombatService, type DamageInfo, type Entity, type GameContext, type Vec3Like, type WeaponSpec,
} from '../../contracts';
import type { Collider } from '@dimforge/rapier3d-simd-compat';
import { tr } from '../../core/i18n';
import { TAU, angleDelta, clamp, clamp01, headingOf, lerp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { chestOf, isFriend, pickInCone, sameSide } from './aim';
import { blast } from './blast';
import { disposeHeldModels } from './models';
import { Tracers } from './tracers';
import { FISTS, WEAPONS, isGun } from './weapons';

/** Everyone who is not the player hits softer and shoots wider: a fight should be winnable. */
const NPC_DAMAGE = 0.55, NPC_SPREAD = 3.5;
/** Seconds between two knock-downs of the player: nobody is kept on the floor. */
const FLOOR_REST = 6;
/** Seconds someone who hurt the player stays a fair target for aim help. */
const GRUDGE = 12;
const COMBO = ['punch_l', 'punch_r', 'kick'];
const DEG = Math.PI / 180;

const eyes = new THREE.Vector3(), chest = new THREE.Vector3(), across = new THREE.Vector3(), over = new THREE.Vector3();
const near: Entity[] = [];

interface Arm {
  c: Character;
  cooldown: number;
  reload: number;
  reloading: string;
  /** Extra spread in degrees from shooting. */
  bloom: number;
  held: boolean;
  combo: number;
  comboUntil: number;
  /** A blow on its way: seconds to impact and what with. */
  hitIn: number;
  hit: WeaponSpec | null;
  lock: Character | null;
  shown: string;
  mesh: THREE.Object3D | null;
}

export class Combat implements CombatService {
  readonly weapons = weaponSpecs;
  aimTarget: Entity | null = null;
  bloom = 0;
  private readonly arms = new Map<number, Arm>();
  private readonly grudges = new Map<number, number>();
  private readonly rng: Rng;
  private readonly tracers: Tracers | null;
  private readonly offs: (() => void)[];
  private floored = -Infinity;
  /** What the last crosshair ray met. */
  private sighted: Entity | null = null;

  constructor(private readonly ctx: GameContext) {
    this.rng = ctx.rng.fork('combat');
    this.tracers = ctx.headless || ctx.tryGet('fx') ? null : new Tracers(ctx.scene);
    this.offs = [
      ctx.events.on('entity:removed', ({ entity }) => this.forget(entity.id)),
      ctx.events.on('entity:damaged', ({ entity, info }) => {
        if (info.source && entity.kind === 'character' && (entity as Character).isPlayer) this.grudges.set(info.source.id, ctx.clock.time + GRUDGE);
      }),
      ctx.events.on('entity:died', ({ entity, info }) => {
        if (entity.kind === 'character' && (info.source as Character | undefined)?.isPlayer) ctx.tryGet('progress')?.bump('knockouts');
      }),
    ];
  }

  explode(pos: Vec3Like, opts?: Parameters<CombatService['explode']>[1]): void { blast(this.ctx, pos, opts); }

  step(dt: number): void {
    const me = this.ctx.tryGet('player')?.character;
    if (me) this.switching(me);
    for (const c of this.ctx.entities.characters()) {
      let arm = this.arms.get(c.id);
      if (!arm) {
        const i = c.intent;
        if (!i.melee && !i.fire && !i.reload && c.weapon === 'fists') continue;
        this.arms.set(c.id, (arm = {
          c, cooldown: 0, reload: 0, reloading: '', bloom: 0, held: false, combo: 0, comboUntil: 0, hitIn: 0, hit: null, lock: null, shown: 'fists', mesh: null,
        }));
      }
      this.act(arm, dt);
    }
    this.sights(me, dt);
  }

  private act(arm: Arm, dt: number): void {
    const c = arm.c, i = c.intent, spec = weaponSpecs.tryGet(c.weapon) ?? FISTS;
    arm.cooldown -= dt;
    arm.bloom = Math.max(0, arm.bloom - spec.spread.recover * dt);
    const pressed = i.fire && !arm.held;
    arm.held = i.fire;
    if (!c.alive || (c.state !== 'ground' && c.state !== 'air')) {
      arm.hit = null;
      arm.reload = 0;
      return;
    }
    if (arm.hit) {
      if ((arm.hitIn -= dt) <= 0) this.land(arm);
      else if (arm.lock) this.turnTo(c, arm.lock);
    }
    if (isGun(spec)) this.gun(arm, spec, pressed, dt);
    if ((i.melee || (spec.class === 'melee' && i.fire)) && arm.cooldown <= 0) this.swing(arm, spec.class === 'melee' ? spec : FISTS);
  }

  private turnTo(c: Character, t: Entity): void {
    c.face(headingOf(t.position.x - c.position.x, t.position.z - c.position.z));
  }

  // ───── blows
  private swing(arm: Arm, spec: WeaponSpec): void {
    const c = arm.c, fists = spec === FISTS, now = this.ctx.clock.time;
    arm.combo = fists && now < arm.comboUntil ? (arm.combo + 1) % COMBO.length : 0;
    arm.cooldown = (1 / spec.rate) * (arm.combo === 2 ? 1.6 : 1);
    arm.comboUntil = now + arm.cooldown + 0.4;
    arm.hit = spec;
    arm.hitIn = fists ? 0.12 : 0.24;
    arm.reload = 0;
    // The player's blows find the nearest person ahead: thumbs are not precise.
    arm.lock = c.isPlayer ? this.meleeTarget(c, spec) : null;
    if (arm.lock) this.turnTo(c, arm.lock);
    c.visual?.pulse(fists ? COMBO[arm.combo] : 'throw');
    const from = c.eye(new THREE.Vector3());
    this.ctx.events.emit('combat:shot', { shooter: c, weapon: spec.id, from, to: from, noise: 0 });
  }

  private meleeTarget(c: Character, spec: WeaponSpec): Character | null {
    const range = spec.range + 0.8, eye = c.eye(eyes), any = (): boolean => true;
    const dir = across.set(Math.sin(c.heading), 0, Math.cos(c.heading));
    return pickInCone(this.ctx, { from: c.position, dir, angle: 1.3, range, flat: true }, eye, c, any)
      ?? pickInCone(this.ctx, { from: c.position, dir: this.ctx.tryGet('camera')?.forward ?? dir, angle: 1.1, range, flat: true }, eye, c, any);
  }

  private land(arm: Arm): void {
    const c = arm.c, spec = arm.hit!, finisher = spec === FISTS && arm.combo === 2;
    arm.hit = null;
    if (arm.lock?.alive) this.turnTo(c, arm.lock);
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading), reach = spec.range + 0.3;
    near.length = 0;
    this.ctx.entities.near(c.position, reach, 'character', near);
    const hits = (near as Character[]).filter((t) => {
      if (t === c || !t.alive || t.vehicle || (c.isPlayer ? isFriend(t) : sameSide(c, t))) return false;
      const dx = t.position.x - c.position.x, dz = t.position.z - c.position.z, d = Math.hypot(dx, dz);
      return Math.abs(t.position.y - c.position.y) < 1.4 && (d < 0.7 || (dx * fx + dz * fz) / d > 0.4)
        && !this.ctx.get('physics').blocked(c.eye(eyes), t.eye(chest), { mask: Mask.GROUND });
    });
    hits.sort((a, b) => a.position.distanceToSquared(c.position) - b.position.distanceToSquared(c.position));
    hits.length = Math.min(hits.length, spec === FISTS ? 1 : 2);
    for (const t of hits) this.strike(c, t, spec, finisher);
    if (!hits.length) this.bash(c, spec);
  }

  private strike(c: Character, t: Character, spec: WeaponSpec, finisher: boolean): void {
    const dir = new THREE.Vector3(t.position.x - c.position.x, 0, t.position.z - c.position.z).normalize();
    const point = t.position.clone().addScaledVector(dir, -0.25).setY(t.position.y + 1.3);
    const impulse = spec.impulse * (finisher ? 1.6 : 1);
    const info: DamageInfo = {
      amount: spec.damage * (finisher ? 1.7 : 1) * (c.isPlayer ? 1 : NPC_DAMAGE), kind: 'melee', source: c, weapon: spec.id, point, dir, impulse,
    };
    t.applyDamage(info);
    if ((finisher || spec !== FISTS) && t.alive) this.floor(t, finisher ? 1.3 : 1.7, dir, impulse);
    this.report(c, t, info);
    this.ctx.tryGet('fx')?.burst('hit', point, { dir });
    if (c.isPlayer || t.isPlayer) this.thump(finisher ? 0.25 : 0.12);
  }

  /** Nobody there: kick the car in front, if any. */
  private bash(c: Character, spec: WeaponSpec): void {
    for (const v of this.ctx.entities.vehicles()) {
      if (Math.abs(v.position.x - c.position.x) > 6 || Math.abs(v.position.z - c.position.z) > 6) continue;
      const at = v.toLocal(c.position, chest), { width, length } = v.spec.size;
      if (Math.hypot(Math.max(0, Math.abs(at.x) - width / 2), Math.max(0, Math.abs(at.z) - length / 2)) > spec.range * 0.6) continue;
      const dir = new THREE.Vector3(v.position.x - c.position.x, 0, v.position.z - c.position.z).normalize();
      const point = c.position.clone().addScaledVector(dir, 0.8).setY(c.position.y + 0.9);
      const info: DamageInfo = { amount: spec.damage * 0.5, kind: 'melee', source: c, weapon: spec.id, point, dir, impulse: spec.impulse };
      v.applyDamage(info);
      this.report(c, v, info);
      return;
    }
  }

  private floor(t: Character, seconds: number, dir: THREE.Vector3, impulse: number): void {
    if (t.isPlayer) {
      if (this.ctx.clock.time - this.floored < FLOOR_REST) return;
      this.floored = this.ctx.clock.time;
    }
    t.ragdoll(seconds, { x: dir.x * impulse, y: 80, z: dir.z * impulse });
  }

  private report(shooter: Character, target: Entity, info: DamageInfo): void {
    this.ctx.events.emit('combat:hit', { shooter, target, info });
    if (shooter.isPlayer) this.ctx.tryGet('progress')?.bump('hits');
  }

  private thump(strength: number): void {
    this.ctx.tryGet('camera')?.shake(strength);
    this.ctx.tryGet('input')?.rumble(strength + 0.2, strength, 60);
  }

  // ───── guns
  private gun(arm: Arm, spec: WeaponSpec, pressed: boolean, dt: number): void {
    const c = arm.c, i = c.intent;
    let ammo = c.ammo.get(spec.id);
    if (!ammo) c.ammo.set(spec.id, (ammo = { mag: c.isPlayer ? 0 : spec.mag, reserve: 0 }));
    // Only the player can run dry.
    if (!c.isPlayer && ammo.reserve < spec.mag) ammo.reserve = spec.mag * 3;
    if (arm.reload > 0 && arm.reloading === spec.id) {
      if ((arm.reload -= dt) > 0) return;
      const n = Math.min(spec.mag - ammo.mag, ammo.reserve);
      ammo.mag += n;
      ammo.reserve -= n;
    }
    arm.reload = 0;
    if ((i.reload || ammo.mag <= 0) && ammo.mag < spec.mag && ammo.reserve > 0) {
      arm.reload = spec.reload;
      arm.reloading = spec.id;
      c.visual?.pulse('reload');
      if (c.isPlayer) this.ctx.tryGet('ui')?.toast({ pt: 'Recarregando…', en: 'Reloading…' }, { seconds: spec.reload });
      return;
    }
    // Holding the button repeats for thumbs; a mouse or a trigger clicks once per shot unless the gun is automatic.
    const repeats = spec.auto || (c.isPlayer && this.ctx.tryGet('input')?.device === 'touch');
    if (!i.fire || (!pressed && !repeats) || arm.cooldown > 0) return;
    if (ammo.mag <= 0) {
      if (pressed && c.isPlayer) this.ctx.tryGet('ui')?.toast({ pt: 'Sem munição', en: 'Out of ammo' }, { seconds: 1.2 });
      return;
    }
    ammo.mag--;
    arm.cooldown = 1 / spec.rate;
    this.shoot(arm, spec);
  }

  private shoot(arm: Arm, spec: WeaponSpec): void {
    const c = arm.c, i = c.intent, phys = this.ctx.get('physics'), fx = this.ctx.tryGet('fx');
    const eye = c.eye(new THREE.Vector3());
    eye.y -= 0.12;
    const dir = c.isPlayer ? this.playerAim(c, spec, eye) : new THREE.Vector3(i.lookX, i.lookY, i.lookZ).normalize();
    // From the hip the arm comes up for the shot.
    if (!c.aiming) c.visual?.pulse('punch_r');
    c.visual?.pulse('recoil');
    const spread = ((c.aiming ? spec.spread.aim : spec.spread.hip) + arm.bloom + (c.isPlayer ? Math.min(3, c.speed * 0.5) : NPC_SPREAD)) * DEG;
    const muzzle = eye.clone().addScaledVector(dir, 0.7);
    muzzle.y -= 0.08;
    const tally = new Map<Entity, DamageInfo>();
    const filter = c.isPlayer ? this.notFriend : undefined;
    let end = muzzle;
    for (let p = 0; p < spec.pellets; p++) {
      const d = this.scatter(dir, spread, new THREE.Vector3());
      const hit = phys.raycast(eye, d, spec.range, { mask: Mask.BULLET, excludeBody: c.body, filter });
      const point = hit ? hit.point : eye.clone().addScaledVector(d, spec.range);
      if (p === 0) end = point;
      if (p < 4) { fx?.tracer(muzzle, point); this.tracers?.add(muzzle, point); }
      if (!hit) continue;
      const target = hit.entity;
      if (!target) {
        fx?.burst('puff', point, { dir: hit.normal, scale: 0.5 });
        fx?.decal('bullet', point, hit.normal, 0.1);
        continue;
      }
      if (!c.isPlayer && sameSide(c, target)) continue;
      const amount = spec.damage * lerp(1, spec.falloff, hit.distance / spec.range) * (c.isPlayer ? 1 : NPC_DAMAGE);
      const info = tally.get(target);
      if (info) info.amount += amount;
      else tally.set(target, { amount, kind: 'bullet', source: c, weapon: spec.id, point, dir: d, impulse: spec.impulse });
    }
    for (const [target, info] of tally) {
      target.applyDamage(info);
      // A face full of rock salt up close puts people on the floor.
      if (spec.pellets > 1 && info.amount > 30 && target.kind === 'character' && target.alive) this.floor(target as Character, 1.5, info.dir!, 160);
      this.report(c, target, info);
    }
    arm.bloom = Math.min(7, arm.bloom + spec.spread.perShot);
    this.ctx.events.emit('combat:shot', { shooter: c, weapon: spec.id, from: eye, to: end, noise: spec.noise });
    fx?.burst('muzzle', muzzle, { dir });
    fx?.flash(muzzle, 0xffd08a, 4, 0.06);
    if (!c.isPlayer) return;
    this.ctx.tryGet('camera')?.kick(spec.recoil.up, spec.recoil.side * this.rng.sign());
    this.thump(spec.pellets > 1 ? 0.25 : 0.08);
    this.ctx.tryGet('progress')?.bump('shots');
  }

  private readonly notFriend = (collider: Collider): boolean => {
    const e = this.ctx.get('physics').entityOf(collider);
    return !e || !isFriend(e);
  };

  private scatter(dir: THREE.Vector3, angle: number, out: THREE.Vector3): THREE.Vector3 {
    across.set(-dir.z, 0, dir.x);
    if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
    across.normalize();
    over.crossVectors(across, dir);
    const r = Math.tan(angle) * Math.sqrt(this.rng.next()), a = this.rng.next() * TAU;
    return out.copy(dir).addScaledVector(across, r * Math.cos(a)).addScaledVector(over, r * Math.sin(a)).normalize();
  }

  // ───── aiming
  /** 0 with a mouse; thumbs and sticks get the help the settings ask for. */
  private help(): number {
    const device = this.ctx.tryGet('input')?.device;
    const share = device === 'touch' ? 1 : device === 'gamepad' ? 0.7 : 0;
    return share * (this.ctx.tryGet('settings')?.data.aimAssist ?? 0.5);
  }

  /** Aim help only ever goes to people the player has a reason to shoot. */
  private readonly fairGame = (t: Character): boolean =>
    this.ctx.tryGet('npcs')?.attitude('player', t.faction) === 'hostile'
    || (t.faction === 'police' && (this.ctx.tryGet('heat')?.level ?? 0) > 0)
    || (this.grudges.get(t.id) ?? 0) > this.ctx.clock.time;

  private assisted(c: Character, spec: WeaponSpec, eye: THREE.Vector3): Character | null {
    const camera = this.ctx.tryGet('camera'), k = this.help();
    if (!camera || k <= 0) return null;
    const range = Math.min(spec.range, 45);
    return c.aiming
      ? pickInCone(this.ctx, { from: camera.position, dir: camera.aim, angle: 0.04 + 0.12 * k, range: range + 4 }, eye, c, this.fairGame)
      : pickInCone(this.ctx, { from: c.position, dir: camera.forward, angle: 0.2 + 0.8 * k, range, flat: true }, eye, c, this.fairGame);
  }

  /** The point under the crosshair, skipping whatever stands between the camera and the shooter. */
  private crosshair(c: Character, eye: THREE.Vector3, range: number): THREE.Vector3 {
    const camera = this.ctx.get('camera');
    const start = Math.max(0, across.subVectors(eye, camera.position).dot(camera.aim));
    const origin = camera.position.clone().addScaledVector(camera.aim, start);
    const hit = this.ctx.get('physics').raycast(origin, camera.aim, range, { mask: Mask.BULLET, excludeBody: c.body, filter: this.notFriend });
    this.sighted = hit?.entity ?? null;
    return hit ? hit.point : origin.addScaledVector(camera.aim, range);
  }

  private playerAim(c: Character, spec: WeaponSpec, eye: THREE.Vector3): THREE.Vector3 {
    const camera = this.ctx.tryGet('camera'), i = c.intent, out = new THREE.Vector3(i.lookX, i.lookY, i.lookZ);
    if (!camera) return out.normalize();
    const target = this.assisted(c, spec, eye);
    if (c.aiming) {
      const point = this.crosshair(c, eye, spec.range + 10);
      if (target) point.lerp(chestOf(target, chest), clamp01(this.help() * 1.7));
      return out.subVectors(point, eye).normalize();
    }
    if (target) {
      this.turnTo(c, target);
      return chestOf(target, out).sub(eye).normalize();
    }
    return out.set(camera.forward.x, clamp(camera.aim.y + 0.14, -0.1, 0.35), camera.forward.z).normalize();
  }

  /** Crosshair size, what is under it, and the gentle pull towards a target for thumbs and sticks. */
  private sights(c: Character | undefined, dt: number): void {
    this.aimTarget = null;
    this.bloom = 0;
    const spec = c && weaponSpecs.tryGet(c.weapon);
    if (!c || !spec || !isGun(spec) || !c.alive || c.vehicle) return;
    this.bloom = clamp01(((this.arms.get(c.id)?.bloom ?? 0) + Math.min(3, c.speed * 0.5)) / 7);
    const camera = this.ctx.tryGet('camera');
    if (!camera || (!c.aiming && !c.intent.fire)) return;
    const eye = c.eye(eyes), target = this.assisted(c, spec, eye);
    if (c.aiming) this.crosshair(c, eye, spec.range);
    this.aimTarget = target ?? (c.aiming ? this.sighted : null);
    const look = this.ctx.tryGet('input')?.look;
    // Never fights the thumb that is dragging the view.
    if (!target || (look && Math.abs(look.x) + Math.abs(look.y) > 0.004)) return;
    chestOf(target, chest).sub(camera.position);
    const rate = Math.min(1, dt * 5 * this.help());
    camera.yaw += angleDelta(camera.yaw, headingOf(chest.x, chest.z)) * rate;
    if (c.aiming) camera.pitch += (Math.atan2(chest.y, Math.hypot(chest.x, chest.z)) - camera.pitch) * rate;
  }

  private switching(c: Character): void {
    const input = this.ctx.tryGet('input'), player = this.ctx.tryGet('player');
    if (!input || !player?.controllable || input.context !== 'foot' || c.vehicle || this.ctx.tryGet('ui')?.menuOpen) return;
    const step = input.pressed('weapon_next') ? 1 : input.pressed('weapon_prev') ? -1 : 0;
    if (!step) return;
    const owned = ['fists', ...WEAPONS.map((w) => w.id).filter((id) => c.ammo.has(id))];
    for (const id of c.ammo.keys()) if (!owned.includes(id)) owned.push(id);
    if (owned.length < 2) return;
    c.weapon = owned[(Math.max(0, owned.indexOf(c.weapon)) + step + owned.length) % owned.length];
    const spec = weaponSpecs.tryGet(c.weapon), ammo = c.ammo.get(c.weapon);
    if (spec) this.ctx.tryGet('ui')?.toast(tr(spec.name) + (isGun(spec) && ammo ? ` · ${ammo.mag}/${ammo.reserve}` : ''), { seconds: 1.4 });
  }

  // ───── drawing
  frame(dt: number): void {
    for (const arm of this.arms.values()) {
      const c = arm.c;
      if (!c.visual) continue;
      if (arm.shown !== c.weapon) {
        arm.shown = c.weapon;
        arm.mesh?.removeFromParent();
        arm.mesh = null;
        const spec = weaponSpecs.tryGet(c.weapon);
        if (spec && spec !== FISTS) {
          arm.mesh = spec.model();
          // The hand bone hangs along the arm: point the muzzle down it (the oar a little forward).
          arm.mesh.rotation.x = spec.class === 'melee' ? 0.7 : Math.PI / 2;
          arm.mesh.position.y = -0.05;
          c.visual.bone('hand_r').add(arm.mesh);
        }
      }
      if (arm.mesh) arm.mesh.visible = c.alive && !c.vehicle && c.state !== 'swim' && c.state !== 'climb';
    }
    this.tracers?.frame(dt);
  }

  private forget(id: number): void {
    this.arms.get(id)?.mesh?.removeFromParent();
    this.arms.delete(id);
    this.grudges.delete(id);
  }

  dispose(): void {
    for (const off of this.offs) off();
    for (const id of [...this.arms.keys()]) this.forget(id);
    this.tracers?.dispose();
    disposeHeldModels();
  }
}
