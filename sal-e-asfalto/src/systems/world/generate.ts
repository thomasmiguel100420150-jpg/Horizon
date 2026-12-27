/** Builds the whole city as plain data, the same every time. */
import type { CityLayout, WalkGraph } from '../../contracts/world';
import { Rng } from '../../core/rng';
import type { Roads } from '../../core/roadgraph';
import { DISTRICTS, districtGrid } from './districts';
import { Footprints } from './geom';
import { buildLots } from './lots';
import { buildRoads } from './network';
import { PLANK_DECKS } from './piers';
import { blockClaims, buildParking, buildPois, flats, reservations } from './places';
import { roadDefs } from './roadDefs';
import { Decks, SurfaceMap, type DeckPoint } from './surface';
import { buildTerrain, type Terrain } from './terrain';
import { buildWalk } from './walkways';

export interface Pier { line: DeckPoint[]; width: number; rails: boolean }
export interface City {
  layout: CityLayout;
  roads: Roads;
  walk: WalkGraph;
  terrain: Terrain;
  surface: SurfaceMap;
  decks: Decks;
  piers: Pier[];
  districtAt: ReturnType<typeof districtGrid>;
}

export const generateCity = (): City => {
  const rng = new Rng('santa-mare');
  const districtAt = districtGrid();
  const idAt = (x: number, z: number) => districtAt(x, z).id;
  const roads = buildRoads(roadDefs(), idAt);
  const terrain = buildTerrain(roads.edges, flats());

  const piers: Pier[] = PLANK_DECKS.map((d) => ({
    width: d.width, rails: d.rails,
    line: d.line.map(([x, y, z]) => ({ x, y: y ?? terrain.heightAt(x, z) + 0.02, z })),
  }));
  const decks = new Decks();
  for (const e of roads.edges) if (e.elevated) decks.add(e.points, e.width + e.sidewalk * 2, 'asphalt');
  for (const p of piers) decks.add(p.line, p.width, 'wood');
  const height = (x: number, y: number, z: number): number => decks.top(x, y, z, terrain.heightAt(x, z));

  const streets = new Footprints(), overhead = new Footprints();
  for (const e of roads.edges) {
    const to = e.elevated ? overhead : streets;
    const half = e.width / 2 + e.sidewalk;
    for (let i = 1; i < e.points.length; i++) to.add(e.points[i - 1].x, e.points[i - 1].z, e.points[i].x, e.points[i].z, half);
  }
  for (const p of piers) for (let i = 1; i < p.line.length; i++) overhead.add(p.line[i - 1].x, p.line[i - 1].z, p.line[i].x, p.line[i].z, p.width / 2);

  const lots = buildLots({ roads, terrain, districtAt: idAt, streets, decks: overhead, rng: rng.fork('lots') }, blockClaims(), reservations());
  const pois = buildPois({ roads, lots, height, districtAt: idAt });
  const parking = buildParking(roads, lots, (x, z) => terrain.heightAt(x, z), rng.fork('parking'));
  const walk = buildWalk({ roads, pois, piers: piers.map((p) => p.line), height });

  const surface = new SurfaceMap(terrain, idAt);
  surface.lots(lots);
  surface.keepNatural();
  for (const e of roads.edges) if (e.name === 'Avenida Beira-Sal') surface.promenade(e);
  surface.roads(roads.edges, roads.nodes);

  const layout: CityLayout = { bounds: { minX: -1300, maxX: 1300, minZ: -1300, maxZ: 1300 }, districts: DISTRICTS, lots, pois, parking };
  return { layout, roads, walk, terrain, surface, decks, piers, districtAt };
};
