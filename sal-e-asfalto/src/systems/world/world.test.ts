import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Mask, type PhysicsService } from '../../contracts/physics';
import type { DistrictId, RoadEdge, WorldService } from '../../contracts/world';
import { createTestGame } from '../../core/testing';
import { generateCity, type City } from './generate';
import { roadDefs } from './roadDefs';
import { convexOverlap, Grid } from './geom';
import { DECK_THICKNESS } from './structures';
import { createWorld } from './world';

const PLACES: Record<string, DistrictId> = {
  casa_jo: 'centro', quiosque_cida: 'orla', radio_valvula: 'centro', oficina: 'operaria', ferro_velho: 'operaria', farol: 'morro',
  laje_pipa: 'morro', bondinho_base: 'morro', bondinho_topo: 'morro', cais_pesca: 'mata', roda_gigante: 'orla', praia_altinha: 'orla',
  estacao_barcas: 'orla', porto_patio: 'cais', porto_galpao: 'cais', estaleiro: 'cais', banco: 'torres', hospital: 'torres',
  delegacia: 'centro', praca_matriz: 'centro', mercado: 'centro', campo_bola: 'bromelia', igrejinha: 'bromelia', mirante: 'mata',
  torre_radio: 'mata', cachoeira: 'mata', aeroclube: 'salinas', moinhos: 'salinas', pista_sal: 'salinas', cassino: 'coroa',
  marina: 'coroa', subestacao_1: 'operaria', subestacao_2: 'bromelia', subestacao_3: 'cais', heliponto: 'torres',
  loja_roupas_1: 'orla', loja_roupas_2: 'torres', loja_pesca: 'orla', loja_caca: 'operaria', lanche_1: 'orla', lanche_2: 'centro',
  lanche_3: 'bromelia', lanche_4: 'cais', posto_1: 'bromelia', posto_2: 'orla', posto_3: 'salinas', pintura_1: 'centro',
  pintura_2: 'cais', telefone_1: 'orla', telefone_2: 'centro', telefone_3: 'torres', telefone_4: 'cais', telefone_5: 'operaria',
  telefone_6: 'bromelia', telefone_7: 'morro', telefone_8: 'salinas', largada_centro: 'centro', largada_orla: 'orla',
  largada_serra: 'mata', largada_mar: 'orla', hospital_orla: 'orla', delegacia_cais: 'cais',
};
const MAX_GRADE: Record<RoadEdge['kind'], number> = { avenue: 0.05, street: 0.09, alley: 0.09, highway: 0.09, ramp: 0.1, bridge: 0.11, mountain: 0.12, dirt: 0.12, runway: 0.02 };

let city: City;
let world: WorldService;
let elapsed = 0;

beforeAll(() => {
  const t = performance.now();
  city = generateCity();
  elapsed = performance.now() - t;
  world = createWorld(city);
});

