import * as THREE from 'three';
import type { DamageInfo, FxKind, FxService, Vec3Like } from '../../contracts';
import { clamp01 } from '../../core/math';
import { bodyShape } from './shape';
import type { VehicleEntity, VehicleHost } from './vehicle';

type Emitter = ReturnType<FxService['emitter']>;
export interface Emitters { smoke?: { kind: FxKind; fx: Emitter }; fire?: Emitter }

const BLAST_RADIUS = 7;
const BLAST_DAMAGE = 180;
const p = new THREE.Vector3();
const q = new THREE.Quaternion();

export const stopEmitters = (v: VehicleEntity): void => {
  v.emitters.smoke?.fx.stop();
  v.emitters.fire?.stop();
  v.emitters.smoke = v.emitters.fire = undefined;
};

const armour = (v: VehicleEntity): number => 1 - 0.15 * v.mods.armor;

const ignite = (v: VehicleEntity, host: VehicleHost, from: number, to: number): void => {
  const fuse = host.rng.range(from, to);
  v.fuse = v.onFire ? Math.min(v.fuse, fuse) : fuse;
  v.onFire = true;
};

const burstTyres = (v: VehicleEntity, point: Vec3Like, reach: number): void => {
  const local = v.toLocal(point, p);
  v.spec.wheels.forEach((w, i) => {
    if (Math.hypot(local.x - w.x, local.y - w.y, local.z - w.z) < reach) v.wheels[i].flat = true;
  });
};

const dent = (v: VehicleEntity, point: Vec3Like, dir: THREE.Vector3, depth: number): void => {
  if (!v.visual) return;
  const local = v.toLocal(point, new THREE.Vector3());
  v.visual.dent(local, dir.clone().applyQuaternion(q.copy(v.quaternion).invert()), depth);
};

const hurt = (v: VehicleEntity, amount: number, info: DamageInfo, host: VehicleHost): void => {
  if (v.wrecked || amount <= 0) return;
  v.health = Math.max(0, v.health - amount);
  v.lastAttacker = info.source ?? v.lastAttacker;
  host.ctx.events.emit('entity:damaged', { entity: v, info });
  if (v.health > v.maxHealth * 0.12) return;
  // A car finished off by a blast goes up almost at once, so explosions chain.
  if (v.health <= 0 && info.kind === 'explosion') ignite(v, host, 0.5, 1.2);
  else ignite(v, host, 6, 8);
};

export const applyDamage = (v: VehicleEntity, info: DamageInfo, host: VehicleHost): void => {
  if (info.impulse && info.dir) {
    const push = p.copy(info.dir).setLength(info.impulse);
    v.body.applyImpulseAtPoint(push, info.point ?? v.position, true);
  }
  if (info.point) {
    if (info.kind === 'bullet') burstTyres(v, info.point, 0.45);
    if (info.dir && info.kind !== 'fire') dent(v, info.point, info.dir, info.kind === 'bullet' ? 0.015 : 0.08);
  }
  hurt(v, info.amount * armour(v), info, host);
};

/** A crash reported by the physics: v.hit holds who, where and how many m/s were lost. */
export const takeImpact = (v: VehicleEntity, host: VehicleHost): void => {
  const { dv, other } = v.hit;
  const point = v.hit.point.clone(), normal = v.hit.normal.clone();
  const { ctx } = host;
  ctx.events.emit('vehicle:impact', { vehicle: v, other, dv, point, normal });
  const fx = ctx.tryGet('fx');
  if (fx && dv > 2.5) {
    fx.burst('sparks', point, { dir: normal, count: Math.min(30, Math.round(dv * 2)) });
    if (dv > 6) fx.burst('glass', point, { dir: normal });
  }
  if (dv > 2.5) dent(v, point, normal, Math.min(0.3, (dv - 2) * 0.018));
  if (dv > 8 && host.rng.chance(0.35)) burstTyres(v, point, 1.2);
  // Quadratic: a 50 km/h knock dents, 90 km/h into a wall takes half the car, motorway speed finishes it.
  const amount = Math.max(0, dv - 2.5) ** 2 * armour(v);
  hurt(v, amount, { amount, kind: 'vehicle', source: other, point, dir: normal }, host);
};

