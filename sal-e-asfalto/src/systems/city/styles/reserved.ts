/**
 * Stand-ins for the named places, keyed by the reservation id. A landmark registered with the same id
 * (or standing inside the plot) replaces the one here.
 */
import type { GeometrySink, Mat } from '../../../contracts/city';
import type { Lot, Point2 } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';
import { TERRACOTTA, TRIM, antenna, awning, balcony, bush, cornice, deck, door, flat, flatRoof, gardenWall, iron, mat, onLot, palm, plaster, v, walls, waterTank } from './kit';
import { posters } from './names';
import { plaza } from './open';
import { container, stacks } from './works';

interface Plot { s: GeometrySink; w: number; d: number; lot: Lot; rng: Rng; name: string }

const nameSign = ({ s, name }: Plot, x: number, y: number, z: number, width: number, bg: number, fg: number, height = 0.9): void =>
  s.sign(v(x, y, z), 0, { text: name, width, height, bg, fg, style: 'plate' });

/** A plain solid: four walls, a parapet roof and its collider. */
const solid = (s: GeometrySink, x: number, z: number, w: number, d: number, h: number, front: Mat, side: Mat = front): void => {
  walls(s, x, z, w, d, 0, h, { front, right: side, left: side, back: side });
  flatRoof(s, x, z, w, d, h, side);
  s.collideBox(x, 0, z, w, h, d);
};

/** Shop, snack bar or workshop front with the place's name over the door. */
const shopFront = (p: Plot): void => {
  const { s, w, d, rng } = p;
  const color = rng.pick([0xf2b632, 0x4fb3a5, 0xd98c7a, 0xf3ead7, 0x9fb98a]), body = Math.min(d - 3, 10), z = d / 2 - 2.6 - body / 2;
  solid(s, 0, z, w - 0.8, body, 4.4, mat('win_shop', color, { accent: rng.pick([0xd8382b, 0x1f8a7d, 0x2f6f9f]), glow: 1, wear: 0.3 }), plaster(color, 0.45));
  const front = z + body / 2;
  nameSign(p, 0, 4.05, front + 0.08, Math.min(w - 1.6, 8), 0x14202b, 0xf4ead2, 0.8);
  awning(s, 0, 3.4, front, w - 1.6, 1.7, rng.pick([0xd8382b, 0x2f9c8c, 0xe08a1e]));
  if (p.lot.reserved!.startsWith('lanche')) for (let x = -w / 2 + 1.8; x < w / 2 - 1.4; x += 3) {
    s.cylinder(x, 0, d / 2 - 1, 0.45, 0.75, flat(TRIM), { sides: 8, top: 0.45, collide: true });
    s.cylinder(x, 0.75, d / 2 - 1, 0.04, 1.4, iron(), { sides: 4 });
    s.cylinder(x, 2, d / 2 - 1, 0.95, 0.35, mat('fabric', 0xd8382b, { accent: TRIM }), { sides: 8, top: 0.05 });
  }
  if (p.lot.reserved === 'radio_valvula') for (let i = 0; i < 4; i++) antenna(s, -w / 3 + (i * w) / 4.5, 4.4, z - body / 4, 1.6 + (i % 3) * 0.8);
  else waterTank(s, w / 5, 4.4, z - body / 5);
  s.lamp(v(0, 3, front + 1), 0xffd9a0, 5, 0.7);
};

const workshop = (p: Plot): void => {
  const { s, w, d, rng } = p;
  const color = rng.pick([0x6f8f9a, 0xa4492b, 0xc9b56a, 0x5f7f6f]), body = d - 4, z = -2;
  solid(s, 0, z, w - 1, body, 5.2, mat('corrugated', color, { wear: 0.65 }), mat('block', 0xb4aca0, { wear: 0.6 }));
  const front = z + body / 2;
  s.box(-w / 8, 0, front + 0.05, w * 0.5, 3.7, 0.1, mat('corrugated', 0x6a6f75, { wear: 0.5, scale: 1.4 }));
  s.box(-w / 8, 3.7, front + 0.2, w * 0.52, 0.25, 0.4, iron(0xf2b632), { bottom: true });
  nameSign(p, 0, 4.55, front + 0.12, Math.min(w - 2, 8), 0xf2b632, 0x14202b);
  for (let i = 0; i < 4; i++) s.prop('barrel', v(w / 2 - 1.2 - (i % 2) * 0.7, 0, front + 0.7 + Math.floor(i / 2) * 0.7), i);
  s.lamp(v(-w / 8, 4, front + 1), 0xd8ffd8, 6, 0.8);
};

