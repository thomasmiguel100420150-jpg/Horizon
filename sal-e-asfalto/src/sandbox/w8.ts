/** Audio bench: renders the real mix offline (a scripted car, the radio) and measures it. ?sandbox=w8 */
import * as THREE from 'three';
import { sfx, vehicleSpecs, type EngineSound, type GameContext, type Vehicle } from '../contracts';
import { Rng } from '../core/rng';
import { engineSpeeds, renderEngineLoop } from '../systems/audio/enginesynth';
import { AudioEngine } from '../systems/audio/service';
import { VehicleSounds } from '../systems/audio/vehicles';
import { LOOP, compose, type Tune } from '../systems/radio/composer';
import { Deck } from '../systems/radio/deck';
import { INSTRUMENTS, RATE as BAND_RATE } from '../systems/radio/instruments';
import { MOODS, STATIONS } from '../systems/radio/stations';
import type { Sandbox } from './types';

const RATE = 48000, STEP = 1 / 30;

/** An offline context whose "speakers" are channels 0-1; channels 2-3 take the mix before the soft limiter. */
const bench = (seconds: number): { ac: OfflineAudioContext; context: AudioContext; tapMix(node: AudioNode): void } => {
  const ac = new OfflineAudioContext(4, Math.ceil(seconds * RATE), RATE);
  const out = ac.createGain(), merger = ac.createChannelMerger(4);
  const wire = (from: AudioNode, at: number): void => {
    const split = ac.createChannelSplitter(2);
    from.connect(split);
    split.connect(merger, 0, at);
    split.connect(merger, 1, at + 1);
  };
  wire(out, 0);
  merger.connect(ac.destination);
  const context = new Proxy(ac, {
    get: (t, p) => {
      if (p === 'destination') return out;
      const value = Reflect.get(t, p, t);
      return typeof value === 'function' ? value.bind(t) : value;
    },
  }) as unknown as AudioContext;
  return { ac, context, tapMix: (node) => wire(node, 2) };
};

export interface Level { peak: number; rms: number; mixPeak: number }
const measure = (b: AudioBuffer, from = 0, to = b.duration): Level => {
  let peak = 0, mixPeak = 0, energy = 0, n = 0;
  for (let c = 0; c < 4; c++) {
    const d = b.getChannelData(c);
    for (let i = Math.floor(from * RATE); i < Math.min(d.length, to * RATE); i++) {
      const a = Math.abs(d[i]);
      if (c < 2) { peak = Math.max(peak, a); energy += a * a; n++; } else mixPeak = Math.max(mixPeak, a);
    }
  }
  return { peak: +peak.toFixed(3), rms: +Math.sqrt(energy / Math.max(1, n)).toFixed(3), mixPeak: +mixPeak.toFixed(3) };
};

/** Log-frequency spectrogram of the left channel, as a PNG data URL. */
const spectrogram = (b: AudioBuffer, width = 1000, height = 360): string => {
  const d = b.getChannelData(0), N = 4096, re = new Float64Array(N), im = new Float64Array(N);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height + 90;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
  for (let x = 0; x < width; x++) {
    const start = Math.floor((x / width) * (d.length - N));
    for (let i = 0; i < N; i++) { re[i] = d[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; }
    fft(re, im);
    for (let y = 0; y < height; y++) {
      const hz = 30 * (12000 / 30) ** (1 - y / height), k = Math.round((hz * N) / RATE);
      const db = 20 * Math.log10(Math.hypot(re[k], im[k]) / (N / 4) + 1e-9);
      const v = Math.max(0, Math.min(1, (db + 84) / 66));
      g.fillStyle = `rgb(${Math.round(255 * Math.min(1, v * 1.6))},${Math.round(255 * Math.max(0, v * 1.8 - 0.7))},${Math.round(120 * Math.max(0, 0.5 - Math.abs(v - 0.35)) * 2)})`;
      g.fillRect(x, y, 1, 1);
    }
    const col = Math.floor((x / width) * d.length), next = Math.floor(((x + 1) / width) * d.length);
    let lo = 0, hi = 0;
    for (let i = col; i < next; i++) { lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]); }
    g.fillStyle = '#7fd';
    g.fillRect(x, height + 45 - hi * 44, 1, Math.max(1, (hi - lo) * 44));
  }
  g.fillStyle = '#fff'; g.font = '12px sans-serif';
  for (const hz of [50, 100, 200, 500, 1000, 2000, 5000]) g.fillText(`${hz}`, 2, height * (1 - Math.log(hz / 30) / Math.log(12000 / 30)));
  for (let s = 1; s < b.duration; s++) g.fillText(`${s}s`, (s / b.duration) * width, height - 3);
  return canvas.toDataURL('image/png');
};
const fft = (re: Float64Array, im: Float64Array): void => {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const step = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(step * k), s = Math.sin(step * k), a = i + k, z = a + len / 2;
      const vr = re[z] * c - im[z] * s, vi = re[z] * s + im[z] * c;
      re[z] = re[a] - vr; im[z] = im[a] - vi; re[a] += vr; im[a] += vi;
    }
  }
};

