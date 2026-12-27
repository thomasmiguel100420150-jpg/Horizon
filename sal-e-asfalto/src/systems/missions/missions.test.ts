import { describe, expect, it } from 'vitest';
import type { Game } from '../../core/game';
import { boot, bot } from './testkit';

type Player = ReturnType<typeof bot>;
const driving = (b: Player): boolean => { const t = b.missions.task; return t?.kind === 'goto' && !!t.vehicle && t.vehicle !== true; };

/** For each mission, one honest way of getting it wrong. */
const BLUNDERS: Array<[id: string, blunder: (g: Game, b: Player) => void]> = [
  ['m01_entrega', (g, b) => {
    expect(b.until(() => driving(b))).toBe(true);
    g.get('player').vehicle?.applyDamage({ amount: 1e5, kind: 'explosion' });
  }],
  ['m02_ferro', (g, b) => {
    expect(b.until(() => b.missions.stage === 'sucata' && driving(b))).toBe(true);
    g.get('player').vehicle!.health = 1;
  }],
  ['m03_antenas', (g, b) => {
    expect(b.until(() => b.missions.stage === 'antenas' && b.missions.task?.kind === 'use')).toBe(true);
    g.get('player').character.applyDamage({ amount: 999, kind: 'script' });
  }],
  ['m04_balde', (g, b) => {
    expect(b.until(() => b.missions.task?.kind === 'use')).toBe(true);
    const guard = g.get('characters').list().find((c) => c.archetype === 'crab')!;
    g.get('player').teleport({ x: guard.position.x + Math.sin(guard.heading) * 3, y: guard.position.y, z: guard.position.z + Math.cos(guard.heading) * 3 });
  }],
  ['m05_racha', (_, b) => {
    expect(b.until(() => b.missions.task?.kind === 'race')).toBe(true);
    // Stay on the line while the rivals run their lap, then drive it.
    b.idle(() => false, 100);
    b.until(() => !!b.missions.failure, 40);
  }],
];

describe('chapter one', () => {
  it('can be played through, each mission failed once and retried', async () => {
    const game = await boot();
    const b = bot(game), ui = game.get('ui'), economy = game.get('economy');
    game.get('save').newGame();
    for (const [id, blunder] of BLUNDERS) {
      expect(b.missions.available()[0]?.id).toBe(id);
      expect(b.missions.start(id)).toBe(true);
      blunder(game, b);
      expect(b.idle(() => !!b.missions.failure, 8), `${id} fails`).toBe(true);
      expect(ui.log.some((l) => l.kind === 'banner' && l.text.startsWith('DEU RUIM'))).toBe(true);
      expect(b.idle(() => ui.menuOpen, 12), `${id} asks to retry`).toBe(true);
      const cash = economy.cash;
      b.missions.retry();
      expect(ui.menuOpen).toBe(false);
      expect(b.until(() => b.missions.done(id), 300), `${id} finishes: ${b.missions.stage} ${b.missions.task?.kind} ${b.missions.failure?.id}`).toBe(true);
      expect(economy.cash).toBeGreaterThan(cash);
      expect(game.errors).toEqual([]);
    }
    expect(game.get('progress').stat('missions')).toBe(5);
    expect(b.idle(() => game.get('progress').has('chapter1'), 20)).toBe(true);
    game.dispose();
  }, 120_000);
});