const police = (p: Plot): void => {
  const { s, w, d } = p;
  const body = d - 4, z = -2, front = z + body / 2;
  const face = mat('win_flat', 0xf1ece0, { accent: 0x23527a, glow: 0.7, cell: [2.4, 3.2], wear: 0.25 });
  solid(s, 0, z, w - 1, body, 7, face);
  cornice(s, 0, z, w - 1.1, body - 0.1, 3.2, 0x23527a, 0.14, 0.45);
  nameSign(p, 0, 3.45, front + 0.18, Math.min(w - 2, 9), 0x23527a, 0xf4f1e8, 0.75);
  door(s, 0, front, 2, 2.7, 0x23527a);
  for (const side of [-1, 1]) {
    s.box(side * 1.7, 2.3, front + 0.2, 0.3, 0.4, 0.3, mat('emissive', 0x3f7fff, { glow: 0.9 }));
    s.lamp(v(side * 1.7, 2.6, front + 0.6), 0x6f9fff, 4, 0.6);
  }
  antenna(s, w / 4, 7, z, 4);
};

const hospital = (p: Plot): void => {
  const { s, w, d } = p;
  const body = d - 7, z = -3.5, front = z + body / 2, h = 15;
  const face = mat('win_strip', 0xf1ede2, { accent: 0x2f9c8c, glow: 0.6, cell: [1.8, 3.6], wear: 0.15 });
  solid(s, 0, z, w - 2, body, h, face);
  solid(s, 0, front + 1.8, Math.min(w * 0.4, 16), 3.6, 4, mat('win_shop', 0xf1ede2, { accent: 0x2f9c8c, glow: 1 }));
  nameSign(p, 0, 3.6, front + 3.68, Math.min(w * 0.38, 13), 0x1f5fa8, 0xf4f1e8, 0.7);
  s.sign(v(0, h - 2, front + 0.12), 0, { text: 'H', width: 3, height: 3, bg: 0x1f5fa8, fg: 0xf4f1e8, style: 'neon' });
  waterTank(s, -w / 4, h, z, 1.6);
  s.lamp(v(0, 3.2, front + 4.4), 0xd8ffe0, 8);
};

const chapel = (p: Plot): void => {
  const { s, w, d } = p;
  const nw = Math.min(w - 3, 9), nd = Math.min(d - 4, 14), z = -d / 2 + nd / 2 + 0.6, front = z + nd / 2;
  const white = plaster(0xf4f0e4, 0.3), blue = flat(0x2f6f9f, 0.3);
  walls(s, 0, z, nw, nd, 0, 6, { front: white, right: mat('win_colonial', 0xf4f0e4, { accent: 0x2f6f9f, glow: 0.4, cell: [3.4, 6] }), left: mat('win_colonial', 0xf4f0e4, { accent: 0x2f6f9f, glow: 0.4, cell: [3.4, 6] }), back: white });
  s.collideBox(0, 0, z, nw, 6, nd);
  s.roof(0, 6, z, nw, nd, 2.8, mat('rooftile', TERRACOTTA[1], { wear: 0.4 }), { axis: 'z', overhang: 0.4 });
  cornice(s, 0, z, nw, nd, 5.7, 0x2f6f9f, 0.1, 0.3);
  door(s, 0, front, 2.1, 3.5, 0x1f4f73);
  const tx = nw / 2 - 1.3, tz = front - 1;
  walls(s, tx, tz, 2.4, 2.4, 6, 11, { front: white, right: white, left: white, back: white });
  s.quad(v(tx - 0.5, 8.3, tz + 1.21), v(tx + 0.5, 8.3, tz + 1.21), v(tx + 0.5, 9.9, tz + 1.21), v(tx - 0.5, 9.9, tz + 1.21), flat(0x14181f));
  s.cylinder(tx, 11, tz, 1.7, 2.2, blue, { sides: 4, top: 0.05 });
  s.box(tx, 13.1, tz, 0.12, 1.3, 0.12, iron(0xc9a24a));
  s.box(tx, 13.9, tz, 0.7, 0.12, 0.12, iron(0xc9a24a));
};