describe('roads', () => {
  it('makes one strongly connected network for cars', () => {
    const { roads } = city;
    const id = (e: RoadEdge, dir: 1 | -1): number => e.id * 2 + (dir === 1 ? 0 : 1);
    const states = roads.edges.flatMap((e) => (e.oneWay ? [id(e, 1)] : [id(e, 1), id(e, -1)]));
    const forward = new Map<number, number[]>(), back = new Map<number, number[]>();
    for (const s of states) {
      for (const step of roads.exits(roads.edges[s >> 1], s & 1 ? -1 : 1)) {
        const to = id(step.edge, step.dir);
        forward.set(s, [...(forward.get(s) ?? []), to]);
        back.set(to, [...(back.get(to) ?? []), s]);
      }
    }
    for (const graph of [forward, back]) {
      const seen = new Set([states[0]]), queue = [states[0]];
      for (let s = queue.pop(); s !== undefined; s = queue.pop()) for (const n of graph.get(s) ?? []) if (!seen.has(n)) { seen.add(n); queue.push(n); }
      expect(states.filter((s) => !seen.has(s))).toEqual([]);
    }
  });

  it('routes a car from home to every place and back', () => {
    const home = world.poi('casa_jo').park.pos;
    for (const poi of world.layout.pois) {
      if (poi.id === 'casa_jo') continue;
      expect(world.graph.route(home, poi.park.pos), `to ${poi.id}`).not.toBeNull();
      expect(world.graph.route(poi.park.pos, home), `from ${poi.id}`).not.toBeNull();
    }
  });

  it('keeps grades within limits, edges long enough and joints level', () => {
    // The dirt jumps are steep on purpose.
    const jumps = roadDefs().flatMap((d) => d.jumps ?? []);
    for (const e of city.roads.edges) {
      expect(e.length, `${e.name} #${e.id}`).toBeGreaterThanOrEqual(25);
      for (let i = 1; i < e.points.length; i++) {
        const a = e.points[i - 1], b = e.points[i], run = Math.hypot(b.x - a.x, b.z - a.z);
        if (jumps.some(([x, z, , half]) => Math.hypot(a.x - x, a.z - z) < half * 2.5)) continue;
        expect(Math.abs(b.y - a.y) / Math.max(run, 0.5), `${e.name} #${e.id} at ${a.x | 0},${a.z | 0}`).toBeLessThanOrEqual(MAX_GRADE[e.kind] + 0.006);
      }
      for (const [p, n] of [[e.points[0], e.a], [e.points[e.points.length - 1], e.b]] as const) expect(p.distanceTo(city.roads.nodes[n].pos)).toBeLessThan(0.05);
    }
  });

  it('has no bend tighter than a 14 m radius', () => {
    for (const e of city.roads.edges) {
      for (let i = 1; i + 1 < e.points.length; i++) {
        const a = e.points[i - 1], b = e.points[i], c = e.points[i + 1];
        const cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
        const radius = (Math.hypot(b.x - a.x, b.z - a.z) * Math.hypot(c.x - b.x, c.z - b.z) * Math.hypot(c.x - a.x, c.z - a.z)) / (2 * cross);
        expect(radius, `${e.name} #${e.id} at ${b.x | 0},${b.z | 0}`).toBeGreaterThanOrEqual(14);
      }
    }
  });

  it('lifts decks at least 5.5 m over the roads they cross', () => {
    const ground = city.roads.edges.filter((e) => !e.elevated);
    for (const e of city.roads.edges.filter((o) => o.elevated)) {
      for (let i = 1; i < e.points.length; i++) {
        const a = e.points[i - 1], b = e.points[i];
        for (const g of ground) {
          for (let j = 1; j < g.points.length; j++) {
            const c = g.points[j - 1], d = g.points[j];
            const den = (b.x - a.x) * (d.z - c.z) - (b.z - a.z) * (d.x - c.x);
            if (!den) continue;
            const t = ((c.x - a.x) * (d.z - c.z) - (c.z - a.z) * (d.x - c.x)) / den;
            const u = ((c.x - a.x) * (b.z - a.z) - (c.z - a.z) * (b.x - a.x)) / den;
            if (t < 0 || t > 1 || u < 0 || u > 1) continue;
            const gap = a.y + (b.y - a.y) * t - (c.y + (d.y - c.y) * u);
            // Where they meet, a ramp is joining the street, not passing over it.
            if (Math.abs(gap) > 0.6) expect(gap - DECK_THICKNESS, `${e.name} over ${g.name} at ${c.x | 0},${c.z | 0}`).toBeGreaterThanOrEqual(5.5);
          }
        }
      }
    }
  });

  it('keeps the ground just under every carriageway', () => {
    const worst: string[] = [];
    for (const e of city.roads.edges) {
      if (e.elevated) continue;
      for (let i = 1; i < e.points.length; i++) {
        const a = e.points[i - 1], b = e.points[i], len = Math.hypot(b.x - a.x, b.z - a.z);
        const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
        for (let t = 0; t < 1; t += 2 / len) {
          for (const off of [-e.width / 2 + 0.3, 0, e.width / 2 - 0.3]) {
            const x = a.x + (b.x - a.x) * t + nx * off, z = a.z + (b.z - a.z) * t + nz * off;
            const gap = city.terrain.heightAt(x, z) - (a.y + (b.y - a.y) * t);
            if (Math.abs(gap) > 0.35) worst.push(`${e.name} ${x | 0},${z | 0} ${gap.toFixed(2)}`);
          }
        }
      }
    }
    expect(worst.slice(0, 12)).toEqual([]);
  });
});

describe('places and lots', () => {
  it('has every place of the bible, in its district, dry, with a parking pose on a road', () => {
    expect(world.layout.pois.map((p) => p.id).sort()).toEqual(Object.keys(PLACES).sort());
    for (const poi of world.layout.pois) {
      expect(world.districtAt(poi.pos.x, poi.pos.z).id, poi.id).toBe(PLACES[poi.id]);
      expect(world.surfaceHeight(poi.pos.x, poi.pos.y, poi.pos.z), poi.id).toBeGreaterThan(0.5);
      expect(Math.abs(world.surfaceHeight(poi.pos.x, poi.pos.y, poi.pos.z) - poi.pos.y), poi.id).toBeLessThan(0.3);
      const hit = world.graph.nearest(poi.park.pos, 30);
      expect(hit!.distance, `${poi.id} park`).toBeLessThan(hit!.edge.width / 2);
    }
  });

  it('keeps lots off roads, out of the water and off each other', () => {
    const grid = new Grid<number>(40);
    const lots = world.layout.lots;
    const bad: string[] = [];
    lots.forEach((lot, i) => {
      const poly = lot.polygon;
      const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
      grid.forBox(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (j) => {
        if (convexOverlap(poly, lots[j].polygon, 0.3)) bad.push(`lots ${j} and ${i} at ${lot.rect.x | 0},${lot.rect.z | 0}`);
      });
      grid.add(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), i);
      for (const [x, z] of [...poly, [lot.rect.x, lot.rect.z] as [number, number]]) {
        if (city.terrain.heightAt(x, z) < 0.3) bad.push(`wet lot at ${x | 0},${z | 0}`);
        const hit = world.graph.nearest({ x, y: lot.ground, z }, 40, (e) => !e.elevated);
        if (hit && hit.distance < hit.edge.width / 2 + hit.edge.sidewalk - 0.6) bad.push(`lot on ${hit.edge.name} at ${x | 0},${z | 0} (${hit.distance.toFixed(1)})`);
      }
    });
    expect(bad.slice(0, 12)).toEqual([]);
  });
});

