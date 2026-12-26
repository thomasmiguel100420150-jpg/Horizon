/** Cais do Ferro (sheds, tanks, containers) and Vila Operária (saw-tooth factories, chimneys, workers' rows). */
import type { GeometrySink } from '../../../contracts/city';
import type { Lot } from '../../../contracts/world';
import { clamp } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import { TERRACOTTA, TRIM, door, flat, flatRoof, gardenWall, iron, mat, onLot, plaster, v, walls, waterTank } from './kit';
import { posters, shopSign } from './names';

const SHEDS = [0x6f8f9a, 0x8f9a7a, 0xb0a596, 0xa4492b, 0x7a8aa0, 0xd0c6b2, 0x5f7f6f];
const BOXES = [0x2f5f8f, 0xd9702a, 0x3f7d55, 0xa4492b, 0xc9b56a, 0x55606a, 0x8a2f3a];
const BRICK = 0x9c4f38;

/** A shipping container, long side along x unless turned. */
export const container = (s: GeometrySink, x: number, y: number, z: number, color: number, turn = false): void => {
  s.box(x, y, z, 6.1, 2.6, 2.44, mat('container', color, { wear: 0.6 }), { rotY: turn ? Math.PI / 2 : 0, collide: true, top: flat(color, 0.6) });
};

export const stacks = (s: GeometrySink, x0: number, x1: number, z0: number, z1: number, rng: Rng): void => {
  for (let x = x0 + 3.2; x <= x1 - 3; x += 6.5) {
    for (let z = z0 + 1.4; z <= z1 - 1.3; z += 2.8) {
      if (rng.chance(0.42)) continue;
      const high = rng.int(1, 3);
      for (let k = 0; k < high; k++) container(s, x + rng.range(-0.15, 0.15), k * 2.6, z, rng.pick(BOXES));
    }
  }
};

const shed = (s: GeometrySink, w: number, d: number, z: number, lot: Lot, rng: Rng, height: number): void => {
  const color = rng.pick(SHEDS), wear = rng.range(0.4, 0.9);
  const skin = mat('corrugated', color, { wear }), base = mat('block', 0x9c958a, { wear: 0.6 });
  walls(s, 0, z, w, d, 0, 1.2, { front: base, right: base, left: base, back: base });
  const clerestory = mat('win_factory', color, { accent: 0x3b3a3c, glow: 0.2, cell: [3, 2], wear });
  walls(s, 0, z, w, d, 1.2, height - 2.2, { front: skin, right: skin, left: skin, back: skin });
  walls(s, 0, z, w, d, height - 2.2, height, { front: clerestory, right: clerestory, left: clerestory, back: clerestory });
  s.collideBox(0, 0, z, w, height, d);
  s.roof(0, height, z, w, d, clamp(Math.min(w, d) * 0.12, 1.6, 4), mat('corrugated', rng.pick([0x8b9096, 0xa4492b, 0x6f8f9a, 0xb7b0a2]), { accent: 0x8a4a32, wear: 0.6 }), { overhang: 0.5 });
  const front = z + d / 2;
  // Roller doors with their frames.
  const doors = Math.max(1, Math.floor(w / 11));
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + (w / doors) * (i + 0.5), dw = Math.min(5, w / doors - 2.4), dh = Math.min(4.6, height - 2.6);
    if (s.lod) break;
    s.box(x, 0, front + 0.04, dw + 0.5, dh + 0.25, 0.1, flat(0x3b3a3c, 0.5));
    s.box(x, 0, front + 0.1, dw, dh, 0.06, mat('corrugated', rng.pick([0x6a6f75, 0x8a7a5a, 0x46606a]), { wear: 0.6, scale: 1.4 }), { rotY: 0 });
    s.box(x, dh + 0.3, front + 0.2, dw + 0.7, 0.22, 0.4, iron(0xd9a441), { bottom: true });
  }
  if (s.lod) return;
  shopSign(s, lot.district, rng, 0, height - 1.1, front + 0.08, Math.min(w * 0.5, 12), 1.3);
  for (let x = -w / 2 + 4; x < w / 2 - 3; x += 9) s.cylinder(x, height + 0.9, z, 0.55, 0.9, iron(0x9aa1a6), { sides: 8, top: 0.7 });
};