/** Banks, the ferry station, the grand hotel: stone steps, columns and a pediment. */
const civic = (p: Plot): void => {
  const { s, w, d, lot } = p;
  const grand = lot.reserved === 'cassino';
  const body = Math.min(d - 9, grand ? 34 : 24), z = -d / 2 + body / 2 + 1, front = z + body / 2;
  const bw = Math.min(w - 4, grand ? 76 : 36), h = grand ? 26 : 11.5;
  const stone = grand ? 0xf2e6d8 : 0xd8cfbc;
  const face = mat(grand ? 'win_balcony' : 'win_colonial', stone, { accent: grand ? 0x7a1f3d : 0x2c3b36, glow: grand ? 0.75 : 0.35, cell: grand ? [3.4, 3.4] : [3, 5], wear: 0.15 });
  solid(s, 0, z, bw, body, h, face);
  const porch = Math.min(bw * 0.6, 24);
  for (let i = 0; i < 2; i++) s.box(0, 0, front + 2.2 - i * 0.5, porch + 2 - i, 0.18 * (i + 1), 4.6 - i, flat(0xb4aa98, 0.3));
  for (let i = 0; i < 6; i++) s.cylinder(-porch / 2 + (i * porch) / 5, 0.36, front + 3.2, 0.5, 6.6, mat('stone', stone), { sides: 10, top: 0.4, collide: true });
  s.box(0, 6.96, front + 1.8, porch + 1.6, 1.3, 4, mat('stone', stone), { bottom: true, collide: true });
  s.roof(0, 8.26, front + 1.8, porch + 1.6, 4, 2.2, mat('stone', stone), { axis: 'z', overhang: 0.1 });
  nameSign(p, 0, 7.6, front + 3.86, porch * 0.85, grand ? 0x7a1f3d : 0x2c3b36, 0xe8c56a, 1);
  door(s, 0, front, 3.2, 4.4, grand ? 0x7a1f3d : 0x3b2a20, 0xc9a24a);
  cornice(s, 0, z, bw, body, h - 0.5, grand ? 0xc9a24a : TRIM, 0.4, 0.5);
  if (grand) {
    s.sign(v(0, h + 3, front - 1), 0, { text: 'MIRAGEM', width: 24, height: 4, bg: 0x10151d, fg: 0xffc53d, style: 'neon' });
    for (const x of [-9, 9]) s.box(x, h, front - 1.15, 0.3, 1.4, 0.3, iron());
    for (let i = -3; i <= 3; i++) if (i) palm(s, i * (w / 8), d / 2 - 3, 7.5, p.rng);
  } else {
    s.box(0, h + 0.6, front - 0.6, 3, 3, 0.8, mat('stone', stone), { top: flat(TRIM) });
    s.box(0, h + 1.1, front - 0.18, 2, 2, 0.05, flat(0xf4f1e8));
    s.box(0, h + 2.1, front - 0.14, 0.1, 0.8, 0.02, flat(0x14181f));
    s.box(0.3, h + 2.05, front - 0.14, 0.6, 0.1, 0.02, flat(0x14181f));
  }
  for (const side of [-1, 1]) s.prop('street_lamp', v(side * (porch / 2 + 2.5), 0, front + 4), 0);
};

