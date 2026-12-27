/** Plots that are not buildings: parks, squares, car parks and vacant lots. Squares and car parks are painted by the ground. */
import type { GeometrySink } from '../../../contracts/city';
import type { Lot } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';
import { TRIM, bush, deck, flat, mat, onLot, palm, plaster, tree, v } from './kit';
import { posters } from './names';

const palms = (lot: Lot): boolean => lot.district === 'orla' || lot.district === 'coroa';

const fountain = (s: GeometrySink, x: number, z: number): void => {
  const stone = mat('stone', 0xcfc6b4, { wear: 0.4 });
  s.cylinder(x, 0, z, 2.6, 0.6, stone, { sides: 16, collide: true });
  if (s.lod) return;
  s.cylinder(x, 0.55, z, 2.3, 0.08, mat('glass', 0x2f8f9d, { glow: 0 }), { sides: 16 });
  s.cylinder(x, 0.5, z, 0.45, 1.5, stone, { sides: 10, top: 0.25 });
  s.cylinder(x, 1.95, z, 0.95, 0.22, stone, { sides: 12, top: 1.05 });
  s.cylinder(x, 2.1, z, 0.12, 0.7, flat(0x1f8a7d), { sides: 8, top: 0.04 });
};

export const park = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  // Lawn a finger above the ground, crossed by a sand path.
  deck(s, 0, 0, w - 0.4, d - 0.4, 0.07, mat('foliage', 0x6f9a3e, { accent: 0x4a7a35 }));
  deck(s, 0, 0, 2.2, d - 0.4, 0.09, mat('gravel', 0xd8c49a));
  const n = Math.max(2, Math.floor((w * d) / 70));
  for (let i = 0; i < n; i++) {
    const x = rng.pick([-1, 1]) * rng.range(2, Math.max(2.1, w / 2 - 1.6)), z = rng.range(-d / 2 + 1.6, d / 2 - 1.6);
    if (palms(lot)) palm(s, x, z, rng.range(4.5, 7), rng);
    else tree(s, x, z, rng.range(4.2, 7), rng);
  }
  if (s.lod) return;
  for (let i = 0; i < n * 2; i++) bush(s, rng.range(-w / 2 + 0.8, w / 2 - 0.8), 0.25, rng.pick([-1, 1]) * (d / 2 - rng.range(0.6, 1.4)), 0.55, 0.4, 0.55, rng.int(0, 2));
  for (let z = -d / 2 + 3; z < d / 2 - 2; z += 5) s.prop('bench', v(1.6, 0, z), -Math.PI / 2);
});

export const plaza = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  // Off the middle, so that people can meet and cross in the centre of the square.
  if (Math.min(w, d) > 9) fountain(s, w > 30 ? -w / 4 : 0, -d / 4);
  const rx = w / 2 - 2, rz = d / 2 - 2;
  for (const [x, z] of [[-rx, -rz], [rx, -rz], [-rx, rz], [rx, rz]]) {
    if (palms(lot)) palm(s, x, z, rng.range(5, 7), rng);
    else tree(s, x, z, rng.range(4.5, 6), rng);
  }
  if (s.lod) return;
  for (let x = -rx + 3; x < rx - 2; x += 5) {
    s.prop('bench', v(x, 0, -rz), 0);
    s.prop('planter', v(x + 2.5, 0, rz), 0);
  }
  for (const side of [-1, 1]) s.prop('street_lamp', v(side * rx, 0, 0), -side * (Math.PI / 2));
});

export const parking = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  // The ground is painted; a booth, a striped barrier and a few cones mark the entrance.
  // In the aisle between the rows of parked cars.
  const x = w / 2 - 1.3, z = d / 2 - Math.min(7, d - 0.6);
  s.box(x, 0, z, 1.6, 2.3, 0.9, mat('win_house', 0xf2b632, { accent: 0x14202b, cell: [1.6, 2.3], glow: 0.9 }), { collide: true });
  s.box(x, 2.3, z, 2, 0.16, 1.1, flat(0x14202b), { bottom: true });
  if (s.lod) return;
  s.box(x - 1.2, 0, d / 2 - 0.3, 0.24, 1.05, 0.24, flat(0x3b3a3c));
  for (let i = 0; i < 6; i++) s.box(x - 1.45 - i * 0.6, 0.9, d / 2 - 0.3, 0.6, 0.1, 0.07, flat(i % 2 ? TRIM : 0xd8382b));
  for (let i = rng.int(2, 4); i > 0; i--) s.prop('cone', v(rng.range(-w / 2 + 1, w / 4), 0, d / 2 - rng.range(0.3, 0.8)), 0);
});

export const empty = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  const wall = plaster(rng.pick([0xd9c7a0, 0xb4aca0, 0x9fb9b0, 0xd98c7a]), 0.9);
  const z = d / 2 - 0.2, gap = rng.range(-w / 4, w / 4);
  for (const [a, b] of [[-w / 2 + 0.1, gap - 0.9], [gap + 0.9, w / 2 - 0.1]]) {
    if (b - a < 0.8) continue;
    s.box((a + b) / 2, 0, z, b - a, 2.1, 0.25, wall, { collide: true, top: flat(0x8d877e) });
    if (b - a > 3.2) posters(s, rng, (a + b) / 2, 1.2, z + 0.14, Math.min(3, Math.floor((b - a) / 1.1)));
  }
  for (const side of [-1, 1]) s.box(side * (w / 2 - 0.15), 0, 0, 0.22, 1.7, d - 0.7, mat('block', 0xa89c8c, { wear: 0.8 }), { collide: true });
  if (s.lod) return;
  for (let i = rng.int(6, 14); i > 0; i--) bush(s, rng.range(-w / 2 + 1, w / 2 - 1), 0.1, rng.range(-d / 2 + 1, d / 2 - 2), rng.range(0.3, 0.9), rng.range(0.2, 0.5), rng.range(0.3, 0.9), rng.int(0, 2));
  for (let i = rng.int(3, 8); i > 0; i--) {
    const size = rng.range(0.2, 0.8);
    s.box(rng.range(-w / 3, w / 3), 0, rng.range(-d / 3, d / 4), size * 1.6, size * 0.7, size, mat(rng.chance(0.5) ? 'concrete' : 'brick', rng.chance(0.5) ? 0x9c958a : 0x9c4f38, { wear: 0.9 }), { rotY: rng.range(0, 3.1) });
  }
  for (let i = rng.int(1, 3); i > 0; i--) s.prop(rng.pick(['barrel', 'crate']), v(rng.range(-w / 2 + 1, w / 2 - 1), 0, rng.range(-d / 4, d / 3)), rng.range(0, 6.28));
});
