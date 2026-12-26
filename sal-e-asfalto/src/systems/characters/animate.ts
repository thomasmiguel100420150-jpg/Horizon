/** Procedural animation of the stand-in figure from what the character is doing. */
import type { BoneName, Character, GestureId } from '../../contracts';
import { clamp01, damp, lerp } from '../../core/math';
import type { CharacterImpl } from './character';
import { CATCH, ROLL } from './climb';
import { BONES, type Figure } from './figure';

const AT = Object.fromEntries(BONES.map((n, i) => [n, i * 3])) as Record<BoneName, number>;
const want = new Float32Array(BONES.length * 3);
/** Extra height of the hips above their rest. */
let drop = 0;

const set = (bone: BoneName, x: number, y = 0, z = 0): void => {
  const i = AT[bone];
  want[i] = x; want[i + 1] = y; want[i + 2] = z;
};
const add = (bone: BoneName, x: number, y = 0, z = 0): void => {
  const i = AT[bone];
  want[i] += x; want[i + 1] += y; want[i + 2] += z;
};
/** Mirrored pairs: positive z spreads a limb away from the body on both sides. */
const arms = (x: number, elbow: number, spread = 0.09): void => {
  set('upperarm_l', x, 0, spread); set('upperarm_r', x, 0, -spread);
  set('forearm_l', elbow); set('forearm_r', elbow);
};
const legs = (x: number, knee: number, spread = 0): void => {
  set('thigh_l', x, 0, spread); set('thigh_r', x, 0, -spread);
  set('shin_l', knee); set('shin_r', knee);
  set('foot_l', -(x + knee) * 0.5); set('foot_r', -(x + knee) * 0.5);
};

const stand = (t: number): void => {
  set('chest', Math.sin(t * 1.7) * 0.015);
  arms(0.02, -0.14);
};

const gait = (f: Figure, speed: number, dt: number): void => {
  const run = clamp01((speed - 3.6) / 2.6);
  f.phase = (f.phase + (dt * Math.PI * speed) / lerp(0.68, 1.55, clamp01((speed - 1) / 5.4))) % (Math.PI * 2);
  const amp = lerp(0.42, 0.95, clamp01((speed - 1.5) / 4.9)) * clamp01(speed / 1.2);
  const s = Math.sin(f.phase), k = Math.cos(f.phase);
  set('thigh_l', -s * amp - run * 0.15); set('thigh_r', s * amp - run * 0.15);
  set('shin_l', amp * (0.15 + Math.max(0, k) * (1.1 + run))); set('shin_r', amp * (0.15 + Math.max(0, -k) * (1.1 + run)));
  set('upperarm_l', s * amp * 0.85, 0, 0.11); set('upperarm_r', -s * amp * 0.85, 0, -0.11);
  const elbow = -(0.2 + amp * 0.3 + run * 1.05);
  set('forearm_l', elbow); set('forearm_r', elbow);
  set('spine', 0.015 * speed + run * 0.08, -s * amp * 0.14);
  set('head', -run * 0.08, s * amp * 0.07);
  drop = (Math.abs(k) - 0.6) * 0.06 * amp - run * 0.02;
};

const crouch = (w: number): void => {
  drop -= 0.36 * w;
  add('thigh_l', -1.25 * w); add('thigh_r', -1.25 * w);
  add('shin_l', 1.9 * w); add('shin_r', 1.9 * w);
  add('foot_l', -0.6 * w); add('foot_r', -0.6 * w);
  add('spine', 0.45 * w); add('head', -0.3 * w);
  add('upperarm_l', -0.35 * w); add('upperarm_r', -0.35 * w);
  add('forearm_l', -0.6 * w); add('forearm_r', -0.6 * w);
};

const swim = (speed: number, t: number): void => {
  if (speed > 0.45) {
    set('hips', 1.2); drop = 0.22;
    set('head', -0.95);
    const p = t * 4.6;
    set('upperarm_l', -1.7 + Math.sin(p) * 1.3, 0, 0.3 + Math.cos(p) * 0.25);
    set('upperarm_r', -1.7 - Math.sin(p) * 1.3, 0, -0.3 + Math.cos(p) * 0.25);
    set('forearm_l', -0.3); set('forearm_r', -0.3);
    set('thigh_l', Math.sin(t * 9) * 0.35); set('thigh_r', -Math.sin(t * 9) * 0.35);
    set('shin_l', 0.25); set('shin_r', 0.25);
  } else {
    set('hips', 0.15);
    arms(-0.55 + Math.sin(t * 3) * 0.2, -0.5, 1.05 + Math.sin(t * 3 + 1) * 0.2);
    set('thigh_l', -0.45 + Math.sin(t * 4) * 0.4); set('thigh_r', -0.45 - Math.sin(t * 4) * 0.4);
    set('shin_l', 0.9); set('shin_r', 0.9);
  }
};

