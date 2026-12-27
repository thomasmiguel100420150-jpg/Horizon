/** A scripted player on the real city: it reads what the story asks for and does it, the quick way. */
import type { GameSystem } from '../../contracts';
import type { Game } from '../../core/game';
import { createTestGame } from '../../core/testing';
import type { MissionEngine } from './engine';

export const SYSTEMS = ['render', 'world', 'city', 'sky', 'characters', 'vehicles', 'npcs', 'player', 'camera', 'input', 'interact', 'ui', 'hud', 'missions', 'economy', 'progress', 'save', 'pager', 'title'];

export const boot = (extra: GameSystem[] = []): Promise<Game> => createTestGame({ only: SYSTEMS, flat: false, extra });

export const bot = (game: Game) => {
  const missions = game.get('missions') as MissionEngine, player = game.get('player'), input = game.get('input');
  const rng = game.rng.fork('bot');
  let pressed = false, ready: unknown = null;

  const out = (): void => { if (player.character.vehicle) player.character.exit({ instant: true }); };
  const jump = (to: { x: number; y: number; z: number }, within = 1): void => {
    if (Math.hypot(player.position.x - to.x, player.position.z - to.z) > within) player.teleport(to);
  };

  const act = (): void => {
    const task = missions.task;
    input.fake(null);
    if (!task) return;
    const me = player.character;
    switch (task.kind) {
      case 'talk': case 'scene': task.skip(); break;
      case 'switch':
        if (player.vehicle) out();
        else if ((pressed = !pressed)) input.fake({ down: ['special'] });
        break;
      case 'enter':
        if (player.vehicle !== task.vehicle) { out(); jump(task.vehicle.position, 3); player.character.enter(task.vehicle, 0, { instant: true }); }
        break;
      case 'goto':
        if (task.foot) out();
        jump(task.at, task.radius * 0.5);
        break;
      case 'use':
        if (!task.safe()) { if (Math.hypot(me.position.x - task.at.x, me.position.z - task.at.z) < 30) player.teleport({ x: task.at.x + 60, y: task.at.y, z: task.at.z }); break; }
        out();
        jump(task.at, task.radius * 0.5);
        // One beat with the button up, so that this hold is a new press.
        if (ready === task) input.fake({ down: ['interact'] });
        ready = task;
        break;
      case 'shake': {
        const from = task.pursuers[0].position;
        const away = game.get('world').randomRoadPose(rng, from, task.distance + 80, task.distance + 250);
        if (away && task.pursuers.some((p) => Math.hypot(p.position.x - player.position.x, p.position.z - player.position.z) < task.distance)) player.teleport(away.pos, away.heading);
        break;
      }
      case 'race': jump(task.gate, 4); break;
      default: break;
    }
  };

  return {
    missions,
    /** Plays until the condition holds; false after `seconds`. */
    until(done: () => boolean, seconds = 120): boolean {
      for (let t = 0; t < seconds; t += 0.25) {
        if (done()) return true;
        act();
        game.advance(0.25);
      }
      return done();
    },
    /** Lets time pass without doing anything. */
    idle(done: () => boolean, seconds: number): boolean {
      input.fake(null);
      for (let t = 0; t < seconds; t += 0.25) {
        if (done()) return true;
        game.advance(0.25);
      }
      return done();
    },
  };
};
