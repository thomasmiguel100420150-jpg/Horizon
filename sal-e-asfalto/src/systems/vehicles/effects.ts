import { SURFACES, type FxKind, type FxService, type SurfaceKind, type WheelState } from '../../contracts';

export interface WheelFx { skidding: boolean; puff: number }

const LOOSE: Partial<Record<SurfaceKind, FxKind>> = {
  sand: 'sand', wetsand: 'sand', dirt: 'dust', grass: 'dust', mud: 'dust', salt: 'salt', water: 'spray',
};

/** Skid marks and tyre smoke on hard ground, thrown dirt on loose ground. Call every step per wheel. */
export const wheelEffects = (fx: FxService, id: number, w: WheelState, speed: number, width: number, state: WheelFx, dt: number): void => {
  state.puff -= dt;
  const loose = LOOSE[w.surface];
  const skidding = w.onGround && !loose && w.slip > 0.4 && speed > 3;
  if (skidding) fx.skid(id, w.point, w.normal, width, w.slip);
  else if (state.skidding) fx.skid(id, null);
  state.skidding = skidding;
  if (!w.onGround || state.puff > 0) return;
  if (skidding && w.slip > 0.6) {
    fx.burst('tiresmoke', w.point, { scale: w.slip });
    state.puff = 0.07;
  } else if (loose && (speed > 6 || w.slip > 0.3)) {
    fx.burst(loose, w.point, { scale: SURFACES[w.surface].dust, color: SURFACES[w.surface].color });
    state.puff = 0.1;
  }
};
