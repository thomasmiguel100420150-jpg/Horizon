/** An invented babble: syllables of vowels and consonants that follow the length and punctuation of a line. */
import type { CastId } from '../../contracts';
import { clamp } from '../../core/math';
import { Biquad, TAU, between, normalize, type Random } from './dsp';

export const BABBLE_RATE = 22050;

export interface BabbleVoice {
  /** Hz */ pitch: number;
  /** Formant scale: small heads are above 1. */ size: number;
  /** Seconds per syllable. */ pace: number;
}
const v = (pitch: number, size: number, pace: number): BabbleVoice => ({ pitch, size, pace });
const CAST: Record<CastId, BabbleVoice> = {
  lucia: v(215, 1.14, 0.098), jason: v(122, 0.98, 0.11), valvula: v(108, 0.93, 0.125), bigorna: v(88, 0.84, 0.13),
  iara: v(232, 1.18, 0.09), cida: v(188, 1.06, 0.115), pardal: v(162, 1.1, 0.078), marlene: v(172, 1.05, 0.105),
  anselmo: v(104, 0.9, 0.12), tarrafa: v(146, 1, 0.082), crab: v(152, 0.96, 0.088), firma: v(115, 0.92, 0.11),
  cop: v(126, 0.95, 0.1), civil: v(160, 1.04, 0.1), radio: v(132, 0.97, 0.112),
};
/** Named cast members have their own voice; a number picks one of many passers-by. */
export const voiceFor = (who: CastId | number): BabbleVoice => {
  if (typeof who === 'string') return CAST[who];
  const h = Math.abs(Math.imul(Math.floor(who) + 7, 2654435761) >>> 8);
  const pitch = 100 + (h % 140);
  return v(pitch, 0.9 + pitch / 800, 0.09 + (h % 5) * 0.008);
};

/** First and second formant of a, e, i, o, u. */
const VOWELS: readonly (readonly [number, number])[] = [[760, 1220], [500, 1850], [310, 2250], [520, 900], [340, 760]];

export const syllableCount = (text: string): number => clamp(Math.round(text.length / 2.7), 1, 34);

export const renderBabble = (text: string, voice: BabbleVoice, random: Random, rate = BABBLE_RATE): Float32Array => {
  const count = syllableCount(text);
  const asks = text.trimEnd().endsWith('?'), shouts = text.includes('!');
  const plan = Array.from({ length: count }, (_, i) => {
    // Pauses fall where the text has them, at the same relative place.
    const here = text.slice(Math.floor((i / count) * text.length), Math.floor(((i + 1) / count) * text.length));
    return { dur: voice.pace * between(random, 0.75, 1.25), gap: /[.,;:!?…—]/.test(here) ? 0.16 : here.includes(' ') ? 0.035 : 0.008 };
  });
  const out = new Float32Array(Math.ceil((plan.reduce((s, p) => s + p.dur + p.gap, 0) + 0.05) * rate));
  const f1 = new Biquad('bandpass', rate, 500, 5), f2 = new Biquad('bandpass', rate, 1500, 9), hiss = new Biquad('bandpass', rate, 4000, 1.5);
  let at = 0, phase = 0;
  plan.forEach((syllable, i) => {
    const [a, b] = VOWELS[Math.floor(random() * VOWELS.length)];
    f1.tune(a * voice.size, 5);
    f2.tune(b * voice.size, 9);
    const falling = 1 - (i / count) * 0.14;
    const lift = asks && i > count - 4 ? 1 + 0.1 * (i - count + 4) : 1;
    const pitch = voice.pitch * falling * lift * between(random, 0.9, 1.16) * (shouts ? 1.12 : 1);
    const consonant = random() < 0.65;
    hiss.tune(between(random, 2200, 6000), 1.5);
    const start = Math.floor(at * rate), n = Math.floor(syllable.dur * rate);
    for (let k = 0; k < n && start + k < out.length; k++) {
      const t = k / rate, u = k / n;
      phase += (pitch * (1 + 0.06 * Math.sin(u * Math.PI))) / rate;
      const p = phase % 1;
      // A soft glottal pulse: brighter than a sine, gentler than a sawtooth.
      const glottis = p < 0.6 ? Math.sin((p / 0.6) * Math.PI) ** 2 - 0.3 : -0.3 + 0.08 * Math.sin(TAU * p);
      const env = Math.min(1, t / 0.014) * Math.min(1, (syllable.dur - t) / 0.03);
      let x = f1.run(glottis) * 2.2 + f2.run(glottis) * 1.6 + glottis * 0.12;
      if (consonant && t < 0.028) x = x * 0.3 + hiss.run(random() * 2 - 1) * 0.5;
      out[start + k] += x * env;
    }
    at += syllable.dur + syllable.gap;
  });
  return normalize(out, shouts ? 0.85 : 0.7);
};