const lighthouse = (p: Plot): void => {
  const { s, d } = p;
  // At the back of the plot: the meeting point is its centre.
  const z = -d / 2 + 3.4;
  s.cylinder(0, -2, z, 3.2, 3.4, mat('stone', 0x9a9284, { wear: 0.5 }), { sides: 12, collide: true });
  const bands = 6, step = 3.8, radius = (i: number): number => 2.5 - (i / bands);
  for (let i = 0; i < bands; i++) s.cylinder(0, 1.4 + i * step, z, radius(i), step, plaster(i % 2 ? 0xd8382b : 0xf4f1e8, 0.35), { sides: 14, top: radius(i + 1), collide: i < 2 });
  const top = 1.4 + bands * step;
  s.cylinder(0, top, z, 2.2, 0.3, flat(0x3b3a3c), { sides: 14 });
  s.cylinder(0, top + 0.3, z, 1.15, 2.2, mat('emissive', 0xffe7a6, { glow: 0.85 }), { sides: 10 });
  s.cylinder(0, top + 2.5, z, 1.5, 1.5, flat(0xd8382b, 0.3), { sides: 10, top: 0.1 });
  door(s, 0, z + 2.45, 1.1, 2.2, 0x1f4f73);
};

const windmills = (p: Plot): void => {
  const { s, w } = p;
  for (const side of [-1, 1]) {
    const x = side * w * 0.26, z = -side * 3;
    s.cylinder(x, 0, z, 3, 9, plaster(0xf1ece6, 0.45), { sides: 12, top: 2.2, collide: true });
    s.cylinder(x, 9, z, 2.5, 2.6, mat('planks', 0x8a5a3c, { wear: 0.5 }), { sides: 12, top: 0.15 });
    door(s, x, z + 2.95, 1.1, 2.1, 0x2f6f9f);
    // Four canvas sails on a hub in front of the cap.
    const hub = v(x, 9, z + 3.1), turn = 0.5 + side * 0.2;
    for (let i = 0; i < 4; i++) {
      const a = turn + (i * Math.PI) / 2, cos = Math.cos(a), sin = Math.sin(a);
      const at = (r: number, off: number): ReturnType<typeof v> => v(hub.x + cos * r - sin * off, hub.y + sin * r + cos * off, hub.z);
      s.tube([hub, at(5.8, 0)], 0.09, mat('wood', 0x6b4f37), 4);
      s.quad(at(1.4, 0.1), at(5.6, 0.1), at(5.6, 1.2), at(1.4, 0.7), mat('fabric', 0xf1ead8, { accent: 0xd9c9a0, wear: 0.4 }), { doubleSided: true });
    }
  }
};

const substation = (p: Plot): void => {
  const { s, w, d } = p;
  deck(s, 0, 0, w - 0.4, d - 0.4, 0.05, mat('gravel', 0x9b948a));
  for (const x of [-w / 5, w / 5]) {
    s.box(x, 0, -d / 8, 2.6, 2.8, 2.2, mat('metal', 0x7f8f84, { wear: 0.4 }), { collide: true });
    for (let i = -3; i <= 3; i++) s.box(x + i * 0.34, 0.3, -d / 8 + 1.3, 0.08, 2.1, 0.4, iron(0x66766c));
    for (const dx of [-0.8, 0, 0.8]) s.cylinder(x + dx, 2.8, -d / 8, 0.16, 0.9, flat(0xb5654a), { sides: 8, top: 0.08 });
  }
  for (const x of [-w / 2 + 0.6, w / 2 - 0.6]) s.box(x, 0, -d / 2 + 0.8, 0.2, 7, 0.2, iron(0x8b9096), { collide: true });
  for (const y of [5.6, 6.8]) s.tube([v(-w / 2 + 0.6, y, -d / 2 + 0.8), v(0, y - 0.5, -d / 2 + 0.8), v(w / 2 - 0.6, y, -d / 2 + 0.8)], 0.02, flat(0x222222), 3);
  for (let x = -w / 2 + 1; x <= w / 2 - 1; x += 2) s.prop('fence', v(x, 0, d / 2 - 0.2), 0);
  s.sign(v(0, 1.3, d / 2 - 0.12), 0, { text: 'PERIGO ALTA TENSÃO', width: 2.6, height: 0.7, bg: 0xf2b632, fg: 0x14181f, style: 'plate' });
};

