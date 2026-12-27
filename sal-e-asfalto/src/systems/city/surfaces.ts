/** Surface patterns: the ids the shader switches on, their defaults and how a Mat becomes vertex bytes. */
import type { Mat, SurfacePattern } from '../../contracts/city';

export const PATTERNS: readonly SurfacePattern[] = [
  'plain', 'plaster', 'concrete', 'brick', 'block', 'azulejo', 'stone', 'corrugated', 'metal', 'wood',
  'rooftile', 'planks', 'fabric', 'glass', 'tiles', 'gravel', 'rust', 'container', 'foliage', 'emissive',
  'win_colonial', 'win_flat', 'win_balcony', 'win_office', 'win_strip', 'win_curtain', 'win_shop', 'win_house', 'win_factory',
];
/** Internal ids after the public patterns: painted sign, neon sign, far lamp glint. */
export const PAT_SIGN = PATTERNS.length;
export const PAT_NEON = PAT_SIGN + 1;
export const PAT_DOT = PAT_SIGN + 2;

interface Defaults { rough: number; metal: number; accent: number; glow: number; cell: readonly [number, number] }
const d = (rough: number, metal = 0, accent = 0xd8cfbe, glow = 0, cell: readonly [number, number] = [3, 3]): Defaults =>
  ({ rough, metal, accent, glow, cell });

const DEFAULTS: Record<SurfacePattern, Defaults> = {
  plain: d(0.8), plaster: d(0.92), concrete: d(0.9), brick: d(0.88, 0, 0xc9bba6), block: d(0.92, 0, 0xbdb3a3),
  azulejo: d(0.28, 0, 0x2f6f9f), stone: d(0.82, 0, 0x6d675e), corrugated: d(0.55, 0.3, 0xa4492b), metal: d(0.42, 0.65),
  wood: d(0.7, 0, 0x4a3524), rooftile: d(0.78, 0, 0x8f4128), planks: d(0.78, 0, 0x4a3524), fabric: d(0.9, 0, 0xf3ead7),
  glass: d(0.08, 0.1, 0xf3ead7, 0), tiles: d(0.5, 0, 0x8d857a), gravel: d(0.96), rust: d(0.8, 0.2, 0xa4492b),
  container: d(0.55, 0.3, 0x3b3a3c), foliage: d(0.86, 0, 0x2f5d3a), emissive: d(0.5, 0, 0xffffff, 1),
  win_colonial: d(0.9, 0, 0x2f6f9f, 0.45, [2.1, 3.3]),
  win_flat: d(0.9, 0, 0xe8e2d4, 0.45, [2.6, 3.0]),
  win_balcony: d(0.88, 0, 0x3b3a3c, 0.4, [3.0, 3.0]),
  win_office: d(0.7, 0.05, 0x3f464c, 0.3, [2.4, 3.6]),
  win_strip: d(0.75, 0.05, 0x3f464c, 0.35, [1.6, 3.4]),
  win_curtain: d(0.12, 0.45, 0xb98b3e, 0.28, [1.6, 3.6]),
  win_shop: d(0.85, 0, 0xd8382b, 0.9, [3.6, 3.4]),
  win_house: d(0.92, 0, 0x2f6f9f, 0.55, [2.7, 2.9]),
  win_factory: d(0.9, 0, 0x35393d, 0.18, [2.6, 3.2]),
};

const IDS = new Map<SurfacePattern, number>(PATTERNS.map((p, i) => [p, i]));
const byte = (v: number): number => (v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0);
const unit = (v: number): number => byte(v * 255);

/** Vertex bytes: colour+wear, accent+glow, pattern+scale+cell, rough+metal+seed+flags. */
export const encodeMat = (m: Mat, out: Uint8Array): void => {
  const id = IDS.get(m.pattern) ?? 0, def = DEFAULTS[m.pattern] ?? DEFAULTS.plain;
  const accent = m.accent ?? def.accent, cell = m.cell ?? def.cell;
  out[0] = (m.color >> 16) & 255; out[1] = (m.color >> 8) & 255; out[2] = m.color & 255; out[3] = unit(m.wear ?? 0.15);
  out[4] = (accent >> 16) & 255; out[5] = (accent >> 8) & 255; out[6] = accent & 255; out[7] = unit(m.glow ?? def.glow);
  out[8] = id; out[9] = byte((m.scale ?? 1) * 32); out[10] = byte(cell[0] * 20); out[11] = byte(cell[1] * 20);
  out[12] = unit(m.rough ?? def.rough); out[13] = unit(m.metal ?? def.metal); out[14] = 0; out[15] = 0;
};
