/** Ambience: the looping beds of a place and the calls that come out of them. */
import { sfx, type SfxDef } from '../../contracts';
import { Biquad, TAU, between, burst, fadeOut, normalize, seamless, strike, tone, type Random } from './dsp';

type Render = SfxDef['render'];
const bed = (id: string, seconds: number, volume: number, render: Render): SfxDef => ({ id, seconds, volume, loop: true, bus: 'ambience', render });
const call = (id: string, seconds: number, volume: number, variants: number, render: Render): SfxDef => ({ id, seconds, volume, variants, bus: 'ambience', render });

/** Traffic far off, a murmur, now and then somebody passing. */
const city: Render = (out, rate, random) => {
  seamless(out, rate, 0.8, (tmp) => {
    const a = new Biquad('lowpass', rate, 260), b = new Biquad('lowpass', rate, 420), crowd = new Biquad('bandpass', rate, 640, 0.9);
    for (let i = 0; i < tmp.length; i++) {
      const t = i / rate, n = random() * 2 - 1;
      tmp[i] = b.run(a.run(n)) * 3.2 * (0.82 + 0.18 * Math.sin((TAU * t) / 4)) + crowd.run(n) * 0.09 * (0.6 + 0.4 * Math.sin(TAU * t * 0.375));
    }
    for (let k = 0; k < 3; k++) {
      const start = Math.floor(between(random, 0, 6) * rate), len = between(random, 1.5, 2.5) * rate;
      const f = new Biquad('bandpass', rate, 600, 1.2);
      for (let i = 0; i < len && start + i < tmp.length; i++) {
        const u = i / len;
        if (i % 64 === 0) f.tune(760 - 420 * u, 1.2);
        tmp[start + i] += f.run(random() * 2 - 1) * 0.5 * Math.sin(Math.PI * u) ** 2;
      }
    }
  });
  normalize(out, 0.7);
};
/** Two waves in twelve seconds: swell, break, hiss back. */
const sea: Render = (out, rate, random) => {
  const span = out.length / rate;
  seamless(out, rate, 1, (tmp) => {
    const surf = new Biquad('lowpass', rate, 800), roar = new Biquad('lowpass', rate, 190), hiss = new Biquad('highpass', rate, 2600);
    for (let i = 0; i < tmp.length; i++) {
      const t = i / rate;
      let swell = 0, foam = 0;
      for (const [at, size] of [[2.4, 1], [8.1, 0.72]] as const) {
        const d = ((((t - at + 2.4) % span) + span) % span) - 2.4;
        if (d < 0) swell = Math.max(swell, size * ((d + 2.4) / 2.4) ** 2);
        else {
          swell = Math.max(swell, size * Math.exp(-d * 0.9));
          foam = Math.max(foam, size * Math.exp(-d * 0.55) * Math.min(1, d * 4));
        }
      }
      if (i % 64 === 0) surf.tune(260 + 2600 * swell);
      const n = random() * 2 - 1;
      tmp[i] = surf.run(n) * swell + hiss.run(n) * foam * 0.2 + roar.run(n) * 0.55;
    }
  });
  normalize(out, 0.8);
};
const crickets: Render = (out, rate, random) => {
  const span = out.length / rate, len = Math.floor(0.013 * rate);
  for (let c = 0; c < 5; c++) {
    const hz = between(random, 3900, 5200), gain = between(random, 0.12, 0.35), pulses = 3 + Math.floor(random() * 3);
    const period = span / Math.round(span / between(random, 0.45, 1.1)), offset = random() * period;
    for (let k = 0; k * period < span - 0.01; k++) {
      for (let p = 0; p < pulses; p++) {
        const start = Math.floor((offset + k * period + p * 0.023) * rate);
        for (let i = 0; i < len; i++) out[(start + i) % out.length] += Math.sin((TAU * hz * i) / rate) * Math.sin((Math.PI * i) / len) * gain;
      }
    }
  }
  normalize(out, 0.6);
};
const frogs: Render = (out, rate, random) => {
  const span = out.length / rate;
  for (let c = 0; c < 4; c++) {
    const pitch = between(random, 85, 150), formant = between(random, 700, 1700), gain = between(random, 0.3, 0.8);
    const period = span / (2 + Math.floor(random() * 4)), offset = random() * period;
    for (let k = 0; k * period < span - 0.01; k++) {
      const start = Math.floor((offset + k * period) * rate), len = Math.floor(between(random, 0.12, 0.28) * rate);
      const f = new Biquad('bandpass', rate, formant, 6);
      for (let i = 0; i < len; i++) out[(start + i) % out.length] += f.run(((i * pitch) / rate) % 1 - 0.5) * Math.sin((Math.PI * i) / len) * gain * 3;
    }
  }
  normalize(out, 0.6);
};
const rain: Render = (out, rate, random) => {
  seamless(out, rate, 0.3, (tmp) => {
    const hp = new Biquad('highpass', rate, 900), lp = new Biquad('lowpass', rate, 8000), roof = new Biquad('lowpass', rate, 500);
    for (let i = 0; i < tmp.length; i++) {
      const n = random() * 2 - 1;
      tmp[i] = lp.run(hp.run(n)) * 0.45 + roof.run(n) * 0.35;
    }
    const seconds = tmp.length / rate;
    for (let i = 0; i < seconds * 220; i++) burst(tmp, rate, random, { at: between(random, 0, seconds), gain: between(random, 0.1, 0.7), decay: 900, hp: 1500 });
  });
  normalize(out, 0.7);
};
const breeze: Render = (out, rate, random) => {
  const span = out.length / rate;
  seamless(out, rate, 0.6, (tmp) => {
    const f = new Biquad('bandpass', rate, 400, 0.8);
    for (let i = 0; i < tmp.length; i++) {
      const u = (TAU * i) / rate / span;
      if (i % 128 === 0) f.tune(400 + 150 * Math.sin(u * 2) + 80 * Math.sin(u * 5), 0.8);
      tmp[i] = f.run(random() * 2 - 1) * (0.7 + 0.3 * Math.sin(u * 3 + 1));
    }
  });
  normalize(out, 0.7);
};