const seated = (c: Character, t: number): void => {
  const pose = c.vehicle?.spec.seats[c.seat]?.pose ?? 'car';
  if (pose === 'stand') return stand(t);
  if (pose === 'moto' || pose === 'jetski') {
    legs(-1.15, 1.25, 0.2);
    arms(-1.2, -0.15, 0.12);
    set('spine', 0.42); set('head', -0.3);
  } else if (pose === 'bicycle') {
    const p = t * c.speed * 2.6;
    set('thigh_l', -0.95 + Math.sin(p) * 0.35); set('thigh_r', -0.95 - Math.sin(p) * 0.35);
    set('shin_l', 1.15 + Math.cos(p) * 0.35); set('shin_r', 1.15 - Math.cos(p) * 0.35);
    arms(-1.15, -0.2, 0.12);
    set('spine', 0.5); set('head', -0.35);
  } else {
    // Shins reach forward so the feet stay above the floor of a low car.
    legs(-1.55, 0.85, 0.07);
    set('spine', -0.08);
    if (c.seat === 0) arms(-0.85, -0.6, 0.14);
    else arms(-0.3, -0.9, 0.1);
  }
};

const limp = (): void => {
  set('upperarm_l', -0.2, 0, 1.3); set('upperarm_r', 0.35, 0, -1.1);
  set('forearm_l', -0.5); set('forearm_r', -0.9);
  set('thigh_l', -0.35, 0, 0.22); set('thigh_r', 0.08, 0, -0.14);
  set('shin_l', 0.55); set('shin_r', 0.2);
  set('head', 0.25, 0.35, 0.2);
};

const climbing = (c: CharacterImpl): void => {
  const k = c.climbing;
  const t = k?.t ?? 0.5;
  if (k?.vault) {
    legs(-1.6, 1.9);
    arms(-1.15, -0.2, 0.25);
    set('spine', 0.5); set('hips', 0, 0, 0.35 * Math.sin(Math.PI * t));
  } else if (t < CATCH) {
    arms(-2.9, -0.15, 0.14);
    legs(-0.15, 0.35);
  } else if (t < ROLL) {
    // Pulling: the hands stay on the edge while the body comes up past them.
    const u = (t - CATCH) / (ROLL - CATCH);
    arms(-2.9 + u * 2.4, -0.15 - Math.sin(Math.PI * u) * 1.7, 0.18);
    legs(-0.3, 0.6);
    set('thigh_r', -0.3 - u * 0.9); set('shin_r', 0.6 + u * 1.1);
    set('spine', u * 0.35);
  } else {
    const u = (t - ROLL) / (1 - ROLL), left = 1 - u;
    arms(-0.5 * left, -0.15 * left, 0.18);
    set('thigh_r', -1.6 * left); set('shin_r', 2 * left);
    set('thigh_l', -0.7 * left); set('shin_l', 1.3 * left);
    set('spine', 0.6 * left);
  }
};

