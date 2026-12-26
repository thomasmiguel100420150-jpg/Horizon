import { describe, expect, it } from 'vitest';
import { sfx, type EngineSound, type Vehicle } from '../../contracts';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';
import { ambienceMix, coastiness, type Surroundings } from './ambience';
import { engineSpeeds, renderEngineLoop } from './enginesynth';
import { createAudioSystem } from './index';
import { AudioEngine, MAX_VOICES } from './service';
import { FakeAudioContext, type Buffer, type Source } from './testkit';

const setup = async (only: string[] = []): Promise<{ game: Game; audio: AudioEngine; fake: FakeAudioContext; run(s: number, each?: () => void): void }> => {
  const fake = new FakeAudioContext();
  const game = await createTestGame({ only: ['audio', ...only], extra: [createAudioSystem(() => fake.asContext())] });
  const audio = game.get('audio') as AudioEngine;
  audio.resume();
  const run = (s: number, each?: () => void): void => game.advance(s, () => { fake.elapse(1 / 60); each?.(); });
  return { game, audio, fake, run };
};

/** Every variant of a sound, as rendered. */
const takes = (audio: AudioEngine, id: string): Buffer[] =>
  Array.from({ length: sfx.get(id).variants ?? 1 }, (_, i) => audio.sound(sfx.get(id), i) as unknown as Buffer);
const playing = (audio: AudioEngine, fake: FakeAudioContext, id: string): Source[] => {
  const all = takes(audio, id);
  return fake.playing().filter((s) => all.includes(s.buffer!));
};
const started = (audio: AudioEngine, fake: FakeAudioContext, id: string): number => {
  const all = takes(audio, id);
  return fake.sources.filter((s) => all.includes(s.buffer!)).length;
};

