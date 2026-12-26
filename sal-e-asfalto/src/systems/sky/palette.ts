import * as THREE from 'three';
import { clamp01, smoothstep } from '../../core/math';

/**
 * The art direction of the sky, keyed by the sun's altitude. Sky colours are the colours seen on screen (the dome
 * is not tone mapped); light colours and intensities are what the scene receives.
 */
const COLORS = ['zenith', 'mid', 'horizonSun', 'horizonAway', 'glow', 'belt', 'cloudLit', 'cloudShade', 'cirrus', 'sunLight', 'hemiSky', 'hemiGround'] as const;
const NUMBERS = ['sunIntensity', 'hemiIntensity', 'envIntensity', 'exposure'] as const;
type ColorName = (typeof COLORS)[number];
type NumberName = (typeof NUMBERS)[number];
export type SkyLook = Record<ColorName, THREE.Color> & Record<NumberName, number>;
type Key = { alt: number } & Record<ColorName, number> & Record<NumberName, number>;

const KEYS: Key[] = [
  { alt: -14, // night: deep blue, never black
    zenith: 0x0c1840, mid: 0x17295e, horizonSun: 0x2a3b74, horizonAway: 0x273870, glow: 0x000000, belt: 0x000000,
    cloudLit: 0x40528a, cloudShade: 0x1a2650, cirrus: 0x384a80, sunLight: 0xff6a30, hemiSky: 0x5877d0, hemiGround: 0x2c2840,
    sunIntensity: 0, hemiIntensity: 1.6, envIntensity: 0.8, exposure: 1.12 },
  { alt: -9, // last violet
    zenith: 0x18255c, mid: 0x32397a, horizonSun: 0x84507c, horizonAway: 0x35436f, glow: 0x401c40, belt: 0x140a20,
    cloudLit: 0x76507e, cloudShade: 0x252a5a, cirrus: 0x724a7c, sunLight: 0xff6a30, hemiSky: 0x6468b8, hemiGround: 0x38283e,
    sunIntensity: 0, hemiIntensity: 1.45, envIntensity: 0.75, exposure: 1.1 },
  { alt: -4, // coral dusk
    zenith: 0x2a3a7c, mid: 0x6d5a9c, horizonSun: 0xf4785a, horizonAway: 0x6f6a9e, glow: 0xa8382c, belt: 0x3c1c34,
    cloudLit: 0xff8468, cloudShade: 0x4c3c76, cirrus: 0xff7478, sunLight: 0xff6a30, hemiSky: 0x8a74bc, hemiGround: 0x543648,
    sunIntensity: 1.6, hemiIntensity: 1.55, envIntensity: 0.85, exposure: 1.08 },
  { alt: 0, // sunset
    zenith: 0x3a5598, mid: 0xb27ca4, horizonSun: 0xff8a40, horizonAway: 0xb08cb2, glow: 0xe05c20, belt: 0x40182c,
    cloudLit: 0xff9a68, cloudShade: 0x70507e, cirrus: 0xff8c74, sunLight: 0xff7a34, hemiSky: 0x9c86cc, hemiGround: 0x7a4a52,
    sunIntensity: 3.0, hemiIntensity: 1.2, envIntensity: 0.65, exposure: 1.04 },
  { alt: 5, // golden
    zenith: 0x4172b4, mid: 0xcf9c8e, horizonSun: 0xffae48, horizonAway: 0xdfa6a0, glow: 0xd87a1c, belt: 0x240c1c,
    cloudLit: 0xffc084, cloudShade: 0x86688e, cirrus: 0xffae86, sunLight: 0xff9a44, hemiSky: 0x94a0e4, hemiGround: 0xa4685a,
    sunIntensity: 5.4, hemiIntensity: 0.8, envIntensity: 0.48, exposure: 1.0 },
  { alt: 11, // late gold
    zenith: 0x3c80c2, mid: 0x9cb8cc, horizonSun: 0xffd088, horizonAway: 0xe8c6aa, glow: 0xb87c34, belt: 0x000000,
    cloudLit: 0xffdcb0, cloudShade: 0x8c84a8, cirrus: 0xffd2b0, sunLight: 0xffb664, hemiSky: 0x92b0ee, hemiGround: 0xb48866,
    sunIntensity: 5.2, hemiIntensity: 0.75, envIntensity: 0.46, exposure: 0.97 },
  { alt: 25, // warm afternoon
    zenith: 0x2876c0, mid: 0x6cb0e0, horizonSun: 0xe6e2d2, horizonAway: 0xcbe0e6, glow: 0x6a5a38, belt: 0x000000,
    cloudLit: 0xfff4e4, cloudShade: 0xa4b4cc, cirrus: 0xfffaf2, sunLight: 0xffd8a4, hemiSky: 0xbcd2f4, hemiGround: 0xd0a878,
    sunIntensity: 4.2, hemiIntensity: 0.72, envIntensity: 0.45, exposure: 0.93 },
  { alt: 60, // hard white noon
    zenith: 0x1c68ba, mid: 0x58a2e0, horizonSun: 0xcfe6ee, horizonAway: 0xc2e0ec, glow: 0x50483a, belt: 0x000000,
    cloudLit: 0xffffff, cloudShade: 0xaec0da, cirrus: 0xf4f8ff, sunLight: 0xffecd0, hemiSky: 0xc8daf2, hemiGround: 0xd6b48a,
    sunIntensity: 3.9, hemiIntensity: 0.75, envIntensity: 0.45, exposure: 0.9 },
];

