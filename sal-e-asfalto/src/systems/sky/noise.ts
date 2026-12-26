import * as THREE from 'three';
import { hash2 } from '../../core/math';

const SIZE = 256;
const BINS = 2048;

/** Value noise on a lattice that wraps, so the texture tiles. u, v in 0..1. */
const lattice = (u: number, v: number, px: number, py: number, seed: number): number => {
  const x = u * px, y = v * py;
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const x0 = ((ix % px) + px) % px, y0 = ((iy % py) + py) % py;
  const x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const top = hash2(x0, y0, seed) * (1 - sx) + hash2(x1, y0, seed) * sx;
  const bottom = hash2(x0, y1, seed) * (1 - sx) + hash2(x1, y1, seed) * sx;
  return top * (1 - sy) + bottom * sy;
};
const fbm = (u: number, v: number, px: number, py: number, octaves: number, seed: number): number => {
  let sum = 0, amp = 1;
  for (let i = 0; i < octaves; i++, amp *= 0.55) sum += lattice(u, v, px << i, py << i, seed + i * 7) * amp;
  return sum;
};

/** Spreads the values evenly over 0..255, so that "threshold = 1 - coverage" covers that share of the sky. */
const equalise = (values: Float32Array, data: Uint8Array, channel: number): void => {
  let min = Infinity, max = -Infinity;
  for (const v of values) { if (v < min) min = v; if (v > max) max = v; }
  const scale = (BINS - 1) / (max - min);
  const cdf = new Float64Array(BINS);
  for (const v of values) cdf[Math.floor((v - min) * scale)]++;
  for (let i = 1; i < BINS; i++) cdf[i] += cdf[i - 1];
  for (let i = 0; i < values.length; i++) data[i * 4 + channel] = Math.round((cdf[Math.floor((values[i] - min) * scale)] / values.length) * 255);
};

/** r: cumulus shapes, g: broad patches, b: fine detail, a: wind-combed streaks. */
export const createNoiseTexture = (): THREE.DataTexture => {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const layers: ((u: number, v: number) => number)[] = [
    (u, v) => fbm(u, v, 6, 6, 5, 11),
    (u, v) => fbm(u, v, 4, 4, 4, 53),
    (u, v) => fbm(u, v, 24, 24, 3, 97),
    (u, v) => fbm(u, v + 0.12 * fbm(u, v, 4, 4, 2, 131), 3, 22, 4, 173),
  ];
  const values = new Float32Array(SIZE * SIZE);
  layers.forEach((layer, channel) => {
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) values[y * SIZE + x] = layer(x / SIZE, y / SIZE);
    equalise(values, data, channel);
  });
  const texture = new THREE.DataTexture(data, SIZE, SIZE);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};
