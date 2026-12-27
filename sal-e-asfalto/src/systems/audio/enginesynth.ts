/** Engine loops built from exhaust pressure pulses ringing through a pipe, played faster or slower to follow rpm. */
import type { EngineSound } from '../../contracts';
import { clamp, clamp01 } from '../../core/math';
import { Biquad, TAU, addPeriodic, between, normalize, peakOf, rmsOf, scale, softClip, type Random } from './dsp';

export const ENGINE_RATE = 24000;
export interface EngineLoop {
  /** Engine speed it was recorded at: playback rate = rpm / this. */
  rpm: number;
  samples: Float32Array;
}

interface Piston {
  /** Firing instants within one 720° cycle (0..1) and how hard each cylinder hits. */
  fires: readonly number[];
  hits: readonly number[];
  /** Length of the pressure pulse, ms. */ tau: number;
  /** Turbulence inside each pulse. */ hiss: number;
  /** Exhaust resonances [Hz, Q, gain]. */ pipe: readonly (readonly [number, number, number])[];
  /** Low end under the resonances: gain and cutoff. */ body: readonly [number, number];
  drive: number;
  /** Top of the spectrum, Hz. */ tone: number;
  /** Timing scatter as a fraction of the gap between firings. */ loose: number;
  /** Diesel clatter. */ knock?: number;
}
const even = (n: number): number[] => Array.from({ length: n }, (_, i) => i / n);

const PISTONS: Record<Exclude<EngineSound, 'electric' | 'turbine' | 'none'>, Piston> = {
  small: { fires: even(3), hits: [1, 0.82, 0.92], tau: 1.5, hiss: 0.35, pipe: [[115, 4, 1], [255, 5, 0.8], [540, 4, 0.6], [1150, 3, 0.4]], body: [0.6, 240], drive: 1.6, tone: 5200, loose: 0.05 },
  four: { fires: even(4), hits: [1, 0.86, 1.08, 0.82], tau: 1.7, hiss: 0.32, pipe: [[96, 4, 1], [196, 5, 0.85], [430, 4, 0.55], [920, 3, 0.35]], body: [0.65, 210], drive: 1.7, tone: 4800, loose: 0.045 },
  six: { fires: even(6), hits: [1, 0.9, 1.05, 0.92, 1.02, 0.88], tau: 1.5, hiss: 0.26, pipe: [[88, 4, 0.9], [175, 5, 0.8], [390, 6, 0.65], [860, 5, 0.45]], body: [0.55, 220], drive: 1.5, tone: 5600, loose: 0.02 },
  // Cross-plane: the two banks reach the tail pipe unevenly, which is the burble.
  v8: { fires: [0, 0.14, 0.262, 0.375, 0.512, 0.625, 0.75, 0.887], hits: [1, 0.55, 0.62, 1.1, 0.6, 1.05, 0.95, 0.5], tau: 2.2, hiss: 0.3, pipe: [[66, 4, 1.2], [142, 5, 0.9], [300, 4, 0.55], [680, 3, 0.25]], body: [0.8, 170], drive: 2.1, tone: 4000, loose: 0.06 },
  diesel: { fires: even(4), hits: [1, 0.9, 1.08, 0.94], tau: 2.4, hiss: 0.5, pipe: [[60, 4, 1.1], [128, 4, 0.8], [285, 3, 0.5], [760, 3, 0.25]], body: [0.8, 160], drive: 1.8, tone: 4200, loose: 0.07, knock: 0.5 },
  // Two-stroke single: fires every turn and rings.
  twostroke: { fires: [0, 0.5], hits: [1, 0.86], tau: 0.8, hiss: 0.55, pipe: [[250, 7, 0.7], [690, 9, 1], [1420, 8, 0.8], [2800, 5, 0.35]], body: [0.25, 300], drive: 2.2, tone: 7000, loose: 0.08 },
  bike: { fires: [0, 0.375], hits: [1, 0.86], tau: 1.2, hiss: 0.38, pipe: [[122, 5, 0.9], [335, 6, 0.95], [770, 5, 0.65], [1650, 4, 0.35]], body: [0.5, 260], drive: 1.9, tone: 6200, loose: 0.045 },
  // 45° V-twin: the two beats fall close together.
  bigbike: { fires: [0, 0.4375], hits: [1.1, 0.9], tau: 2.4, hiss: 0.3, pipe: [[74, 5, 1.2], [158, 6, 1], [355, 4, 0.5], [900, 3, 0.25]], body: [0.8, 180], drive: 2, tone: 4400, loose: 0.03 },
  outboard: { fires: even(4), hits: [1, 0.8, 0.95, 0.78], tau: 1.1, hiss: 0.6, pipe: [[150, 4, 0.8], [420, 5, 0.75], [920, 4, 0.5]], body: [0.6, 220], drive: 1.7, tone: 4200, loose: 0.07 },
  marine: { fires: even(4), hits: [1.1, 0.7, 1, 0.65], tau: 3.2, hiss: 0.42, pipe: [[52, 4, 1.2], [108, 4, 0.9], [255, 3, 0.45]], body: [0.9, 140], drive: 1.6, tone: 2600, loose: 0.06 },
};

/** Same loudness for every loop, with head room. */
const level = (buf: Float32Array): Float32Array => scale(buf, Math.min(0.22 / (rmsOf(buf) || 1), 0.95 / (peakOf(buf) || 1)));

