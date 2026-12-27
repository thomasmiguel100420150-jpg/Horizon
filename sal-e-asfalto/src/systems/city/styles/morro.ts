/** Morro do Farol: bright houses stacked on the slope, raw brick at the back, tanks, washing and kites' rooftops. */
import type { GeometrySink, Mat } from '../../../contracts/city';
import type { Lot } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';
import { antenna, clothesline, door, flat, mat, onLot, plaster, v, walls, waterTank } from './kit';
import { shopSign } from './names';

const BRIGHT = [0x36b5b0, 0xe5688a, 0xf2c14e, 0x9ccc4a, 0xee7b34, 0x64a9e0, 0x8c6bc4, 0xd64541, 0x2f9e6b, 0xf3ead7, 0xf08fb0, 0x3f7fd1];
const SHUTTERS = [0x23527a, 0x2f7d5a, 0x8a3b32, 0xf3ead7, 0x6b4a86];
const BRICK = 0xb5654a;

export const morroBuilding = (lot: Lot, rng: Rng, sink: GeometrySink): void => onLot(sink, lot, (s, lw, ld) => {
  const tall = Math.max(1, Math.min(3, Math.floor(lot.maxHeight / 2.7)));
  // The foundation reaches down the slope so nothing floats.
  s.box(0, -4, 0, lw - 0.05, 4.05, ld - 0.05, mat('block', 0x9c7a66, { wear: 0.6 }), { top: null, collide: true });
  let w = lw - 0.1, d = ld - 0.1, x = 0, z = 0, y = 0;
  const raw = mat('block', BRICK, { wear: 0.45 });
  for (let floor = 0; floor < tall; floor++) {
    const h = rng.range(2.6, 2.95), color = rng.pick(BRIGHT), shutter = rng.pick(SHUTTERS);
    const painted = mat('win_house', color, { accent: shutter, glow: rng.range(0.3, 0.8), wear: rng.range(0.25, 0.75), cell: [2.5, h] });
    const sidePick = rng.next();
    const side: Mat = sidePick < 0.34 ? raw : sidePick < 0.6 ? painted : plaster(color, 0.6);
    walls(s, x, z, w, d, y, y + h, { front: painted, right: side, left: side, back: sidePick < 0.6 ? raw : side });
    s.collideBox(x, y, z, w, h, d);
    if (floor === 0 && rng.chance(0.13)) shopSign(s, 'morro', rng, x, y + h - 0.35, z + d / 2 + 0.05, Math.min(w - 1, 4), 0.55);
    y += h;
    const nw = w * rng.range(0.66, 0.96), nd = d * rng.range(0.66, 0.96);
    if (floor < tall - 1) {
      // The slab of the floor below becomes a little terrace.
      s.box(x, y - 0.06, z, w + 0.24, 0.14, d + 0.24, flat(0xb4aca0, 0.6), { bottom: true });
      x += ((w - nw) / 2) * rng.pick([-1, 0, 1]);
      z -= (d - nd) / 2;
      w = nw; d = nd;
    }
  }
  const front = z + d / 2;
  const roof = rng.next();
  if (roof < 0.34) {
    s.roof(x, y, z, w, d, rng.range(0.8, 1.4), mat('rooftile', rng.pick([0xc4633c, 0xb5553a, 0xc9714a]), { wear: 0.55, accent: 0x8a4a32 }), { axis: 'x', overhang: 0.35 });
  } else if (roof < 0.48) {
    // A tin lean-to, held down with blocks.
    const rise = 0.55, a = x - w / 2 - 0.25, b = x + w / 2 + 0.25;
    const tin = mat('corrugated', rng.pick([0x9aa1a6, 0x7f9aa8, 0xb0a596]), { wear: 0.7 });
    s.quad(v(a, y + 0.05, front + 0.4), v(b, y + 0.05, front + 0.4), v(b, y + rise, z - d / 2 - 0.2), v(a, y + rise, z - d / 2 - 0.2), tin, { doubleSided: true });
    s.box(x - w / 4, y + 0.3, z, 0.4, 0.2, 0.3, raw);
    s.box(x + w / 4, y + 0.24, z + d / 8, 0.4, 0.2, 0.3, raw);
  } else {
    s.box(x, y, z, w + 0.3, 0.18, d + 0.3, flat(0xaaa296, 0.65), { bottom: true });
    if (!s.lod) {
      const top = y + 0.18;
      if (rng.chance(0.75)) waterTank(s, x + rng.range(-w / 4, w / 4), top, z - d / 4, 0.55);
      if (rng.chance(0.45)) clothesline(s, x, top, z + d / 5, w * 0.7, rng);
      else s.box(x, top, front - 0.06, w, 0.55, 0.12, rng.chance(0.5) ? raw : plaster(rng.pick(BRIGHT), 0.5));
      // Rebar left standing for the floor that is coming next year.
      if (rng.chance(0.4)) for (const cx of [-1, 1]) for (const cz of [-1, 1]) s.box(x + cx * (w / 2 - 0.12), top, z + cz * (d / 2 - 0.12), 0.05, rng.range(0.4, 0.9), 0.05, flat(0x6b4034));
    }
  }
  if (s.lod) return;
  if (rng.chance(0.3)) antenna(s, x + w / 3, y, z - d / 4, rng.range(1.2, 2));
  door(s, rng.range(-lw / 4, lw / 4), ld / 2 - 0.05, 0.95, 2.1, rng.pick(SHUTTERS));
  if (rng.chance(0.3)) {
    // Outside stairs up to the neighbour's floor.
    for (let i = 0; i < 6; i++) s.box(lw / 2 - 0.55, i * 0.3, ld / 2 + 0.75 - i * 0.28, 0.9, 0.3, 0.3, flat(0xb4aca0, 0.6));
  }
});