const containerYard = (p: Plot): void => {
  const { s, w, d, rng } = p;
  stacks(s, -w / 2, w / 2, -d / 2, d / 8, rng);
  // A yellow gantry crane straddling the front rows.
  const span = Math.min(w - 4, 30), yellow = mat('metal', 0xf2b632, { wear: 0.45 }), z = d / 4;
  for (const x of [-span / 2, span / 2]) for (const dz of [-3, 3]) s.box(x, 0, z + dz, 0.7, 12, 0.7, yellow, { collide: true });
  for (const dz of [-3, 3]) s.box(0, 12, z + dz, span + 1.4, 1.1, 0.8, yellow, { bottom: true });
  s.box(rng.range(-span / 4, span / 4), 10.6, z, 2.4, 1.4, 5.4, flat(0x3b3a3c), { bottom: true });
  container(s, rng.range(-span / 4, span / 4), 0, z, 0x2f5f8f);
  nameSign(p, 0, 12.6, z + 3.45, Math.min(span * 0.6, 14), 0x14202b, 0xf2b632, 1.2);
};

const warehouse = (p: Plot): void => {
  const { s, w, d } = p;
  const bw = w - 2, bd = d * 0.7, z = -d / 2 + bd / 2 + 1, front = z + bd / 2, h = 10;
  const skin = mat('corrugated', 0x8f6a52, { wear: 0.8 });
  walls(s, 0, z, bw, bd, 0, h, { front: skin, right: skin, left: skin, back: skin });
  s.collideBox(0, 0, z, bw, h, bd);
  s.roof(0, h, z, bw, bd, 3.2, mat('corrugated', 0x6f7a80, { wear: 0.7, accent: 0x8a4a32 }), { overhang: 0.6 });
  s.box(0, 0, front + 0.06, 6.5, 5.5, 0.12, mat('corrugated', 0x46606a, { wear: 0.6, scale: 1.4 }));
  nameSign(p, 0, 7.4, front + 0.14, Math.min(bw * 0.6, 14), 0xf4ead2, 0x14202b, 1.8);
  posters(s, p.rng, bw / 3, 1.7, front + 0.07, 3);
  for (let i = 0; i < 10; i++) s.prop(i % 3 ? 'crate' : 'barrel', v(-bw / 2 + 1 + (i % 5) * 1.1, 0, front + 1.2 + Math.floor(i / 5) * 1.3), i * 0.4);
  s.lamp(v(0, 6, front + 1.5), 0xffa54a, 9);
};

const scrapyard = (p: Plot): void => {
  const { s, w, d, rng } = p;
  const sheet = mat('corrugated', 0x9a7a5a, { wear: 0.95 });
  for (const [x, z, sx, sz] of [[-w / 4 - 2, d / 2, w / 2 - 4, 0.2], [w / 4 + 2, d / 2, w / 2 - 4, 0.2], [0, -d / 2, w, 0.2], [-w / 2, 0, 0.2, d], [w / 2, 0, 0.2, d]]) {
    s.box(x, 0, z, sx, 2.6, sz, sheet, { collide: true });
  }
  for (let i = 0; i < Math.floor((w * d) / 90); i++) {
    const x = rng.range(-w / 2 + 3, w / 2 - 3), z = rng.range(-d / 2 + 3, d / 2 - 6);
    for (let k = rng.int(1, 3); k > 0; k--) {
      s.box(x + rng.range(-0.3, 0.3), (k - 1) * 0.75, z, 3.9, 0.72, 1.7, mat('rust', rng.pick([0x8a5a3c, 0x55606a, 0x7a3b32, 0x3f6a58]), { accent: 0x6b4034, wear: 0.9 }), { rotY: rng.range(-0.4, 0.4), collide: true });
    }
  }
  nameSign(p, -w / 4, 2.9, d / 2 + 0.14, 9, 0xa4492b, 0xf4ead2, 1.1);
};

