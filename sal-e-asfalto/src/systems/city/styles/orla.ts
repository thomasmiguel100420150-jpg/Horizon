/** Orla das Garças (white balconied hotels, striped awnings) and Ilha da Coroa (marble villas). */
import type { GeometrySink } from '../../../contracts/city';
import type { Lot } from '../../../contracts/world';
import { clamp } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import { TERRACOTTA, TRIM, awning, bar, cornice, deck, door, flat, flatRoof, gardenWall, iron, mat, onLot, palm, plaster, v, walls, waterTank } from './kit';
import { shopSign } from './names';

const WALLS = [0xf4f1e8, 0xf4f1e8, 0x9fd3c7, 0xf2d7c9, 0xf7e3a1, 0xbfe0ef, 0xf0b8a0];
const ACCENTS = [0x2f9c8c, 0xd8382b, 0x2f6f9f, 0xe08a1e];
const HOTELS = ['HOTEL CORAL AZUL', 'POUSADA TRÊS GAIVOTAS', 'HOTEL MAR ABERTO', 'PALACE DAS GARÇAS', 'HOTEL BRISA LARGA', 'POUSADA CONCHA'];

/** Parasol and table on a terrace. */
const parasol = (s: GeometrySink, x: number, y: number, z: number, color: number): void => {
  if (s.lod) return;
  s.cylinder(x, y, z, 0.04, 2.1, iron(0xd9d2c4), { sides: 4 });
  s.cylinder(x, y + 1.85, z, 1.15, 0.42, mat('fabric', color, { accent: TRIM }), { sides: 8, top: 0.05 });
  s.cylinder(x, y, z, 0.5, 0.75, flat(TRIM), { sides: 8, top: 0.5 });
};

const hotel = (s: GeometrySink, w: number, d: number, lot: Lot, rng: Rng): void => {
  const floors = clamp(Math.round(lot.maxHeight / 3), 3, 8), gh = 4.1, fh = 3, height = gh + (floors - 1) * fh;
  const color = rng.pick(WALLS), accent = rng.pick(ACCENTS), wear = rng.range(0.12, 0.4);
  const upper = mat('win_balcony', color, { accent: 0x3b4a52, glow: rng.range(0.2, 0.55), cell: [rng.range(2.6, 3.4), fh], wear });
  const side = mat('win_flat', color, { accent, glow: 0.3, cell: [3.4, fh], wear });
  walls(s, 0, 0, w, d, 0, gh, { front: mat('win_shop', color, { accent, glow: 0.9, wear }), right: side, left: side, back: plaster(color, 0.5) });
  walls(s, 0, 0, w, d, gh, height, { front: upper, right: side, left: side, back: side });
  s.collideBox(0, 0, 0, w, height, d);
  flatRoof(s, 0, 0, w, d, height, plaster(color, wear), mat('tiles', 0xd8cfbe, { wear: 0.35 }), 0.9);
  const front = d / 2;
  if (!s.lod) {
    // Continuous balconies with a painted or a railed front.
    const solid = rng.chance(0.55), band = rng.chance(0.5) ? accent : TRIM;
    for (let floor = 1; floor < floors; floor++) {
      const y = gh + (floor - 1) * fh;
      s.box(0, y - 0.02, front + 0.5, w - 0.3, 0.14, 1, flat(TRIM, 0.3), { bottom: true });
      if (solid) s.box(0, y + 0.12, front + 0.97, w - 0.3, 0.86, 0.07, flat(band, 0.25), { top: flat(TRIM) });
      else {
        s.box(0, y + 1.02, front + 0.97, w - 0.3, 0.07, 0.07, iron(0x2f4a52));
        for (let x = -w / 2 + 0.2; x <= w / 2 - 0.2; x += 1.1) bar(s, x, y + 0.12, front + 0.97, 0.06, 0.92, iron(0x2f4a52));
      }
    }
    awning(s, 0, gh - 0.75, front, w - 1.2, 1.5, accent);
    shopSign(s, 'orla', rng, 0, gh - 0.35, front + 0.05, Math.min(w * 0.45, 7), 0.55);
    waterTank(s, -w / 4, height, -d / 4, 0.95);
    // Roof terrace: a slatted pergola.
    if (rng.chance(0.5)) {
      for (const x of [w / 8, w / 2 - 0.8]) for (const z of [-d / 4, d / 4]) s.box(x, height, z, 0.12, 2.4, 0.12, flat(TRIM));
      for (let z = -d / 4; z <= d / 4; z += 0.7) s.box(w / 4 + w / 16, height + 2.4, z, w / 2 - w / 8 - 0.5, 0.1, 0.14, mat('wood', 0xb98a52));
    } else parasol(s, w / 5, height, 0, accent);
  }
  if (floors >= 4) {
    const width = Math.min(w * 0.82, 11);
    s.sign(v(0, height + 1.9, front - 0.4), 0, { text: rng.pick(HOTELS), width, height: Math.max(1.5, width * 0.16), bg: 0x10151d, fg: rng.pick([0xff5a3c, 0x45e0c0, 0xffc53d]), style: 'neon' });
    if (!s.lod) for (const x of [-width / 3, width / 3]) s.box(x, height, front - 0.45, 0.1, 1.2, 0.1, iron());
  }
};

