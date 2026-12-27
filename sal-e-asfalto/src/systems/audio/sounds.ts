/** Vehicle, people and world sounds, synthesised once when first heard. */
import { sfx, type SfxDef } from '../../contracts';
import {
  Biquad, TAU, between, burst, fadeOut, filtered, normalize, seamless, softClip, strike, tone, type Partial_, type Random,
} from './dsp';

type Render = SfxDef['render'];
const def = (id: string, seconds: number, volume: number, variants: number, render: Render): SfxDef => ({ id, seconds, volume, variants, render });
const loop = (id: string, seconds: number, volume: number, render: Render): SfxDef => ({ id, seconds, volume, loop: true, render });

/** Many tiny noise grains: gravel, sand, dry leaves. */
const grains = (out: Float32Array, rate: number, random: Random, count: number, from: number, to: number, gain: number, lo: number, hi: number): void => {
  for (let i = 0; i < count; i++) {
    burst(out, rate, random, { at: between(random, from, to), gain: gain * between(random, 0.3, 1), decay: between(random, 250, 700), hp: lo, lp: hi });
  }
};
const rings = (out: Float32Array, rate: number, at: number, ...partials: Partial_[]): void => strike(out, rate, at, partials);

// ───────────── tyres, road and wind (loops)
const squeal: Render = (out, rate, random) => {
  seamless(out, rate, 0.15, (tmp) => {
    const bands = ([[930, 30, 1], [1245, 40, 0.65], [1880, 28, 0.3]] as const)
      .map(([f, q, g]) => [new Biquad('bandpass', rate, f, q), g] as const);
    let wobble = 1, aim = 1;
    for (let i = 0; i < tmp.length; i++) {
      if (i % 400 === 0) aim = between(random, 0.55, 1.25);
      wobble += (aim - wobble) * 0.01;
      const n = random() * 2 - 1;
      for (const [f, g] of bands) tmp[i] += f.run(n) * g * wobble;
    }
  });
  softClip(normalize(out, 1), 1.4);
  normalize(out, 0.8);
};
const gravel: Render = (out, rate, random) => {
  seamless(out, rate, 0.12, (tmp) => {
    const low = new Biquad('lowpass', rate, 500), air = new Biquad('bandpass', rate, 2400, 0.6);
    for (let i = 0; i < tmp.length; i++) tmp[i] = low.run(random() * 2 - 1) * 0.5 + air.run(random() * 2 - 1) * 0.35;
    grains(tmp, rate, random, Math.floor(tmp.length / rate * 260), 0, tmp.length / rate, 0.8, 900, 6000);
  });
  normalize(out, 0.8);
};
const roll: Render = (out, rate, random) => {
  seamless(out, rate, 0.2, (tmp) => {
    const a = new Biquad('lowpass', rate, 180), b = new Biquad('lowpass', rate, 320), tread = new Biquad('bandpass', rate, 850, 1.2);
    for (let i = 0; i < tmp.length; i++) {
      const n = random() * 2 - 1;
      tmp[i] = b.run(a.run(n)) * 3 + tread.run(n) * 0.12;
    }
  });
  normalize(out, 0.8);
};
const wind: Render = (out, rate, random) => {
  seamless(out, rate, 0.25, (tmp) => {
    const f = new Biquad('bandpass', rate, 520, 0.6);
    for (let i = 0; i < tmp.length; i++) {
      const t = i / rate;
      if (i % 128 === 0) f.tune(520 + 190 * Math.sin(TAU * t * 0.53) + 90 * Math.sin(TAU * t * 1.31), 0.6);
      tmp[i] = f.run(random() * 2 - 1);
    }
  });
  normalize(out, 0.75);
};
/** Water along a hull. */
const wash: Render = (out, rate, random) => {
  seamless(out, rate, 0.25, (tmp) => {
    const body = new Biquad('lowpass', rate, 1400), foam = new Biquad('highpass', rate, 2600);
    let swell = 1, aim = 1;
    for (let i = 0; i < tmp.length; i++) {
      if (i % 1500 === 0) aim = between(random, 0.5, 1.4);
      swell += (aim - swell) * 0.002;
      const n = random() * 2 - 1;
      tmp[i] = (body.run(n) + foam.run(n) * 0.2) * swell;
    }
    for (let i = 0; i < 40; i++) tone(tmp, rate, { at: between(random, 0, tmp.length / rate), gain: 0.12, f0: between(random, 300, 700), f1: 900, glide: 25, decay: 45, attack: 0.004 });
  });
  normalize(out, 0.75);
};
const fire: Render = (out, rate, random) => {
  seamless(out, rate, 0.2, (tmp) => {
    const roar = new Biquad('lowpass', rate, 420);
    for (let i = 0; i < tmp.length; i++) tmp[i] = roar.run(random() * 2 - 1) * 0.6;
    grains(tmp, rate, random, Math.floor(tmp.length / rate * 45), 0, tmp.length / rate, 1.1, 700, 7000);
  });
  normalize(out, 0.75);
};

