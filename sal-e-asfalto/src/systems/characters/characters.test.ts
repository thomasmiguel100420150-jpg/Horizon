import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Groups, type Character, type CharacterState, type SpawnCharacterOptions, type Vehicle } from '../../contracts';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';
import { setRagdollDriver } from './ragdoll';

/** Open concrete far from the test city's streets; its sea starts at z = 400. */
const Z = -1000;
const EAST = Math.PI / 2;

let game: Game;
const boot = async (extra: string[] = []): Promise<void> => {
  game = await createTestGame({ only: ['characters', ...extra] });
  if (extra.includes('vehicles')) for (const v of [...game.get('vehicles').list()]) v.dispose();
};
afterEach(() => {
  expect(game.errors).toEqual([]);
  game.dispose();
});

const spawn = (x = 0, z = Z, opts: Partial<SpawnCharacterOptions> = {}): Character =>
  game.get('characters').spawn({ pos: { x, y: 0, z }, ...opts });
const go = (c: Character, x: number, z: number, pace: 0 | 1 | 2 = 1): void => {
  c.intent.moveX = x;
  c.intent.moveZ = z;
  c.intent.pace = pace;
};
/** Static box standing on y0, centred on (x, z). */
const block = (x: number, z: number, hx: number, height: number, hz: number, y0 = 0): void => {
  game.physics.addBox({ x, y: y0 + height / 2, z }, { x: hx, y: height / 2, z: hz });
};
/** Ramp rising toward +z from the ground at z0. */
const ramp = (x: number, z0: number, deg: number): void => {
  const a = THREE.MathUtils.degToRad(deg), hy = 0.1, hz = 3;
  const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -a);
  game.physics.addBox({ x, y: hz * Math.sin(a) - hy * Math.cos(a), z: z0 + hy * Math.sin(a) + hz * Math.cos(a) }, { x: 1, y: hy, z: hz }, rot);
};
/** Seconds until the condition holds, or Infinity. */
const until = (limit: number, done: () => boolean): number => {
  let time = Infinity;
  game.advance(limit, (t) => {
    if (!done()) return false;
    time = t;
    return true;
  });
  return time;
};
/** Highest the feet get during the next seconds. */
const peak = (c: Character, seconds: number): number => {
  let top = -Infinity;
  game.advance(seconds, () => { top = Math.max(top, c.position.y); });
  return top;
};
const car = (x: number, z: number, heading = 0, speed = 0): Vehicle =>
  game.get('vehicles').spawn('marreco', { pos: { x, y: 0, z }, heading, speed, role: 'mission' });

