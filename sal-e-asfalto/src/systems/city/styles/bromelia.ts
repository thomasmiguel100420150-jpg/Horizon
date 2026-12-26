/** Vila Bromélia: cream houses with terracotta hip roofs, porches and gardens, and the odd corner shop. */
import type { GeometrySink } from '../../../contracts/city';
import type { Lot } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';
import { TERRACOTTA, TRIM, awning, bush, door, flat, flatRoof, gardenWall, mat, onLot, plaster, tree, v, walls } from './kit';
import { shopSign } from './names';

const WALLS = [0xf1e3c2, 0xf3ead7, 0xe9c9a0, 0xc9d8b0, 0xf0d2c0, 0xbfd9d6, 0xf6dd9a];
const SHUTTERS = [0x7d9150, 0x2f6f9f, 0xc4633c, 0x1f5f66, 0x8a3b32];

const house = (s: GeometrySink, w: number, d: number, lot: Lot, rng: Rng): void => {
  const garden = Math.min(6, d * 0.3), body = Math.min(d - garden - 1, 14), z = d / 2 - garden - body / 2;
  const bw = w - rng.range(2.4, 4), x = rng.pick([-1, 1]) * (w - bw) / 2 * 0.7;
  const floors = lot.maxHeight > 6 && rng.chance(0.5) ? 2 : 1, height = floors * 3.1 + 0.2;
  const color = rng.pick(WALLS), shutter = rng.pick(SHUTTERS);
  const skin = mat('win_house', color, { accent: shutter, glow: rng.range(0.3, 0.7), wear: rng.range(0.15, 0.45), cell: [2.8, 3.1] });
  walls(s, x, z, bw, body, 0, height, { front: skin, right: skin, left: skin, back: skin });
  s.collideBox(x, 0, z, bw, height, body);
  const tiles = mat('rooftile', rng.pick(TERRACOTTA), { wear: rng.range(0.2, 0.6), accent: 0x8f4128 });
  s.roof(x, height, z, bw, body, rng.range(1.5, 2.3), tiles, { hip: true, overhang: 0.55 });
  gardenWall(s, w - 0.15, d / 2 - 0.12, plaster(rng.pick(WALLS), 0.5), x, 0.8);
  // Porch on two posts.
  const front = z + body / 2, porch = Math.min(2.2, garden - 1.4);
  if (porch > 1) {
    const pw = bw * rng.range(0.5, 1);
    for (const side of [-1, 1]) s.box(x + side * (pw / 2 - 0.15), 0, front + porch - 0.15, 0.16, 2.55, 0.16, flat(TRIM), { collide: true });
    const lip = front + porch + 0.25;
    s.quad(v(x - pw / 2 - 0.2, 2.45, lip), v(x + pw / 2 + 0.2, 2.45, lip), v(x + pw / 2 + 0.2, 3.02, front), v(x - pw / 2 - 0.2, 3.02, front), tiles, { doubleSided: true });
  }
  if (!s.lod) {
    door(s, x, front, 1, 2.3, shutter);
    // The path from the gate and the planting around it.
    s.box(x, 0, front + garden / 2, 1.1, 0.06, garden, mat('tiles', 0xc9b79a, { wear: 0.4 }));
    for (let i = rng.int(2, 4); i > 0; i--) bush(s, rng.pick([-1, 1]) * rng.range(1.4, w / 2 - 0.6), 0.35, d / 2 - rng.range(0.7, garden - 0.5), rng.range(0.45, 0.8), rng.range(0.4, 0.7), rng.range(0.45, 0.8), rng.int(0, 2));
    if (rng.chance(0.3)) s.box(x - bw / 4, height + 0.6, z - body / 4, 0.55, 1.5, 0.55, { pattern: 'brick', color: 0x9c4f38 }, { top: flat(0x3b3a3c) });
  }
  if (rng.chance(0.75)) tree(s, (x > 0 ? -1 : 1) * (w / 2 - 1.3), d / 2 - garden / 2 - 0.3, rng.range(3.8, 5.6), rng);
  if (d - garden - body > 4) tree(s, rng.range(-w / 4, w / 4), -d / 2 + 2, rng.range(4.5, 7), rng);
};

const shop = (s: GeometrySink, w: number, d: number, rng: Rng): void => {
  const body = d * 0.6, z = d / 2 - body / 2 - 2.4, color = rng.pick(WALLS), height = 4.1;
  const skin = plaster(color, 0.35), accent = rng.pick(SHUTTERS);
  walls(s, 0, z, w - 1, body, 0, height, { front: mat('win_shop', color, { accent, glow: 0.9 }), right: skin, left: skin, back: skin });
  s.collideBox(0, 0, z, w - 1, height, body);
  flatRoof(s, 0, z, w - 1, body, height, skin, undefined, 0.7);
  if (s.lod) return;
  awning(s, 0, 3.3, z + body / 2, w - 2, 1.5, rng.pick([0xc4633c, 0x2f9c8c, 0xd8382b]));
  shopSign(s, 'bromelia', rng, 0, 3.75, z + body / 2 + 0.06, Math.min(w - 2.5, 6.5), 0.6);
  for (const side of [-1, 1]) s.prop('planter', v(side * (w / 2 - 1), 0, d / 2 - 1), 0);
};

export const bromeliaBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  if (lot.use === 'commercial') shop(s, w, d, rng);
  else house(s, w, d, lot, rng);
});