const terrace = (s: GeometrySink, w: number, d: number, _lot: Lot, rng: Rng): void => {
  const color = rng.pick(WALLS), accent = rng.pick(ACCENTS), height = 4.4 + (rng.chance(0.5) ? 3.1 : 0);
  const body = d - 3.2, z = -1.6;
  const shop = mat('win_shop', color, { accent, glow: 0.95 }), side = plaster(color, 0.35);
  walls(s, 0, z, w, body, 0, 4.4, { front: shop, right: side, left: side, back: side });
  if (height > 4.5) walls(s, 0, z, w, body, 4.4, height, { front: mat('win_balcony', color, { accent: 0x3b4a52, glow: 0.4 }), right: side, left: side, back: side });
  s.collideBox(0, 0, z, w, height, body);
  flatRoof(s, 0, z, w, body, height, side);
  cornice(s, 0, z + body / 2 - 0.1, w - 0.1, 0.2, height - 0.2, accent, 0.12, 0.22);
  if (s.lod) return;
  const front = z + body / 2;
  awning(s, 0, 3.55, front, w - 0.6, 2.1, accent);
  shopSign(s, 'orla', rng, 0, 4.05, front + 0.06, Math.min(w - 2, 7), 0.62);
  for (let x = -w / 2 + 2; x < w / 2 - 1.5; x += rng.range(3.2, 4.4)) parasol(s, x, 0, d / 2 - 0.9, rng.pick(ACCENTS));
  waterTank(s, -w / 4, height, z - body / 5);
};

export const orlaBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, lw, ld) => {
  const w = lw - 0.9, d = ld - 0.3;
  if (lot.use === 'commercial' && rng.chance(0.55)) terrace(s, w, d, lot, rng);
  else {
    hotel(s, w - 0.6, d - 1.6, lot, rng);
    if (!s.lod && lw > 17) for (const side of [-1, 1]) palm(s, side * (lw / 2 - 0.9), ld / 2 - 0.9, rng.range(4.5, 7), rng);
  }
});

export const coroaBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, lw, ld) => {
  const w = lw * 0.72, d = ld * 0.5, z = -ld / 2 + d / 2 + 1, height = 6.8;
  const stone = rng.pick([0xeee8dc, 0xf3ead7, 0xe9d8c4, 0xf4f1e8]), gold = 0xc9a24a, wine = 0x7a1f3d;
  const front = mat('win_colonial', stone, { accent: rng.pick([wine, 0x1f5f66, 0x274a78]), glow: rng.range(0.4, 0.75), cell: [2.6, 3.4], wear: 0.08 });
  walls(s, 0, z, w, d, 0, height, { front, right: front, left: front, back: front });
  s.collideBox(0, 0, z, w, height, d);
  s.roof(0, height, z, w, d, 2.2, mat('rooftile', rng.pick(TERRACOTTA), { wear: 0.15, accent: 0x9a4a30 }), { hip: true, overhang: 0.6 });
  cornice(s, 0, z, w, d, 3.35, gold, 0.12, 0.14);
  // Columned portico.
  const porch = z + d / 2;
  for (const x of [-w * 0.2, -w * 0.07, w * 0.07, w * 0.2]) s.cylinder(x, 0, porch + 1.7, 0.2, 3.4, flat(stone, 0.05), { sides: 8, top: 0.16, collide: true });
  s.box(0, 3.4, porch + 0.95, w * 0.48, 0.45, 2, flat(stone, 0.08), { bottom: true });
  s.box(0, 3.85, porch + 0.95, w * 0.3, 0.3, 1.9, flat(gold, 0.1));
  door(s, 0, porch, 1.7, 2.8, wine, gold);
  gardenWall(s, lw - 0.2, ld / 2 - 0.15, plaster(stone, 0.2), 0, 0.8);
  // Pool and palms in the front garden.
  const pool = ld / 2 - 3.2, px = -lw / 4;
  s.box(px, 0, pool, 5, 0.22, 2.8, flat(stone, 0.1), { top: null });
  deck(s, px, pool, 4.6, 2.4, 0.16, mat('glass', 0x2fb8c8, { glow: 0.5 }));
  for (const side of [-1, 1]) palm(s, side * (lw / 2 - 1.4), ld / 2 - 1.6, rng.range(4.5, 6.5), rng);
});
