/** Plays a rotation of tunes into WebAudio, scheduling a little ahead of the audio clock. */
import { Rng } from '../../core/rng';
import type { Note, Tune } from './composer';
import { INSTRUMENTS, RATE, type InstId, type Instrument } from './instruments';

const AHEAD = 0.3;
const samples = new WeakMap<BaseAudioContext, Map<InstId, AudioBuffer>>();
export const sample = (ac: AudioContext, id: InstId): AudioBuffer => {
  let mine = samples.get(ac);
  if (!mine) samples.set(ac, (mine = new Map()));
  let buffer = mine.get(id);
  if (!buffer) {
    const def: Instrument = INSTRUMENTS[id], r = new Rng(id);
    buffer = ac.createBuffer(1, Math.ceil(def.seconds * RATE), RATE);
    def.render(buffer.getChannelData(0), () => r.next());
    mine.set(id, buffer);
  }
  return buffer;
};
const midiHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

/** Where in the rotation the clock is after `at` seconds on air. */
export const locate = (tunes: readonly Tune[], at: number): { index: number; bar: number; into: number } => {
  const long = (t: Tune): number => t.bars * t.barSeconds;
  let rest = at % tunes.reduce((sum, t) => sum + long(t), 0), index = 0;
  while (index < tunes.length - 1 && rest >= long(tunes[index])) rest -= long(tunes[index++]);
  const bar = Math.min(tunes[index].bars - 1, Math.floor(rest / tunes[index].barSeconds));
  return { index, bar, into: rest - bar * tunes[index].barSeconds };
};

export class Deck {
  private readonly out: GainNode;
  private readonly channels = new Map<InstId, AudioNode>();
  private readonly live = new Set<AudioBufferSourceNode>();
  private index: number;
  private bar: number;
  private barStart: number;
  private notes: Note[];
  private cursor = 0;

  constructor(private readonly ac: AudioContext, into: AudioNode, private readonly tunes: readonly Tune[], at: number, level: number, private readonly onSong: () => void = () => {}) {
    const from = locate(tunes, at);
    this.index = from.index;
    this.bar = from.bar;
    this.barStart = ac.currentTime + 0.06 - from.into;
    this.notes = tunes[this.index].notes(this.bar);
    this.out = ac.createGain();
    this.out.gain.value = 0;
    this.out.gain.setTargetAtTime(level, ac.currentTime, 0.12);
    this.out.connect(into);
  }

  update(): void {
    const now = this.ac.currentTime;
    // After a long stall, carry on from here and do not race to catch up.
    if (this.barStart < now - 6) this.barStart = now;
    for (;;) {
      const tune = this.tunes[this.index];
      if (this.cursor < this.notes.length) {
        const note = this.notes[this.cursor], t = this.barStart + note.step * tune.stepSeconds;
        if (t > now + AHEAD) return;
        if (t >= now - 0.02) this.play(note, Math.max(t, now), tune.stepSeconds);
        this.cursor++;
      } else {
        const end = this.barStart + tune.barSeconds;
        if (end > now + AHEAD) return;
        this.barStart = end;
        this.cursor = 0;
        if (++this.bar >= tune.bars) {
          this.bar = 0;
          this.index = (this.index + 1) % this.tunes.length;
          this.onSong();
        }
        this.notes = this.tunes[this.index].notes(this.bar);
      }
    }
  }

  private channel(id: InstId): AudioNode {
    let node = this.channels.get(id);
    if (!node) {
      const pan = this.ac.createStereoPanner();
      pan.pan.value = INSTRUMENTS[id].pan;
      pan.connect(this.out);
      this.channels.set(id, (node = pan));
    }
    return node;
  }

  private play(note: Note, t: number, stepSeconds: number): void {
    const def: Instrument = INSTRUMENTS[note.inst];
    const source = this.ac.createBufferSource(), gain = this.ac.createGain();
    source.buffer = sample(this.ac, note.inst);
    source.loop = !!def.loop;
    source.playbackRate.value = def.hz ? midiHz(note.midi) / def.hz : note.midi ? 2 ** ((note.midi - 60) / 12) : 1;
    const level = note.gain * def.gain, end = t + note.len * stepSeconds;
    if (def.loop) {
      gain.gain.value = 0;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + Math.min(def.attack!, note.len * stepSeconds));
    } else gain.gain.value = level;
    source.connect(gain);
    gain.connect(this.channel(note.inst));
    source.start(t);
    // Drums ring out; pitched notes are damped when they end.
    if (def.hz) {
      gain.gain.setTargetAtTime(0, end, def.release / 3);
      source.stop(end + def.release);
    }
    this.live.add(source);
    source.onended = () => {
      this.live.delete(source);
      source.disconnect();
      gain.disconnect();
    };
  }

  /** Fades out; returns the audio time after which `dispose` is safe. */
  stop(): number {
    const now = this.ac.currentTime;
    this.out.gain.setTargetAtTime(0, now, 0.08);
    for (const source of this.live) source.stop(now + 0.4);
    return now + 0.5;
  }

  dispose(): void { this.out.disconnect(); }
}