/** A sweep of one bird's voice, with an optional trill. */
const chirp = (out: Float32Array, rate: number, at: number, dur: number, f0: number, f1: number, gain: number, trill = 0): void => {
  const start = Math.floor(at * rate), n = Math.floor(dur * rate);
  let phase = 0;
  for (let i = 0; i < n && start + i < out.length; i++) {
    const u = i / n;
    phase += (TAU * (f0 + (f1 - f0) * u + trill * Math.sin((TAU * 28 * i) / rate))) / rate;
    out[start + i] += Math.sin(phase) * Math.sin(Math.PI * u) * gain;
  }
};
const bird: Render = (out, rate, random) => {
  const kind = Math.floor(random() * 4), up = between(random, 0.85, 1.2);
  if (kind === 0) for (let k = 0; k < 4 + Math.floor(random() * 4); k++) chirp(out, rate, k * 0.14, 0.075, 2600 * up, 4800 * up, 0.8);
  else if (kind === 1) chirp(out, rate, 0, between(random, 0.4, 0.8), 4200 * up, 3900 * up, 0.7, 700);
  else if (kind === 2) for (const at of [0, 0.66]) { chirp(out, rate, at, 0.2, 3100 * up, 3180 * up, 0.8); chirp(out, rate, at + 0.26, 0.3, 2480 * up, 2420 * up, 0.8); }
  else for (let k = 0; k < 6; k++) chirp(out, rate, k * 0.095, 0.085, (5000 - k * 340) * up, (3900 - k * 300) * up, 0.75);
  normalize(out, 0.5);
};
const gull: Render = (out, rate, random) => {
  const base = between(random, 850, 1100), cries = 2 + Math.floor(random() * 3);
  let at = 0;
  for (let k = 0; k < cries; k++) {
    const dur = between(random, 0.14, 0.26), start = Math.floor(at * rate), n = Math.floor(dur * rate);
    let phase = 0;
    for (let i = 0; i < n && start + i < out.length; i++) {
      const u = i / n;
      phase += (TAU * base * (1 + 0.55 * Math.sin(Math.PI * Math.min(1, u * 1.6)) - 0.2 * u)) / rate;
      const voice = Math.sin(phase) + 0.55 * Math.sin(2 * phase) + 0.3 * Math.sin(3 * phase);
      out[start + i] += voice * Math.sin(Math.PI * u) ** 0.6 * (0.8 + 0.2 * Math.sin((TAU * 55 * i) / rate)) * (1 - 0.14 * k);
    }
    at += dur + between(random, 0.04, 0.12);
  }
  normalize(out, 0.55);
};
const dog: Render = (out, rate, random) => {
  const f = between(random, 320, 450);
  for (const at of [0, between(random, 0.24, 0.34)]) {
    tone(out, rate, { at, gain: 0.7, f0: f, f1: f * 0.55, glide: 14, decay: 17, attack: 0.008 });
    tone(out, rate, { at, gain: 0.4, f0: f * 2.1, f1: f * 1.1, glide: 14, decay: 22, attack: 0.008 });
    burst(out, rate, random, { at, gain: 0.45, decay: 30, attack: 0.008, hp: 500, lp: 2200 });
  }
  normalize(out, 0.6);
};
const farHorn: Render = (out, rate, random) => {
  const f = between(random, 340, 420);
  for (const [at, dur] of [[0, 0.16], [0.24, 0.3]] as const) {
    const start = Math.floor(at * rate), n = Math.floor(dur * rate);
    for (let i = 0; i < n; i++) out[start + i] += (Math.sin((TAU * f * i) / rate) + Math.sin((TAU * f * 1.26 * i) / rate)) * Math.min(1, i / 300, (n - i) / 300);
  }
  normalize(out, 0.35);
};
/** A church bell, struck twice. */
const bell: Render = (out, rate) => {
  for (const at of [0, 1.8]) {
    strike(out, rate, at, [[131, 0.5, 0.9], [262, 1, 1.1], [314, 0.6, 1.3], [393, 0.35, 1.6], [524, 0.8, 1.7], [660, 0.25, 2.2], [788, 0.2, 2.6], [1050, 0.12, 3]]);
  }
  normalize(out, 0.7);
  fadeOut(out, rate, 1);
};
const thunder: Render = (out, rate, random) => {
  const a = new Biquad('lowpass', rate, 420), b = new Biquad('lowpass', rate, 160);
  const swells = [0, between(random, 0.3, 1), between(random, 1.2, 2.2)].map((at) => [at, between(random, 0.5, 1)] as const);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, n = random() * 2 - 1;
    let env = 0;
    for (const [at, size] of swells) if (t >= at) env = Math.max(env, size * Math.exp(-(t - at) * 1.3) * Math.min(1, (t - at) * 9));
    out[i] = (a.run(n) * 0.5 + b.run(n) * 2.2) * env;
  }
  normalize(out, 0.9);
  fadeOut(out, rate, 0.8);
};
const owl: Render = (out, rate, random) => {
  const f = between(random, 350, 420);
  tone(out, rate, { gain: 0.8, f0: f * 1.04, f1: f, glide: 8, decay: 8, attack: 0.07 });
  tone(out, rate, { at: 0.5, gain: 1, f0: f, f1: f * 0.94, glide: 3, decay: 4.5, attack: 0.08 });
  normalize(out, 0.45);
};

sfx.add(
  bed('amb_city', 8, 0.55, city),
  bed('amb_sea', 12, 0.65, sea),
  bed('amb_crickets', 6, 0.22, crickets),
  bed('amb_frogs', 6, 0.25, frogs),
  bed('amb_rain', 4, 0.7, rain),
  bed('amb_wind', 7, 0.45, breeze),
  call('amb_bird', 1.4, 0.35, 8, bird),
  call('amb_gull', 1.2, 0.45, 4, gull),
  call('amb_dog', 0.8, 0.35, 3, dog),
  call('amb_horn', 0.6, 0.3, 2, farHorn),
  call('amb_bell', 4.5, 0.4, 1, bell),
  call('amb_thunder', 4.5, 0.9, 3, thunder),
  call('amb_owl', 1.4, 0.4, 2, owl),
);