const shipyard = (p: Plot): void => {
  const { s, w, d } = p;
  const l = Math.min(w - 8, 30), b = 4.2;
  const hull: Point2[] = [[-l / 2, -b], [-l / 2, b], [l / 4, b], [l / 2, 0], [l / 4, -b]];
  s.prism(hull, 1.2, 5.4, mat('rust', 0x4f6f80, { accent: 0x8a4a2c, wear: 0.8 }), mat('planks', 0x8a6f4f, { wear: 0.6 }), { collide: true });
  for (let x = -l / 2 + 2; x < l / 3; x += 3.5) s.box(x, 0, 0, 1, 1.2, b * 1.5, mat('wood', 0x6b4f37, { wear: 0.6 }));
  s.box(-l / 4, 5.4, 0, 6, 2.6, b * 1.3, mat('win_flat', 0xf1ece0, { accent: 0x8a3b32, glow: 0.2, cell: [1.5, 2.6] }));
  const yellow = mat('metal', 0xd9a441, { wear: 0.5 });
  s.box(w / 2 - 3, 0, -d / 2 + 4, 1.4, 20, 1.4, yellow, { collide: true });
  s.box(w / 2 - 10, 20, -d / 2 + 4, 17, 0.9, 0.9, yellow, { bottom: true });
  s.box(w / 2 - 15, 9, -d / 2 + 4, 0.08, 11, 0.08, iron());
  nameSign(p, 0, 3.4, b + 0.1, 12, 0xf4ead2, 0x14202b, 1.2);
};

const market = (p: Plot): void => {
  const { s, w, d, rng } = p;
  const bw = w - 1, bd = d - 4, z = -1.6, front = z + bd / 2;
  for (const x of [-bw / 2 + 0.3, -bw / 6, bw / 6, bw / 2 - 0.3]) for (const dz of [-bd / 2 + 0.3, bd / 2 - 0.3]) s.box(x, 0, z + dz, 0.45, 4, 0.45, plaster(0xf3ead7, 0.4), { collide: true });
  s.box(0, 4, z, bw, 1.3, bd, plaster(0xd9a441, 0.45), { bottom: true });
  s.roof(0, 5.3, z, bw, bd, 2.4, mat('rooftile', TERRACOTTA[0], { wear: 0.5, accent: 0x8f4128 }), { hip: true, overhang: 0.6 });
  solid(s, 0, z - bd / 4, bw - 2, bd / 2 - 1, 4, mat('win_shop', 0x9fb98a, { accent: 0xd8382b, glow: 0.9 }), plaster(0x9fb98a, 0.5));
  for (let x = -bw / 2 + 2.2; x < bw / 2 - 1.6; x += 3.2) {
    s.box(x, 0, front - 1.4, 2.4, 0.9, 1, mat('planks', 0xb98a52, { wear: 0.4 }), { collide: true });
    for (let i = 0; i < 3; i++) bush(s, x - 0.7 + i * 0.7, 1, front - 1.4, 0.32, 0.2, 0.32, rng.int(0, 2));
    awning(s, x, 3.9, front, 3, 1.4, rng.pick([0xd8382b, 0x2f9c8c, 0xe08a1e]));
  }
  nameSign(p, 0, 4.65, front + 0.08, Math.min(bw - 2, 10), 0x2c3b36, 0xf4ead2);
  s.lamp(v(0, 3.4, front - 1), 0xffd9a0, 8);
};

const gasStation = (p: Plot): void => {
  const { s, w, d } = p;
  const cw = Math.min(w - 2, 18), cz = d / 2 - 5.5, red = flat(0xd8382b, 0.2);
  s.box(0, 4.4, cz, cw, 0.7, 8, flat(0xf4f1e8, 0.2), { bottom: true });
  s.box(0, 4.55, cz, cw + 0.1, 0.3, 8.1, red);
  for (const x of [-cw / 3, cw / 3]) {
    s.box(x, 0, cz, 0.4, 4.4, 0.4, flat(0xf4f1e8), { collide: true });
    s.box(x, 0, cz, 0.9, 0.18, 4.4, flat(0x9b948a, 0.5));
    for (const dz of [-1.4, 1.4]) s.box(x, 0.18, cz + dz, 0.6, 1.6, 0.45, red, { collide: true, top: flat(TRIM) });
    s.lamp(v(x, 4.2, cz), 0xe8ffe8, 7);
  }
  const back = Math.min(d - 11, 8);
  if (back > 3) solid(s, 0, -d / 2 + back / 2 + 0.3, w - 2, back, 3.8, mat('win_shop', 0xf3ead7, { accent: 0x1f8a7d, glow: 1 }), plaster(0xf3ead7, 0.4));
  nameSign(p, 0, 4.75, cz + 4.12, cw * 0.7, 0x14202b, 0xf4ead2, 0.55);
  s.box(w / 2 - 0.8, 0, d / 2 - 0.8, 0.3, 4.5, 0.3, iron(0x55585c), { collide: true });
  s.sign(v(w / 2 - 0.8, 5.4, d / 2 - 0.6), 0, { text: p.name, sub: 'gasolina · álcool', width: 3, height: 1.8, bg: 0x1f8a7d, fg: 0xf4ead2, style: 'painted' });
};