export const explode = (v: VehicleEntity, source: DamageInfo['source'], host: VehicleHost): void => {
  if (v.wrecked) return;
  const { ctx, rng } = host;
  const { mass, size } = v.spec;
  v.wrecked = true;
  v.health = 0;
  v.onFire = true;
  v.engineOn = false;
  v.siren = false;
  v.fuse = 0;
  v.burnLeft = 18;
  v.body.applyImpulse({ x: rng.range(-1, 1) * mass, y: mass * 5, z: rng.range(-1, 1) * mass }, true);
  v.body.applyTorqueImpulse({ x: rng.range(-1, 1) * mass * 1.5, y: rng.range(-1, 1) * mass, z: rng.range(-1, 1) * mass }, true);
  for (const w of v.wheels) w.flat = true;
  if (v.wheels.length) {
    const torn = rng.int(0, v.wheels.length - 1);
    v.wheels[torn].detached = true;
    v.throwWheel(torn);
  }
  v.visual?.char();

  const by = source ?? v;
  const centre = v.toWorld({ x: 0, y: size.height / 2, z: 0 }, new THREE.Vector3());
  for (const who of v.occupants) who?.applyDamage({ amount: 200, kind: 'explosion', source: by });
  const combat = ctx.tryGet('combat');
  if (combat) combat.explode(centre, { radius: BLAST_RADIUS, damage: BLAST_DAMAGE, source: by, fire: true });
  else {
    for (const { entity, falloff } of ctx.get('physics').pushSphere(centre, BLAST_RADIUS, 6000)) {
      if (entity !== v) entity.applyDamage({ amount: BLAST_DAMAGE * falloff, kind: 'explosion', source: by });
    }
    ctx.tryGet('fx')?.burst('explosion', centre, { scale: 1.6 });
    ctx.tryGet('fx')?.flash(centre, 0xffa040, 20, 0.4);
    ctx.tryGet('camera')?.shake(0.7, centre);
    ctx.events.emit('combat:explosion', { pos: centre, radius: BLAST_RADIUS, source: by });
  }
  ctx.events.emit('entity:died', { entity: v, info: { amount: BLAST_DAMAGE, kind: 'explosion', source: by } });
};

/** Smoke over the engine when badly hurt, flames when on fire. */
const effects = (v: VehicleEntity, host: VehicleHost): void => {
  const fx = host.ctx.tryGet('fx');
  if (!fx) return;
  const ratio = v.health / v.maxHealth;
  const smoke: FxKind | null = v.submerged || ratio >= 0.35 ? null : ratio < 0.2 ? 'blacksmoke' : 'smoke';
  const fire = v.onFire;
  if (!smoke && !fire && !v.emitters.smoke && !v.emitters.fire) return;
  const at = v.toWorld({ x: 0, y: bodyShape(v.spec).belt, z: v.spec.size.length * 0.34 }, p);
  if (v.emitters.smoke && v.emitters.smoke.kind !== smoke) { v.emitters.smoke.fx.stop(); v.emitters.smoke = undefined; }
  if (smoke) {
    v.emitters.smoke ??= { kind: smoke, fx: fx.emitter(smoke) };
    v.emitters.smoke.fx.rate = 0.4 + (1 - clamp01(ratio / 0.35));
    v.emitters.smoke.fx.move(at);
  }
  if (fire) (v.emitters.fire ??= fx.emitter('fire')).move(at);
  else if (v.emitters.fire) { v.emitters.fire.stop(); v.emitters.fire = undefined; }
};

/** Fuses, burn-out and the damage emitters; runs even while the body sleeps. */
export const updateCondition = (v: VehicleEntity, dt: number, host: VehicleHost): void => {
  if (v.onFire) {
    if (v.submerged) { v.onFire = false; v.fuse = v.burnLeft = 0; }
    else if (v.wrecked) { v.burnLeft -= dt; if (v.burnLeft <= 0) v.onFire = false; }
    else if ((v.fuse -= dt) <= 0) explode(v, v.lastAttacker, host);
  }
  effects(v, host);
};