describe('on foot', () => {
  it('walks, jogs, sprints until winded, and crouches', async () => {
    await boot();
    const c = spawn();
    for (const [pace, speed] of [[0, 1.5], [1, 3.6], [2, 6.4]] as const) {
      go(c, 0, 1, pace);
      game.advance(2);
      expect(c.speed).toBeCloseTo(speed, 1);
    }
    expect(until(15, () => c.stamina === 0)).toBeLessThan(12);
    game.advance(1);
    expect(c.speed).toBeCloseTo(3.6, 1);
    c.intent.crouch = true;
    game.advance(1.5);
    expect(c.crouching).toBe(true);
    expect(c.speed).toBeCloseTo(1.5, 1);
  });

  it('swings round before picking up speed', async () => {
    await boot();
    const c = spawn();
    go(c, 0, 1);
    game.advance(1.5);
    go(c, 0, -1);
    game.advance(0.15);
    expect(c.velocity.z).toBeGreaterThan(-2);
    game.advance(1);
    expect(c.velocity.z).toBeCloseTo(-3.6, 1);
  });

  it('jumps about 1.1 m, forgives a late press and remembers an early one', async () => {
    await boot();
    const c = spawn();
    game.advance(0.3);
    c.intent.jump = true;
    const top = peak(c, 1.2);
    expect(top).toBeGreaterThan(1);
    expect(top).toBeLessThan(1.2);
    expect(c.state).toBe('ground');

    c.intent.jump = true;
    game.advance(0.2);
    until(2, () => c.velocity.y < 0 && c.position.y < 0.3);
    c.intent.jump = true;
    game.advance(0.25);
    expect(peak(c, 0.5)).toBeGreaterThan(0.8);

    block(0, Z + 20, 2, 1, 2);
    c.teleport({ x: 0, y: 1, z: Z + 20 }, 0);
    go(c, 0, 1, 0);
    until(4, () => !c.grounded);
    game.advance(0.05);
    c.intent.jump = true;
    expect(peak(c, 0.6)).toBeGreaterThan(1.5);
  });

  it('steps up 0.35 m but not 0.5, and climbs a 46° ramp but not a 55° one', async () => {
    await boot();
    block(0, Z + 3, 1, 0.35, 1);
    block(5, Z + 3, 1, 0.5, 1);
    block(10, Z + 5, 1, 0.33, 2);
    ramp(15, Z + 1, 46);
    ramp(20, Z + 1, 55);
    const low = spawn(0), high = spawn(5), jog = spawn(10), gentle = spawn(15), steep = spawn(20);
    for (const c of [low, high, gentle, steep]) go(c, 0, 1, 0);
    go(jog, 0, 1, 1);
    game.advance(1.2);
    expect(jog.position.y).toBeCloseTo(0.33, 1);
    game.advance(0.8);
    expect(low.position.y).toBeCloseTo(0.35, 1);
    expect(high.position.y).toBeLessThan(0.1);
    expect(high.position.z).toBeLessThan(Z + 2);
    game.advance(1);
    expect(gentle.position.y).toBeGreaterThan(1.5);
    expect(steep.position.y).toBeLessThan(0.5);
  });

  it('stays down under a low beam', async () => {
    await boot();
    block(0, Z + 3, 1, 0.3, 1, 1.3);
    const c = spawn();
    c.intent.crouch = true;
    go(c, 0, 1, 0);
    game.advance(2);
    expect(c.position.z).toBeGreaterThan(Z + 2.3);
    c.intent.crouch = false;
    go(c, 0, 0);
    game.advance(0.5);
    expect(c.crouching).toBe(true);
    go(c, 0, 1, 0);
    game.advance(2.5);
    expect(c.crouching).toBe(false);
  });

  it('vaults a low wall, climbs a ledge, and leaves alone what is too high or has no room', async () => {
    await boot();
    block(0, Z + 3, 2, 1, 0.15);
    block(8, Z + 4, 2, 2.2, 1.5);
    block(16, Z + 4, 2, 2.9, 1.5);
    block(24, Z + 4, 2, 1.8, 1.5);
    block(24, Z + 4, 2, 0.3, 1.5, 2.4);
    const tries = [spawn(0), spawn(8), spawn(16), spawn(24)];
    const states = tries.map(() => new Set<CharacterState>());
    const faces = [2.85, 2.5, 2.5, 2.5];
    const jumped = tries.map(() => false);
    for (const c of tries) go(c, 0, 1);
    game.advance(2.5, () => tries.forEach((c, i) => {
      states[i].add(c.state);
      if (!jumped[i] && c.position.z > Z + faces[i] - 0.8) jumped[i] = c.intent.jump = true;
      // Stop once over, so nobody walks off the far side.
      if (c.position.z > Z + faces[i] + 0.8) go(c, 0, 0);
    }));
    const [vault, ledge, tall, boxed] = tries;
    expect(states[0]).toContain('climb');
    expect(vault.position.z).toBeGreaterThan(Z + 3.15);
    expect(vault.position.y).toBeLessThan(0.1);
    expect(states[1]).toContain('climb');
    expect(ledge.position.y).toBeCloseTo(2.2, 1);
    expect(states[2]).not.toContain('climb');
    expect(tall.position.y).toBeLessThan(0.1);
    expect(states[3]).not.toContain('climb');
    expect(boxed.position.y).toBeLessThan(0.1);
  });

  it('never gets through a thin wall, running or thrown', async () => {
    await boot();
    block(0, Z + 5, 3, 3, 0.05);
    const runner = spawn(0), thrown = spawn(1.5);
    go(runner, 0, 1, 2);
    thrown.ragdoll(1, { x: 0, y: 150, z: 2000 });
    game.advance(3);
    expect(runner.position.z).toBeLessThan(Z + 4.7);
    expect(thrown.position.z).toBeLessThan(Z + 5);
  });

  it('shoves loose props and rides a moving floor', async () => {
    await boot();
    const { R, world } = game.physics;
    const crate = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0, 0.25, Z + 2));
    world.createCollider(R.ColliderDesc.cuboid(0.25, 0.25, 0.25).setMass(10).setCollisionGroups(Groups.PROP), crate);
    const cart = world.createRigidBody(R.RigidBodyDesc.kinematicVelocityBased().setTranslation(10, 0.5, Z).setLinvel(2, 0, 0));
    world.createCollider(R.ColliderDesc.cuboid(2, 0.5, 2).setCollisionGroups(Groups.STATIC), cart);
    const pusher = spawn(), rider = game.get('characters').spawn({ pos: { x: 10, y: 1, z: Z } });
    go(pusher, 0, 1);
    game.advance(1.5);
    expect(crate.translation().z).toBeGreaterThan(Z + 2.8);
    game.advance(1.5);
    expect(rider.position.x).toBeCloseTo(cart.translation().x, 0);
    expect(rider.position.y).toBeCloseTo(1, 1);
    expect(rider.grounded).toBe(true);
  });

  it('swims where it is deep and walks out again', async () => {
    await boot();
    const c = spawn(0, 402);
    go(c, 0, 1);
    game.advance(7);
    expect(c.state).toBe('swim');
    expect(c.position.y).toBeCloseTo(-1.3, 0);
    expect(c.speed).toBeCloseTo(1.3, 1);
    go(c, 0, -1);
    game.advance(9);
    expect(c.state).toBe('ground');
    expect(c.position.z).toBeLessThan(408);
  });

  it('follows the ground cheaply far from the player', async () => {
    await boot();
    spawn(0, Z, { isPlayer: true });
    const far = spawn(0, Z + 200);
    go(far, 1, 0);
    game.advance(3);
    expect(far.position.x).toBeGreaterThan(8);
    expect(far.position.y).toBeCloseTo(0, 1);
    expect(far.state).toBe('ground');
  });
});

