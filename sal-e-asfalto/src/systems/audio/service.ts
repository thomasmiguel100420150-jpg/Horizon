/** The AudioService: buses, unlocking, one-shots under a voice limit, loops, ducking, muffling and babble. */
import {
  sfx, type AudioService, type Bus, type CastId, type Entity, type GameContext, type LoopHandle,
  type PlayOptions, type SettingsData, type SfxDef, type Vec3Like,
} from '../../contracts';
import { clamp01 } from '../../core/math';
import { Rng } from '../../core/rng';
import { BABBLE_RATE, renderBabble, voiceFor } from './babble';
import { Loop } from './loops';
import { Listener, distanceGain } from './spatial';
import { VoicePool, type Voice } from './voices';

export type ContextFactory = () => AudioContext | null;
export const MAX_VOICES = 28;
const BUSES: readonly Bus[] = ['master', 'music', 'sfx', 'voice', 'ambience', 'ui'];
/** Rendered ahead, most urgent first, so the first crash or horn does not stutter. */
const EARLY = [
  'step_asphalt', 'step_concrete', 'veh_door', 'veh_squeal', 'veh_roll', 'veh_horn_car', 'veh_crash_small', 'veh_crash_mid', 'veh_crash_big',
  'veh_gravel', 'veh_wind', 'veh_horn_small', 'step_sand', 'step_grass', 'boom', 'amb_bell',
];

interface Profile { near: number; far: number; priority: number; cap: number }
const profile = (near: number, far: number, priority: number, cap: number): Profile => ({ near, far, priority, cap });
const DEFAULT = profile(5, 60, 1, 5);
const PROFILES: readonly (readonly [string, Profile])[] = [
  ['step_', profile(3, 28, 0.5, 4)], ['char_', profile(4, 40, 0.8, 4)], ['veh_crash', profile(8, 120, 3, 4)],
  ['veh_', profile(8, 90, 1.5, 4)], ['boom', profile(18, 450, 5, 3)], ['firework', profile(40, 900, 2, 4)],
  ['gun_', profile(9, 220, 3, 6)], ['hit_', profile(4, 45, 1.5, 4)], ['break_', profile(6, 70, 1.5, 4)],
  ['amb_', profile(14, 130, 0.4, 3)], ['ui_', profile(1, 2, 6, 3)],
];
const profileOf = (id: string): Profile => PROFILES.find(([prefix]) => id.startsWith(prefix))?.[1] ?? DEFAULT;
export const positionOf = (at?: Vec3Like | Entity): Vec3Like | null => (!at ? null : 'position' in at ? at.position : at);

/** Linear up to 0.7, then bends so that nothing can leave above 0.98. */
const clipCurve = (): Float32Array<ArrayBuffer> => {
  const curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 4 - 2, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
  }
  return curve;
};

interface Channel { input: GainNode; level: GainNode; duck: GainNode }
interface Shot { gain: number; pan: number; rate: number; bus: Bus; delay: number; score: number; cap: number }

export class AudioEngine implements AudioService {
  context: AudioContext | null = null;
  readonly listener = new Listener();
  private channels: Record<Bus, Channel> | null = null;
  private muffler: BiquadFilterNode | null = null;
  private gate: GainNode | null = null;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly spoken: string[] = [];
  private readonly pool = new VoicePool(MAX_VOICES);
  private readonly loops = new Set<Loop>();
  private readonly volumes: Record<Bus, number> = { master: 1, music: 0.49, sfx: 0.81, voice: 1, ambience: 0.81, ui: 0.81 };
  private readonly ducked: Record<Bus, number> = { master: 1, music: 1, sfx: 1, voice: 1, ambience: 1, ui: 1 };
  private ducks: { bus: Bus; amount: number; until: number }[] = [];
  private warming: (() => void)[] = [];
  private readonly asked = new Set<string>();
  private readonly unheard = new Set<string>();
  private readonly rng: Rng;
  private muffled = 0;
  private submerged = 0;
  private paused = false;
  private hidden = false;
  private sleepAt = Infinity;
  private time = 0;
  private frames = 0;

