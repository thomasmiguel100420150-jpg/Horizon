import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import { altitudeOf, gameSun, keyDirection, moonElongation, sunPosition, sunTimes } from './astro';
import { Clock } from './clock';

const v = new THREE.Vector3();
const hoursOfDay = Array.from({ length: 24 * 4 }, (_, i) => i / 4);

describe('sun over 23° south in December', () => {
  it('rises about 5:14 south of east, stands overhead at noon and sets about 18:46', () => {
    const { rise, set } = sunTimes();
    expect(rise).toBeCloseTo(5 + 14 / 60, 1);
    expect(set).toBeCloseTo(18 + 46 / 60, 1);
    expect(altitudeOf(sunPosition(12, v))).toBeGreaterThan(88);
    sunPosition(rise, v);
    expect(v.x).toBeGreaterThan(0.8);
    expect(v.z).toBeGreaterThan(0.2);
  });

  it('is leaned south so noon still casts shadows, without moving the horizon', () => {
    for (const h of hoursOfDay) expect(altitudeOf(gameSun(h, v))).toBeLessThan(72);
    expect(altitudeOf(gameSun(sunTimes().rise, v))).toBeCloseTo(-0.83, 1);
  });

  it('always lights from above, day or night, for the whole story', () => {
    for (let day = 0; day <= 12; day++) for (const h of hoursOfDay) expect(keyDirection(day, h, v).y).toBeGreaterThan(0.1);
  });

  it('has the full moon of 22 December and a thin one on New Year’s Eve', () => {
    const lit = (day: number): number => (1 - Math.cos(moonElongation(day, 21))) / 2;
    expect(lit(2)).toBeGreaterThan(0.98);
    expect(lit(11)).toBeLessThan(0.4);
  });
});

describe('clock', () => {
  it('passes every hour, counts days and stops when frozen', () => {
    const passed: [number, number][] = [];
    const clock = new Clock((hour, day) => passed.push([hour, day]));
    expect([clock.day, clock.hours]).toEqual([0, 16.5]);
    clock.rate = 60;
    for (let i = 0; i < 8 * 60; i++) clock.advance(1 / 60);
    expect(clock.hours).toBeCloseTo(0.5, 5);
    expect(passed.map(([h]) => h)).toEqual([17, 18, 19, 20, 21, 22, 23, 0]);
    expect(passed.at(-1)).toEqual([0, 1]);
    clock.freeze(true);
    clock.advance(100);
    expect(clock.hours).toBeCloseTo(0.5, 5);
  });

  it('set() jumps, carries whole days and announces the new hour once', () => {
    const passed: [number, number][] = [];
    const clock = new Clock((hour, day) => passed.push([hour, day]));
    clock.set(25.25, 3);
    expect([clock.day, clock.hours]).toEqual([4, 1.25]);
    clock.set(1.75);
    expect(passed).toEqual([[1, 4]]);
  });

  it('labels the story dates', () => {
    const clock = new Clock(() => {});
    expect(clock.dateLabel()).toEqual({ pt: '20 de dezembro de 1999', en: '20 December 1999' });
    clock.set(21, 11);
    expect(clock.dateLabel()).toEqual({ pt: '31 de dezembro de 1999', en: '31 December 1999' });
    clock.set(0.1, 12);
    expect(clock.dateLabel()).toEqual({ pt: '1º de janeiro de 2000', en: '1 January 2000' });
  });
});

describe('sky system, headless', () => {
  it('provides time, follows the fixed step and puts the lamps out in a blackout', async () => {
    const game = await createTestGame({ only: ['sky'] });
    const time = game.get('time');
    const hours: number[] = [];
    game.events.on('time:hour', (e) => hours.push(e.hour));
    game.advance(90);
    expect(time.hours).toBeCloseTo(18, 3);
    expect(hours).toContain(17);
    expect(time.night).toBe(0);
    expect(time.lampsOn).toBe(false);

    time.set(22);
    expect(time.night).toBe(1);
    expect(time.lampsOn).toBe(true);
    expect(time.sunDir.length()).toBeCloseTo(1, 5);
    expect(time.sunDir.y).toBeGreaterThan(0);
    time.blackout = true;
    expect(time.lampsOn).toBe(false);
    expect(time.night).toBe(1);
    expect(game.errors).toEqual([]);
  });
});