/** A car the script drives by hand. */
const puppet = (spec: string): Vehicle => {
  const s = vehicleSpecs.get(spec);
  return {
    id: 1, spec: s, alive: true, wrecked: false, engineOn: true, onFire: false, siren: false, submerged: false, braking: false,
    rpm: s.engine.idle / s.engine.redline, gear: 1, speed: 0,
    controls: { throttle: 0, horn: false }, position: new THREE.Vector3(), velocity: new THREE.Vector3(),
    wheels: s.wheels.map(() => ({ onGround: true, detached: false, surface: 'asphalt', slip: 0 })),
  } as unknown as Vehicle;
};

/** Idle, three gears flat out, coasting, a handbrake slide, the horn and a crash. */
const script = (car: Vehicle, t: number): void => {
  const v = car as unknown as { rpm: number; gear: number; speed: number; controls: { throttle: number; horn: boolean }; wheels: { slip: number }[] };
  const gas = t > 1 && t < 6;
  v.controls.throttle = gas ? 1 : 0;
  v.controls.horn = t > 8.2 && t < 8.9;
  const u = t - 1;
  v.gear = !gas ? (t < 1 ? 1 : 3) : u < 1.8 ? 1 : u < 3.4 ? 2 : 3;
  v.rpm = t < 1 ? 0.14 : gas ? (u < 1.8 ? 0.25 + 0.68 * (u / 1.8) : u < 3.4 ? 0.55 + 0.38 * ((u - 1.8) / 1.6) : 0.62 + 0.28 * ((u - 3.4) / 1.6)) : Math.max(0.14, 0.9 - (t - 6) * 0.3);
  v.speed = t < 1 ? 0 : gas ? u * 6 : Math.max(0, 30 - (t - 6) * 9);
  for (const w of v.wheels) w.slip = t > 6.8 && t < 7.9 ? 0.9 : 0;
};

const drive = async (game: GameContext, spec: string, station?: string, seconds = 10): Promise<Level & { ms: number; png: string; parts: Record<string, Level> }> => {
  const car = puppet(spec), fake = { vehicles: { list: () => [car] }, player: { vehicle: car, position: car.position, velocity: car.velocity } };
  const ctx = { rng: game.rng, events: game.events, clock: { time: 0 }, tryGet: (k: string) => fake[k as keyof typeof fake] } as unknown as GameContext;
  const { ac, context, tapMix } = bench(seconds);
  const audio = new AudioEngine(ctx, () => context);
  audio.resume();
  tapMix(audio.bus('master')!);
  const sounds = new VehicleSounds(ctx, audio);
  const deck = station ? new Deck(context, audio.bus('music')!, tunesOf(station), tunesOf(station)[0].barSeconds * 12, 0.7) : null;
  let spent = 0, frames = 0;
  const frame = (t: number): void => {
    const t0 = performance.now();
    script(car, t);
    (ctx.clock as { time: number }).time = t;
    audio.update(STEP);
    sounds.update(STEP);
    deck?.update();
    if (Math.abs(t - 9.2) < STEP / 2) game.events.emit('vehicle:impact', { vehicle: car, other: null, dv: 12, point: new THREE.Vector3(), normal: new THREE.Vector3() });
    spent += performance.now() - t0;
    frames++;
  };
  frame(0);
  for (let t = STEP; t < seconds - STEP; t += STEP) void ac.suspend(t).then(() => { frame(t); return ac.resume(); });
  const out = await ac.startRendering();
  sounds.dispose();
  const parts = {
    idle: measure(out, 0.3, 1), flatOut: measure(out, 1.2, 5.9), coast: measure(out, 6.1, 6.7),
    slide: measure(out, 7, 7.9), horn: measure(out, 8.3, 8.9), crash: measure(out, 9.2, 10),
  };
  return { ...measure(out), ms: +(spent / frames).toFixed(3), png: spectrogram(out), parts };
};

const tunesOf = (id: string): Tune[] => (id in MOODS
  ? [compose(`mood:${id}`, MOODS[id], LOOP)]
  : STATIONS.find((s) => s.def.id === id)!.songs.map((s) => compose(s.title, s.style)));

