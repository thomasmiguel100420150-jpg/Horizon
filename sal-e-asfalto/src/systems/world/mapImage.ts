/** Top-down picture of the generated city, for judging the layout. Used by tests only. */
import { crc32, deflateSync } from 'node:zlib';
import type { SurfaceKind } from '../../contracts/world';
import { segDist } from './geom';
import type { City } from './generate';

type Rgb = [number, number, number];
const hex = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255];

const GROUND: Partial<Record<SurfaceKind, number>> = {
  asphalt: 0x45464c, concrete: 0xb3aca0, cobble: 0x8d8272, sidewalk: 0xd6cfc0, sand: 0xeedaa6, wetsand: 0xc3a873, grass: 0x6c9a4a,
  dirt: 0xb08256, mud: 0xe8a1a8, salt: 0xf6f2ec, rock: 0x8c8278, wood: 0x9a7248, water: 0x3f93a3,
};

/** 3×5 glyphs, one digit per row (bits left to right). */
const FONT: Record<string, string> = {
  a: '25755', b: '65656', c: '34443', d: '65556', e: '74647', f: '74644', g: '34553', h: '55755', i: '72227', j: '11152',
  k: '55655', l: '44447', m: '57755', n: '65555', o: '25552', p: '65644', q: '25563', r: '65655', s: '34216', t: '72222',
  u: '55557', v: '55552', w: '55775', x: '55255', y: '55222', z: '71247', _: '00007',
  '0': '75557', '1': '26227', '2': '71747', '3': '71317', '4': '55711', '5': '74717', '6': '74757', '7': '71111', '8': '75757', '9': '75717',
};

export class Picture {
  readonly rgb: Uint8Array;
  constructor(readonly w: number, readonly h: number) { this.rgb = new Uint8Array(w * h * 3); }
  put(x: number, y: number, c: Rgb, alpha = 1): void {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const k = (y * this.w + x) * 3;
    for (let i = 0; i < 3; i++) this.rgb[k + i] = this.rgb[k + i] * (1 - alpha) + c[i] * alpha;
  }
  line(ax: number, ay: number, bx: number, by: number, width: number, c: Rgb, alpha = 1): void {
    const r = width / 2;
    for (let y = Math.floor(Math.min(ay, by) - r); y <= Math.ceil(Math.max(ay, by) + r); y++) {
      for (let x = Math.floor(Math.min(ax, bx) - r); x <= Math.ceil(Math.max(ax, bx) + r); x++) {
        if (segDist(x, y, ax, ay, bx, by) <= Math.max(0.55, r)) this.put(x, y, c, alpha);
      }
    }
  }
  dot(x: number, y: number, r: number, c: Rgb): void { this.line(x, y, x, y, r * 2, c); }
  text(x: number, y: number, s: string, c: Rgb, scale = 1): void {
    [...s].forEach((ch, n) => {
      const g = FONT[ch];
      if (!g) return;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 3; col++) {
          if (!(Number(g[row]) & (4 >> col))) continue;
          for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) this.put(x + (n * 4 + col) * scale + dx, y + row * scale + dy, c);
        }
      }
    });
  }
  png(): Buffer {
    const chunk = (type: string, data: Buffer): Buffer => {
      const head = Buffer.alloc(8), tail = Buffer.alloc(4);
      head.writeUInt32BE(data.length, 0);
      head.write(type, 4, 'ascii');
      tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
      return Buffer.concat([head, data, tail]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0); ihdr.writeUInt32BE(this.h, 4);
    ihdr.set([8, 2, 0, 0, 0], 8);
    const raw = Buffer.alloc((this.w * 3 + 1) * this.h);
    for (let y = 0; y < this.h; y++) raw.set(this.rgb.subarray(y * this.w * 3, (y + 1) * this.w * 3), y * (this.w * 3 + 1) + 1);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  }
}

