import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Groups, type Character, type Vehicle } from '../../contracts';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';

const CARS = ['marreco', 'gaivota', 'tucunare', 'jumento'];
const EAST = Math.PI / 2;
/** Open ground far from the test city's streets and parked cars. */
const LANE = -1500;

let game: Game;
const boot = async (): Promise<Game> => {
  game = await createTestGame({ only: ['vehicles'] });
  for (const v of [...game.get('vehicles').list()]) v.dispose();
  return game;
};
const spawn = (id: string, x = 0, z = LANE, heading = EAST, y = 0, speed = 0): Vehicle =>
  game.get('vehicles').spawn(id, { pos: { x, y, z }, heading, speed, role: 'mission' });
const uprightness = (v: Vehicle): number => new THREE.Vector3(0, 1, 0).applyQuaternion(v.quaternion).y;
/** Seconds until the condition holds, or Infinity. */
const until = (limit: number, done: () => boolean): number => {
  let time = Infinity;
  game.advance(limit, (t) => { if (done()) { time = t; return true; } });
  return time;
};

afterEach(() => {
  expect(game.errors).toEqual([]);
  game.dispose();
});

describe('driving', () => {
  it('accelerates, tops out near the listed speed and stops from 100 km/h', async () => {
    await boot();
    const report: string[] = [];
    for (const id of CARS) {
      const v = spawn(id, -1900);
      game.advance(1);
      v.controls.throttle = 1;
      const sprint = until(30, () => v.speed >= 100 / 3.6);
      let top = 0;
      for (let s = 0; s < 75; s++) {
        game.advance(1);
        top = Math.max(top, v.speed);
        // The test plain is 4 km long: jump back and keep going.
        if (v.position.x > 1500) game.physics.teleport(v.body, { x: -1900, y: v.position.y, z: LANE }, v.quaternion, true);
      }
      v.controls.throttle = 0;
      v.setPose({ x: -1900, y: 0, z: LANE }, EAST);
      v.body.setLinvel({ x: 105 / 3.6, y: 0, z: 0 }, true);
      game.advance(0.25);
      until(5, () => v.speed <= 100 / 3.6);
      const from = v.position.clone();
      v.controls.brake = 1;
      const stop = until(10, () => Math.abs(v.speed) < 0.15);
      const distance = v.position.distanceTo(from);
      report.push(`${id}: 0-100 ${sprint.toFixed(1)} s, top ${(top * 3.6).toFixed(0)} of ${(v.spec.topSpeed * 3.6).toFixed(0)} km/h, 100-0 ${distance.toFixed(1)} m in ${stop.toFixed(1)} s`);
      expect(sprint).toBeLessThan(16);
      expect(top / v.spec.topSpeed).toBeGreaterThan(0.95);
      expect(top / v.spec.topSpeed).toBeLessThan(1.05);
      expect(distance).toBeGreaterThan(30);
      expect(distance).toBeLessThan(52);
      expect(uprightness(v)).toBeGreaterThan(0.98);
      v.dispose();
    }
    console.log(report.join('\n'));
  });

  it('reverses, and brakes before changing direction', async () => {
    await boot();
    const v = spawn('gaivota', 0);
    game.advance(1);
    v.controls.throttle = -1;
    game.advance(4);
    expect(v.gear).toBe(-1);
    expect(v.speed).toBeLessThan(-5);
    v.controls.throttle = 1;
    game.advance(0.2);
    expect(v.braking).toBe(true);
    game.advance(3);
    expect(v.speed).toBeGreaterThan(5);
    expect(v.gear).toBeGreaterThan(0);
  });

  it('corners hard without rolling over', async () => {
    await boot();
    const report: string[] = [];
    for (const id of CARS) {
      for (const kmh of [50, 120]) {
        const v = spawn(id, 0, LANE, EAST, 0, kmh / 3.6);
        game.advance(0.3);
        let worst = 1, turned = 0, last = v.heading;
        v.controls.steer = 1;
        v.controls.throttle = 0.6;
        game.advance(4, () => {
          worst = Math.min(worst, uprightness(v));
          turned += Math.atan2(Math.sin(v.heading - last), Math.cos(v.heading - last));
          last = v.heading;
        });
        const lean = (Math.acos(Math.min(1, worst)) * 180) / Math.PI;
        report.push(`${id} ${kmh} km/h: lean ${lean.toFixed(1)}°, turned ${((turned * 180) / Math.PI).toFixed(0)}°`);
        expect(lean).toBeLessThan(9);
        // Right on the stick turns right: the heading falls.
        expect(turned).toBeLessThan(-0.8);
        v.dispose();
      }
    }
    console.log(report.join('\n'));
  });

  it('swings round on the handbrake without flipping, and grips again', async () => {
    await boot();
    const report: string[] = [];
    for (const id of CARS) {
      const v = spawn(id, 0, LANE, EAST, 0, 60 / 3.6);
      game.advance(0.3);
      let worst = 1, turned = 0, last = v.heading;
      const track = (): void => {
        worst = Math.min(worst, uprightness(v));
        turned += Math.atan2(Math.sin(v.heading - last), Math.cos(v.heading - last));
        last = v.heading;
      };
      v.controls.steer = -1;
      v.controls.handbrake = 1;
      game.advance(1.6, track);
      const swung = (turned * 180) / Math.PI;
      v.controls.steer = 0;
      v.controls.handbrake = 0;
      v.controls.throttle = 0.5;
      game.advance(2, track);
      const settled = Math.abs(v.body.angvel().y);
      report.push(`${id}: ${swung.toFixed(0)}° in 1.6 s, yaw rate 2 s later ${settled.toFixed(2)} rad/s`);
      expect(swung).toBeGreaterThan(90);
      expect(swung).toBeLessThan(230);
      expect(worst).toBeGreaterThan(0.95);
      expect(settled).toBeLessThan(0.15);
      v.dispose();
    }
    console.log(report.join('\n'));
  });

  it('does not creep on a slope, with or without a driver', async () => {
    await boot();
    const tilt = 12 * (Math.PI / 180);
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), tilt);
    // A ramp whose top face passes through (0, 4, LANE) and rises towards -z.
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    game.physics.addBox({ x: -up.x, y: 4 - up.y, z: LANE - up.z }, { x: 40, y: 1, z: 40 }, q, { groups: Groups.TERRAIN });
    const cars = [
      { v: spawn('gaivota', -12, LANE, Math.PI, 4.05), who: 'parked, nose uphill' },
      { v: spawn('marreco', -4, LANE, 0, 4.05), who: 'driver idle, nose downhill' },
      { v: spawn('jumento', 4, LANE, EAST, 4.05), who: 'driver idle, across' },
      { v: spawn('tucunare', 12, LANE, 0.7, 4.05), who: 'parked, diagonal' },
    ];
    // Lay each car on the ramp; the city does this from its height field.
    for (const c of cars) {
      const flat = c.v.position;
      const at = { x: flat.x, y: 4 - (flat.z - LANE) * Math.tan(tilt) + 0.02, z: flat.z };
      game.physics.teleport(c.v.body, at, q.clone().multiply(c.v.quaternion));
    }
    for (const i of [1, 2]) cars[i].v.occupants[0] = { applyDamage: () => {} } as unknown as Character;
    game.advance(3);
    const from = cars.map((c) => c.v.position.clone());
    game.advance(10);
    const moved = cars.map((c, i) => c.v.position.distanceTo(from[i]));
    console.log(`creep in 10 s on 12°: ${cars.map((c, i) => `${c.who} ${(moved[i] * 1000).toFixed(1)} mm`).join('; ')}`);
    for (const d of moved) expect(d).toBeLessThan(0.02);
    for (const c of cars) expect(uprightness(c.v)).toBeGreaterThan(0.95);
  });

  it('lands a 3 m drop on its wheels', async () => {
    await boot();
    const cars = CARS.map((id, i) => spawn(id, i * 8, LANE, EAST, 3));
    // One of them tumbling a little.
    cars[1].body.setAngvel({ x: 0.7, y: 0, z: 0.5 }, true);
    let landed = 0;
    game.events.on('vehicle:landed', () => landed++);
    game.advance(4);
    for (const v of cars) {
      expect(uprightness(v)).toBeGreaterThan(0.99);
      expect(v.wheels.every((w) => w.onGround)).toBe(true);
      expect(v.wrecked).toBe(false);
      expect(v.velocity.length()).toBeLessThan(0.2);
      expect(v.position.y).toBeGreaterThan(-0.08);
      expect(v.position.y).toBeLessThan(0.08);
    }
    expect(landed).toBe(4);
    console.log(`3 m drop: health left ${cars.map((v) => `${v.spec.id} ${((v.health / v.maxHealth) * 100).toFixed(0)}%`).join(', ')}`);
  });
});