const GESTURES: Record<GestureId, (t: number) => void> = {
  wave: (t) => { set('upperarm_r', -0.15, 0, -2.45); set('forearm_r', -0.2, 0, Math.sin(t * 9) * 0.55); },
  talk: (t) => {
    set('upperarm_r', -0.35, 0, -0.15); set('forearm_r', -1.2 + Math.sin(t * 5) * 0.3);
    set('forearm_l', -0.55 + Math.sin(t * 3.7) * 0.25); set('head', Math.sin(t * 2.3) * 0.06, Math.sin(t * 1.3) * 0.15);
  },
  phone: () => { set('upperarm_r', -0.5, 0, -0.3); set('forearm_r', -2.35, -0.4); set('head', 0, -0.1, 0.12); },
  cheer: (t) => { arms(-0.2, -0.35 + Math.sin(t * 9) * 0.25, 2.55); drop = Math.abs(Math.sin(t * 7)) * 0.05; },
  dance: (t) => {
    set('hips', 0, Math.sin(t * 4) * 0.35); set('chest', 0, -Math.sin(t * 4) * 0.45);
    set('upperarm_l', -0.8 + Math.sin(t * 8) * 0.6, 0, 0.35); set('upperarm_r', -0.8 - Math.sin(t * 8) * 0.6, 0, -0.35);
    set('forearm_l', -1.25); set('forearm_r', -1.25);
    set('thigh_l', Math.max(0, Math.sin(t * 8)) * -0.35); set('shin_l', Math.max(0, Math.sin(t * 8)) * 0.6);
    set('thigh_r', Math.max(0, -Math.sin(t * 8)) * -0.35); set('shin_r', Math.max(0, -Math.sin(t * 8)) * 0.6);
    drop = Math.abs(Math.sin(t * 8)) * -0.05;
  },
  dance2: (t) => {
    arms(-0.3, -1.5, 1.45 + Math.sin(t * 6) * 0.45);
    set('hips', 0, 0, Math.sin(t * 6) * 0.14); set('spine', 0, 0, -Math.sin(t * 6) * 0.2); set('head', 0, 0, Math.sin(t * 6) * 0.1);
  },
  sit: () => { drop = -0.42; legs(-1.5, 1.5, 0.08); arms(-0.45, -0.8); },
  sitground: () => { drop = -0.78; legs(-1.45, 0.35, 0.32); arms(0.35, -0.1, 0.25); set('spine', -0.12); set('head', 0.15); },
  lean: () => {
    set('spine', -0.13); set('thigh_r', -0.22); set('shin_r', 0.45);
    set('upperarm_l', -0.4, 0, 0.15); set('upperarm_r', -0.4, 0, -0.15); set('forearm_l', -1.5, 0, -0.9); set('forearm_r', -1.3, 0, 0.9);
  },
  handsup: () => { arms(-0.15, -0.25, 2.6); },
  cower: (t) => { crouch(1); arms(-2.3, -1.9, 0.35); set('head', 0.45, Math.sin(t * 17) * 0.05); },
  point: () => { set('upperarm_r', -1.55, 0, -0.05); set('forearm_r', 0); },
  smokebreak: (t) => { set('upperarm_r', -0.45, 0, -0.12); set('forearm_r', -1.75 - Math.max(0, Math.sin(t * 0.9)) * 0.45); set('spine', -0.06); },
  sunbathe: () => { set('hips', -1.5); drop = -0.78; arms(0, -0.1, 0.55); legs(0, 0.05, 0.1); },
  sweep: (t) => {
    set('spine', 0.35, Math.sin(t * 3) * 0.3); arms(-0.8 + Math.sin(t * 3) * 0.3, -0.35, -0.15); legs(-0.12, 0.25, 0.08);
  },
  fish: (t) => { arms(-0.75, -0.9 + Math.sin(t * 1.4) * 0.06, -0.08); set('head', 0.1); },
  kite: (t) => {
    set('upperarm_r', -2.2 + Math.sin(t * 2.1) * 0.25, 0, -0.2); set('forearm_r', -0.4);
    set('upperarm_l', -1.1, 0, 0.1); set('forearm_l', -1.1); set('head', -0.38);
  },
  juggle: (t) => {
    arms(-0.3, -1.5, 0.15);
    add('forearm_l', Math.sin(t * 8) * 0.45); add('forearm_r', -Math.sin(t * 8) * 0.45); set('head', -0.2);
  },
  repair: (t) => { crouch(1); arms(-0.95, -0.7, 0.1); add('forearm_r', Math.sin(t * 9) * 0.3); set('head', 0.2); },
  carry: () => { arms(-0.55, -1.2, 0.06); set('spine', -0.07); },
  knock: (t) => { set('upperarm_r', -1.15, 0, -0.1); set('forearm_r', -1.45 + Math.max(0, Math.sin(t * 12)) * 0.45); },
  call: () => { arms(-1.15, -1.75, 0.22); set('head', -0.15); },
  cuffed: () => { set('upperarm_l', 0.5, 0, 0.04); set('upperarm_r', 0.5, 0, -0.04); set('forearm_l', 0.15, 0, -0.55); set('forearm_r', 0.15, 0, 0.55); set('head', 0.2); },
  drink: (t) => { set('upperarm_r', -0.85, 0, -0.1); set('forearm_r', -1.85 - Math.max(0, Math.sin(t * 1.1)) * 0.4); set('head', -Math.max(0, Math.sin(t * 1.1)) * 0.2); },
};

const PULSE_SECONDS: Record<string, number> = {
  hit_f: 0.35, hit_b: 0.35, punch_l: 0.32, punch_r: 0.32, kick: 0.45, throw: 0.5, recoil: 0.18, land: 0.3, reload: 1.2, stomp: 0.45,
};