describe('harm', () => {
  it('soaks with armour, knocks out, revives and lets the player recover to 50', async () => {
    await boot();
    const c = spawn(0, Z, { isPlayer: true, armor: 50 });
    const died: unknown[] = [];
    game.events.on('entity:died', (e) => died.push(e.entity));
    c.applyDamage({ amount: 40, kind: 'bullet' });
    expect(c.armor).toBeCloseTo(20);
    expect(c.health).toBeCloseTo(90);
    c.applyDamage({ amount: 80, kind: 'vehicle' });
    expect(c.health).toBeCloseTo(10);
    game.advance(25);
    expect(c.health).toBeCloseTo(50, 0);
    c.applyDamage({ amount: 200, kind: 'fire' });
    expect(c.alive).toBe(false);
    expect(died).toEqual([c]);
    game.advance(6);
    expect(c.state).toBe('dead');
    c.revive();
    until(8, () => c.state === 'ground');
    expect(c.state).toBe('ground');
    expect(c.health).toBe(100);
  });

  it('takes fall damage from about five metres, not from three, and goes down after a long drop', async () => {
    await boot();
    const small = spawn(0), big = spawn(4), huge = spawn(8);
    small.teleport({ x: 0, y: 3, z: Z });
    big.teleport({ x: 4, y: 6, z: Z });
    huge.teleport({ x: 8, y: 9, z: Z });
    const states = new Set<CharacterState>();
    game.advance(2, () => { states.add(huge.state); });
    expect(small.health).toBe(100);
    expect(big.health).toBeLessThan(90);
    expect(big.health).toBeGreaterThan(70);
    expect(states).toContain('ragdoll');
    expect(huge.health).toBeLessThan(60);
    until(10, () => huge.state === 'ground');
    expect(huge.state).toBe('ground');
    expect(huge.position.y).toBeLessThan(0.1);
  });

  it('hands the body to a plugged-in ragdoll driver', async () => {
    await boot();
    let disposed = false;
    setRagdollDriver((_ctx, _who, start) => ({
      step() {},
      readPose(center, rotation, velocity) { center.copy(start.center); rotation.copy(start.rotation); velocity.set(0, 0, 0); },
      impulse() {},
      setVelocity() {},
      dispose() { disposed = true; },
    }));
    const c = spawn();
    c.ragdoll(0.5);
    setRagdollDriver(null);
    until(4, () => c.state === 'ground');
    expect(disposed).toBe(true);
    expect(c.state).toBe('ground');
  });
});

