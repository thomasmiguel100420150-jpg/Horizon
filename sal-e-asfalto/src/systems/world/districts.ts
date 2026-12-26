/** The named parts of the city and a fast grid to ask which one a point is in. */
import type { District, DistrictId, Point2 } from '../../contracts/world';
import { MORRO, islandDistance, shoreAt } from './natural';

const rect = (x0: number, z0: number, x1: number, z1: number): Point2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const circle = (x: number, z: number, rx: number, rz: number): Point2[] =>
  Array.from({ length: 20 }, (_, i) => [x + rx * Math.cos((i / 20) * Math.PI * 2), z + rz * Math.sin((i / 20) * Math.PI * 2)]);

const district = (id: DistrictId, pt: string, en: string, traffic: number, peds: number, wealth: number, polygon: Point2[]): District =>
  ({ id, name: { pt, en }, traffic, peds, wealth, polygon });

export const DISTRICTS: District[] = [
  district('orla', 'Orla das Garças', 'Orla das Garças', 0.8, 0.9, 0.65, [[-820, 330], [420, 330], [420, 484], [300, 530], [0, 570], [-400, 575], [-820, 520]]),
  district('centro', 'Centro Velho', 'Centro Velho', 0.9, 1, 0.4, rect(-560, 0, 0, 330)),
  district('torres', 'Torres do Sal', 'Torres do Sal', 1, 0.8, 0.9, rect(0, 0, 420, 330)),
  district('cais', 'Cais do Ferro', 'Cais do Ferro', 0.5, 0.3, 0.3, rect(420, -330, 790, 470)),
  district('operaria', 'Vila Operária', 'Vila Operária', 0.6, 0.6, 0.25, rect(0, -400, 420, 0)),
  district('bromelia', 'Vila Bromélia', 'Vila Bromélia', 0.5, 0.6, 0.6, rect(-560, -420, 0, 0)),
  district('morro', 'Morro do Farol', 'Morro do Farol', 0.25, 0.8, 0.15, circle(MORRO.x, MORRO.z, 285, 285)),
  district('salinas', 'Salinas', 'Salinas', 0.2, 0.1, 0.35, [[420, -1300], [1200, -1300], [1260, -1000], [1180, -600], [900, -430], [790, -330], [420, -330]]),
  district('mata', 'Mata do Vento', 'Mata do Vento', 0.15, 0.05, 0.4, [[-1300, -1300], [420, -1300], [420, -420], [-560, -420], [-560, 330], [-1300, 420]]),
  district('coroa', 'Ilha da Coroa', 'Ilha da Coroa', 0.35, 0.5, 1, circle(880, 800, 265, 205)),
  district('mar', 'Mar', 'Sea', 0, 0, 0.5, rect(-1300, 420, 1300, 1300)),
];

const classify = (x: number, z: number): DistrictId => {
  if (islandDistance(x, z) > -40) return 'coroa';
  // Only the southern and outer reaches can be far out at sea.
  if ((x > 400 || z > 400 || x < -1100) && shoreAt(x, z).d < -130) return 'mar';
  if (Math.hypot(x - MORRO.x, z - MORRO.z) < 285) return 'morro';
  if (x >= 420) return z >= -330 ? 'cais' : 'salinas';
  if (z >= 330 && x >= -820) return 'orla';
  if (z >= 0 && x >= 0) return 'torres';
  if (z >= 0 && x >= -560) return 'centro';
  if (x >= 0 && z >= -400) return 'operaria';
  if (x >= -560 && x < 0 && z >= -420) return 'bromelia';
  return 'mata';
};

const CELL = 8, N = 2600 / CELL;

/** Looks a district up in constant time. */
export const districtGrid = (): ((x: number, z: number) => District) => {
  const cells = new Uint8Array(N * N);
  const index = new Map(DISTRICTS.map((d, i) => [d.id, i]));
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) cells[i * N + j] = index.get(classify((j + 0.5) * CELL - 1300, (i + 0.5) * CELL - 1300))!;
  const cell = (v: number): number => Math.min(N - 1, Math.max(0, ((v + 1300) / CELL) | 0));
  return (x, z) => DISTRICTS[cells[cell(z) * N + cell(x)]];
};
