/** Explosions: damage and push with falloff, cover behind solid walls, then the noise and the light of it. */
import * as THREE from 'three';
import { Mask, type CombatService, type GameContext, type Vec3Like } from '../../contracts';

const up = new THREE.Vector3(0, 1, 0);

export const blast = (ctx: GameContext, pos: Vec3Like, opts: NonNullable<Parameters<CombatService['explode']>[1]> = {}): void => {
  const { radius = 6, damage = 100, source = null, fire = false } = opts;
  const phys = ctx.get('physics');
  const centre = new THREE.Vector3(pos.x, pos.y, pos.z);
  const from = centre.clone().setY(centre.y + 0.4);
  for (const { entity, falloff } of phys.pushSphere(centre, radius, damage * 30, 0.35)) {
    if (falloff <= 0 || !entity.alive) continue;
    const point = entity.position.clone().setY(entity.position.y + 0.9);
    const cover = phys.blocked(from, point, { mask: Mask.GROUND }) ? 0.2 : 1;
    const dir = point.clone().sub(centre).normalize();
    const info = { amount: damage * falloff * cover, kind: 'explosion' as const, source, dir, point, impulse: 150 + 500 * falloff * cover };
    entity.applyDamage(info);
    ctx.events.emit('combat:hit', { shooter: source, target: entity, info });
  }
  ctx.events.emit('combat:explosion', { pos: centre, radius, source });
  const fx = ctx.tryGet('fx');
  if (!fx) return;
  fx.burst('explosion', centre, { scale: radius / 6 });
  fx.burst('blacksmoke', centre, { scale: radius / 6 });
  if (fire) fx.burst('fire', centre, { scale: radius / 7 });
  fx.flash(from, 0xffb457, radius * 2.5, 0.25);
  fx.decal('scorch', centre, up, radius * 0.6);
};
