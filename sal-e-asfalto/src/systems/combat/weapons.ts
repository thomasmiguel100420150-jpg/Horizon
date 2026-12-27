/**
 * The arsenal. Nothing here draws blood: fists, a boat oar and guns loaded with rock salt, the way a salt port
 * would arm itself. Damage is in character hit points (100 = knocked out).
 */
import { weaponSpecs, type WeaponSpec } from '../../contracts';
import { heldModel } from './models';

const still = { hip: 0, aim: 0, perShot: 0, recover: 1 };
const noKick = { up: 0, side: 0 };
const gun = (id: string): (() => ReturnType<typeof heldModel>) => () => heldModel(id);

export const WEAPONS: readonly WeaponSpec[] = [
  {
    id: 'fists', name: { pt: 'Punhos', en: 'Fists' }, class: 'fists', damage: 14, rate: 2.8, auto: false, mag: 0, reserve: 0, reload: 0,
    range: 1.5, falloff: 1, pellets: 1, spread: still, recoil: noKick, impulse: 80, noise: 0, price: 0, ammoPrice: 0, model: gun('fists'),
  },
  {
    id: 'remo', name: { pt: 'Remo', en: 'Oar' }, class: 'melee', damage: 30, rate: 1.4, auto: false, mag: 0, reserve: 0, reload: 0,
    range: 2.1, falloff: 1, pellets: 1, spread: still, recoil: noKick, impulse: 220, noise: 0, price: 60, ammoPrice: 0, model: gun('remo'), muzzle: { x: 0, y: 0, z: 0.9 },
  },
  {
    id: 'pistol', name: { pt: 'Pistola de sal', en: 'Salt pistol' }, class: 'pistol', damage: 18, rate: 3, auto: false, mag: 8, reserve: 48, reload: 1.3,
    range: 45, falloff: 0.5, pellets: 1, spread: { hip: 3, aim: 0.9, perShot: 1.5, recover: 7 }, recoil: { up: 0.022, side: 0.008 }, impulse: 40,
    noise: 45, price: 350, ammoPrice: 40, model: gun('pistol'), muzzle: { x: 0, y: 0.045, z: 0.2 },
  },
  {
    id: 'smg', name: { pt: 'Chumbeira', en: 'Salt chopper' }, class: 'smg', damage: 9, rate: 9, auto: true, mag: 30, reserve: 150, reload: 1.8,
    range: 35, falloff: 0.4, pellets: 1, spread: { hip: 4.5, aim: 2.2, perShot: 0.6, recover: 8 }, recoil: { up: 0.01, side: 0.009 }, impulse: 20,
    noise: 55, price: 1400, ammoPrice: 90, model: gun('smg'), muzzle: { x: 0, y: 0.045, z: 0.34 },
  },
  {
    id: 'shotgun', name: { pt: 'Bacamarte', en: 'Salt blunderbuss' }, class: 'shotgun', damage: 8, rate: 1.1, auto: false, mag: 2, reserve: 20, reload: 1.8,
    range: 18, falloff: 0.3, pellets: 8, spread: { hip: 6, aim: 4.5, perShot: 2, recover: 6 }, recoil: { up: 0.06, side: 0.02 }, impulse: 90,
    noise: 70, price: 900, ammoPrice: 70, model: gun('shotgun'), muzzle: { x: 0, y: 0.05, z: 0.56 },
  },
];

weaponSpecs.add(...WEAPONS);

export const isGun = (w: WeaponSpec): boolean => w.class !== 'fists' && w.class !== 'melee' && w.class !== 'tool';
export const FISTS = WEAPONS[0];
