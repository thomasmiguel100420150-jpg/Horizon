import * as THREE from 'three';
import './core/fonts.css';
import type { Sandbox } from './sandbox/types';
import { Game } from './core/game';
import { loadModules, pickSystems } from './core/modules';
import { flatWorldSystem } from './core/testing/flatWorld';

const params = new URLSearchParams(location.search);
const testMode = params.has('test');
const boot = document.getElementById('boot')!;
const bar = boot.querySelector<HTMLElement>('.bar i')!;
const note = boot.querySelector('p')!;

const start = async (): Promise<void> => {
  // Sandboxes exist only in development.
  const sandboxes = import.meta.env.DEV ? import.meta.glob<{ default: Sandbox }>('./sandbox/*.ts') : {};
  const name = params.get('sandbox');
  const sandbox = name ? (await sandboxes[`./sandbox/${name}.ts`]?.())?.default : undefined;
  if (name && !sandbox) throw new Error(`No sandbox "${name}"`);

  const { systems: all, failed } = await loadModules();
  let systems = all;
  const only = sandbox ? sandbox.systems ?? ['render'] : params.get('only')?.split(',').filter(Boolean);
  if (only) {
    const flat = sandbox ? sandbox.flat !== false : params.has('flat');
    if (flat) systems = [flatWorldSystem(), ...all.filter((s) => !s.provides?.some((k) => k === 'world' || k === 'signals'))];
    systems = pickSystems(systems, flat ? [...only, 'world-flat'] : only);
  }
  const game = await Game.create({
    params, testMode, systems, seed: params.get('seed') ?? 1999,
    onProgress: (d, t) => { bar.style.width = `${(d / t) * 100}%`; },
  });
  for (const f of failed) game.reportError(f.error, `import ${f.file}`);
  await sandbox?.setup(game, params);

  if (testMode || import.meta.env.DEV) {
    let view: number[] | null = null;
    const camera = (): THREE.PerspectiveCamera | undefined => game.tryGet('render')?.camera;
    const api = {
      game, THREE,
      /** Simulate without drawing. */
      advance: (s: number): void => game.advance(s),
      /** Fixed camera for screenshots: position, look-at, fov. null = game camera. */
      view: (v: number[] | null): void => { view = v; },
      /** Draw one frame. */
      draw: (): void => {
        game.present(1 / 30, 0, 1);
        const c = camera();
        if (view && c) { c.position.set(view[0], view[1], view[2]); if (view[6]) { c.fov = view[6]; c.updateProjectionMatrix(); } c.lookAt(view[3], view[4], view[5]); c.updateMatrixWorld(true); }
        game.get('render').render();
      },
      errors: () => game.errors,
      stats: () => ({ ...game.tryGet('render')?.stats, ...game.physics.stats, entities: game.entities.all().length }),
      timings: () => Object.fromEntries([...game.timings].filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => [k, +v.toFixed(3)])),
    };
    Object.assign(window, { __game: game, __api: api });
  }
  if (game.flow.state === 'boot') game.flow.to(params.has('title') && !sandbox && !testMode ? 'title' : 'playing'); // the menus task turns the title screen on
  boot.classList.add('done');
  setTimeout(() => boot.remove(), testMode ? 0 : 700);
  if (!testMode) game.start();
  Object.assign(window, { __ready: true });
};

start().catch((err: unknown) => {
  console.error(err);
  note.textContent = `Não consegui abrir o jogo: ${err instanceof Error ? err.message : String(err)}`;
  Object.assign(window, { __failed: String(err instanceof Error ? err.stack : err) });
});
