/**
 * Smoothing that does not depend on the frame rate, even for a moving target: during one frame the
 * target is taken to move in a straight line from `from` to `to`, and the motion is solved exactly.
 */
export const followExp = (cur: number, from: number, to: number, rate: number, dt: number): number => {
  if (dt <= 0) return cur;
  const lag = (to - from) / (dt * rate);
  return to - lag + (cur - from + lag) * Math.exp(-rate * dt);
};

export interface Spring { x: number; v: number }
/** Critically damped spring toward a moving target, solved exactly the same way. */
export const followSpring = (s: Spring, from: number, to: number, omega: number, dt: number): void => {
  if (dt <= 0) return;
  const speed = (to - from) / dt, lag = (2 * speed) / omega;
  const z = s.x - from + lag, zv = s.v - speed;
  const decay = Math.exp(-omega * dt), t = (zv + omega * z) * dt;
  s.x = to - lag + (z + t) * decay;
  s.v = speed + (zv - omega * t) * decay;
};
