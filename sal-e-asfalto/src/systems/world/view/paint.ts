/**
 * The roads as a texture over the map. R: distance inside the carriageway, G: inside the pavement, B: inside a
 * square, all as 128 + metres * 127 so that linear filtering keeps edges straight. A: which surface.
 */
import * as THREE from 'three';
import type { SurfaceKind } from '../../../contracts/world';
import { segDist } from '../geom';
import type { City } from '../generate';
import { PROMENADE } from '../surface';

export const PAINT_SIZE = 2048;
const TEXEL = 2600 / PAINT_SIZE;
const CARRIAGE: Partial<Record<SurfaceKind, number>> = { asphalt: 0, concrete: 1, cobble: 2, dirt: 3 };
/** Added to A where the pavement is the seafront mosaic. */
const MOSAIC = 16;

const encode = (metres: number): number => Math.max(0, Math.min(255, 128 + metres * 127)) | 0;

export const paintRoads = (city: City): THREE.DataTexture => {
  const data = new Uint8Array(PAINT_SIZE * PAINT_SIZE * 4);
  /** How deep inside a carriageway each texel's surface was chosen. */
  const depth = new Uint8Array(PAINT_SIZE * PAINT_SIZE);
  const each = (x0: number, z0: number, x1: number, z1: number, fn: (k: number, x: number, z: number) => void): void => {
    const i1 = Math.min(PAINT_SIZE - 1, Math.floor((z1 + 1300) / TEXEL)), j1 = Math.min(PAINT_SIZE - 1, Math.floor((x1 + 1300) / TEXEL));
    for (let i = Math.max(0, Math.floor((z0 + 1300) / TEXEL)); i <= i1; i++) {
      for (let j = Math.max(0, Math.floor((x0 + 1300) / TEXEL)); j <= j1; j++) fn(i * PAINT_SIZE + j, (j + 0.5) * TEXEL - 1300, (i + 0.5) * TEXEL - 1300);
    }
  };
  const stroke = (ax: number, az: number, bx: number, bz: number, half: number, walk: number, kind: number, mosaic = false): void => {
    const reach = half + walk + 2;
    each(Math.min(ax, bx) - reach, Math.min(az, bz) - reach, Math.max(ax, bx) + reach, Math.max(az, bz) + reach, (k, x, z) => {
      const d = segDist(x, z, ax, az, bx, bz);
      if (d > reach) return;
      const car = encode(half - d), paved = encode(half + walk - d);
      if (!mosaic) {
        data[k * 4] = Math.max(data[k * 4], car);
        if (car > depth[k]) { depth[k] = car; data[k * 4 + 3] = (data[k * 4 + 3] & MOSAIC) | kind; }
      }
      if (walk > 0 || mosaic) data[k * 4 + 1] = Math.max(data[k * 4 + 1], mosaic ? car : paved);
      if (mosaic && car >= 128) data[k * 4 + 3] |= MOSAIC;
    });
  };

  for (const e of city.roads.edges) {
    if (e.elevated) continue;
    for (let i = 1; i < e.points.length; i++) {
      const a = e.points[i - 1], b = e.points[i];
      stroke(a.x, a.z, b.x, b.z, e.width / 2, e.sidewalk, CARRIAGE[e.surface] ?? 0);
      if (e.name !== 'Avenida Beira-Sal') continue;
      const len = Math.hypot(b.x - a.x, b.z - a.z) || 1, side = b.x > a.x ? 1 : -1;
      const off = e.width / 2 + e.sidewalk + PROMENADE / 2;
      const nx = (-(b.z - a.z) / len) * side * off, nz = ((b.x - a.x) / len) * side * off;
      stroke(a.x + nx, a.z + nz, b.x + nx, b.z + nz, PROMENADE / 2 + 0.3, 0, 0, true);
    }
  }
  for (const lot of city.layout.lots) {
    if (lot.use !== 'plaza' && lot.use !== 'parking') continue;
    const poly = lot.polygon, channel = lot.use === 'plaza' ? 2 : 0;
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
    each(Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1, (k, x, z) => {
      let inside = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        inside = Math.min(inside, ((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1));
      }
      data[k * 4 + channel] = Math.max(data[k * 4 + channel], encode(inside));
    });
  }
  const texture = new THREE.DataTexture(data, PAINT_SIZE, PAINT_SIZE, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
};