describe('with vehicles', () => {
  it('walks to the door, gets in, rides, gets out and can jump out at speed', async () => {
    await boot(['vehicles']);
    const v = car(0, Z);
    game.advance(0.5);
    const c = spawn(-4, Z - 3);
    const log: string[] = [];
    game.events.on('character:entered', (e) => log.push(`in ${e.stolen}`));
    game.events.on('character:exited', () => log.push('out'));
    expect(c.enter(v)).toBe(true);
    expect(c.state).toBe('entering');
    expect(until(8, () => c.state === 'vehicle')).toBeLessThan(8);
    expect(v.occupants[0]).toBe(c);
    v.controls.throttle = 1;
    game.advance(3);
    expect(v.speed).toBeGreaterThan(6);
    const hip = v.toWorld(v.spec.seats[0], new THREE.Vector3());
    expect(c.position.distanceTo(hip)).toBeCloseTo(0.5, 1);

    v.controls.throttle = 0;
    v.controls.brake = 1;
    until(6, () => Math.abs(v.speed) < 0.3);
    v.controls.brake = 0;
    v.controls.handbrake = 1;
    c.exit();
    until(2, () => c.state === 'ground');
    expect(c.vehicle).toBeNull();
    expect(v.occupants[0]).toBeNull();
    expect(Math.abs(v.toLocal(c.position, new THREE.Vector3()).x)).toBeGreaterThan(v.spec.size.width / 2 + 0.2);
    expect(log).toEqual(['in false', 'out']);

    expect(c.enter(v, 0, { instant: true })).toBe(true);
    v.body.setLinvel({ x: 0, y: 0, z: 14 }, true);
    game.advance(0.1);
    c.exit();
    expect(c.state).toBe('ragdoll');
    expect(c.health).toBeLessThan(100);
    until(12, () => c.state === 'ground');
    expect(c.state).toBe('ground');
  });

  it('steals a car by pulling its driver out, and survives the car vanishing', async () => {
    await boot(['vehicles']);
    const v = car(0, Z);
    game.advance(0.5);
    const owner = spawn(5, Z), thief = spawn(3.5, Z);
    owner.enter(v, 0, { instant: true });
    const stolen: boolean[] = [];
    game.events.on('character:entered', (e) => stolen.push(e.stolen));
    expect(thief.enter(v)).toBe(true);
    expect(thief.seat).toBe(-1);
    thief.exit();
    expect(thief.enter(v, undefined, { steal: true })).toBe(true);
    until(8, () => thief.state === 'vehicle');
    expect(v.occupants[0]).toBe(thief);
    expect(owner.vehicle).toBeNull();
    expect(stolen.at(-1)).toBe(true);
    v.dispose();
    expect(thief.vehicle).toBeNull();
    expect(thief.state).toBe('ground');
  });

  it('stays on the roof of a car that drives off', async () => {
    await boot(['vehicles']);
    const v = car(0, Z);
    game.advance(0.5);
    const rider = game.get('characters').spawn({ pos: { x: 0, y: v.spec.size.height + 0.05, z: Z - 0.3 } });
    game.advance(0.5);
    expect(rider.position.y).toBeGreaterThan(1.2);
    for (let i = 0; i < 90; i++) {
      v.body.setLinvel({ x: 0, y: v.body.linvel().y, z: 4 }, true);
      game.fixedStep();
    }
    expect(v.position.z).toBeGreaterThan(Z + 4);
    expect(v.toLocal(rider.position, new THREE.Vector3()).z).toBeCloseTo(-0.3, 0);
    expect(rider.position.y).toBeGreaterThan(1.2);
    expect(rider.health).toBe(100);
  });

  it('is floored by a fast car and gets up; a slow one only shoves', async () => {
    await boot(['vehicles']);
    const hit = spawn(0, Z), nudged = spawn(0, Z + 20);
    car(-12, Z, EAST, 12);
    car(-3, Z + 20, EAST, 2.5);
    const states = new Set<CharacterState>();
    until(3, () => hit.state === 'ragdoll');
    expect(hit.state).toBe('ragdoll');
    expect(hit.alive).toBe(true);
    expect(hit.health).toBeLessThan(70);
    game.advance(1.5, () => { states.add(nudged.state); });
    expect([...states]).toEqual(['ground']);
    expect(nudged.health).toBe(100);
    expect(nudged.position.x).toBeGreaterThan(0.2);
    until(12, () => hit.state === 'ground');
    expect(hit.state).toBe('ground');
  });
});

describe('cost', () => {
  it('steps fifty people in under 3 ms', async () => {
    await boot();
    spawn(0, Z, { isPlayer: true });
    block(0, Z + 12, 30, 2, 0.5);
    const crowd = Array.from({ length: 50 }, (_, i) => spawn((i % 10) * 1.6 - 8, Z + 1.6 * (1 + Math.floor(i / 10))));
    const steer = (turn: number): void => crowd.forEach((c, i) => go(c, Math.sin(i * 1.7 + turn), Math.cos(i * 1.7 + turn), i % 4 === 0 ? 1 : 0));
    steer(0);
    game.advance(1);
    let ms = 0;
    const steps = 360;
    for (let i = 0; i < steps; i++) {
      if (i % 90 === 0) steer(i / 90);
      const t = performance.now();
      game.fixedStep();
      ms += performance.now() - t;
    }
    console.log(`51 people, all near: ${(ms / steps).toFixed(2)} ms per step`);
    expect(ms / steps).toBeLessThan(3);
  });
});
