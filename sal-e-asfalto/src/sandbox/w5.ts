/**
 * City sandbox: synthetic plots of every district on the flat grid.
 *   ?sandbox=w5                 the grid
 *   &places=1                   a street of named places north of it
 *   &focus=x,z                  stream around a point instead of the camera
 *   &real=1                     the real world layout in place of all this
 */
import * as THREE from 'three';
import type { DistrictId, Lot, LotUse, Point2, WorldService } from '../contracts/world';
import { Rng } from '../core/rng';
import type { City } from '../systems/city/service';
import type { Sandbox } from './types';

/** Blocks of the flat grid, north to south, west to east. */
const BLOCKS: DistrictId[][] = [
  ['torres', 'torres', 'centro', 'operaria'],
  ['torres', 'centro', 'centro', 'cais'],
  ['bromelia', 'morro', 'centro', 'cais'],
  ['coroa', 'orla', 'orla', 'orla'],
];
interface Recipe { front: [number, number]; depth: number; height: [number, number]; uses: [LotUse, number][] }
const RECIPES: Partial<Record<DistrictId, Recipe>> = {
  centro: { front: [8, 15], depth: 18, height: [7, 17], uses: [['residential', 0.5], ['commercial', 0.44], ['parking', 0.03], ['plaza', 0.03]] },
  torres: { front: [24, 40], depth: 30, height: [40, 120], uses: [['office', 0.72], ['commercial', 0.18], ['plaza', 0.1]] },
  orla: { front: [14, 28], depth: 26, height: [10, 26], uses: [['residential', 0.55], ['commercial', 0.4], ['park', 0.05]] },
  operaria: { front: [10, 17], depth: 20, height: [5, 8], uses: [['house', 0.66], ['commercial', 0.14], ['empty', 0.08], ['industrial', 0.12]] },
  bromelia: { front: [12, 18], depth: 22, height: [4, 8], uses: [['house', 0.84], ['commercial', 0.08], ['park', 0.08]] },
  cais: { front: [28, 52], depth: 36, height: [8, 15], uses: [['industrial', 0.82], ['parking', 0.1], ['empty', 0.08]] },
  coroa: { front: [20, 32], depth: 28, height: [6, 10], uses: [['residential', 0.65], ['park', 0.35]] },
};
const PLACES = [
  'casa_jo', 'mercado', 'delegacia', 'hospital', 'igrejinha', 'posto_1', 'oficina', 'banco', 'lanche_1',
  'subestacao_1', 'ferro_velho', 'porto_patio', 'porto_galpao', 'estaleiro', 'campo_bola', 'farol', 'moinhos', 'aeroclube', 'heliponto', 'cassino',
];

/** A plot from its street side a→b, going `depth` metres back (clockwise seen from above). */
export const plot = (id: number, district: DistrictId, use: LotUse, a: Point2, b: Point2, depth: number, maxHeight: number, corner = false): Lot => {
  const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const nx = -(b[1] - a[1]) / width, nz = (b[0] - a[0]) / width;
  const c: Point2 = [b[0] + nx * depth, b[1] + nz * depth], d: Point2 = [a[0] + nx * depth, a[1] + nz * depth];
  return {
    id, block: 0, district, use, maxHeight, corner, ground: 0, seed: (id * 2654435761) % 2147483647 || 1,
    polygon: [a, b, c, d], front: { a, b, out: [-nx, -nz], edge: 0 },
    rect: { x: (a[0] + c[0]) / 2, z: (a[1] + c[1]) / 2, width, depth, heading: Math.atan2(-nx, -nz) },
  };
};