const renderPiston = (spec: Piston, rpm: number, random: Random, rate = ENGINE_RATE): EngineLoop => {
  // Whole samples per cycle, so loops of different speeds stay in step while cross-fading.
  const cycle = Math.round((rate * 120) / rpm);
  const exact = (rate * 120) / cycle;
  const cycles = clamp(Math.round((1.6 * exact) / 120), 8, 64);
  const n = cycle * cycles;
  const push = new Float32Array(n), knock = spec.knock ? new Float32Array(n) : null;
  const gap = cycle / spec.fires.length;
  const tau = (spec.tau / 1000) * rate;
  const length = Math.min(n, Math.ceil(tau * 12));
  for (let c = 0; c < cycles; c++) {
    spec.fires.forEach((phase, k) => {
      const start = Math.round((c + phase) * cycle + (random() - 0.5) * spec.loose * gap) + n;
      const hit = spec.hits[k] * between(random, 0.86, 1.14);
      for (let i = 0; i < length; i++) {
        const t = i / tau;
        // A sharp push, the suck behind it and a puff of turbulence.
        const wave = t * Math.exp(1 - t) - 0.1 * t * Math.exp(1 - t / 3) + spec.hiss * (random() * 2 - 1) * Math.exp(-t / 2);
        push[(start + i) % n] += hit * wave;
      }
      if (knock) for (let i = 0; i < 80; i++) knock[(start + i) % n] += (random() * 2 - 1) * Math.exp(-i / 16) * hit;
    });
  }
  const mix = new Float32Array(n);
  addPeriodic(mix, push, new Biquad('lowpass', rate, spec.body[1]), spec.body[0] * 0.35);
  for (const [hz, q, gain] of spec.pipe) addPeriodic(mix, push, new Biquad('bandpass', rate, hz, q), gain);
  if (knock) addPeriodic(mix, knock, new Biquad('bandpass', rate, 2100, 5), spec.knock!);
  // The reflection inside the pipe gives it a hollow, metallic edge.
  const pipe = new Float32Array(n), delay = Math.round(rate * 0.0031);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) pipe[i] = mix[i] - 0.32 * pipe[(i - delay + n) % n];
  softClip(normalize(pipe, 1), spec.drive);
  const clean = new Float32Array(n), out = new Float32Array(n);
  addPeriodic(clean, pipe, new Biquad('highpass', rate, 32), 1);
  addPeriodic(out, clean, new Biquad('lowpass', rate, spec.tone), 1);
  return { rpm: exact, samples: level(out) };
};

/** Helicopter: turbine whine and 22 blade slaps in two seconds. */
const rotor = (random: Random, rate = ENGINE_RATE): Float32Array => {
  const n = rate * 2, out = new Float32Array(n), air = new Float32Array(n), slap = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    out[i] = (Math.sin(TAU * 1640 * t) * 0.07 + Math.sin(TAU * 2470 * t) * 0.045 + Math.sin(TAU * 3330 * t) * 0.03) * (0.85 + 0.15 * Math.sin(TAU * 11 * t));
    air[i] = random() * 2 - 1;
  }
  addPeriodic(out, air, new Biquad('bandpass', rate, 2600, 0.8), 0.1);
  for (let k = 0; k < 22; k++) {
    const start = Math.floor((k / 22) * n);
    for (let i = 0; i < rate * 0.07; i++) {
      slap[(start + i) % n] += (random() * 2 - 1) * Math.exp(-i / (rate * 0.012)) + Math.sin((TAU * 62 * i) / rate) * Math.exp(-i / (rate * 0.025)) * 1.4;
    }
  }
  addPeriodic(out, slap, new Biquad('lowpass', rate, 750), 0.7);
  return level(out);
};

/** Electric drive: motor whine with a breath of inverter. */
const motor = (rate = ENGINE_RATE): Float32Array => {
  const out = new Float32Array(rate);
  for (let i = 0; i < rate; i++) {
    const t = i / rate;
    out[i] = Math.sin(TAU * 330 * t) + 0.45 * Math.sin(TAU * 660 * t) + 0.25 * Math.sin(TAU * 991 * t)
      + 0.1 * Math.sin(TAU * 1980 * t) + 0.05 * Math.sin(TAU * 2900 * t) * (1 + Math.sin(TAU * 7 * t));
  }
  return level(out);
};

/** Speeds (rpm) an engine is recorded at, slow to fast. Empty for things without one. */
export const engineSpeeds = (sound: EngineSound, idle: number, redline: number): number[] => {
  if (sound === 'none') return [];
  if (sound === 'electric') return [redline * 0.5];
  if (sound === 'turbine') return [redline * 0.8];
  const low = idle * 1.3, high = redline * 0.78;
  return [low, Math.sqrt(low * high), high];
};

export const renderEngineLoop = (sound: Exclude<EngineSound, 'none'>, rpm: number, random: Random): EngineLoop =>
  sound === 'electric' ? { rpm, samples: motor() }
    : sound === 'turbine' ? { rpm, samples: rotor(random) }
      : renderPiston(PISTONS[sound], rpm, random);

/** Equal-power cross-fade between the two loops around `rpm`. */
export const bandWeights = (rpm: number, loops: readonly { rpm: number }[], out: number[]): number[] => {
  for (let i = 0; i < loops.length; i++) out[i] = 0;
  if (loops.length === 1) out[0] = 1;
  if (loops.length < 2) return out;
  let i = 0;
  while (i < loops.length - 2 && rpm > loops[i + 1].rpm) i++;
  const t = clamp01(Math.log(rpm / loops[i].rpm) / Math.log(loops[i + 1].rpm / loops[i].rpm));
  out[i] = Math.cos((t * Math.PI) / 2);
  out[i + 1] = Math.sin((t * Math.PI) / 2);
  return out;
};
