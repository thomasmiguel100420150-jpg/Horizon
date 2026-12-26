/** Torres do Sal: smoked-glass, concrete and brass bank towers on stone podiums. */
import type { GeometrySink, Mat } from '../../../contracts/city';
import type { Lot, Point2 } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';
import { TRIM, antenna, bush, cornice, flat, flatRoof, iron, mat, onLot, v, walls, waterTank } from './kit';
import { SHOPS, shopSign } from './names';

const CONCRETE = 0xa39c90, BRASS = 0xb98b3e;
const NEONS = [0xff6a45, 0x58e6cc, 0xffd056, 0x7fc8ff, 0xf3f0e6];

const facade = (rng: Rng): Mat => {
  const style = rng.pick(['curtain', 'curtain', 'office', 'office', 'strip'] as const);
  const glow = rng.range(0.14, 0.42);
  if (style === 'curtain') {
    return mat('win_curtain', rng.pick([0x38505c, 0x2f4a5c, 0x3f6158, 0x4c5560, 0x6b5638]), { accent: rng.pick([BRASS, 0x9aa1a6, 0xd9d2c4]), glow, wear: 0.1 });
  }
  if (style === 'office') return mat('win_office', rng.pick([CONCRETE, 0xd6cdbd, 0x93897c, 0xb7a68a, 0x8a5f4c]), { accent: 0x3f464c, glow, wear: 0.25 });
  return mat('win_strip', rng.pick([0xe2dccd, CONCRETE, 0xa8765a, 0xc9bda2]), { accent: 0x39434a, glow, wear: 0.25 });
};

/** A shaft, square or with chamfered corners, from y0 to y1. */
const shaft = (s: GeometrySink, w: number, d: number, y0: number, y1: number, wall: Mat, chamfer: number): void => {
  if (chamfer > 0) {
    const x = w / 2, z = d / 2, c = chamfer;
    const ring: Point2[] = [[-x + c, z], [-x, z - c], [-x, -z + c], [-x + c, -z], [x - c, -z], [x, -z + c], [x, z - c], [x - c, z]];
    s.prism(ring, y0, y1, wall, flat(0x8d877e, 0.4), { collide: true });
  } else {
    walls(s, 0, 0, w, d, y0, y1, { front: wall, right: wall, back: wall, left: wall });
    flatRoof(s, 0, 0, w, d, y1, flat(CONCRETE, 0.3), undefined, 0.9);
    s.collideBox(0, y0, 0, w, y1 - y0, d);
  }
  cornice(s, 0, 0, w - chamfer, d - chamfer, y1 - 0.3, 0xd9d2c4, 0.12, 0.3);
};

const podium = (s: GeometrySink, w: number, d: number, h: number, rng: Rng): void => {
  const stone = rng.pick([0xcfc6b4, 0x8f8478, 0x5c5f66, 0xbfa98a]);
  const front = mat('win_shop', stone, { accent: rng.pick([BRASS, 0x14202b, 0x7a1f3d]), glow: 0.85, wear: 0.15 });
  const upper = mat('win_strip', stone, { accent: BRASS, glow: 0.4, cell: [1.7, 3.2], wear: 0.15 });
  walls(s, 0, 0, w, d, 0, 4.4, { front, right: front, left: front, back: mat('stone', stone, { wear: 0.3 }) });
  walls(s, 0, 0, w, d, 4.4, h, { front: upper, right: upper, left: upper, back: upper });
  flatRoof(s, 0, 0, w, d, h, mat('stone', stone), mat('tiles', 0xb4aa98, { wear: 0.3 }), 0.8);
  s.collideBox(0, 0, 0, w, h, d);
  cornice(s, 0, 0, w - 0.3, d - 0.3, 4.3, BRASS, 0.22, 0.2);
  if (s.lod) return;
  s.box(0, 3.55, d / 2 + 0.8, w * 0.3, 0.18, 1.6, flat(0x2b2f33, 0.2), { bottom: true });
  shopSign(s, 'torres', rng, 0, 4.0, d / 2 + 1.62, Math.min(w * 0.3, 7), 0.55);
  for (let i = 0; i < 4; i++) bush(s, (i < 2 ? -1 : 1) * (w / 2 - 1.3 - (i % 2) * 2.4), h + 0.45, d / 2 - 1.2, 0.9, 0.6, 0.9, i);
};

