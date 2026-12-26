import { ORDER, achievements, type GameContext, type GameSystem } from '../../contracts';
import './achievements';
import { Progress } from './progress';

const running = new WeakMap<GameContext, { progress: Progress; off: Array<() => void>; since: number; x: number; z: number }>();
/** Seconds between two looks at how far the player has moved. */
const EVERY = 0.5;

const system: GameSystem = {
  id: 'progress',
  order: ORDER.MISSIONS - 5,
  provides: ['progress'],
  uses: ['save', 'player', 'ui'],
  init(ctx) {
    const progress = new Progress(ctx);
    ctx.provide('progress', progress);
    ctx.tryGet('save')?.register('progress', { save: () => progress.save(), load: (d) => progress.load(d) });
    const mine = (e: unknown): boolean => { const p = ctx.tryGet('player'); return !!p && (e === p.character || e === p.vehicle); };
    const on = ctx.events.on.bind(ctx.events);
    running.set(ctx, {
      progress, since: 0, x: NaN, z: NaN,
      off: [
        on('character:entered', ({ character, stolen }) => { if (stolen && mine(character)) progress.bump('cars_taken'); }),
        on('vehicle:impact', ({ vehicle, dv }) => { if (dv > 4 && mine(vehicle)) progress.bump('crashes'); }),
        on('player:down', () => progress.bump('down')),
        on('player:busted', () => progress.bump('busted')),
        on('heat:changed', ({ to }) => progress.best('heat_max', to)),
        on('mission:completed', () => progress.check(achievements.all())),
      ],
    });
  },
  fixedUpdate(ctx, dt) {
    const it = running.get(ctx)!, player = ctx.tryGet('player');
    if (!player || ctx.flow.state !== 'playing') return;
    if ((it.since += dt) < EVERY) return;
    const { x, z } = player.position, moved = Math.hypot(x - it.x, z - it.z), car = player.vehicle;
    it.progress.bump('time_played', it.since);
    // A jump across the map is a teleport, not travel.
    if (moved < 60) it.progress.bump(!car ? 'distance_foot' : car.spec.sim === 'boat' ? 'distance_sea' : car.spec.sim === 'heli' ? 'distance_air' : 'distance_road', moved);
    if (car) it.progress.best('top_speed', Math.abs(car.speed));
    it.progress.check(achievements.all());
    it.since = 0;
    it.x = x;
    it.z = z;
  },
  dispose(ctx) {
    running.get(ctx)?.off.forEach((f) => f());
    running.delete(ctx);
  },
};
export default system;