describe('damage and endurance', () => {
  it('reports a crash, loses health, burns and explodes', async () => {
    await boot();
    game.physics.addBox({ x: 60, y: 2, z: LANE }, { x: 0.3, y: 2, z: 8 });
    const v = spawn('gaivota', 20, LANE, EAST, 0, 20);
    let dv = 0, died = 0;
    game.events.on('vehicle:impact', (e) => { if (e.vehicle === v) { dv = Math.max(dv, e.dv); expect(e.normal.x).toBeLessThan(-0.7); } });
    game.events.on('entity:died', (e) => { if (e.entity === v) died++; });
    v.controls.throttle = 1;
    game.advance(3);
    console.log(`crash at ${(20 * 3.6).toFixed(0)}+ km/h: dv ${dv.toFixed(1)} m/s, health ${v.health.toFixed(0)}/${v.maxHealth}`);
    expect(dv).toBeGreaterThan(15);
    expect(dv).toBeLessThan(32);
    expect(v.health).toBeLessThan(v.maxHealth * 0.7);
    expect(v.wrecked).toBe(false);
    v.controls.throttle = 0;
    v.applyDamage({ amount: v.health - 60, kind: 'bullet' });
    expect(v.onFire).toBe(true);
    game.advance(5.5);
    expect(v.wrecked).toBe(false);
    game.advance(3);
    expect(v.wrecked).toBe(true);
    expect(died).toBe(1);
    v.repair();
    expect(v.health).toBe(v.maxHealth);
    expect(v.onFire).toBe(false);
  });

  it('parks cars near home that sleep until touched', async () => {
    game = await createTestGame({ only: ['vehicles'] });
    const cars = game.get('vehicles').list();
    expect(cars.length).toBe(8);
    expect(new Set(cars.map((v) => v.spec.id)).size).toBe(4);
    const from = cars.map((v) => v.position.clone());
    game.advance(3);
    expect(cars.every((v) => v.body.isSleeping())).toBe(true);
    for (let i = 0; i < cars.length; i++) expect(cars[i].position.distanceTo(from[i])).toBeLessThan(0.05);
    const v = cars[0];
    v.controls.throttle = 1;
    game.advance(2);
    expect(v.speed).toBeGreaterThan(3);
  });

  it('steps 20 moving cars within budget and survives a minute of random driving', async () => {
    await boot();
    const cars = Array.from({ length: 20 }, (_, i) => spawn(CARS[i % 4], (i % 5) * 9, LANE + Math.floor(i / 5) * 9, EAST));
    for (const v of cars) v.controls.throttle = 0.5;
    game.advance(2);
    cars.forEach((v, i) => { v.controls.steer = ((i % 5) - 2) * 0.12; });
    const steps = 300;
    const t0 = performance.now();
    for (let i = 0; i < steps; i++) game.fixedStep();
    const perStep = (performance.now() - t0) / steps;
    expect(cars.filter((v) => Math.abs(v.speed) > 3).length).toBeGreaterThan(17);

    const rng = game.rng.fork('chaos');
    let tick = 0, highest = 0;
    game.advance(60, () => {
      if (tick++ % 20) return;
      for (const v of cars) {
        if (!rng.chance(0.3)) continue;
        const c = v.controls;
        c.throttle = rng.range(-1, 1);
        c.steer = rng.range(-1, 1);
        c.brake = rng.chance(0.1) ? 1 : 0;
        c.handbrake = rng.chance(0.15) ? 1 : 0;
        highest = Math.max(highest, v.position.y);
      }
    });
    for (const v of cars) {
      const numbers = [...v.position.toArray(), ...v.velocity.toArray(), ...v.quaternion.toArray(), v.speed, v.rpm, v.health];
      expect(numbers.every(Number.isFinite)).toBe(true);
      expect(v.position.y).toBeGreaterThan(-1);
    }
    console.log(`20 cars: ${perStep.toFixed(2)} ms per step (vehicles ${game.timings.get('vehicles.fixedUpdate')!.toFixed(2)} ms); highest point in chaos ${highest.toFixed(1)} m`);
    expect(perStep).toBeLessThan(3);
  });
});
