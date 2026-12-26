import { ORDER, type GameContext, type GameSystem, type Character } from '../../contracts';
import { MissionEngine } from './engine';
import './sounds';

const running = new WeakMap<GameContext, { engine: MissionEngine; who: Character | null }>();

const system: GameSystem = {
  id: 'missions',
  order: ORDER.MISSIONS,
  provides: ['missions'],
  requires: ['world', 'player', 'characters', 'vehicles'],
  uses: ['ui', 'map', 'interact', 'input', 'camera', 'render', 'audio', 'radio', 'time', 'npcs', 'population', 'economy', 'progress', 'save', 'pager'],
  init(ctx) {
    const engine = new MissionEngine(ctx);
    running.set(ctx, { engine, who: null });
    ctx.provide('missions', engine);
    ctx.tryGet('save')?.register('missions', { save: () => engine.save(), load: (data) => engine.load(data) });
    ctx.tryGet('progress')?.registerGoal('story', 60, () => ['m01_entrega', 'm02_ferro', 'm03_antenas', 'm04_balde', 'm05_racha'].filter((id) => engine.done(id)).length / 13);
  },
  fixedUpdate(ctx, dt) {
    const it = running.get(ctx)!;
    it.engine.step(dt);
    // Whoever the player takes over stops thinking for themself.
    const who = ctx.get('player').character;
    if (who !== it.who) { it.who = who; ctx.tryGet('npcs')?.clearBrain(who); }
  },
  lateUpdate(ctx) { running.get(ctx)?.engine.widgets.frame(); },
  dispose(ctx) {
    running.get(ctx)?.engine.dispose();
    running.delete(ctx);
  },
};
export default system;