export const syntheticLots = (): Lot[] => {
  const rng = new Rng('w5'), lots: Lot[] = [];
  const add = (district: DistrictId, use: LotUse, a: Point2, b: Point2, depth: number, height: number, corner = false): void => {
    lots.push(plot(lots.length, district, use, a, b, depth, height, corner));
  };
  BLOCKS.forEach((row, j) => row.forEach((district, i) => {
    const x0 = -240 + i * 120 + 6.5, x1 = x0 + 107, z0 = -240 + j * 120 + 6.5, z1 = z0 + 107;
    if (district === 'morro') {
      for (let z = z0; z < z1 - 8; z += 9.5) {
        for (let x = x0; x < x1 - 7;) {
          const w = rng.range(5.8, 8.2);
          if (!rng.chance(0.15)) add('morro', 'shack', [Math.min(x1, x + w), z + 8], [x, z + 8], 7.5, rng.range(4.5, 8.5));
          x += w + 0.4;
        }
      }
      return;
    }
    const recipe = RECIPES[district]!, depth = recipe.depth;
    const sides: [Point2, Point2][] = [
      [[x0, z0], [x1, z0]], [[x1, z0 + depth], [x1, z1 - depth]], [[x1, z1], [x0, z1]], [[x0, z1 - depth], [x0, z0 + depth]],
    ];
    for (const [from, to] of sides) {
      const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
      if (len < recipe.front[0]) continue;
      const at = (t: number): Point2 => [from[0] + ((to[0] - from[0]) * t) / len, from[1] + ((to[1] - from[1]) * t) / len];
      for (let t = 0; len - t >= recipe.front[0] - 0.01;) {
        let w = rng.range(...recipe.front);
        if (len - t - w < recipe.front[0]) w = len - t;
        const use = rng.weighted(recipe.uses, (u) => u[1])[0];
        add(district, use, at(t), at(t + w), depth, rng.range(...recipe.height), t < 1 || len - t - w < 1);
        t += w;
      }
    }
  }));
  return lots;
};

const places = (first: number): Lot[] => PLACES.map((id, i) => {
  const x = -225 + (i % 10) * 50, z = i < 10 ? -262 : -352;
  const size = id === 'cassino' ? 46 : id === 'campo_bola' || id === 'porto_patio' || id === 'estaleiro' ? 44 : 32;
  return { ...plot(first + i, 'centro', 'landmark', [x + size / 2, z], [x - size / 2, z], Math.min(size, 40), 14), reserved: id };
});

/** Ground, pavements and lane paint so that the flat world reads as a town. */
const ground = (): THREE.Group => {
  const group = new THREE.Group();
  const slab = (w: number, d: number, x: number, y: number, z: number, color: number): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }));
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  slab(2400, 1400, 0, -0.03, -300, 0x4a4a4e);
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) slab(112, 112, -180 + i * 120, -0.01, -180 + j * 120, 0x9b938a);
  for (let k = -2; k <= 2; k++) {
    slab(0.15, 480, k * 120, 0, 0, 0xd8b23a);
    slab(480, 0.15, 0, 0, k * 120, 0xd8b23a);
  }
  return group;
};

const sandbox: Sandbox = {
  systems: ['render', 'time', 'city'],
  get flat() { return !new URLSearchParams(location.search).has('real'); },
  setup(game, params) {
    const city = game.get('city') as City, world = game.get('world');
    if (!params.has('real')) {
      const lots = syntheticLots();
      if (params.has('places')) lots.push(...places(lots.length));
      world.layout.lots.push(...lots);
      // The flat world calls everything 'centro'; the street furniture should know better.
      const base = world.districtAt.bind(world);
      (world as { districtAt: WorldService['districtAt'] }).districtAt = (x, z) => ({
        ...base(x, z), id: BLOCKS[Math.min(3, Math.max(0, Math.floor((z + 240) / 120)))][Math.min(3, Math.max(0, Math.floor((x + 240) / 120)))],
      });
      game.scene.add(ground());
      city.reload();
    }
    const focus = params.get('focus')?.split(',').map(Number);
    if (focus) {
      city.setFocus({ x: focus[0], y: 0, z: focus[1] });
      city.ensure({ x: focus[0], y: 0, z: focus[1] }, 130);
    }
  },
};
export default sandbox;