const tanks = (s: GeometrySink, w: number, d: number, rng: Rng): void => {
  const n = Math.max(1, Math.floor(w / 13));
  const r = clamp(Math.min(w / n, d) * 0.38, 3, 7);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5), z = -d / 2 + r + 1.5, h = rng.range(7, 13);
    const color = rng.pick([0xe2ded3, 0xc9b56a, 0x8a9aa6, 0xa4492b]);
    s.cylinder(x, 0, z, r, h, mat('rust', color, { accent: 0x8a4a2c, wear: 0.5 }), { sides: 16, collide: true });
    s.cylinder(x, h, z, r, r * 0.22, flat(color, 0.6), { sides: 16, top: 0.4 });
    if (s.lod) continue;
    for (const y of [h * 0.35, h * 0.7]) s.cylinder(x, y, z, r + 0.06, 0.14, iron(0x55585c), { sides: 16 });
    s.tube([v(x + r + 0.2, 0, z), v(x + r + 0.2, h + 0.6, z), v(x, h + r * 0.22 + 0.4, z)], 0.12, iron(0x9aa1a6), 6);
    s.tube([v(x, 0.7, z + r), v(x, 0.7, z + r + 2.5), v(x + 3, 0.7, z + r + 2.5)], 0.2, mat('rust', 0x8a6a4a), 6);
  }
};

export const chimney = (s: GeometrySink, x: number, z: number, h: number): void => {
  s.cylinder(x, 0, z, 1.35, h, mat('brick', BRICK, { wear: 0.5, scale: 1.4 }), { sides: 12, top: 0.8, collide: true });
  for (const [y, r] of [[h * 0.86, 1.02], [h - 0.5, 0.98]]) s.cylinder(x, y, z, r, 0.4, flat(0xd9d2c4, 0.6), { sides: 12, top: r - 0.02 });
};

/** Brick works with a saw-tooth roof. */
const factory = (s: GeometrySink, w: number, d: number, rng: Rng): void => {
  const height = rng.range(7, 9.5), fd = d - 5, z = -2.4;
  const brick = rng.pick([BRICK, 0xa85a3c, 0x8a4a3a, 0xb08a66]);
  const front = mat('win_factory', brick, { glow: rng.range(0.1, 0.35), accent: 0x35393d, cell: [3.1, height / 2], wear: 0.55 });
  walls(s, 0, z, w, fd, 0, height, { front, right: front, left: front, back: front });
  s.collideBox(0, 0, z, w, height, fd);
  const teeth = Math.max(2, Math.round(w / 8)), span = w / teeth, rise = 2.3;
  const tin = mat('corrugated', 0x8b9096, { wear: 0.7, accent: 0x8a4a32 }), glass = mat('glass', 0x46606a, { glow: 0.25 });
  for (let i = 0; i < teeth; i++) {
    const a = -w / 2 + i * span, b = a + span, near = z + fd / 2, far = z - fd / 2;
    s.quad(v(a, height, near), v(b, height + rise, near), v(b, height + rise, far), v(a, height, far), tin);
    s.quad(v(b, height, near), v(b, height, far), v(b, height + rise, far), v(b, height + rise, near), glass);
    for (const [edge, flip] of [[near, false], [far, true]] as const) {
      const p = v(a, height, edge), q = v(b, height, edge), r = v(b, height + rise, edge);
      s.tri(p, flip ? r : q, flip ? q : r, mat('brick', brick, { wear: 0.5 }));
    }
  }
  chimney(s, w / 2 - 2.5, d / 2 - 2.6, rng.range(17, 27));
  if (s.lod) return;
  door(s, -w / 4, z + fd / 2, 3.2, 3.4, 0x46606a, 0xd9a441);
  shopSign(s, 'operaria', rng, -w / 4, 4.3, z + fd / 2 + 0.08, Math.min(w * 0.35, 9), 1.1);
  posters(s, rng, w / 6, 1.7, z + fd / 2 + 0.07, 3);
};