  constructor(private readonly game: GameContext, private readonly factory: ContextFactory) {
    this.rng = game.rng.fork('audio');
  }

  /** One-shots sounding right now. */
  get voices(): number { return this.pool.size; }

  resume(): void {
    if (!this.context) {
      try { this.context = this.factory(); } catch (err) { console.warn('[audio] no sound', err); }
      if (!this.context) return;
      this.build(this.context);
      for (const loop of this.loops) this.attach(loop);
      this.warm(EARLY);
    }
    if (!this.paused) this.awaken();
  }

  private build(ac: AudioContext): void {
    const node = (gain: number): GainNode => { const g = ac.createGain(); g.gain.value = gain; return g; };
    const half = node(0.5), clip = ac.createWaveShaper();
    clip.curve = clipCurve();
    half.connect(clip);
    clip.connect(ac.destination);
    const muffler = (this.muffler = ac.createBiquadFilter());
    muffler.type = 'lowpass';
    muffler.frequency.value = 20000;
    muffler.Q.value = 0.5;
    const gate = (this.gate = node(this.paused ? 0 : 1));
    muffler.connect(gate);
    const channels = {} as Record<Bus, Channel>;
    for (const bus of BUSES) {
      const c = (channels[bus] = { input: node(1), level: node(this.volumes[bus]), duck: node(1) });
      c.input.connect(c.level);
      c.level.connect(c.duck);
    }
    channels.master.duck.connect(half);
    gate.connect(channels.master.input);
    // Menu sounds skip the muffler and the pause gate.
    for (const bus of BUSES) if (bus !== 'master') channels[bus].duck.connect(bus === 'ui' ? channels.master.input : muffler);
    this.channels = channels;
    this.applyMuffle();
  }

  bus(b: Bus): AudioNode | null { return this.channels?.[b].input ?? null; }

  setVolumes(s: Readonly<Pick<SettingsData, 'volMaster' | 'volMusic' | 'volSfx' | 'volVoice'>>): void {
    // Squared, so that a slider sounds even over its whole travel.
    const set = (bus: Bus, v: number): void => {
      this.volumes[bus] = v * v;
      if (this.context && this.channels) this.channels[bus].level.gain.setTargetAtTime(v * v, this.context.currentTime, 0.03);
    };
    set('master', s.volMaster); set('music', s.volMusic); set('voice', s.volVoice);
    set('sfx', s.volSfx); set('ambience', s.volSfx); set('ui', s.volSfx);
  }

  /** A buffer rendered on first use and kept. */
  buffer(key: string, rate: number, render: () => Float32Array): AudioBuffer | null {
    const ac = this.context;
    if (!ac) return null;
    let b = this.buffers.get(key);
    if (!b) {
      const samples = render();
      b = ac.createBuffer(1, Math.max(1, samples.length), rate);
      b.getChannelData(0).set(samples);
      this.buffers.set(key, b);
    }
    return b;
  }

  sound(def: SfxDef, variant = 0): AudioBuffer | null {
    const rate = def.seconds > 4 ? 22050 : 32000, key = `${def.id}#${variant}`;
    return this.buffer(key, rate, () => {
      const out = new Float32Array(Math.ceil(def.seconds * rate)), r = new Rng(key);
      def.render(out, rate, () => r.next());
      return out;
    });
  }

  /** Synthesis that can wait: one job every third frame. */
  later(job: () => void): void { this.warming.push(job); }

  /** Whether a loop can start at once; if not it goes to the head of the queue. */
  prepared(id: string): boolean {
    const def = sfx.tryGet(id);
    if (!def || this.buffers.has(`${id}#0`)) return true;
    if (!this.asked.has(id)) {
      this.asked.add(id);
      this.warming.unshift(() => this.sound(def));
    }
    return false;
  }