// ───────────── horns and siren (loops with whole numbers of cycles)
/** Frequencies must be multiples of 1/seconds so the loop closes. */
const horn = (notes: readonly number[], bright: number): Render => (out, rate) => {
  for (const f of notes) {
    for (let h = 1; h <= 14 && f * h < rate * 0.42; h++) {
      const hz = f * h;
      // A horn's trumpet favours the band around `bright`.
      const amp = (1 / h ** 0.7) * (0.25 + Math.exp(-(((hz - bright) / (bright * 0.8)) ** 2)));
      for (let i = 0; i < out.length; i++) out[i] += Math.sin((TAU * hz * i) / rate + h * h * 0.7) * amp;
    }
  }
  softClip(normalize(out, 1), 1.8);
  normalize(out, 0.8);
};
const siren: Render = (out, rate) => {
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    // One slow rise and fall in 2.4 s: 2280 whole cycles.
    phase += (TAU * (650 + 300 * (1 - Math.cos((TAU * i) / out.length)))) / rate;
    out[i] = Math.sin(phase) + 0.35 * Math.sin(2 * phase) + 0.2 * Math.sin(3 * phase);
  }
  normalize(out, 0.7);
};

// ───────────── knocks, doors, engine extras
const door: Render = (out, rate, random) => {
  tone(out, rate, { gain: 0.9, f0: between(random, 105, 130), f1: 62, decay: 24 });
  burst(out, rate, random, { gain: 0.8, decay: 55, lp: 1700 });
  rings(out, rate, 0.04, [1850, 0.14, 130], [3100, 0.08, 170]);
  burst(out, rate, random, { at: 0.045, gain: 0.35, decay: 70, hp: 800, lp: 4000 });
  normalize(out, 0.85);
};
/** size 0 knock, 1 crunch, 2 wreck with glass. */
const crash = (size: 0 | 1 | 2): Render => (out, rate, random) => {
  tone(out, rate, { gain: 0.75 + 0.2 * size, f0: 140 - 22 * size, f1: 42, glide: 14, decay: 15 - 4.5 * size });
  for (let i = 0; i < 2 + size * 4; i++) {
    burst(out, rate, random, {
      at: i ? between(random, 0.005, 0.07 + 0.2 * size) : 0, gain: between(random, 0.45, 0.95), decay: between(random, 18, 42) - size * 5,
      hp: between(random, 180, 800), lp: between(random, 2200, 6000),
    });
  }
  for (let i = 0; i < 2 + size * 2; i++) {
    rings(out, rate, between(random, 0, 0.02 + 0.1 * size), [between(random, 240, 700), 0.22, between(random, 16, 30) - size * 4], [between(random, 900, 2600), 0.13, between(random, 20, 40)]);
  }
  if (size === 2) for (let i = 0; i < 46; i++) rings(out, rate, between(random, 0.04, 0.9), [between(random, 3200, 9500), between(random, 0.03, 0.13), between(random, 35, 100)]);
  if (size) for (let i = 0; i < 14 * size; i++) burst(out, rate, random, { at: between(random, 0.08, 0.3 + 0.35 * size), gain: between(random, 0.05, 0.2), decay: 130, hp: 1400 });
  softClip(out, 1.5);
  normalize(out, 0.95);
  fadeOut(out, rate, 0.06);
};
const shift: Render = (out, rate, random) => {
  burst(out, rate, random, { gain: 0.6, decay: 75, lp: 1100 });
  tone(out, rate, { gain: 0.6, f0: 190, f1: 85, decay: 45 });
  normalize(out, 0.7);
};
const pop: Render = (out, rate, random) => {
  burst(out, rate, random, { gain: 1, decay: between(random, 40, 65), lp: between(random, 1200, 3200) });
  tone(out, rate, { gain: 0.7, f0: between(random, 110, 160), f1: 55, decay: 35 });
  softClip(out, 2);
  normalize(out, 0.85);
};
const starter: Render = (out, rate, random) => {
  for (let i = 0; i < 6; i++) {
    const at = i * 0.095 + between(random, 0, 0.012);
    tone(out, rate, { at, gain: 0.45, f0: 90, f1: 55, decay: 30 });
    burst(out, rate, random, { at, gain: 0.3, decay: 32, hp: 300, lp: 1500 });
  }
  tone(out, rate, { gain: 0.1, f0: 230, f1: 330, glide: 3, decay: 2.6, attack: 0.05 });
  // It catches.
  burst(out, rate, random, { at: 0.6, gain: 0.85, decay: 9, attack: 0.02, lp: 550 });
  tone(out, rate, { at: 0.6, gain: 0.7, f0: 74, f1: 46, decay: 7, attack: 0.02 });
  normalize(out, 0.8);
};
const thump: Render = (out, rate, random) => {
  tone(out, rate, { gain: 1, f0: 95, f1: 42, decay: 15 });
  burst(out, rate, random, { gain: 0.6, decay: 25, lp: 700 });
  rings(out, rate, 0.05, [590, 0.12, 30]);
  normalize(out, 0.9);
};
const splash: Render = (out, rate, random) => {
  burst(out, rate, random, { gain: 0.9, decay: 3.8, attack: 0.025, lp: 5200 });
  burst(out, rate, random, { gain: 0.8, decay: 2.4, lp: 850 });
  for (let i = 0; i < 28; i++) tone(out, rate, { at: between(random, 0.1, 1.1), gain: 0.1, f0: between(random, 300, 850), f1: 950, glide: 30, decay: 45, attack: 0.004 });
  normalize(out, 0.9);
  fadeOut(out, rate, 0.2);
};

