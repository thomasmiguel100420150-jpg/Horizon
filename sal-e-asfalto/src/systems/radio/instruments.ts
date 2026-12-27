/** The radio's band: every instrument is synthesised once and played back at any pitch. */
import { Biquad, TAU, addPeriodic, burst, normalize, strike, tone, type Random } from '../audio/dsp';

export const RATE = 32000;

export interface Instrument {
  seconds: number;
  /** Frequency the sample was recorded at; 0 for percussion. */
  hz: number;
  gain: number;
  pan: number;
  /** Sustained instruments loop (whole cycles in one second) and fade in. */
  loop?: boolean;
  attack?: number;
  release: number;
  render(out: Float32Array, random: Random): void;
}

const hit = (seconds: number, gain: number, pan: number, render: Instrument['render']): Instrument => ({ seconds, hz: 0, gain, pan, release: 0.05, render });
const note = (seconds: number, hz: number, gain: number, pan: number, release: number, render: Instrument['render']): Instrument => ({ seconds, hz, gain, pan, release, render });
const held = (hz: number, gain: number, pan: number, attack: number, release: number, render: Instrument['render']): Instrument =>
  ({ seconds: 1, hz, gain, pan, attack, release, loop: true, render });

/** One cycle per second, read at whole-hertz steps: exact and far cheaper than calling sin. */
const SINE = Float32Array.from({ length: RATE }, (_, i) => Math.sin((TAU * i) / RATE));
/** Sum of harmonics of a whole number of hertz, so that one second loops without a seam. */
const harmonics = (out: Float32Array, hz: number, count: number, amp: (n: number) => number, vibrato = 0): void => {
  // Phase wobble at 6 Hz, in table steps.
  const wobble = vibrato ? Float32Array.from(out, (_, i) => (vibrato * SINE[(6 * i) % RATE] * RATE) / TAU) : null;
  for (let n = 1; n <= count; n++) {
    const a = amp(n), step = n * hz;
    if (!a || step > RATE * 0.45) continue;
    for (let i = 0, k = 0; i < out.length; i++, k = (k + step) % RATE) {
      out[i] += a * SINE[wobble ? (((k + Math.round(n * wobble[i])) % RATE) + RATE) % RATE : k];
    }
  }
};
const filteredLoop = (out: Float32Array, cutoff: number, fill: (raw: Float32Array) => void, peak: number): void => {
  const raw = new Float32Array(out.length);
  fill(raw);
  addPeriodic(out, raw, new Biquad('lowpass', RATE, cutoff, 0.8), 1);
  normalize(out, peak);
};
/** Karplus-Strong: a burst of noise going round a delay line. */
const pluck = (out: Float32Array, random: Random, hz: number, brightness: number, sustain: number): void => {
  const line = new Float32Array(Math.round(RATE / hz)), lp = new Biquad('lowpass', RATE, brightness), dc = new Biquad('highpass', RATE, 50);
  for (let i = 0; i < line.length; i++) line[i] = lp.run(random() * 2 - 1);
  let before = 0;
  for (let i = 0; i < out.length; i++) {
    const j = i % line.length, now = line[j];
    out[i] = dc.run(now);
    line[j] = sustain * 0.5 * (now + before);
    before = now;
  }
};
const fade = (out: Float32Array): void => {
  const n = Math.min(out.length, RATE * 0.1);
  for (let i = 0; i < n; i++) out[out.length - 1 - i] *= i / n;
};