  warm(ids: readonly string[]): void {
    for (const id of ids) {
      const def = sfx.tryGet(id);
      for (let i = 0; def && i < (def.variants ?? 1); i++) this.later(() => this.sound(def, i));
    }
  }

  play(id: string, opts: PlayOptions = {}): void {
    if (!this.context) return;
    const at = positionOf(opts.at);
    if (id === 'char_step' && at) id = this.footstep(at);
    const def = sfx.tryGet(id);
    if (!def) return this.unknown(id);
    const p = profileOf(id);
    let gain = (opts.volume ?? 1) * (def.volume ?? 1), pan = 0;
    if (at) {
      gain *= distanceGain(this.listener.distance(at), opts.near ?? p.near, opts.far ?? p.far);
      pan = this.listener.pan(at);
    }
    if (gain < 0.004) return;
    const variants = def.variants ?? 1;
    const buffer = this.sound(def, variants > 1 ? this.rng.int(0, variants - 1) : 0)!;
    const rate = (opts.pitch ?? 1) * (variants > 1 ? this.rng.range(0.96, 1.04) : 1);
    this.start(id, buffer, { gain, pan, rate, bus: opts.bus ?? def.bus ?? 'sfx', delay: opts.delay ?? 0, score: gain * p.priority, cap: p.cap });
  }

  /** The character system plays one generic step: use the one for the ground under it. */
  private footstep(at: Vec3Like): string {
    const surface = this.game.tryGet('world')?.surfaceAt(at.x, at.y + 0.3, at.z);
    if (!surface) return 'char_step';
    return `step_${surface === 'sidewalk' ? 'concrete' : surface}`;
  }

  private unknown(id: string): void {
    if (this.unheard.has(id)) return;
    this.unheard.add(id);
    console.warn(`[audio] no sound "${id}"`);
  }

  private start(id: string, buffer: AudioBuffer, o: Shot): void {
    const ac = this.context, input = this.channels?.[o.bus].input;
    if (!ac || !input || !this.pool.admit(id, o.score, o.cap)) return;
    const source = ac.createBufferSource(), gain = ac.createGain();
    source.buffer = buffer;
    source.playbackRate.value = o.rate;
    gain.gain.value = o.gain;
    source.connect(gain);
    let tail: AudioNode = gain;
    if (o.pan) {
      const panner = ac.createStereoPanner();
      panner.pan.value = o.pan;
      gain.connect(panner);
      tail = panner;
    }
    tail.connect(input);
    const seconds = buffer.duration / o.rate;
    const free = (): void => { source.disconnect(); tail.disconnect(); };
    const voice: Voice = {
      id, score: o.score, ends: ac.currentTime + o.delay + seconds + 0.05,
      stop: () => { source.onended = null; source.stop(); free(); },
    };
    source.onended = () => { this.pool.remove(voice); free(); };
    this.pool.add(voice);
    source.start(ac.currentTime + o.delay);
    // Menu clicks must sound while the paused game has put the context to sleep.
    if (this.paused && o.bus === 'ui') this.wake(o.delay + seconds);
  }

  loop(id: string, opts: PlayOptions = {}): LoopHandle {
    const def = sfx.tryGet(id);
    if (!def) this.unknown(id);
    const loop = new Loop(def, opts, (l) => this.loops.delete(l));
    this.loops.add(loop);
    this.attach(loop);
    return loop;
  }

  private attach(loop: Loop): void {
    const ac = this.context;
    if (!ac || !this.channels || !loop.def || loop.attached) return;
    loop.attach(ac, this.channels[loop.bus].input, this.sound(loop.def)!, this.listener);
  }

