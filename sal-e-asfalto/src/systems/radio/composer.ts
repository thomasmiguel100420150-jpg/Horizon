/**
 * Writes original music from a style: drum and bass patterns as strings, chords from a progression and
 * melodies grown from short random motifs. The same seed always writes the same tune.
 */
import { Rng } from '../../core/rng';
import type { InstId } from './instruments';

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixo: [0, 2, 4, 5, 7, 9, 10], surf: [0, 1, 4, 5, 7, 8, 10],
} as const;

/** One bar is 16 characters. Drums: x o. Bass: R T F O. Chords: x all, a one by one. Melody: x. '-' holds. */
export interface Style {
  bpm: number;
  swing?: number;
  scale: keyof typeof SCALES;
  /** One scale degree per bar, for the first theme and the second. */
  prog: readonly [readonly number[], readonly number[]];
  drums: Partial<Record<InstId, string>>;
  /** Tom roll at the end of each section. */
  fill?: boolean;
  bass?: { inst: InstId; pattern: string };
  comp?: { inst: InstId; pattern: string; gain: number; notes?: number };
  lead?: { inst: InstId; rhythms: readonly string[]; gain: number; octave: number };
  /** Level of the sustained chords. */
  pad?: number;
}
export interface Note { step: number; inst: InstId; midi: number; len: number; gain: number }
export interface Tune { bars: number; stepSeconds: number; barSeconds: number; notes(bar: number): Note[] }

type Part = 'intro' | 'a' | 'b' | 'break' | 'outro';
export type Form = readonly (readonly [Part, number])[];
export const SONG: Form = [['intro', 4], ['a', 8], ['b', 8], ['a', 8], ['break', 4], ['b', 8], ['outro', 4]];
export const LOOP: Form = [['a', 8], ['b', 8]];
const LIGHT: ReadonlySet<string> = new Set(['hat', 'shaker', 'rim', 'ride']);

interface Hit { step: number; ch: string; len: number }
export const parse = (pattern: string): Hit[] => {
  const hits: Hit[] = [];
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i], last = hits[hits.length - 1];
    if (ch === '-') {
      if (last && last.step + last.len === i) last.len++;
    } else if (ch !== '.') hits.push({ step: i, ch, len: 1 });
  }
  return hits;
};

interface MotifNote { step: number; len: number; degree: number }
/** Two bars of melody, in scale steps above whatever chord is playing. */
const motif = (rng: Rng, rhythms: readonly string[]): MotifNote[] => {
  const out: MotifNote[] = [];
  let degree = rng.int(0, 2) * 2;
  for (let half = 0; half < 2; half++) {
    for (const h of parse(rhythms[rng.int(0, rhythms.length - 1)])) {
      if (h.step % 4 === 0) {
        // Strong beats land on a chord note.
        const near = degree + rng.int(-2, 2);
        degree = [-3, 0, 2, 4, 7].reduce((best, d) => (Math.abs(d - near) < Math.abs(best - near) ? d : best));
      } else degree = Math.max(-3, Math.min(9, degree + rng.sign() * (rng.chance(0.25) ? 2 : 1)));
      out.push({ step: half * 16 + h.step, len: h.len, degree });
    }
  }
  return out;
};

export const compose = (seed: string, style: Style, form: Form = SONG): Tune => {
  const rng = new Rng(seed);
  const key = 45 + rng.int(0, 7), scale = SCALES[style.scale];
  const pitch = (degree: number): number => key + 12 * Math.floor(degree / 7) + scale[((degree % 7) + 7) % 7];
  const motifs = style.lead ? [motif(rng, style.lead.rhythms), motif(rng, style.lead.rhythms)] : null;
  const layout = form.flatMap(([part, n]) => Array.from({ length: n }, (_, index) => ({ part, index, last: index === n - 1 })));
  const stepSeconds = 15 / style.bpm;

  const notes = (bar: number): Note[] => {
    const { part, index, last } = layout[bar];
    const prog = style.prog[part === 'b' || part === 'break' ? 1 : 0], chord = prog[index % prog.length];
    const out: Note[] = [];
    const add = (step: number, inst: InstId, midi: number, len: number, gain: number): void => {
      out.push({ step: step + (step % 2 === 1 ? style.swing ?? 0 : 0), inst, midi, len, gain });
    };

    for (const [inst, pattern] of Object.entries(style.drums) as [InstId, string][]) {
      if (part === 'break' && !LIGHT.has(inst)) continue;
      for (const h of parse(pattern)) add(h.step, inst, 0, h.len, h.ch === 'o' ? 0.45 : 1);
    }
    if (style.fill && last && (part === 'a' || part === 'b')) [67, 64, 60, 55].forEach((midi, i) => add(12 + i, 'tom', midi, 1, 0.5 + i * 0.1));

    if (style.bass && part !== 'intro' && part !== 'break') {
      for (const h of parse(style.bass.pattern)) {
        const above = h.ch === 'T' ? 2 : h.ch === 'F' ? 4 : h.ch === 'O' ? 7 : 0;
        add(h.step, style.bass.inst, pitch(chord + above) - 12, h.len, 1);
      }
    }

    const tones = [0, 2, 4, 6].slice(0, style.comp?.notes ?? 3).map((i) => {
      const midi = pitch(chord + i) + 12;
      return midi > key + 22 ? midi - 12 : midi;
    });
    if (style.comp) {
      let turn = 0;
      for (const h of parse(style.comp.pattern)) {
        if (h.ch === 'a') add(h.step, style.comp.inst, tones[turn++ % tones.length], h.len, style.comp.gain);
        else for (const midi of tones) add(h.step, style.comp.inst, midi, h.len, style.comp.gain * 0.65);
      }
    }
    if (style.pad && (part === 'b' || part === 'break')) for (const midi of tones) add(0, 'pad', midi, 16, style.pad);

    if (motifs && style.lead && (part === 'a' || part === 'b')) {
      const tune = motifs[part === 'b' ? 1 : 0], from = (index % 2) * 16;
      const phrase = tune.filter((n) => n.step >= from && n.step < from + 16);
      phrase.forEach((n, i) => {
        // Every fourth bar comes to rest on the root.
        const resolve = index % 4 === 3 && i === phrase.length - 1;
        let midi = pitch(chord + (resolve ? 0 : n.degree)) + 12 * style.lead!.octave;
        while (midi > key + 38) midi -= 12;
        add(n.step - from, style.lead!.inst, midi, resolve ? 16 - (n.step - from) : n.len, style.lead!.gain);
      });
    }
    return out.sort((a, b) => a.step - b.step);
  };
  return { bars: layout.length, stepSeconds, barSeconds: stepSeconds * 16, notes };
};
