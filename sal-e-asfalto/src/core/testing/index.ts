import type { FlowState, GameSystem } from '../../contracts/core';
import { Game } from '../game';
import { loadModules, pickSystems } from '../modules';
import { flatWorldSystem } from './flatWorld';

export { flatWorldSystem };

export interface TestGameOptions {
  /** System ids (or service names) to load, with everything they require. Omit to load the whole game. */
  only?: string[];
  /** Replace the city with the flat test world. Default true when `only` is given. */
  flat?: boolean;
  /** Extra or fake systems defined in the test. They win over real ones that provide the same service. */
  extra?: GameSystem[];
  seed?: number | string;
  state?: FlowState;
}

/** A complete headless game for tests. Drive it with game.advance(seconds) or game.fixedStep(). */
export const createTestGame = async (opts: TestGameOptions = {}): Promise<Game> => {
  const { systems: all } = await loadModules();
  const flat = opts.flat ?? !!opts.only;
  const extra = [...(opts.extra ?? []), ...(flat ? [flatWorldSystem()] : [])];
  const taken = new Set(extra.flatMap((s) => s.provides ?? []));
  const pool = [...extra, ...all.filter((s) => !(s.provides ?? []).some((k) => taken.has(k)) && !extra.some((e) => e.id === s.id))];
  const systems = opts.only ? pickSystems(pool, [...opts.only, ...extra.map((s) => s.id)]) : pool;
  const game = await Game.create({ headless: true, testMode: true, seed: opts.seed ?? 7, systems });
  game.flow.to(opts.state ?? 'playing');
  return game;
};
