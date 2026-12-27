/** Centro Velho: narrow colonial sobrados, azulejo fronts and a few art-deco blocks over ground-floor shops. */
import type { GeometrySink, Mat } from '../../../contracts/city';
import type { Lot } from '../../../contracts/world';
import { clamp } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import { TERRACOTTA, TRIM, antenna, awning, balcony, cornice, door, flat, flatRoof, iron, mat, onLot, plaster, v, walls, waterTank } from './kit';
import { advert, shopSign } from './names';

const WALLS = [0xd9a441, 0xd98c7a, 0xf3ead7, 0x5f93b8, 0x9fb98a, 0xe3b962, 0xc4714f, 0xead2a6, 0xd9a441, 0x6fa89c];
const SHUTTERS = [0x2f6f9f, 0x2f7d5a, 0x8a3b32, 0x1f5f66, 0x5b4a86, 0x7a5230];
const FASCIAS = [0xd8382b, 0x1f8a7d, 0x14202b, 0xf2b632, 0x7a1f3d, 0x2f6f9f];

interface Front { s: GeometrySink; w: number; d: number; rng: Rng; lot: Lot; shop: boolean; floors: number }

/** Party walls are plain and stained; corner plots show windows round the side. */
const sides = ({ lot }: Front, wall: number, wear: number, upper: Mat): Mat =>
  (lot.corner ? upper : plaster(wall, Math.min(1, wear + 0.2)));

const groundFloor = (f: Front, color: number, shutter: number, gh: number, wear: number): Mat => f.shop
  ? mat('win_shop', color, { accent: f.rng.pick(FASCIAS), glow: f.rng.range(0.6, 1), wear })
  : mat('win_colonial', color, { accent: shutter, glow: 0.35, cell: [2.2, gh], wear });

const storefront = (f: Front, gh: number, color: number): void => {
  const { s, w, d, rng } = f;
  if (!f.shop) {
    door(s, -w / 2 + 1.1, d / 2, 1.15, 2.55, rng.pick(SHUTTERS));
    return;
  }
  if (rng.chance(0.55)) awning(s, 0, gh - 0.72, d / 2, w - 0.5, 1.15, color === 0xf3ead7 ? 0xd8382b : rng.pick(FASCIAS));
  shopSign(s, 'centro', rng, 0, gh - 0.35, d / 2 + 0.05, Math.min(w - 1, 6.5), 0.56);
};

const roofTop = ({ s, w, d, rng }: Front, y: number): void => {
  if (s.lod) return;
  if (rng.chance(0.7)) waterTank(s, rng.range(-w / 4, w / 4), y, -d / 4, rng.range(0.55, 0.75));
  if (rng.chance(0.5)) antenna(s, rng.range(-w / 3, w / 3), y, rng.range(-d / 3, 0), rng.range(1.6, 2.8));
  if (rng.chance(0.35)) s.box(-w / 4, y, d / 8, 2.2, 2, 2.4, plaster(rng.pick(WALLS), 0.6), { top: flat(0x8d877e, 0.5) });
};

const sobrado = (f: Front): void => {
  const { s, w, d, rng } = f;
  const color = rng.pick(WALLS), shutter = rng.pick(SHUTTERS), wear = rng.range(0.25, 0.75);
  const floors = Math.min(f.floors, 4), gh = f.shop ? 4 : 3.7, fh = 3.3, height = gh + (floors - 1) * fh;
  const upper = mat('win_colonial', color, { accent: shutter, glow: rng.range(0.2, 0.6), cell: [2.1, fh], wear });
  const side = sides(f, color, wear, upper), back = plaster(color, 0.7);
  walls(s, 0, 0, w, d, 0, gh, { front: groundFloor(f, color, shutter, gh, wear), right: f.lot.corner ? upper : side, left: f.lot.corner ? upper : side, back });
  walls(s, 0, 0, w, d, gh, height, { front: upper, right: side, left: side, back });
  s.collideBox(0, 0, 0, w, height, d);
  cornice(s, 0, d / 2 - 0.1, w - 0.2, 0.2, gh - 0.1, TRIM, 0.1, 0.2);
  storefront(f, gh, color);
  if (rng.chance(0.5)) {
    const rail = iron(rng.chance(0.5) ? 0x23272b : shutter);
    for (let floor = 1; floor < floors; floor++) if (floor === 1 || rng.chance(0.4)) balcony(s, 0, gh + (floor - 1) * fh + 0.3, d / 2, w - 0.6, 0.65, rail);
  }
  cornice(s, 0, 0, w - 0.14, d - 0.14, height - 0.2, TRIM, 0.14, 0.2);
  if (rng.chance(0.6)) {
    s.roof(0, height, 0, w, d, rng.range(1.5, 2.6), mat('rooftile', rng.pick(TERRACOTTA), { wear: rng.range(0.2, 0.7), accent: 0x8f4128 }), { axis: 'x', overhang: 0.4, hip: f.lot.corner });
  } else {
    flatRoof(s, 0, 0, w, d, height, plaster(color, wear));
    if (!s.lod) {
      // A scalloped pediment over the street front.
      s.box(0, height + 0.5, d / 2 - 0.14, w * 0.5, 0.75, 0.24, plaster(color, wear), { top: flat(TRIM) });
      s.box(0, height + 1.25, d / 2 - 0.14, w * 0.22, 0.45, 0.24, plaster(color, wear), { top: flat(TRIM) });
    }
    roofTop(f, height);
  }
  if (floors >= 3 && !f.lot.corner && rng.chance(0.18)) advert(s, rng, w / 2 + 0.03, height - 1.7, 0, Math.PI / 2, Math.min(d * 0.6, 7));
};