  babble(who: CastId | number, text: string, opts: PlayOptions = {}): void {
    if (!this.context || !text) return;
    const at = positionOf(opts.at);
    let gain = opts.volume ?? 1, pan = 0;
    if (at) {
      gain *= distanceGain(this.listener.distance(at), opts.near ?? 4, opts.far ?? 30);
      pan = this.listener.pan(at);
    }
    if (gain < 0.01) return;
    const key = `say:${who}:${text}`;
    if (!this.buffers.has(key)) {
      this.spoken.push(key);
      if (this.spoken.length > 16) this.buffers.delete(this.spoken.shift()!);
    }
    const buffer = this.buffer(key, BABBLE_RATE, () => { const r = new Rng(key); return renderBabble(text, voiceFor(who), () => r.next()); })!;
    const bus = opts.bus ?? 'voice';
    this.start(`say:${who}`, buffer, { gain: gain * 0.8, pan, rate: opts.pitch ?? 1, bus, delay: opts.delay ?? 0, score: gain * 2, cap: 1 });
    // Music steps back while someone with a name talks close by.
    if (bus === 'voice' && typeof who === 'string' && who !== 'civil' && gain > 0.35) this.duck('music', 0.45, buffer.duration);
  }

  duck(b: Bus, amount: number, seconds: number): void {
    if (!this.context || seconds <= 0) return;
    this.ducks.push({ bus: b, amount: clamp01(amount), until: this.time + seconds });
    this.applyDucks();
  }

  private applyDucks(): void {
    if (!this.context || !this.channels) return;
    for (const bus of BUSES) {
      let most = 0;
      for (const d of this.ducks) if (d.bus === bus && d.amount > most) most = d.amount;
      const target = 1 - most;
      if (target === this.ducked[bus]) continue;
      this.channels[bus].duck.gain.setTargetAtTime(target, this.context.currentTime, target < this.ducked[bus] ? 0.05 : 0.25);
      this.ducked[bus] = target;
    }
  }

  get muffle(): number { return this.muffled; }
  set muffle(v: number) { this.muffled = clamp01(v); this.applyMuffle(); }
  /** The camera under water, set by the ambience. */
  set underwater(v: number) {
    if (v === this.submerged) return;
    this.submerged = v;
    this.applyMuffle();
  }

  private applyMuffle(): void {
    if (!this.context || !this.muffler) return;
    const m = Math.max(this.muffled, this.submerged);
    this.muffler.frequency.setTargetAtTime(20000 * (450 / 20000) ** m, this.context.currentTime, 0.08);
  }

  /** The world falls silent and, a moment later, the context sleeps. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    const ac = this.context;
    if (!ac || !this.gate) return;
    this.gate.gain.setTargetAtTime(paused ? 0 : 1, ac.currentTime, paused ? 0.04 : 0.12);
    this.sleepAt = paused ? this.time + 0.3 : Infinity;
    if (!paused) this.awaken();
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) this.suspend();
    else if (!this.paused) this.awaken();
  }

  private suspend(): void { this.context?.suspend().catch(() => {}); }
  private awaken(): void {
    if (this.context && !this.hidden && this.context.state !== 'running') this.context.resume().catch(() => {});
  }
  private wake(seconds: number): void {
    this.sleepAt = this.time + seconds + 0.2;
    this.awaken();
  }

  /** Once per frame, with real seconds. */
  update(realDt: number): void {
    this.time += realDt;
    const ac = this.context;
    if (!ac) return;
    this.listener.update(this.game);
    if (this.time >= this.sleepAt) {
      this.sleepAt = Infinity;
      this.suspend();
    }
    this.pool.prune(ac.currentTime);
    if (this.ducks.length) {
      this.ducks = this.ducks.filter((d) => d.until > this.time);
      this.applyDucks();
    }
    for (const loop of this.loops) loop.update(this.listener);
    if (this.warming.length && ++this.frames % 3 === 0) this.warming.shift()!();
  }

  dispose(): void {
    this.pool.clear();
    for (const loop of [...this.loops]) loop.stop(0);
    this.buffers.clear();
    this.context?.close?.().catch(() => {});
    this.context = null;
  }
}