// ───────────── blasts
const boom: Render = (out, rate, random) => {
  tone(out, rate, { gain: 1.1, f0: 78, f1: 27, glide: 3, decay: 2.1, attack: 0.004 });
  const lp = new Biquad('lowpass', rate, 5000);
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    if (i % 64 === 0) lp.tune(170 + 4200 * Math.exp(-t * 3.2));
    out[i] += lp.run(random() * 2 - 1) * 1.25 * Math.exp(-t * 2.3);
  }
  for (let i = 0; i < 55; i++) burst(out, rate, random, { at: between(random, 0.12, 1.8), gain: between(random, 0.04, 0.2), decay: between(random, 70, 180), hp: between(random, 300, 2000) });
  softClip(out, 2.2);
  normalize(out, 0.98);
  fadeOut(out, rate, 0.5);
};
const firework: Render = (out, rate, random) => {
  let phase = 0;
  const top = between(random, 1300, 1800);
  for (let i = 0; i < 0.56 * rate; i++) {
    const u = i / (0.56 * rate);
    phase += (TAU * (520 + (top - 520) * u)) / rate;
    out[i] = Math.sin(phase) * 0.14 * Math.sin(Math.PI * u);
  }
  burst(out, rate, random, { at: 0.62, gain: 1, decay: 9, lp: 3200 });
  tone(out, rate, { at: 0.62, gain: 0.8, f0: 115, f1: 40, decay: 8 });
  for (let i = 0; i < 80; i++) rings(out, rate, between(random, 0.75, 1.85), [between(random, 2200, 8000), between(random, 0.04, 0.16), 160]);
  normalize(out, 0.9);
  fadeOut(out, rate, 0.3);
};

