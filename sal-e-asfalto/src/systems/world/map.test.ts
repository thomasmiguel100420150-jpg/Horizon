/** `W1_MAP=1 npx vitest run src/systems/world/map` draws .tmp/w1/map.png. W1_CROP="x0,z0,x1,z1" zooms in. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'vitest';
import { generateCity } from './generate';
import { drawMap } from './mapImage';

it.runIf(process.env.W1_MAP)('draws the map', () => {
  const t0 = performance.now();
  const city = generateCity();
  const ms = performance.now() - t0;
  const dir = resolve(__dirname, '../../../.tmp/w1');
  mkdirSync(dir, { recursive: true });
  const crop = process.env.W1_CROP?.split(',').map(Number) as [number, number, number, number] | undefined;
  const box = crop ?? [-1300, -1300, 1300, 1300];
  const scale = crop ? 1100 / Math.max(box[2] - box[0], box[3] - box[1]) : 0.5;
  writeFileSync(resolve(dir, process.env.W1_OUT ?? 'map.png'), drawMap(city, box, scale, !!process.env.W1_WALK).png());
  const { roads, layout, walk } = city;
  console.log(JSON.stringify({
    ms: Math.round(ms), nodes: roads.nodes.length, edges: roads.edges.length, signals: roads.nodes.filter((n) => n.signal).length,
    lots: layout.lots.length, shacks: layout.lots.filter((l) => l.use === 'shack').length, parking: layout.parking.length,
    walk: walk.nodes.length, km: Math.round(roads.edges.reduce((s, e) => s + e.length, 0) / 100) / 10,
    short: roads.edges.filter((e) => e.length < 25).length, oneWay: roads.edges.filter((e) => e.oneWay).length,
  }));
});
