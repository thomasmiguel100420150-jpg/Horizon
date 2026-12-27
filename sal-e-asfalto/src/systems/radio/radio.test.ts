import { describe, expect, it } from 'vitest';
import { createTestGame } from '../../core/testing';
import { createAudioSystem } from '../audio/index';
import { FakeAudioContext, type Node } from '../audio/testkit';
import { LOOP, compose } from './composer';
import { MOODS, STATIONS } from './stations';

const reaches = (from: Node, to: unknown): boolean => from === to || from.wired.some((n) => reaches(n, to));

const setup = async () => {
  const fake = new FakeAudioContext();
  const game = await createTestGame({ only: ['radio', 'audio', 'ui', 'player', 'characters', 'vehicles', 'input'], extra: [createAudioSystem(() => fake.asContext())] });
  game.get('audio').resume();
  const run = (s: number): void => game.advance(s, () => fake.elapse(1 / 60));
  /** Notes started on the music bus so far. */
  const music = (): number => {
    const bus = game.get('audio').bus('music');
    return fake.sources.filter((s) => reaches(s, bus)).length;
  };
  const board = () => {
    const player = game.get('player'), at = player.position;
    const car = game.get('vehicles').spawn('marreco', { pos: { x: at.x + 3, y: 0.1, z: at.z }, heading: 0 });
    player.character.enter(car, 0, { instant: true });
    return car;
  };
  const tap = (action: 'radio_next' | 'radio_prev'): void => {
    game.get('input').fake({ down: [action] });
    run(0.05);
    game.get('input').fake({ down: [] });
    run(0.05);
  };
  return { game, fake, run, music, board, tap, radio: game.get('radio') };
};

describe('radio', () => {
  it('walks the dial in both directions, with off between the ends', async () => {
    const { game, radio } = await setup();
    const heard: (string | null)[] = [];
    game.events.on('radio:changed', ({ station }) => heard.push(station));
    radio.tune(null);
    for (let i = 0; i < STATIONS.length + 1; i++) radio.next();
    expect(heard).toEqual([null, ...STATIONS.map((s) => s.def.id), null]);
    radio.next(-1);
    expect(radio.station?.id).toBe('madrugada');
    radio.tune('no-such-station');
    expect(radio.station?.id).toBe('madrugada');
  });

  it('only plays stations aboard, takes the radio buttons there and names the station', async () => {
    const { game, radio, run, music, board, tap } = await setup();
    run(1);
    expect(music()).toBe(0);
    expect(radio.nowPlaying).toBeNull();
    tap('radio_next');
    expect(radio.station?.id).toBe('onda');

    board();
    run(3);
    expect(music()).toBeGreaterThan(10);
    expect(radio.nowPlaying?.artist).toBe('Conjunto Maresia');
    tap('radio_next');
    tap('radio_next');
    expect(radio.station?.id).toBe('sal');
    run(0.6);
    const toasts = game.get('ui').log.filter((e) => e.kind === 'toast').map((e) => e.text);
    expect(toasts.at(-1)).toContain('Sal FM · 101,1 FM');
    expect(toasts.filter((t) => t.includes('Pirata'))).toHaveLength(0);

    game.get('player').character.exit({ instant: true });
    run(1);
    const after = music();
    run(3);
    expect(music()).toBe(after);
    expect(game.errors).toEqual([]);
  });

  it('plays the mission score on foot and hands back to silence', async () => {
    const { game, radio, run, music } = await setup();
    radio.score('chase');
    run(2);
    expect(music()).toBeGreaterThan(10);
    radio.score(null);
    run(1);
    const after = music();
    run(2);
    expect(music()).toBe(after);
    expect(game.errors).toEqual([]);
  });

  it('writes the same music every time, busy enough and never a wall of notes', () => {
    const songs = [...STATIONS.flatMap((s) => s.songs.map((x) => [x.title, x.style] as const)), ...Object.entries(MOODS)];
    for (const [seed, style] of songs) {
      const patterns = [...Object.values(style.drums), style.bass?.pattern, style.comp?.pattern, ...(style.lead?.rhythms ?? [])];
      for (const p of patterns) if (p) expect(p, `${seed} ${p}`).toHaveLength(16);
      const tune = compose(seed, style), again = compose(seed, style);
      for (let bar = 0; bar < tune.bars; bar++) {
        const notes = tune.notes(bar);
        expect(notes).toEqual(again.notes(bar));
        expect(notes.length, seed).toBeGreaterThan(0);
        expect(notes.length, seed).toBeLessThanOrEqual(64);
        for (const n of notes) if (n.midi) expect(n.midi >= 24 && n.midi <= 96, `${seed} ${n.inst} ${n.midi}`).toBe(true);
      }
    }
    expect(compose('mood:calm', MOODS.calm, LOOP).bars).toBe(16);
    expect(compose('a', MOODS.chase).notes(9)).not.toEqual(compose('b', MOODS.chase).notes(9));
  });
});