export const drawMap = (city: City, [x0, z0, x1, z1]: [number, number, number, number], scale: number, walk = false): Picture => {
  const pic = new Picture(Math.round((x1 - x0) * scale), Math.round((z1 - z0) * scale));
  const sx = (x: number): number => (x - x0) * scale, sz = (z: number): number => (z - z0) * scale;
  const { terrain, surface, layout, roads } = city;
  for (let j = 0; j < pic.h; j++) {
    for (let i = 0; i < pic.w; i++) {
      const x = x0 + i / scale, z = z0 + j / scale, h = terrain.heightAt(x, z);
      const water = h < -0.05;
      const base = hex(GROUND[water ? 'water' : surface.at(x, z)] ?? 0xff00ff);
      const slope = (terrain.heightAt(x - 3, z - 3) - terrain.heightAt(x + 3, z + 3)) / 8;
      let light = water ? 1 + Math.max(-0.45, h / 28) : Math.min(1.35, Math.max(0.55, 1 - slope * 0.55));
      if (!water && Math.floor(h / 20) !== Math.floor(terrain.heightAt(x + 1 / scale, z) / 20)) light *= 0.72;
      pic.put(i, j, [Math.min(255, base[0] * light), Math.min(255, base[1] * light), Math.min(255, base[2] * light)]);
    }
  }
  const USE: Record<string, number> = { house: 0xc4633c, shack: 0xd9a441, residential: 0xd98c7a, commercial: 0x4fb3a5, office: 0x38505c, industrial: 0x8d5a3b, park: 0x3f7d3a, plaza: 0xf3ead7, parking: 0x555a66, landmark: 0x7a1f3d, empty: 0x99907f };
  for (const lot of layout.lots) {
    const c = hex(USE[lot.use]);
    lot.polygon.forEach((a, k) => {
      const b = lot.polygon[(k + 1) % lot.polygon.length];
      pic.line(sx(a[0]), sz(a[1]), sx(b[0]), sz(b[1]), 1, c, 0.95);
    });
    pic.line(sx(lot.front.a[0]), sz(lot.front.a[1]), sx(lot.front.b[0]), sz(lot.front.b[1]), Math.max(1.5, scale * 1.4), c);
    if (lot.reserved) pic.dot(sx(lot.rect.x), sz(lot.rect.z), Math.max(2, 3 * scale), c);
  }
  if (walk) {
    for (const l of city.walk.links) {
      const a = city.walk.nodes[l.a].pos, b = city.walk.nodes[l.b].pos;
      pic.line(sx(a.x), sz(a.z), sx(b.x), sz(b.z), 1, l.crossing ? [255, 255, 0] : [255, 0, 200], 0.9);
    }
  }
  const COLOR: Record<string, number> = { avenue: 0x1c1d22, highway: 0x5b2a86, ramp: 0x8a4fc0, bridge: 0x5b2a86, street: 0x2e3036, alley: 0x4a3b30, dirt: 0x7a5230, mountain: 0x202020, runway: 0x333333 };
  for (const elevated of [false, true]) {
    for (const e of roads.edges) {
      if (e.elevated !== elevated) continue;
      for (let i = 1; i < e.points.length; i++) {
        const a = e.points[i - 1], b = e.points[i];
        if (elevated) pic.line(sx(a.x), sz(a.z), sx(b.x), sz(b.z), e.width * scale + 2, [255, 255, 255]);
        pic.line(sx(a.x), sz(a.z), sx(b.x), sz(b.z), Math.max(1, e.width * scale), hex(COLOR[e.kind]), walk ? 0.55 : 1);
      }
      if (e.oneWay && scale > 0.4) {
        const m = e.points[e.points.length >> 1], p = e.points[(e.points.length >> 1) - 1];
        const len = Math.hypot(m.x - p.x, m.z - p.z) || 1, ux = (m.x - p.x) / len, uz = (m.z - p.z) / len;
        for (const side of [1, -1]) pic.line(sx(m.x), sz(m.z), sx(m.x - (ux * 5 + uz * 3 * side)), sz(m.z - (uz * 5 - ux * 3 * side)), 1, [255, 255, 255]);
      }
    }
  }
  for (const n of roads.nodes) pic.dot(sx(n.pos.x), sz(n.pos.z), n.signal ? Math.max(2, 4 * scale) : 1, n.signal ? [255, 40, 40] : [250, 250, 250]);
  for (const poi of layout.pois) {
    const x = sx(poi.pos.x), z = sz(poi.pos.z);
    pic.line(x, z, sx(poi.park.pos.x), sz(poi.park.pos.z), 1, [0, 0, 0]);
    pic.dot(sx(poi.park.pos.x), sz(poi.park.pos.z), 2, [40, 90, 255]);
    pic.dot(x, z, 3, [0, 0, 0]);
    pic.dot(x, z, 2, [255, 230, 0]);
    const label = scale > 0.9 ? poi.id : poi.id.startsWith('telefone') ? '' : poi.id.slice(0, 9);
    pic.text(x + 5, z - 2, label, [0, 0, 0], 1);
    pic.text(x + 4, z - 3, label, [255, 255, 255], 1);
  }
  return pic;
};
