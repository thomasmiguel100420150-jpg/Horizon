import type { Sandbox } from './types';

/** The city alone. Aim the camera with `?view=x,y,z,lx,ly,lz` or the shot tool's --view. */
const sandbox: Sandbox = {
  systems: ['render', 'sky', 'world'],
  flat: false,
  setup(game, params) {
    const v = params.get('view')?.split(',').map(Number) ?? [-420, 90, 760, -200, 0, 300];
    const { camera } = game.get('render');
    camera.position.set(v[0], v[1], v[2]);
    camera.lookAt(v[3], v[4], v[5]);
  },
};
export default sandbox;