// ───────────── footsteps: a heel, then a toe
interface Step {
  thump: number; low: number;
  /** Hard contact: gain and colour. */ click?: number; hp?: number; lp?: number;
  /** A dragging scuff. */ soft?: number;
  /** Loose bits under the sole. */ grain?: number;
  ring?: readonly Partial_[];
}
const STEPS: Record<string, Step> = {
  asphalt: { thump: 0.55, low: 100, click: 0.8, hp: 800, lp: 4200, grain: 6 },
  concrete: { thump: 0.45, low: 120, click: 1, hp: 1300, lp: 6000 },
  cobble: { thump: 0.5, low: 130, click: 0.8, hp: 900, lp: 5000, ring: [[830, 0.2, 65], [1680, 0.11, 85]] },
  sand: { thump: 0.25, low: 72, soft: 0.9, lp: 2000, hp: 250 },
  wetsand: { thump: 0.45, low: 75, soft: 0.6, lp: 1100, hp: 150 },
  grass: { thump: 0.25, low: 85, soft: 0.45, lp: 7000, hp: 2300, grain: 22 },
  dirt: { thump: 0.45, low: 90, click: 0.35, hp: 300, lp: 2500, grain: 24 },
  mud: { thump: 0.55, low: 70, soft: 0.8, lp: 650, hp: 90, ring: [[300, 0.15, 30]] },
  salt: { thump: 0.25, low: 110, soft: 0.25, lp: 9000, hp: 3000, grain: 46 },
  rock: { thump: 0.5, low: 140, click: 0.9, hp: 1000, lp: 5200, ring: [[1220, 0.14, 90]], grain: 8 },
  wood: { thump: 0.5, low: 130, click: 0.45, hp: 600, lp: 3500, ring: [[178, 0.55, 34], [415, 0.34, 45], [930, 0.14, 70]] },
  metal: { thump: 0.3, low: 150, click: 0.5, hp: 1500, lp: 6000, ring: [[540, 0.34, 20], [1310, 0.28, 24], [2170, 0.2, 32]] },
  interior: { thump: 0.55, low: 110, click: 0.35, hp: 500, lp: 2800, ring: [[240, 0.2, 55]] },
  water: { thump: 0.2, low: 90, soft: 0.9, lp: 4200, hp: 500 },
};
const step = (s: Step): Render => (out, rate, random) => {
  for (const [at, weight] of [[0, 1], [between(random, 0.045, 0.07), 0.55]] as const) {
    tone(out, rate, { at, gain: s.thump * weight, f0: s.low * between(random, 0.9, 1.15), f1: s.low * 0.6, decay: 46 });
    if (s.click) burst(out, rate, random, { at, gain: s.click * weight, decay: between(random, 110, 170), hp: s.hp, lp: s.lp });
    if (s.soft) burst(out, rate, random, { at, gain: s.soft * weight, decay: between(random, 28, 40), attack: 0.018, hp: s.hp, lp: s.lp });
    if (s.ring) strike(out, rate, at, s.ring, weight * between(random, 0.7, 1.1));
  }
  if (s.grain) grains(out, rate, random, s.grain, 0, 0.13, 0.5, 1200, 7500);
  if (s === STEPS.water) for (let i = 0; i < 7; i++) tone(out, rate, { at: between(random, 0.02, 0.14), gain: 0.1, f0: between(random, 400, 800), f1: 1100, glide: 40, decay: 60, attack: 0.003 });
  normalize(out, 0.75);
  fadeOut(out, rate, 0.02);
};

// ───────────── hits, shots and breaking things
const punch: Render = (out, rate, random) => {
  tone(out, rate, { gain: 0.9, f0: between(random, 150, 190), f1: 58, decay: 32 });
  burst(out, rate, random, { gain: 0.75, decay: 55, lp: 1500 });
  burst(out, rate, random, { gain: 0.4, decay: 100, hp: 2000, lp: 5500 });
  normalize(out, 0.85);
};
const flesh: Render = (out, rate, random) => {
  tone(out, rate, { gain: 0.8, f0: 120, f1: 50, decay: 30 });
  burst(out, rate, random, { gain: 0.8, decay: between(random, 35, 55), lp: 900 });
  normalize(out, 0.8);
};
const ricochet: Render = (out, rate, random) => {
  burst(out, rate, random, { gain: 0.8, decay: 130, hp: 1500 });
  tone(out, rate, { gain: 0.25, f0: between(random, 2600, 3300), f1: 900, glide: 6, decay: 9 });
  rings(out, rate, 0, [between(random, 1200, 1600), 0.3, 20], [between(random, 2100, 2600), 0.18, 28]);
  normalize(out, 0.75);
};
const swing: Render = (out, rate, random) => {
  const f = new Biquad('bandpass', rate, 500, 1.6);
  for (let i = 0; i < out.length; i++) {
    const u = i / out.length;
    if (i % 64 === 0) f.tune(420 + 1500 * Math.sin(Math.PI * u), 1.6);
    out[i] = f.run(random() * 2 - 1) * Math.sin(Math.PI * u) ** 2;
  }
  normalize(out, 0.6);
};
const shot = (crack: number, body: number, tail: number): Render => (out, rate, random) => {
  burst(out, rate, random, { gain: 1, decay: crack, hp: 450, lp: 8500 });
  tone(out, rate, { gain: 0.9, f0: body * between(random, 0.95, 1.1), f1: body * 0.32, decay: crack * 0.6 });
  burst(out, rate, random, { gain: 0.3, decay: tail, lp: 1500 });
  softClip(out, 1.8);
  normalize(out, 0.95);
  fadeOut(out, rate, 0.05);
};
const smash = (low: number, high: number, decay: number, shards: number, noise: number): Render => (out, rate, random) => {
  burst(out, rate, random, { gain: 0.8, decay: noise, hp: low * 0.6, lp: high });
  for (let i = 0; i < shards; i++) rings(out, rate, between(random, 0, 0.2), [between(random, low, high), between(random, 0.1, 0.35), between(random, decay * 0.6, decay * 1.6)]);
  for (let i = 0; i < 8; i++) burst(out, rate, random, { at: between(random, 0.04, 0.25), gain: between(random, 0.1, 0.4), decay: 90, hp: low, lp: high });
  normalize(out, 0.85);
  fadeOut(out, rate, 0.05);
};
const gush: Render = (out, rate, random) => {
  burst(out, rate, random, { gain: 0.8, decay: 2, attack: 0.06, hp: 500, lp: 5000 });
  burst(out, rate, random, { gain: 0.5, decay: 3, lp: 700 });
  normalize(out, 0.8);
  fadeOut(out, rate, 0.3);
};
/** The short hiss and blips of a dial between stations. */
const tuning: Render = (out, rate, random) => {
  const f = new Biquad('bandpass', rate, 2000, 2);
  for (let i = 0; i < out.length; i++) {
    const u = i / out.length;
    if (i % 64 === 0) f.tune(900 + 2800 * Math.abs(Math.sin(u * 9)), 2);
    out[i] = f.run(random() * 2 - 1) * (random() < 0.002 ? 3 : 1) * Math.sin(Math.PI * u);
  }
  filtered(out, new Biquad('highpass', rate, 400));
  normalize(out, 0.5);
};

