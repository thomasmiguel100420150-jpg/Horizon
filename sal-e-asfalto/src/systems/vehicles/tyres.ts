import { SURFACES, type SurfaceKind } from '../../contracts';
import { clamp01, smoothstep } from '../../core/math';

/** Friction multiplier of a surface under a tyre, wetness 0..1. */
export const surfaceGrip = (s: SurfaceKind, wet: number): number => SURFACES[s].grip * (1 - clamp01(wet) * SURFACES[s].wetLoss);

/**
 * Share of peak lateral friction at slip angle `x` (in units of the peak angle): rises to 1 at the peak,
 * then falls off to `slide`, so a tyre that lets go can still be caught.
 */
export const tyreCurve = (x: number, slide: number): number =>
  x < 1 ? x * (1.5 - 0.5 * x * x) : 1 - (1 - slide) * smoothstep(1, 3.5, x);

/** Slip angle (rad) of peak grip, front and rear. A stiffer rear keeps the car stable. */
export const PEAK_SLIP = { front: 0.095, rear: 0.085 };