/** A front clad in blue-and-white tiles, with real window frames standing proud of it. */
const tiled = (f: Front): void => {
  const { s, w, d, rng } = f;
  const tint = rng.pick([0x2f6f9f, 0x1f6b63, 0xb8792c, 0x274a78]), wear = rng.range(0.2, 0.5);
  const floors = Math.min(f.floors, 3), gh = 3.9, fh = 3.4, height = gh + (floors - 1) * fh;
  const tiles = mat('azulejo', 0xe9e6da, { accent: tint, scale: rng.range(0.9, 1.35), wear });
  const side = plaster(0xead9b8, 0.6);
  walls(s, 0, 0, w, d, 0, gh, { front: groundFloor(f, 0xead9b8, tint, gh, wear), right: side, left: side, back: side });
  walls(s, 0, 0, w, d, gh, height, { front: s.lod ? mat('win_colonial', 0xd9dede, { accent: tint }) : tiles, right: side, left: side, back: side });
  s.collideBox(0, 0, 0, w, height, d);
  const bays = Math.max(2, Math.floor(w / 2.5)), span = w / bays;
  const glass = mat('glass', 0x2a3a44, { glow: 0.45 });
  if (!s.lod) {
    for (let floor = 1; floor < floors; floor++) {
      const y = gh + (floor - 1) * fh + 0.45, z = d / 2;
      for (let i = 0; i < bays; i++) {
        const x = -w / 2 + span * (i + 0.5);
        s.box(x, y, z + 0.04, 1.24, 2.2, 0.08, flat(TRIM, 0.3));
        s.quad(v(x - 0.47, y + 0.12, z + 0.09), v(x + 0.47, y + 0.12, z + 0.09), v(x + 0.47, y + 2.06, z + 0.09), v(x - 0.47, y + 2.06, z + 0.09), glass);
        s.box(x, y + 0.12, z + 0.1, 0.06, 1.94, 0.02, flat(TRIM, 0.2));
        s.box(x, y - 0.1, z + 0.1, 1.45, 0.12, 0.2, flat(TRIM, 0.4), { bottom: true });
        s.box(x, y + 2.2, z + 0.07, 1.4, 0.14, 0.14, flat(tint, 0.3), { bottom: true });
      }
    }
  }
  storefront(f, gh, 0xf3ead7);
  cornice(s, 0, d / 2 - 0.1, w - 0.2, 0.2, gh - 0.12, tint, 0.1, 0.22);
  cornice(s, 0, 0, w - 0.14, d - 0.14, height - 0.14, TRIM, 0.16, 0.24);
  s.roof(0, height + 0.1, 0, w, d, rng.range(1.5, 2.4), mat('rooftile', rng.pick(TERRACOTTA), { wear: 0.4, accent: 0x8f4128 }), { axis: 'x', overhang: 0.35 });
};

/** Art-deco block: vertical fins, a marquee and a stepped crown. */
const deco = (f: Front): void => {
  const { s, w, d, rng } = f;
  const color = rng.pick([0xf3ead7, 0xe2a892, 0x9fc4b4, 0xead2a6, 0xb9c6d4]);
  const trim = rng.pick([0x1f5f66, 0x7a1f3d, 0x2f6f9f, 0xb98b3e]), wear = rng.range(0.15, 0.5);
  const floors = Math.max(3, f.floors), gh = 4.3, fh = 3.2, height = gh + (floors - 1) * fh;
  const upper = mat(rng.chance(0.6) ? 'win_flat' : 'win_strip', color, { accent: trim, glow: rng.range(0.2, 0.55), cell: [2.3, fh], wear });
  const side = f.lot.corner ? upper : plaster(color, wear + 0.2);
  walls(s, 0, 0, w, d, 0, gh, { front: mat('win_shop', color, { accent: trim, glow: 0.9, wear }), right: side, left: side, back: plaster(color, 0.6) });
  walls(s, 0, 0, w, d, gh, height, { front: upper, right: side, left: side, back: plaster(color, 0.6) });
  s.collideBox(0, 0, 0, w, height, d);
  flatRoof(s, 0, 0, w, d, height, plaster(color, wear));
  if (!s.lod) {
    const fins = Math.max(2, Math.round(w / 2.9));
    for (let i = 0; i <= fins; i++) {
      const x = -w / 2 + 0.14 + (i * (w - 0.28)) / fins;
      const rise = Math.abs(i - fins / 2) < 1.1 ? 1.3 : 0.75;
      s.box(x, gh, d / 2 + 0.07, 0.24, height - gh + rise, 0.16, flat(TRIM, 0.35));
    }
    s.box(0, gh - 0.5, d / 2 + 0.6, w - 0.4, 0.18, 1.2, flat(trim, 0.3), { bottom: true });
    roofTop(f, height);
  }
  s.box(0, height, d / 2 - 0.35, w * 0.56, 1, 0.5, plaster(color, wear), { top: flat(trim) });
  s.box(0, height + 1, d / 2 - 0.35, w * 0.3, 0.9, 0.45, plaster(color, wear), { top: flat(trim) });
  s.box(0, height + 1.9, d / 2 - 0.35, 0.24, 1.7, 0.24, flat(trim));
  shopSign(s, 'centro', rng, 0, gh - 0.02, d / 2 + 1.24, Math.min(w - 1.4, 5.5), 0.66);
};

export const centroBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, lw, ld) => {
  const roll = rng.next();
  const front: Front = {
    s, w: lw - 0.1, d: ld - 0.1, rng, lot,
    shop: lot.use === 'commercial' || rng.chance(0.3),
    floors: clamp(Math.round((lot.maxHeight - 0.8) / 3.3), 2, 5),
  };
  if (front.floors >= 4 || roll < 0.14) deco(front);
  else if (roll < 0.34) tiled(front);
  else sobrado(front);
});