const pitch = (p: Plot): void => {
  const { s, w, d } = p;
  const pw = w - 4, pd = d - 4, chalk = flat(0xf4f1e8, 0.4);
  deck(s, 0, 0, pw + 2, pd + 2, 0.05, mat('gravel', 0xb0714e, { wear: 0.3 }));
  for (const [x, z, sx, sz] of [[0, -pd / 2, pw, 0.12], [0, pd / 2, pw, 0.12], [-pw / 2, 0, 0.12, pd], [pw / 2, 0, 0.12, pd], [0, 0, 0.12, pd]]) {
    deck(s, x, z, sx, sz, 0.07, chalk);
  }
  for (const side of [-1, 1]) {
    const x = side * (pw / 2);
    for (const z of [-2, 2]) s.box(x, 0, z, 0.14, 2.2, 0.14, chalk, { collide: true });
    s.box(x, 2.2, 0, 0.14, 0.14, 4.14, chalk);
  }
  for (let i = 0; i < 3; i++) s.box(0, 0, -pd / 2 - 0.5 - i * 0.55, pw * 0.5, 0.45 * (i + 1), 0.55, mat('concrete', 0xa89c8c, { wear: 0.7 }), { collide: true });
  nameSign(p, -w / 4, 1.3, -d / 2 + 0.2, 6, 0x2f9e6b, 0xf4f1e8);
};

const hangar = (p: Plot): void => {
  const { s, w, d } = p;
  const bw = Math.min(w - 8, 22), bd = d - 6, z = -3, front = z + bd / 2, steps = 7;
  const skin = mat('corrugated', 0xc9c2b2, { wear: 0.55 }), dark = flat(0x1c2026);
  const arch = (i: number): [number, number] => [-Math.cos((i / steps) * Math.PI) * (bw / 2), Math.sin((i / steps) * Math.PI) * 6.5];
  for (let i = 0; i < steps; i++) {
    const [x0, y0] = arch(i), [x1, y1] = arch(i + 1);
    s.quad(v(x0, y0, front), v(x1, y1, front), v(x1, y1, z - bd / 2), v(x0, y0, z - bd / 2), skin, { doubleSided: true });
    s.tri(v(0, 0, z - bd / 2), v(x1, y1, z - bd / 2), v(x0, y0, z - bd / 2), skin);
    s.tri(v(0, 0, front - bd * 0.5), v(x0, y0, front - bd * 0.5), v(x1, y1, front - bd * 0.5), dark);
  }
  for (const side of [-1, 1]) s.collideBox(side * (bw / 2 - 0.4), 0, z, 0.8, 4, bd);
  s.collideBox(0, 0, z - bd / 2, bw, 5, 0.6);
  nameSign(p, 0, 5.4, front + 0.05, bw * 0.55, 0x23527a, 0xf4f1e8);
  const x = w / 2 - 2;
  s.box(x, 0, d / 2 - 2, 0.16, 6, 0.16, iron(0xd9d2c4), { collide: true });
  s.cylinder(x, 5.4, d / 2 - 2, 0.45, 0.6, mat('fabric', 0xee7b34, { accent: TRIM }), { sides: 6, top: 0.15 });
};

