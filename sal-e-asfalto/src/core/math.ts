import * as THREE from 'three';

/**
 * CONVENTIONS (used everywhere)
 *  - Units: metres, seconds, kilograms, radians. Y is up.
 *  - World compass: east = +X, south = +Z, north = -Z, west = -X.
 *  - Every model and body faces LOCAL +Z. Local up = +Y, local LEFT = +X, local RIGHT = -X.
 *  - heading θ is a rotation about +Y: forward = (sin θ, 0, cos θ). heading 0 faces south (+Z).
 */
export const TAU = Math.PI * 2;
export const FORWARD: Readonly<THREE.Vector3> = Object.freeze(new THREE.Vector3(0, 0, 1));
export const UP: Readonly<THREE.Vector3> = Object.freeze(new THREE.Vector3(0, 1, 0));
export const RIGHT: Readonly<THREE.Vector3> = Object.freeze(new THREE.Vector3(-1, 0, 0));

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const invLerp = (a: number, b: number, v: number): number => (a === b ? 0 : clamp01((v - a) / (b - a)));
/** Linear remap with clamping. */
export const remap = (v: number, a: number, b: number, c: number, d: number): number => lerp(c, d, invLerp(a, b, v));
export const smoothstep = (a: number, b: number, v: number): number => {
  const t = invLerp(a, b, v);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential approach. lambda ≈ 1/time-constant (e.g. 8 = snappy, 2 = lazy). */
export const damp = (cur: number, target: number, lambda: number, dt: number): number =>
  target + (cur - target) * Math.exp(-lambda * dt);
export const moveTowards = (cur: number, target: number, maxDelta: number): number =>
  Math.abs(target - cur) <= maxDelta ? target : cur + Math.sign(target - cur) * maxDelta;
/** Wrap to (-PI, PI]. */
export const wrapAngle = (a: number): number => {
  a = (a + Math.PI) % TAU;
  if (a <= 0) a += TAU;
  return a - Math.PI;
};
export const angleDelta = (from: number, to: number): number => wrapAngle(to - from);
export const dampAngle = (cur: number, target: number, lambda: number, dt: number): number =>
  wrapAngle(cur + angleDelta(cur, target) * (1 - Math.exp(-lambda * dt)));
export const turnTowards = (cur: number, target: number, maxDelta: number): number =>
  wrapAngle(cur + clamp(angleDelta(cur, target), -maxDelta, maxDelta));

/** Heading that faces direction (x, z). */
export const headingOf = (x: number, z: number): number => Math.atan2(x, z);
export const headingTo = (from: { x: number; z: number }, to: { x: number; z: number }): number =>
  Math.atan2(to.x - from.x, to.z - from.z);
export const forwardOf = (heading: number, out = new THREE.Vector3()): THREE.Vector3 =>
  out.set(Math.sin(heading), 0, Math.cos(heading));
/** Unit vector to the RIGHT of a heading. */
export const rightOf = (heading: number, out = new THREE.Vector3()): THREE.Vector3 =>
  out.set(-Math.cos(heading), 0, Math.sin(heading));
export const quatOfHeading = (heading: number, out = new THREE.Quaternion()): THREE.Quaternion =>
  out.set(0, Math.sin(heading / 2), 0, Math.cos(heading / 2));
export const headingOfQuat = (q: { x: number; y: number; z: number; w: number }): number =>
  Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
/** Compass degrees, 0 = north, clockwise. */
export const compassOf = (heading: number): number => (((180 - (heading * 180) / Math.PI) % 360) + 360) % 360;

export const dist2 = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
export const dist3 = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export const KMH = 3.6;
/** m/s → km/h */
export const kmh = (ms: number): number => ms * KMH;

/** Critically damped spring for one scalar. Mutates and returns state. */
export interface SpringState { x: number; v: number }
export const spring = (s: SpringState, target: number, freqHz: number, dampingRatio: number, dt: number): SpringState => {
  const w = TAU * freqHz;
  const a = w * w * (target - s.x) - 2 * dampingRatio * w * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
  return s;
};

/** Point in polygon, polygon is [x, z][] (any winding). */
export const inPolygon = (x: number, z: number, poly: ReadonlyArray<readonly [number, number]>): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};

/** 2D value noise in [0,1], smooth, deterministic and allocation free. */
export const hash2 = (ix: number, iz: number, seed = 0): number => {
  let h = (ix * 374761393 + iz * 668265263 + seed * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
export const noise2 = (x: number, z: number, seed = 0): number => {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  return lerp(
    lerp(hash2(ix, iz, seed), hash2(ix + 1, iz, seed), u),
    lerp(hash2(ix, iz + 1, seed), hash2(ix + 1, iz + 1, seed), u),
    v,
  );
};
/** Fractal noise in [0,1]. */
export const fbm2 = (x: number, z: number, octaves = 4, seed = 0): number => {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x, z, seed + i * 17) * amp;
    norm += amp;
    x = x * 2.03 + 13.7; z = z * 2.03 - 7.1; amp *= 0.5;
  }
  return sum / norm;
};