/** Reactions layered over whatever the body is doing. */
const react = (id: string, k: number): void => {
  switch (id) {
    case 'hit_f': add('spine', -0.4 * k); add('head', -0.3 * k); break;
    case 'hit_b': add('spine', 0.4 * k); add('head', 0.25 * k); break;
    case 'punch_l': add('upperarm_l', -1.5 * k); add('forearm_l', -0.2 * k); add('spine', 0.1 * k, -0.45 * k); break;
    case 'punch_r': add('upperarm_r', -1.5 * k); add('forearm_r', -0.2 * k); add('spine', 0.1 * k, 0.45 * k); break;
    case 'kick': add('thigh_r', -1.5 * k); add('shin_r', 0.25 * k); add('spine', -0.2 * k); break;
    case 'throw': add('upperarm_r', -2.5 * k); add('forearm_r', -0.6 * k); add('spine', -0.15 * k, 0.3 * k); break;
    case 'recoil': add('upperarm_r', -0.3 * k); add('upperarm_l', -0.2 * k); add('chest', -0.08 * k); break;
    case 'land': drop -= 0.2 * k; add('thigh_l', -0.6 * k); add('thigh_r', -0.6 * k); add('shin_l', 1.05 * k); add('shin_r', 1.05 * k); add('spine', 0.25 * k); break;
    case 'reload': add('upperarm_l', -0.6 * k); add('upperarm_r', -0.5 * k); add('forearm_l', -1.3 * k); add('forearm_r', -1.1 * k); break;
    case 'stomp': add('thigh_r', -1.2 * k); add('shin_r', 1.5 * k); break;
  }
};

export const animate = (f: Figure, c: Character, dt: number, lod: 0 | 1 | 2): void => {
  f.pending += dt;
  // Far figures pose a few times a second.
  if (lod === 2 && ++f.frame % 4 !== 0) return;
  const step = f.pending;
  f.pending = 0;
  const t = (f.time += step);
  if (f.driven) return;
  const self = c as CharacterImpl;
  const state = c.state;
  want.fill(0);
  drop = 0;
  let stiffness = 16;
  if (c.vehicle) {
    seated(c, t);
    if (state === 'dead') { add('spine', 0.6); add('head', 0.5); arms(0.1, -0.2, 0.15); }
  } else if (state === 'ragdoll' || state === 'dead') {
    limp();
    stiffness = 9;
  } else if (state === 'getup') {
    const w = 1 - clamp01(self.rising?.t ?? 1);
    stand(t);
    crouch(w);
    add('thigh_l', -0.35 * w); add('shin_l', 0.3 * w); drop -= 0.1 * w;
    add('upperarm_l', -0.5 * w); add('upperarm_r', 0.2 * w);
  } else if (state === 'climb') climbing(self);
  else if (state === 'swim') swim(c.speed, t);
  else if (state === 'entering') {
    drop = -0.14; legs(-0.75, 1.05); arms(-0.75, -0.35, 0.12); set('spine', 0.35);
  } else if (state === 'air') {
    set('thigh_l', -0.75); set('thigh_r', -0.2); set('shin_l', 1.2); set('shin_r', 0.55);
    const flail = c.velocity.y < -8 ? Math.sin(t * 13) * 0.35 : 0;
    arms(-0.45 + flail, -0.6, c.velocity.y < -8 ? 1.4 : 0.6);
    set('spine', 0.08);
  } else {
    if (c.speed > 0.15) gait(f, c.speed, step);
    else stand(t);
    if (c.crouching) crouch(1);
    else if (c.gesture && !c.aiming) GESTURES[c.gesture](t);
  }
  if (c.aiming && !c.vehicle && (state === 'ground' || state === 'air')) {
    const lift = Math.asin(Math.max(-1, Math.min(1, c.intent.lookY)));
    set('upperarm_r', -Math.PI / 2 - lift, 0, -0.04); set('forearm_r', 0);
    set('upperarm_l', -1.35 - lift, 0, -0.5); set('forearm_l', -0.35);
    add('spine', 0, -0.12);
  }

  const k = 1 - Math.exp(-stiffness * step);
  for (let i = 0; i < want.length; i++) f.pose[i] += (want[i] - f.pose[i]) * k;
  f.drop = damp(f.drop, drop, stiffness, step);
  // Reactions are quick: they go on top of the smoothed pose.
  want.set(f.pose);
  drop = f.drop;
  for (const [id, p] of f.pulses) {
    p.t += step;
    const length = PULSE_SECONDS[id] ?? 0.35;
    if (p.t >= length) f.pulses.delete(id);
    else react(id, Math.sin((Math.PI * p.t) / length) * p.k);
  }
  for (const name of BONES) {
    const i = AT[name];
    f.bones.get(name)!.rotation.set(want[i], want[i + 1], want[i + 2]);
  }
  const hips = f.bones.get('hips')!;
  hips.position.y = f.rest.get('hips')!.y + drop;
};