const tower = (s: GeometrySink, lw: number, ld: number, lot: Lot, rng: Rng): void => {
  const w = lw - 0.8, d = ld - 0.8, base = 8;
  const height = Math.max(26, lot.maxHeight);
  const sw = w * rng.range(0.62, 0.84), sd = d * rng.range(0.62, 0.84);
  const wall = facade(rng);
  const chamfer = rng.chance(0.3) ? Math.min(sw, sd) * rng.range(0.14, 0.26) : 0;
  const tiered = height > 75 && rng.chance(0.65);
  const mid = tiered ? height * rng.range(0.62, 0.76) : height;
  podium(s, w, d, base, rng);
  shaft(s, sw, sd, base, mid, wall, chamfer);
  let topW = sw, topD = sd;
  if (tiered) {
    topW = sw * 0.72; topD = sd * 0.72;
    shaft(s, topW, topD, mid, height, wall, chamfer * 0.7);
  }
  // Brass or concrete fins climb the front of some shafts.
  if (!s.lod && wall.pattern !== 'win_curtain' && chamfer === 0 && rng.chance(0.55)) {
    const n = Math.max(2, Math.round(sw / 4.8)), trim = flat(rng.chance(0.5) ? BRASS : 0xd9d2c4, 0.2);
    for (let i = 0; i <= n; i++) s.box(-sw / 2 + (i * sw) / n, base, sd / 2 + 0.14, 0.3, mid - base + 0.6, 0.28, trim);
  }
  // Plant floor, mast and the warning light on top.
  s.box(0, height, 0, topW * 0.55, 3.4, topD * 0.55, mat('corrugated', 0x8b8a85, { wear: 0.35 }), { top: flat(0x6f6a62) });
  if (height > 65 && rng.chance(0.7)) {
    const mast = rng.range(8, 18);
    s.cylinder(0, height + 3.4, 0, 0.35, mast, iron(0x8b9096), { sides: 5, top: 0.08 });
    s.box(0, height + 3.4 + mast, 0, 0.5, 0.5, 0.5, mat('emissive', 0xff2a1a, { glow: 1 }));
  } else if (!s.lod) {
    waterTank(s, topW * 0.3, height, topD * 0.3, 0.9);
    antenna(s, -topW * 0.3, height, -topD * 0.3, 3);
  }
  if (rng.chance(0.45)) {
    const [text] = rng.pick(SHOPS.torres!);
    const width = Math.min(topW - chamfer * 2, 16);
    if (width > 6) s.sign(v(0, height - 2.6, topD / 2 + 0.14), 0, { text, width, height: Math.max(1.6, width * 0.15), bg: 0x10151d, fg: rng.pick(NEONS), style: 'neon' });
  }
};

/** Lower commercial and residential blocks between the towers. */
const block = (s: GeometrySink, lw: number, ld: number, lot: Lot, rng: Rng): void => {
  const w = lw - 0.6, d = ld - 0.6, floors = rng.int(4, 8), height = 4.4 + floors * 3.2;
  const wall = facade(rng);
  const upper: Mat = wall.pattern === 'win_curtain' ? mat('win_strip', 0xc9bda2, { accent: 0x39434a, glow: 0.35 }) : wall;
  walls(s, 0, 0, w, d, 0, 4.4, { front: mat('win_shop', 0xcfc6b4, { accent: rng.pick([BRASS, 0xd8382b, 0x1f8a7d]), glow: 0.9 }), right: upper, left: upper, back: upper });
  walls(s, 0, 0, w, d, 4.4, height, { front: upper, right: upper, left: upper, back: upper });
  s.collideBox(0, 0, 0, w, height, d);
  cornice(s, 0, 0, w - 0.2, d - 0.2, 4.3, TRIM, 0.2, 0.2);
  flatRoof(s, 0, 0, w, d, height, flat(CONCRETE, 0.4), undefined, 0.8);
  shopSign(s, 'torres', rng, 0, 4.0, d / 2 + 0.06, Math.min(w * 0.45, 9), 0.6);
  if (s.lod) return;
  s.box(-w / 5, height, -d / 5, w * 0.25, 2.4, d * 0.25, mat('corrugated', 0x9aa1a6), { top: flat(0x6f6a62) });
  waterTank(s, w / 4, height, -d / 4, 1);
  if (lot.corner) antenna(s, w / 3, height, d / 4, 3);
};

export const torresBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  if (lot.use === 'office' || (lot.maxHeight > 60 && rng.chance(0.5))) tower(s, w, d, lot, rng);
  else block(s, w, d, lot, rng);
});
