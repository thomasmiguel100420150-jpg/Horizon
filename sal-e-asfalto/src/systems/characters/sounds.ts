/** Body noises, synthesised once by the audio system. */
import { sfx } from '../../contracts';

const TAU = Math.PI * 2;
/** Adds low-passed noise with an exponential fade starting at `from` seconds. `soft` 0..1 is how much high end stays. */
const noise = (out: Float32Array, rate: number, random: () => number, gain: number, decay: number, soft: number, from = 0): void => {
  let low = 0;
  for (let i = Math.floor(from * rate); i < out.length; i++) {
    low += (random() * 2 - 1 - low) * soft;
    out[i] += low * gain * Math.exp(-(i / rate - from) * decay);
  }
};
/** Adds a decaying tone that slides from f0 to f1 Hz. */
const thump = (out: Float32Array, rate: number, gain: number, f0: number, f1: number, decay: number, from = 0): void => {
  let phase = 0;
  for (let i = Math.floor(from * rate); i < out.length; i++) {
    const t = i / rate - from;
    phase += (TAU * (f1 + (f0 - f1) * Math.exp(-t * 18))) / rate;
    out[i] += Math.sin(phase) * gain * Math.exp(-t * decay);
  }
};

sfx.add(
  {
    id: 'char_step', seconds: 0.14, variants: 4, volume: 0.5,
    render(out, rate, random) {
      noise(out, rate, random, 1.1, 55, 0.22 + random() * 0.15);
      thump(out, rate, 0.35, 120, 70, 40);
    },
  },
  {
    id: 'char_thud', seconds: 0.4, variants: 3, volume: 0.8,
    render(out, rate, random) {
      thump(out, rate, 0.8, 130 + random() * 30, 48, 14);
      noise(out, rate, random, 0.9, 26, 0.12);
    },
  },
  {
    id: 'char_splash', seconds: 0.8, variants: 3, volume: 0.7,
    render(out, rate, random) {
      noise(out, rate, random, 0.8, 6, 0.45);
      noise(out, rate, random, 0.5, 4, 0.08, 0.05);
      for (let i = 0; i < 6; i++) thump(out, rate, 0.12, 500 + random() * 500, 900, 40, 0.08 + random() * 0.45);
    },
  },
  {
    id: 'char_door', seconds: 0.3, variants: 2, volume: 0.6,
    render(out, rate, random) {
      noise(out, rate, random, 0.7, 70, 0.6);
      thump(out, rate, 0.7, 160, 75, 22, 0.09);
      noise(out, rate, random, 0.6, 45, 0.18, 0.09);
    },
  },
);
