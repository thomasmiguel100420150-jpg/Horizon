import type { Sandbox } from './types';

/**
 * Missions on the real city. ?titulo=1 shows the title screen; ?missao=m04_balde&etapa=1 starts one at a part,
 * with the ones before it done.
 */
const sandbox: Sandbox = {
  systems: [
    'render', 'settings', 'world', 'sky', 'city', 'characters', 'vehicles', 'npcs', 'population', 'player', 'camera', 'input',
    'interact', 'ui', 'hud', 'audio', 'missions', 'economy', 'progress', 'save', 'pager', 'title',
  ],
  flat: false,
  setup(game, params) {
    if (params.has('titulo')) { game.flow.to('title'); return; }
    game.flow.to('playing');
    game.get('save').newGame();
    const id = params.get('missao');
    if (!id) return;
    const missions = game.get('missions');
    for (let m = missions.available()[0]; m && m.id !== id; m = missions.available()[0]) missions.complete(m.id);
    const at = game.get('world').tryPoi(missions.available()[0]?.start ?? '')?.pos;
    if (at) game.get('player').teleport(at);
    missions.start(id, Number(params.get('etapa') ?? 0));
  },
};
export default sandbox;
