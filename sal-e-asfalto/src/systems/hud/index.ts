import { ORDER, type GameContext, type GameSystem } from '../../contracts';
import { MapRuntime } from './map-service';
import { Markers } from './markers';
import { HUD_CSS } from './style';
import { HudView } from './view';

/** Milliseconds per frame spent printing the base map. */
const PRINT_MS = 5;

interface Running { map: MapRuntime; view: HudView | null; markers: Markers | null }
const running = new WeakMap<GameContext, Running>();

/** The instruments and the map. Provides 'map'; everything drawn is skipped headless. */
const system: GameSystem = {
  id: 'hud',
  order: ORDER.UI,
  provides: ['map'],
  uses: ['ui', 'settings', 'world', 'player', 'camera', 'input', 'vehicles', 'render'],
  init(ctx) {
    const map = new MapRuntime(ctx);
    ctx.provide('map', map);
    const ui = ctx.headless ? undefined : ctx.tryGet('ui');
    const layer = ui?.layer('hud');
    if (ui) ui.css('hud', HUD_CSS);
    running.set(ctx, { map, view: layer ? new HudView(ctx, map, layer) : null, markers: ctx.headless ? null : new Markers(ctx.scene) });
  },
  update(ctx, dt) { running.get(ctx)?.map.update(dt); },
  lateUpdate(ctx, dt) {
    const it = running.get(ctx);
    if (!it) return;
    it.map.chart()?.paint(PRINT_MS);
    it.view?.update(dt);
    it.markers?.update(it.map.blips(), it.map.waypoint, ctx.clock.time, ctx.tryGet('player')?.position);
  },
  dispose(ctx) {
    const it = running.get(ctx);
    it?.view?.dispose();
    it?.markers?.dispose();
    running.delete(ctx);
  },
};
export default system;