const helipad = (p: Plot): void => {
  const { s, w, d } = p;
  const r = Math.min(w, d) / 2 - 2, white = flat(0xf4f1e8, 0.3);
  s.cylinder(0, 0, 0, r, 0.06, mat('concrete', 0x6f6a64, { wear: 0.4 }), { sides: 24 });
  s.cylinder(0, 0, 0, r * 0.72, 0.07, white, { sides: 24 });
  s.cylinder(0, 0, 0, r * 0.62, 0.08, mat('concrete', 0x6f6a64, { wear: 0.4 }), { sides: 24 });
  for (const x of [-r * 0.2, r * 0.2]) deck(s, x, 0, r * 0.11, r * 0.66, 0.1, white);
  deck(s, 0, 0, r * 0.3, r * 0.11, 0.1, white);
  for (let i = 0; i < 8; i++) s.box(Math.cos((i * Math.PI) / 4) * r, 0, Math.sin((i * Math.PI) / 4) * r, 0.25, 0.18, 0.25, mat('emissive', 0xffc53d, { glow: 0.8 }));
};

/** The couple's house: two floors, a balcony full of plants and a little front garden. */
const home = (p: Plot): void => {
  const { s, w, d } = p;
  const bw = Math.min(w - 2, 9), bd = Math.min(d - 6, 10), z = d / 2 - 4.5 - bd / 2, front = z + bd / 2;
  const skin = mat('win_house', 0x4fb3a5, { accent: 0xf2b632, glow: 0.85, cell: [2.8, 3.1], wear: 0.35 });
  walls(s, 0, z, bw, bd, 0, 6.3, { front: skin, right: skin, left: skin, back: skin });
  s.collideBox(0, 0, z, bw, 6.3, bd);
  s.roof(0, 6.3, z, bw, bd, 2.2, mat('rooftile', TERRACOTTA[2], { wear: 0.35, accent: 0x8f4128 }), { hip: true, overhang: 0.6 });
  balcony(s, 0, 3.2, front, bw - 1, 1.1, iron(0xf3ead7));
  for (let i = -2; i <= 2; i++) bush(s, i * (bw / 6), 3.4, front + 0.85, 0.3, 0.28, 0.28, i & 1);
  bush(s, -bw / 2 + 0.2, 4.6, front, 0.9, 1.5, 0.4, 1);
  s.box(-bw / 2 + 0.3, 5.4, front + 0.3, 0.9, 0.5, 0.2, mat('foliage', 0xd9447e, { accent: 0x9c2a5a }));
  door(s, 0, front, 1.1, 2.4, 0xd8382b);
  gardenWall(s, w - 0.3, d / 2 - 0.2, plaster(0xf3ead7, 0.4), 0, 0.85);
  for (const side of [-1, 1]) s.prop('planter', v(side * 1.6, 0, front + 0.8), 0);
  s.lamp(v(0.9, 2.6, front + 0.7), 0xffc070, 4, 0.7);
};

const BY_ID: [RegExp, (p: Plot) => void][] = [
  [/^casa_/, home], [/^(loja|lanche|radio)_/, shopFront], [/^(oficina|pintura)/, workshop], [/^posto_/, gasStation],
  [/^delegacia/, police], [/^hospital/, hospital], [/^igrejinha/, chapel], [/^farol/, lighthouse], [/^moinhos/, windmills],
  [/^subestacao/, substation], [/^porto_patio/, containerYard], [/^porto_/, warehouse], [/^ferro_velho/, scrapyard],
  [/^estaleiro/, shipyard], [/^mercado/, market], [/^campo_/, pitch], [/^aeroclube/, hangar], [/^heliponto/, helipad],
  [/^(banco|cassino|estacao|bondinho)/, civic],
];

/** Builds the stand-in for a reserved plot. Returns false when the id has no special design. */
export const reservedPlace = (lot: Lot, rng: Rng, sink: GeometrySink, name: string): boolean => {
  if (lot.reserved === 'praca_matriz') {
    plaza(lot, rng, sink);
    return true;
  }
  const build = BY_ID.find(([id]) => id.test(lot.reserved!))?.[1];
  if (build) onLot(sink, lot, (s, w, d) => build({ s, w, d, lot, rng, name: name.toUpperCase() }));
  return !!build;
};
