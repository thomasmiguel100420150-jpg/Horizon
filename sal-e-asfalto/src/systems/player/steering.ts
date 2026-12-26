import type { InputService, SimKind } from '../../contracts';
import { clamp, damp, lerp, moveTowards, smoothstep } from '../../core/math';

type Device = InputService['device'];

/** Full-lock changes per second for an on/off key: standing still, at speed, and back to the centre. */
interface KeyFeel { slow: number; fast: number; centre: number }
const KEYS: Record<SimKind, KeyFeel> = {
  car: { slow: 5.2, fast: 2.3, centre: 7 },
  bike: { slow: 4.4, fast: 2.2, centre: 5.6 },
  boat: { slow: 3.4, fast: 2.6, centre: 4.2 },
  heli: { slow: 3.2, fast: 3.2, centre: 4.6 },
};
/** m/s between "slow" and "fast" feel. */
const SLOW = 6, FAST = 42;
/** Sticks: the middle of the travel is finer than the edge. */
const STICK_CURVE = 1.55;

/** Turns what a key, stick or thumb does into a hand on the wheel. */
export class SteerFilter {
  value = 0;
  reset(): void { this.value = 0; }

  /** assist 0..1 keeps on/off keys away from full lock at high speed. */
  step(raw: number, device: Device, kind: SimKind, speed: number, assist: number, dt: number): number {
    raw = clamp(raw, -1, 1);
    const pace = smoothstep(SLOW, FAST, Math.abs(speed));
    const onOff = device === 'keyboard' || (device === 'touch' && (raw === 0 || Math.abs(raw) === 1));
    if (!onOff) {
      const target = Math.sign(raw) * Math.abs(raw) ** STICK_CURVE;
      this.value = damp(this.value, target, device === 'touch' ? 13 : 20, dt);
      return this.value;
    }
    const k = KEYS[kind];
    const limit = kind === 'car' || kind === 'bike' ? 1 - 0.4 * assist * pace : 1;
    const target = raw * limit;
    // Letting go or steering the other way is quicker than turning in: catching a slide must feel instant.
    const unwinding = target === 0 || this.value * target < 0;
    const rate = unwinding ? k.centre + (target === 0 ? 0 : lerp(k.slow, k.fast, pace)) : lerp(k.slow, k.fast, pace);
    this.value = moveTowards(this.value, target, rate * dt);
    return this.value;
  }
}