/** A worker's house behind a low wall. */
const rowHouse = (s: GeometrySink, w: number, d: number, lot: Lot, rng: Rng): void => {
  const floors = lot.maxHeight > 6.4 && rng.chance(0.6) ? 2 : 1, height = floors * 3 + 0.3;
  const yard = 2.6, body = d - yard - 0.4, z = -yard / 2;
  const color = rng.pick([0x7fa08a, BRICK, 0xd9c7a0, 0xd98c7a, 0x8fa9b8, 0xc4714f, 0xe3b962]);
  const skin = color === BRICK ? { pattern: 'brick' as const, color } : plaster(color, 0.5);
  const front = mat('win_house', color, { accent: rng.pick([0x2f7d5a, 0x2f6f9f, 0x8a3b32, TRIM]), glow: rng.range(0.3, 0.7), wear: 0.55, cell: [2.7, 3] });
  walls(s, 0, z, w - 0.2, body, 0, height, { front, right: skin, left: skin, back: skin });
  s.collideBox(0, 0, z, w - 0.2, height, body);
  const tin = rng.chance(0.5);
  s.roof(0, height, z, w - 0.2, body, rng.range(1.2, 2),
    tin ? mat('corrugated', 0x9aa1a6, { wear: 0.75 }) : mat('rooftile', rng.pick(TERRACOTTA), { wear: 0.6, accent: 0x8a4a32 }), { axis: 'x', overhang: 0.4 });
  gardenWall(s, w - 0.15, d / 2 - 0.15, plaster(rng.chance(0.5) ? color : 0xb4aca0, 0.6), rng.range(-w / 4, w / 4), 0.95);
  if (s.lod) return;
  if (rng.chance(0.35)) s.box(w / 4, height, z - body / 4, 0.55, 2.6, 0.55, { pattern: 'brick', color: BRICK }, { top: flat(0x3b3a3c) });
  if (rng.chance(0.4)) waterTank(s, -w / 4, height + 0.55, z - body / 3, 0.55);
  if (rng.chance(0.5)) s.prop(rng.pick(['barrel', 'crate']), v(w / 2 - 0.9, 0, d / 2 - 1.4), rng.range(0, 6.28));
};

const smallShop = (s: GeometrySink, w: number, d: number, lot: Lot, rng: Rng): void => {
  const height = rng.chance(0.5) ? 7.2 : 4.2, color = rng.pick([0xd9c7a0, 0x8fa9b8, 0xd98c7a, 0x9fb98a]);
  const skin = plaster(color, 0.45);
  walls(s, 0, 0, w - 0.3, d - 0.3, 0, 4.2, { front: mat('win_shop', color, { accent: rng.pick([0xd8382b, 0x1f8a7d, 0x2f6f9f]) }), right: skin, left: skin, back: skin });
  if (height > 4.2) walls(s, 0, 0, w - 0.3, d - 0.3, 4.2, height, { front: mat('win_house', color, { accent: TRIM }), right: skin, left: skin, back: skin });
  s.collideBox(0, 0, 0, w - 0.3, height, d - 0.3);
  flatRoof(s, 0, 0, w - 0.3, d - 0.3, height, skin);
  shopSign(s, lot.district, rng, 0, 3.85, d / 2 - 0.09, Math.min(w - 1.6, 6), 0.55);
};

export const caisBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  const roll = rng.next();
  if (roll < 0.56) {
    // A shed at the back of its yard, with freight in front.
    const depth = d * rng.range(0.62, 0.74);
    shed(s, w - 1.2, depth, -d / 2 + depth / 2 + 0.3, lot, rng, clamp(lot.maxHeight, 7.5, 13));
    const yard = -d / 2 + depth + 1.2;
    if (rng.chance(0.55)) stacks(s, -w / 2, rng.range(0, w / 2), yard, d / 2 - 0.3, rng);
    if (!s.lod) {
      for (let i = rng.int(2, 7); i > 0; i--) s.prop(rng.pick(['barrel', 'crate', 'crate']), v(rng.range(w * 0.1, w / 2 - 1), 0, rng.range(yard, d / 2 - 1)), rng.range(0, 6.28));
      for (let x = -w / 2 + 1; x < w / 2 - 1; x += 2) if (Math.abs(x) > 4) s.prop('fence', v(x, 0, d / 2 - 0.1));
    }
  } else if (roll < 0.72) tanks(s, w, d, rng);
  else if (roll < 0.92) stacks(s, -w / 2, w / 2, -d / 2, d / 2, rng);
  else shed(s, w - 1.2, d - 1.2, 0, lot, rng, clamp(lot.maxHeight + 1, 9, 14));
});

export const operariaBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, w, d) => {
  if (lot.use === 'industrial') {
    if (w > 22) factory(s, w - 1.4, d - 0.6, rng);
    else shed(s, w - 0.8, d - 0.8, 0, lot, rng, 7);
  } else if (lot.use === 'commercial') smallShop(s, w, d, lot, rng);
  else rowHouse(s, w, d, lot, rng);
});