describe('footpaths and lookups', () => {
  it('connects the whole walk graph', () => {
    const root = world.walk.nodes.map((_, i) => i);
    const find = (i: number): number => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
    for (const l of world.walk.links) root[find(l.a)] = find(l.b);
    const size = new Map<number, number>();
    for (let i = 0; i < root.length; i++) size.set(find(i), (size.get(find(i)) ?? 0) + 1);
    expect([...size.values()].sort((a, b) => b - a).slice(1)).toEqual([]);
  });

  it('answers ground, surface and district queries quickly', () => {
    const n = 200_000;
    let sink = 0;
    const t = performance.now();
    for (let i = 0; i < n; i++) {
      const x = ((i * 7919) % 2400) - 1200, z = ((i * 104729) % 2400) - 1200;
      sink += world.groundHeight(x, z) + world.surfaceHeight(x, 20, z) + world.surfaceAt(x, 20, z).length + world.districtAt(x, z).wealth + (world.isWater(x, z) ? 1 : 0);
    }
    const each = ((performance.now() - t) * 1e6) / (n * 5);
    expect(sink).not.toBeNaN();
    expect(each, 'ns per lookup').toBeLessThan(400);
  });

  it('gives random road and pavement points near a position', () => {
    const rng = new (class { s = 1; next(): number { this.s = (this.s * 48271) % 2147483647; return this.s / 2147483647; } int(a: number, b: number): number { return a + Math.floor(this.next() * (b - a + 1)); } sign(): 1 | -1 { return this.next() < 0.5 ? -1 : 1; } })() as never;
    const near = world.poi('casa_jo').pos;
    for (let i = 0; i < 50; i++) {
      const road = world.randomRoadPose(rng, near, 40, 200)!;
      expect(Math.hypot(road.pos.x - near.x, road.pos.z - near.z)).toBeLessThan(215);
      const walk = world.randomWalkPoint(rng, near, 20, 120)!;
      expect(Math.hypot(walk.x - near.x, walk.z - near.z)).toBeLessThan(135);
    }
  });

  it('builds in time and the same every time', () => {
    expect(elapsed).toBeLessThan(2500);
    const again = generateCity();
    expect(again.roads.edges.length).toBe(city.roads.edges.length);
    expect(again.layout.lots.map((l) => l.seed)).toEqual(city.layout.lots.map((l) => l.seed));
    expect(again.layout.pois.map((p) => p.pos.toArray())).toEqual(city.layout.pois.map((p) => p.pos.toArray()));
    expect(again.terrain.heights).toEqual(city.terrain.heights);
  });
});

describe('physics', () => {
  let physics: PhysicsService;
  let live: WorldService;
  beforeAll(async () => {
    const game = await createTestGame({ only: ['world'], flat: false });
    physics = game.get('physics');
    live = game.get('world');
    game.fixedStep();
  });
  const down = (x: number, y: number, z: number) => physics.raycast({ x, y, z }, { x: 0, y: -1, z: 0 }, 60, { mask: Mask.WHEEL });

  it('has ground under every place', () => {
    for (const poi of live.layout.pois) {
      const hit = down(poi.pos.x, poi.pos.y + 2, poi.pos.z);
      expect(hit, poi.id).not.toBeNull();
      expect(Math.abs(hit!.point.y - poi.pos.y), poi.id).toBeLessThan(0.3);
    }
  });

  it('gives wheels a smooth surface along every road, decks included', () => {
    const bad: string[] = [];
    const p = new THREE.Vector3(), tangent = new THREE.Vector3();
    for (const e of live.graph.edges) {
      for (const side of [1, -1] as const) {
        let last = NaN;
        for (let s = 0; s <= e.length; s += 1) {
          live.graph.laneAt(e, side, 0, s, p, tangent);
          // A ray within 0.1 mm of a heightfield grid line can slip through; a millimetre aside it cannot.
          const hit = down(p.x, p.y + 2.5, p.z) ?? down(p.x + 0.001, p.y + 2.5, p.z + 0.001);
          const at = `${e.name} #${e.id} ${p.x | 0},${p.z | 0}`;
          if (!hit) bad.push(`no ground ${at}`);
          else if (Math.abs(hit.point.y - p.y) > 0.3) bad.push(`off by ${(hit.point.y - p.y).toFixed(2)} ${at}`);
          else if (Math.abs(hit.point.y - last) > 0.18) bad.push(`step ${(hit.point.y - last).toFixed(2)} ${at}`);
          last = hit?.point.y ?? NaN;
        }
      }
    }
    expect(bad.slice(0, 15)).toEqual([]);
  });
});
