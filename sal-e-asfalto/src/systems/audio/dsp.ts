/** Offline synthesis helpers. They only fill plain arrays, so they also run in Node. */
export const TAU = Math.PI * 2;
export type Random = () => number;

export const between = (random: Random, a: number, b: number): number => a + (b - a) * random();

/** RBJ biquad for colouring noise and making resonances. */
export class Biquad {
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;

  constructor(private readonly type: 'lowpass' | 'highpass' | 'bandpass', private readonly rate: number, freq: number, q = Math.SQRT1_2) {
    this.tune(freq, q);
  }

  tune(freq: number, q = Math.SQRT1_2): void {
    const w = (TAU * Math.min(freq, this.rate * 0.45)) / this.rate;
    const cos = Math.cos(w), alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
    if (this.type === 'bandpass') {
      this.b0 = alpha / a0; this.b1 = 0; this.b2 = -alpha / a0;
    } else {
      const k = this.type === 'lowpass' ? 1 - cos : 1 + cos;
      this.b0 = this.b2 = k / 2 / a0; this.b1 = (this.type === 'lowpass' ? k : -k) / a0;
    }
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

export const filtered = (buf: Float32Array, f: Biquad): Float32Array => {
  for (let i = 0; i < buf.length; i++) buf[i] = f.run(buf[i]);
  return buf;
};

/** Adds `input` through a filter into `out` as if the input repeated forever: settle on one pass, keep the second. */
export const addPeriodic = (out: Float32Array, input: Float32Array, f: Biquad, gain: number): void => {
  for (let i = 0; i < input.length; i++) f.run(input[i]);
  for (let i = 0; i < input.length; i++) out[i] += f.run(input[i]) * gain;
};

export const peakOf = (buf: Float32Array): number => {
  let p = 0;
  for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > p) p = a; }
  return p;
};
export const rmsOf = (buf: Float32Array): number => {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / Math.max(1, buf.length));
};
export const scale = (buf: Float32Array, k: number): Float32Array => {
  for (let i = 0; i < buf.length; i++) buf[i] *= k;
  return buf;
};
export const normalize = (buf: Float32Array, peak = 0.9): Float32Array => {
  const p = peakOf(buf);
  return p > 0 ? scale(buf, peak / p) : buf;
};
export const softClip = (buf: Float32Array, drive: number): Float32Array => {
  const k = Math.tanh(drive);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh(buf[i] * drive) / k;
  return buf;
};
export const fadeOut = (buf: Float32Array, rate: number, seconds: number): Float32Array => {
  const m = Math.min(buf.length, Math.floor(seconds * rate));
  for (let i = 0; i < m; i++) buf[buf.length - 1 - i] *= i / m;
  return buf;
};

export interface Burst { at?: number; gain: number; /** 1/s */ decay: number; attack?: number; lp?: number; hp?: number }
/** Adds noise under an exponential envelope; `lp` and `hp` colour it. */
export const burst = (out: Float32Array, rate: number, random: Random, o: Burst): void => {
  const lp = o.lp ? new Biquad('lowpass', rate, o.lp) : null, hp = o.hp ? new Biquad('highpass', rate, o.hp) : null;
  const start = Math.floor((o.at ?? 0) * rate);
  const end = Math.min(out.length, start + Math.ceil((7 / o.decay + (o.attack ?? 0)) * rate));
  for (let i = start; i < end; i++) {
    const t = (i - start) / rate;
    let x = random() * 2 - 1;
    if (lp) x = lp.run(x);
    if (hp) x = hp.run(x);
    out[i] += x * o.gain * Math.exp(-t * o.decay) * (o.attack ? Math.min(1, t / o.attack) : 1);
  }
};

export interface Tone { at?: number; gain: number; f0: number; f1?: number; /** how fast f0 becomes f1, 1/s */ glide?: number; decay: number; attack?: number }
/** Adds a sine that glides from f0 to f1 and dies away. */
export const tone = (out: Float32Array, rate: number, o: Tone): void => {
  const f1 = o.f1 ?? o.f0, glide = o.glide ?? 18;
  const start = Math.floor((o.at ?? 0) * rate);
  const end = Math.min(out.length, start + Math.ceil((7 / o.decay + (o.attack ?? 0)) * rate));
  let phase = 0;
  for (let i = start; i < end; i++) {
    const t = (i - start) / rate;
    phase += (TAU * (f1 + (o.f0 - f1) * Math.exp(-t * glide))) / rate;
    out[i] += Math.sin(phase) * o.gain * Math.exp(-t * o.decay) * (o.attack ? Math.min(1, t / o.attack) : 1);
  }
};

export type Partial_ = readonly [hz: number, gain: number, decay: number];
/** Struck metal, wood, glass or a bell: damped partials. */
export const strike = (out: Float32Array, rate: number, at: number, partials: readonly Partial_[], gain = 1): void => {
  for (const [hz, g, decay] of partials) {
    if (hz >= rate * 0.45) continue;
    tone(out, rate, { at, gain: g * gain, f0: hz, decay, attack: 0.001 });
  }
};

/** A loop without a click: render a little extra and cross-fade that tail into the head. */
export const seamless = (out: Float32Array, rate: number, overlap: number, fill: (tmp: Float32Array) => void): void => {
  const n = out.length, m = Math.min(n, Math.floor(overlap * rate));
  const tmp = new Float32Array(n + m);
  fill(tmp);
  out.set(tmp.subarray(0, n));
  for (let i = 0; i < m; i++) {
    const k = ((i / m) * Math.PI) / 2;
    out[i] = tmp[i] * Math.sin(k) + tmp[n + i] * Math.cos(k);
  }
};