const linear = KEYS.map((k) => Object.fromEntries(COLORS.map((n) => [n, new THREE.Color(k[n])])) as Record<ColorName, THREE.Color>);

export const createLook = (): SkyLook => Object.fromEntries([
  ...COLORS.map((n) => [n, new THREE.Color()]),
  ...NUMBERS.map((n) => [n, 0]),
]) as SkyLook;

export const sampleLook = (altitude: number, out: SkyLook): SkyLook => {
  let i = 1;
  while (i < KEYS.length - 1 && altitude > KEYS[i].alt) i++;
  const a = KEYS[i - 1], b = KEYS[i];
  const t = clamp01((altitude - a.alt) / (b.alt - a.alt));
  for (const n of COLORS) out[n].copy(linear[i - 1][n]).lerp(linear[i][n], t);
  for (const n of NUMBERS) out[n] = a[n] + (b[n] - a[n]) * t;
  return out;
};

const grey = new THREE.Color();
const DULLED = ['zenith', 'mid', 'horizonSun', 'horizonAway', 'hemiSky', 'hemiGround'] as const;
const toGrey = (c: THREE.Color, amount: number, shade: number): void => {
  const l = (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722) * shade;
  c.lerp(grey.setRGB(l * 0.94, l, l * 1.08), amount);
};

/** Cloud cover flattens and darkens the sky and takes the edge off the sun. */
export const applyWeather = (look: SkyLook, clouds: number, rain: number): SkyLook => {
  const overcast = smoothstep(0.55, 1, clouds);
  const shade = 1 - 0.45 * rain;
  if (overcast <= 0 && rain <= 0) return look;
  for (const n of DULLED) toGrey(look[n], overcast * 0.85, shade);
  toGrey(look.cloudLit, overcast * 0.8, shade * (1 - 0.25 * overcast));
  toGrey(look.cloudShade, overcast * 0.8, shade * (1 - 0.2 * overcast));
  toGrey(look.cirrus, overcast, shade);
  look.glow.multiplyScalar(1 - overcast);
  look.belt.multiplyScalar(1 - overcast);
  look.sunIntensity *= 1 - 0.82 * overcast;
  look.hemiIntensity *= 1 + 0.15 * overcast - 0.2 * rain;
  return look;
};