export const INSTRUMENTS = {
  kick: hit(0.45, 0.9, 0, (out, r) => {
    tone(out, RATE, { gain: 1, f0: 150, f1: 48, glide: 32, decay: 9, attack: 0.002 });
    burst(out, RATE, r, { gain: 0.25, decay: 220, hp: 1200 });
    normalize(out, 0.95);
  }),
  boom: hit(0.9, 0.9, 0, (out, r) => {
    tone(out, RATE, { gain: 1, f0: 110, f1: 44, glide: 14, decay: 3.4, attack: 0.003 });
    burst(out, RATE, r, { gain: 0.15, decay: 250, hp: 900 });
    normalize(out, 0.95);
    fade(out);
  }),
  snare: hit(0.28, 0.6, 0, (out, r) => {
    tone(out, RATE, { gain: 0.5, f0: 215, f1: 170, glide: 20, decay: 22 });
    burst(out, RATE, r, { gain: 0.9, decay: 24, hp: 1300, lp: 9000 });
    normalize(out, 0.9);
  }),
  clap: hit(0.3, 0.55, 0, (out, r) => {
    for (const at of [0, 0.011, 0.022]) burst(out, RATE, r, { at, gain: 0.7, decay: 160, hp: 900, lp: 3500 });
    burst(out, RATE, r, { at: 0.031, gain: 0.8, decay: 22, hp: 900, lp: 3000 });
    normalize(out, 0.9);
  }),
  rim: hit(0.12, 0.4, 0.2, (out, r) => {
    strike(out, RATE, 0, [[1720, 0.6, 90], [440, 0.4, 70]]);
    burst(out, RATE, r, { gain: 0.3, decay: 220, hp: 2000 });
    normalize(out, 0.8);
  }),
  hat: hit(0.08, 0.22, 0.35, (out, r) => { burst(out, RATE, r, { gain: 1, decay: 110, hp: 7500 }); normalize(out, 0.8); }),
  openhat: hit(0.35, 0.2, 0.35, (out, r) => { burst(out, RATE, r, { gain: 1, decay: 13, hp: 7000 }); normalize(out, 0.8); }),
  ride: hit(0.8, 0.18, 0.4, (out, r) => {
    strike(out, RATE, 0, [[430, 0.25, 5], [1130, 0.2, 6], [2870, 0.2, 7], [5210, 0.15, 8]]);
    burst(out, RATE, r, { gain: 0.25, decay: 7, hp: 6000 });
    normalize(out, 0.7);
    fade(out);
  }),
  tom: hit(0.35, 0.55, -0.25, (out, r) => {
    tone(out, RATE, { gain: 1, f0: 190, f1: 105, glide: 16, decay: 11 });
    burst(out, RATE, r, { gain: 0.2, decay: 60, lp: 900 });
    normalize(out, 0.9);
  }),
  shaker: hit(0.12, 0.18, -0.4, (out, r) => { burst(out, RATE, r, { gain: 1, decay: 50, attack: 0.018, hp: 5500 }); normalize(out, 0.8); }),
  surdo: hit(0.55, 0.7, -0.1, (out, r) => {
    tone(out, RATE, { gain: 1, f0: 96, f1: 66, glide: 22, decay: 6.5, attack: 0.004 });
    burst(out, RATE, r, { gain: 0.3, decay: 50, lp: 500 });
    normalize(out, 0.9);
    fade(out);
  }),
  tamborim: hit(0.12, 0.25, 0.45, (out, r) => {
    strike(out, RATE, 0, [[890, 0.5, 45], [1380, 0.35, 60], [2350, 0.2, 75]]);
    burst(out, RATE, r, { gain: 0.35, decay: 80, hp: 3500 });
    normalize(out, 0.8);
  }),
  agogo: hit(0.3, 0.2, -0.5, (out) => { strike(out, RATE, 0, [[1080, 1, 13], [1615, 0.55, 17], [2760, 0.2, 30]]); normalize(out, 0.7); }),
  cowbell: hit(0.3, 0.22, 0.3, (out) => { strike(out, RATE, 0, [[562, 1, 16], [845, 0.8, 18], [1690, 0.2, 30]]); normalize(out, 0.7); }),

  bass: note(1.5, 65.41, 0.6, 0, 0.08, (out, r) => {
    for (const [n, a, d] of [[1, 1, 1.2], [2, 0.6, 2.4], [3, 0.35, 3.8], [4, 0.22, 6], [5, 0.12, 9]] as const) {
      tone(out, RATE, { gain: a, f0: 65.41 * n, decay: d, attack: 0.004 });
    }
    burst(out, RATE, r, { gain: 0.3, decay: 160, lp: 2500 });
    normalize(out, 0.9);
    fade(out);
  }),
  sub: held(65, 0.55, 0, 0.012, 0.09, (out) => { harmonics(out, 65, 2, (n) => (n === 1 ? 1 : 0.25)); normalize(out, 0.85); }),
  reese: held(65, 0.34, 0, 0.02, 0.1, (out) => filteredLoop(out, 620, (raw) => {
    harmonics(raw, 65, 24, (n) => 1 / n);
    harmonics(raw, 66, 24, (n) => 1 / n);
  }, 0.85)),
  chipbass: held(65, 0.3, 0, 0.004, 0.03, (out) => { harmonics(out, 65, 15, (n) => (n % 2 ? (((n - 1) / 2) % 2 ? -1 : 1) / (n * n) : 0)); normalize(out, 0.8); }),
  twang: note(1.4, 130.81, 0.5, -0.2, 0.1, (out, r) => {
    pluck(out, r, 130.81, 6500, 0.997);
    for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 2.2 * (1 + 0.4 * Math.sin((TAU * 6.5 * i) / RATE)));
    normalize(out, 0.75);
    fade(out);
  }),
  nylon: note(1.4, 130.81, 0.45, -0.25, 0.12, (out, r) => { pluck(out, r, 130.81, 2400, 0.995); normalize(out, 0.8); fade(out); }),
  epiano: note(1.6, 261.63, 0.3, 0.2, 0.15, (out) => {
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE, p = TAU * 261.63 * t;
      out[i] = Math.sin(p + Math.sin(p) * (1.6 * Math.exp(-5 * t) + 0.25)) * Math.exp(-2.2 * t) * Math.min(1, t * 300) + 0.18 * Math.sin(4 * p) * Math.exp(-14 * t);
    }
    normalize(out, 0.75);
    fade(out);
  }),
  vibes: note(1.8, 261.63, 0.32, 0.25, 0.3, (out) => {
    strike(out, RATE, 0, [[261.63, 1, 2], [1046.5, 0.22, 5], [2616, 0.05, 12]]);
    for (let i = 0; i < out.length; i++) out[i] *= (1 + 0.3 * Math.sin((TAU * 5.5 * i) / RATE)) * Math.min(1, i / 60);
    normalize(out, 0.75);
    fade(out);
  }),
  organ: held(131, 0.2, 0.25, 0.01, 0.06, (out) => {
    const bars = [0, 1, 0.55, 0.4, 0.22, 0, 0.16, 0, 0.1];
    harmonics(out, 131, 8, (n) => bars[n], 0.06);
    normalize(out, 0.7);
  }),
  chip: held(262, 0.17, 0.15, 0.003, 0.025, (out) => { harmonics(out, 262, 14, (n) => Math.sin(Math.PI * n * 0.25) / n); normalize(out, 0.6); }),
  pad: held(131, 0.2, -0.1, 0.35, 0.5, (out) => filteredLoop(out, 1400, (raw) => {
    for (const hz of [130, 131, 132]) harmonics(raw, hz, 12, (n) => 1 / n);
  }, 0.65)),
  brass: held(131, 0.3, 0.1, 0.04, 0.1, (out) => filteredLoop(out, 2200, (raw) => {
    for (const hz of [131, 132]) harmonics(raw, hz, 18, (n) => 1 / n);
  }, 0.7)),
  lead: held(262, 0.2, 0.1, 0.012, 0.12, (out) => filteredLoop(out, 3200, (raw) => harmonics(raw, 262, 14, (n) => 1 / n + (n % 2 ? 0.3 / n : 0), 0.05), 0.6)),
} satisfies Record<string, Instrument>;

export type InstId = keyof typeof INSTRUMENTS;
