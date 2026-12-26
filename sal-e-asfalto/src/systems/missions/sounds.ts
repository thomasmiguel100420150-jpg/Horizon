import { sfx, type SfxDef } from '../../contracts';

const TAU = Math.PI * 2;
/** Notes one after another, each with a soft attack and a falling tail. */
const tune = (notes: ReadonlyArray<readonly [hz: number, at: number, seconds: number]>, shape: (phase: number) => number): SfxDef['render'] => (out, rate) => {
  for (const [hz, at, seconds] of notes) {
    const from = Math.floor(at * rate), length = Math.floor(seconds * rate);
    for (let i = 0; i < length && from + i < out.length; i++) {
      const env = Math.min(1, i / (rate * 0.008)) * (1 - i / length) ** 1.6;
      out[from + i] += shape(((i * hz) / rate) % 1) * env * 0.5;
    }
  }
};
const sine = (p: number): number => Math.sin(p * TAU);
const square = (p: number): number => (p < 0.5 ? 0.55 : -0.55);
const reed = (p: number): number => Math.sin(p * TAU) + 0.35 * Math.sin(p * TAU * 2) + 0.2 * Math.sin(p * TAU * 3);

sfx.add(
  { id: 'mission_done', seconds: 1.4, bus: 'ui', volume: 0.6, render: tune([[523, 0, 0.3], [659, 0.14, 0.3], [784, 0.28, 0.3], [1047, 0.42, 0.9], [784, 0.42, 0.9]], reed) },
  { id: 'mission_fail', seconds: 1.3, bus: 'ui', volume: 0.55, render: tune([[311, 0, 0.45], [294, 0.3, 0.45], [233, 0.6, 0.7]], reed) },
  { id: 'race_tick', seconds: 0.18, bus: 'ui', volume: 0.5, render: tune([[880, 0, 0.16]], square) },
  { id: 'race_go', seconds: 0.6, bus: 'ui', volume: 0.55, render: tune([[1320, 0, 0.55], [990, 0, 0.55]], square) },
  { id: 'pickup', seconds: 0.3, bus: 'ui', volume: 0.45, render: tune([[988, 0, 0.12], [1319, 0.08, 0.2]], sine) },
  { id: 'pager_beep', seconds: 0.75, bus: 'ui', volume: 0.45, render: tune([[2093, 0, 0.11], [2093, 0.16, 0.11], [2093, 0.42, 0.11], [2093, 0.58, 0.11]], square) },
  { id: 'phone_ring', seconds: 1.6, bus: 'sfx', volume: 0.7, render: (out, rate) => {
    for (let i = 0; i < out.length; i++) {
      const t = i / rate;
      // Two bursts of a bell struck twenty times a second.
      const on = t % 0.7 < 0.45 && t < 1.2 ? Math.exp(-((t * 20) % 1) * 3) : 0;
      out[i] = (Math.sin(t * TAU * 1180) + Math.sin(t * TAU * 1420) * 0.8) * on * 0.35;
    }
  } },
);