sfx.add(
  loop('veh_squeal', 1.3, 0.55, squeal),
  loop('veh_gravel', 1.3, 0.55, gravel),
  loop('veh_roll', 2, 0.5, roll),
  loop('veh_wind', 2.2, 0.4, wind),
  loop('veh_water', 2.4, 0.55, wash),
  loop('veh_fire', 1.8, 0.5, fire),
  loop('veh_horn_small', 0.5, 0.45, horn([524, 660], 1900)),
  loop('veh_horn_car', 0.5, 0.45, horn([404, 508], 1600)),
  loop('veh_horn_truck', 0.5, 0.6, horn([148, 186, 222], 900)),
  loop('veh_horn_bike', 0.5, 0.4, horn([712], 2400)),
  loop('veh_horn_boat', 0.5, 0.6, horn([98, 124], 600)),
  loop('veh_siren', 2.4, 0.4, siren),
  def('veh_door', 0.3, 0.7, 3, door),
  def('veh_crash_small', 0.4, 0.8, 3, crash(0)),
  def('veh_crash_mid', 0.9, 0.95, 3, crash(1)),
  def('veh_crash_big', 1.8, 1, 3, crash(2)),
  def('veh_shift', 0.14, 0.3, 2, shift),
  def('veh_pop', 0.18, 0.45, 4, pop),
  def('veh_start', 1.1, 0.6, 2, starter),
  def('veh_land', 0.45, 0.8, 2, thump),
  def('veh_splash', 1.6, 0.9, 2, splash),
  def('boom', 2.8, 1, 2, boom),
  def('firework', 2.2, 0.8, 3, firework),
  ...Object.entries(STEPS).map(([surface, s]) => def(`step_${surface}`, 0.22, 0.5, 4, step(s))),
  def('hit_punch', 0.2, 0.7, 3, punch),
  def('hit_body', 0.2, 0.7, 3, flesh),
  def('hit_metal', 0.45, 0.55, 3, ricochet),
  def('swing', 0.22, 0.4, 3, swing),
  def('gun_pistol', 0.5, 0.8, 3, shot(42, 180, 9)),
  def('gun_smg', 0.35, 0.65, 3, shot(65, 210, 13)),
  def('gun_shotgun', 0.9, 1, 2, shot(18, 120, 5)),
  def('gun_rifle', 0.85, 0.95, 2, shot(30, 150, 4.5)),
  def('break_wood', 0.55, 0.7, 3, smash(220, 2800, 40, 6, 28)),
  def('break_glass', 0.9, 0.7, 3, smash(2400, 9500, 25, 30, 18)),
  def('break_metal', 0.8, 0.65, 3, smash(300, 2400, 12, 8, 30)),
  def('break_soft', 0.35, 0.6, 3, smash(150, 900, 50, 3, 30)),
  def('break_water', 1.8, 0.7, 2, gush),
  def('radio_static', 0.3, 0.5, 3, tuning),
);