/** Twelve seconds of every station and two moods, past the intro, with every layer playing. */
const air = async (game: GameContext): Promise<Record<string, Level & { load: number; ms: number }>> => {
  const results: Record<string, Level & { load: number; ms: number }> = {};
  for (const id of [...STATIONS.map((s) => s.def.id), 'chase', 'calm']) {
    const ctx = { rng: game.rng, events: game.events, clock: { time: 0 }, tryGet: () => undefined } as unknown as GameContext;
    const { ac, context, tapMix } = bench(12);
    const audio = new AudioEngine(ctx, () => context);
    audio.resume();
    tapMix(audio.bus('master')!);
    const tunes = tunesOf(id), deck = new Deck(context, audio.bus('music')!, tunes, id in MOODS ? 0 : tunes[0].barSeconds * 12, 0.7);
    let spent = 0, frames = 0;
    const frame = (): void => {
      const t0 = performance.now();
      deck.update();
      spent += performance.now() - t0;
      frames++;
    };
    frame();
    for (let t = STEP; t < 12 - STEP; t += STEP) void ac.suspend(t).then(() => { frame(); return ac.resume(); });
    const t0 = performance.now();
    const out = await ac.startRendering();
    results[id] = { ...measure(out, 0.5), load: +((performance.now() - t0) / 120).toFixed(2), ms: +(spent / frames).toFixed(3) };
  }
  return results;
};

/** Milliseconds to synthesise the whole band once. */
const band = (): number => {
  const r = new Rng('band'), t0 = performance.now();
  for (const def of Object.values(INSTRUMENTS)) def.render(new Float32Array(Math.ceil(def.seconds * BAND_RATE)), () => r.next());
  return +(performance.now() - t0).toFixed(0);
};

/** Audio-thread cost: a steady flat-out car plus four others, rendered as fast as possible. */
const cost = async (game: GameContext): Promise<{ load: number; level: Level }> => {
  const cars = ['marreco', 'gaivota', 'tucunare', 'jumento', 'gaivota'].map((id, i) => {
    const c = puppet(id) as unknown as { id: number; rpm: number; speed: number; position: THREE.Vector3; controls: { throttle: number }; wheels: { slip: number }[] };
    c.id = i + 1; c.rpm = 0.7; c.speed = 25; c.controls.throttle = 1;
    c.position.set(i * 6, 0, i * 4);
    for (const w of c.wheels) w.slip = i === 0 ? 0.5 : 0;
    return c as unknown as Vehicle;
  });
  const fake = { vehicles: { list: () => cars }, player: { vehicle: cars[0], position: cars[0].position, velocity: cars[0].velocity } };
  const ctx = { rng: game.rng, events: game.events, clock: { time: 0 }, tryGet: (k: string) => fake[k as keyof typeof fake] } as unknown as GameContext;
  const { ac, context, tapMix } = bench(20);
  const audio = new AudioEngine(ctx, () => context);
  audio.resume();
  tapMix(audio.bus('master')!);
  const sounds = new VehicleSounds(ctx, audio);
  for (let i = 0; i < 2; i++) { audio.update(STEP); sounds.update(STEP); }
  const t0 = performance.now();
  const out = await ac.startRendering();
  const load = (performance.now() - t0) / 20000;
  sounds.dispose();
  return { load: +(load * 100).toFixed(2), level: measure(out, 1) };
};

/** Milliseconds to synthesise each engine and the slowest sounds, once. */
const synth = (): { engines: Record<string, number>; sounds: Record<string, number>; total: number } => {
  const engines: Record<string, number> = {}, sounds: Record<string, number> = {};
  const r = new Rng('bench');
  let total = 0;
  for (const kind of ['small', 'four', 'six', 'diesel', 'v8', 'turbine'] as Exclude<EngineSound, 'none'>[]) {
    const t0 = performance.now();
    for (const rpm of engineSpeeds(kind, 850, 6200)) renderEngineLoop(kind, rpm, () => r.next());
    total += (engines[kind] = +(performance.now() - t0).toFixed(1));
  }
  for (const def of sfx.all()) {
    const rate = def.seconds > 4 ? 22050 : 32000, out = new Float32Array(Math.ceil(def.seconds * rate)), t0 = performance.now();
    def.render(out, rate, () => r.next());
    const ms = performance.now() - t0;
    total += ms;
    if (ms > 4) sounds[def.id] = +ms.toFixed(1);
  }
  return { engines, sounds, total: +total.toFixed(0) };
};

const sandbox: Sandbox = {
  systems: ['audio'],
  setup(game) {
    Object.assign(window, { __w8: { drive: (spec: string, station?: string) => drive(game, spec, station), cost: () => cost(game), synth, air: () => air(game), band } });
  },
};
export default sandbox;