describe('audio', () => {
  it('stays silent and harmless without an AudioContext', async () => {
    const game = await createTestGame({ only: ['audio'] });
    const audio = game.get('audio');
    audio.resume();
    expect(audio.context).toBeNull();
    expect(audio.bus('sfx')).toBeNull();
    audio.play('boom', { at: { x: 1, y: 0, z: 1 } });
    audio.babble('lucia', 'Bora?');
    audio.duck('music', 0.5, 1);
    audio.muffle = 0.7;
    const loop = audio.loop('veh_horn_car', { at: { x: 0, y: 0, z: 0 } });
    expect(loop.playing).toBe(true);
    loop.set({ volume: 0.3 });
    loop.stop();
    expect(loop.playing).toBe(false);
    game.flow.to('paused');
    game.flow.to('playing');
    game.advance(0.5);
    expect(game.errors).toEqual([]);
  });

  it('keeps to the voice limit and drops the faint before the loud', async () => {
    const { audio, fake, run, game } = await setup();
    const ids = ['boom', 'gun_pistol', 'gun_shotgun', 'veh_crash_big', 'veh_crash_mid', 'break_glass', 'hit_punch', 'veh_door', 'firework', 'swing'];
    for (let i = 0; i < 200; i++) audio.play(ids[i % ids.length]);
    expect(audio.voices).toBeLessThanOrEqual(MAX_VOICES);
    expect(fake.playing().length).toBeLessThanOrEqual(MAX_VOICES);
    expect(playing(audio, fake, 'veh_crash_big').length).toBeLessThanOrEqual(4);
    const before = started(audio, fake, 'veh_shift');
    audio.play('veh_shift', { volume: 0.05 });
    expect(started(audio, fake, 'veh_shift')).toBe(before);
    audio.play('boom', { volume: 1 });
    expect(started(audio, fake, 'boom')).toBeGreaterThan(0);
    run(4);
    expect(audio.voices).toBe(0);
    expect(game.errors).toEqual([]);
  });

  it('sleeps while paused and follows the volume sliders', async () => {
    const { audio, fake, run, game } = await setup(['settings']);
    const level = (bus: 'music' | 'sfx'): number => (audio.bus(bus) as unknown as { outputs: { gain: { value: number } }[] }).outputs[0].gain.value;
    expect(level('music')).toBeCloseTo(0.49);
    game.get('settings').set('volMusic', 0.5);
    game.get('settings').set('volSfx', 0);
    expect(level('music')).toBeCloseTo(0.25);
    expect(level('sfx')).toBe(0);
    game.flow.to('paused');
    run(0.6);
    expect(fake.state).toBe('suspended');
    audio.play('boom');
    expect(fake.state).toBe('suspended');
    game.flow.to('playing');
    expect(fake.state).toBe('running');
    audio.setHidden(true);
    expect(fake.state).toBe('suspended');
    audio.setHidden(false);
    expect(fake.state).toBe('running');
  });

  it('gives each engine a loop that is loud enough, never clips and closes without a click', () => {
    const sounds: Exclude<EngineSound, 'none'>[] = ['small', 'four', 'six', 'v8', 'diesel', 'twostroke', 'bike', 'bigbike', 'electric', 'outboard', 'marine', 'turbine'];
    let seed = 1;
    const random = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const sound of sounds) {
      for (const loop of engineSpeeds(sound, 900, 6500).map((rpm) => renderEngineLoop(sound, rpm, random))) {
        const s = loop.samples;
        let peak = 0, energy = 0, steps = 0;
        for (let i = 0; i < s.length; i++) {
          peak = Math.max(peak, Math.abs(s[i]));
          energy += s[i] * s[i];
          if (i) steps += Math.abs(s[i] - s[i - 1]);
        }
        expect(peak, sound).toBeLessThanOrEqual(0.96);
        expect(Math.sqrt(energy / s.length), sound).toBeGreaterThan(0.1);
        expect(Math.abs(s[0] - s[s.length - 1]), sound).toBeLessThan((8 * steps) / s.length + 0.02);
      }
    }
    expect(engineSpeeds('none', 900, 6500)).toEqual([]);
  });

  it('follows the car: revs, horn, tyres and a crash', async () => {
    const { game, audio, fake, run } = await setup(['player', 'characters', 'vehicles', 'input']);
    const player = game.get('player'), input = game.get('input'), vehicles = game.get('vehicles');
    const at = player.position;
    const car: Vehicle = vehicles.spawn('marreco', { pos: { x: at.x + 3, y: 0.1, z: at.z }, heading: 0 });
    player.character.enter(car, 0, { instant: true });
    const { sound, idle, redline } = car.spec.engine;
    const band = (i: number): Source => {
      const buffer = audio.buffer(`engine:${sound}:${idle}:${redline}:${i}`, 24000, () => { throw new Error('not rendered'); }) as unknown as Buffer;
      return fake.playing().find((s) => s.buffer === buffer)!;
    };
    run(1);
    const idling = band(0).playbackRate.value;
    expect(band(0).level).toBeGreaterThan(0.05);

    input.fake({ axes: { throttle: 1 } });
    run(2.5);
    expect(car.speed).toBeGreaterThan(8);
    expect(Math.max(band(0).playbackRate.value, band(1).playbackRate.value)).toBeGreaterThan(idling * 1.5);
    expect(band(1).level + band(2).level).toBeGreaterThan(0.1);

    input.fake({ down: ['horn'] });
    run(0.3);
    expect(playing(audio, fake, 'veh_horn_small')[0].level).toBeGreaterThan(0.2);
    input.fake(null);
    run(0.3);
    expect(playing(audio, fake, 'veh_horn_small')[0].level).toBe(0);

    let squeal = 0;
    input.fake({ axes: { throttle: 0.4, steer: 1 }, down: ['handbrake'] });
    run(1.2, () => { squeal = Math.max(squeal, playing(audio, fake, 'veh_squeal')[0]?.level ?? 0); });
    expect(squeal).toBeGreaterThan(0.15);

    input.fake(null);
    const wall = { x: car.position.x + 60, z: car.position.z };
    game.physics.addBox({ x: wall.x, y: 2, z: wall.z + 16 }, { x: 8, y: 2, z: 0.4 });
    vehicles.spawn('gaivota', { pos: { x: wall.x, y: 0.1, z: wall.z }, heading: 0, speed: 22 });
    run(1.5);
    const crashes = ['veh_crash_small', 'veh_crash_mid', 'veh_crash_big'].reduce((n, id) => n + started(audio, fake, id), 0);
    expect(crashes).toBeGreaterThan(0);
    expect(started(audio, fake, 'veh_crash_big')).toBe(1);
    expect(game.errors).toEqual([]);
  });

  it('plays footsteps for the ground under the walker', async () => {
    const { game, audio, fake, run } = await setup(['player', 'characters', 'input']);
    const player = game.get('player');
    run(0.5);
    game.get('input').fake({ axes: { move_y: 1 } });
    run(2.5);
    const at = player.position, surface = game.get('world').surfaceAt(at.x, at.y + 0.3, at.z);
    expect(started(audio, fake, `step_${surface}`)).toBeGreaterThan(2);
    expect(started(audio, fake, 'char_step')).toBe(0);
    expect(game.errors).toEqual([]);
  });

  it('changes the ambience with place, hour and weather', async () => {
    const at = (over: Partial<Surroundings>) =>
      ambienceMix({ district: 'centro', coast: 0, night: 0, hours: 12, rain: 0, storm: false, windSpeed: 0, altitude: 0, inside: false, ...over });
    expect(at({}).city).toBeGreaterThan(0.9);
    expect(at({}).sea + at({}).crickets + at({}).rain).toBe(0);
    expect(at({ district: 'mata' }).birds).toBeGreaterThan(0.4);
    expect(at({ district: 'mata' }).city).toBe(0);
    const night = at({ district: 'mata', night: 1, hours: 23 });
    expect(night.crickets).toBeGreaterThan(0.9);
    expect(night.birds).toBe(0);
    expect(at({ district: 'orla', coast: 1 }).gulls).toBeGreaterThan(0.1);
    expect(at({ rain: 0.8, storm: true }).rain).toBeCloseTo(0.8);
    const shore = { isWater: (_x: number, z: number): boolean => z > 0 };
    expect(coastiness(shore, 0, -5)).toBeGreaterThan(0.6);
    expect(coastiness(shore, 0, -300)).toBe(0);

    // The flat world's sea starts at z = 400.
    const { game, audio, fake, run } = await setup(['player', 'characters']);
    run(1);
    expect(playing(audio, fake, 'amb_sea')).toHaveLength(0);
    game.get('player').teleport({ x: 0, y: 1, z: 396 });
    run(3);
    expect(playing(audio, fake, 'amb_sea')[0].level).toBeGreaterThan(0.2);
    expect(game.errors).toEqual([]);
  });
});
