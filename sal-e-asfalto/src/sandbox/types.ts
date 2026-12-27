import type { Game } from '../core/game';

/**
 * A test scene: src/sandbox/<name>.ts with `export default` of this shape.
 * Open with ?sandbox=<name>, or `node tools/shot.mjs --sandbox <name>`.
 */
export interface Sandbox {
  /** Systems or services to load (with what they require). Default: ['render']. */
  systems?: string[];
  /** Use the flat test world. Default true. */
  flat?: boolean;
  setup(game: Game, params: URLSearchParams): void | Promise<void>;
}
