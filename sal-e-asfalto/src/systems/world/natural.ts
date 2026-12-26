/** The land before anyone built on it: coast, beaches, the Morro, the Mata mountains and the island. */
import { fbm2, inPolygon, lerp, smoothstep } from '../../core/math';
import { segDist, type XZ } from './geom';

export const BEACH = 0, ROCK = 1, QUAY = 2, SALT = 3;
export type ShoreType = 0 | 1 | 2 | 3;

/** Waterline from west to north-east; the third value is the kind of shore of the segment that starts there. */
export const COAST: ReadonlyArray<readonly [number, number, ShoreType]> = [
  [-1300, 420, ROCK], [-1150, 490, BEACH], [-1040, 545, ROCK], [-1000, 600, ROCK], [-900, 575, ROCK], [-820, 520, BEACH],
  [-620, 562, BEACH], [-400, 575, BEACH], [-200, 578, BEACH], [0, 570, BEACH], [150, 555, BEACH], [300, 530, BEACH],
  [430, 480, QUAY], [790, 440, QUAY], [792, -330, SALT], [900, -430, SALT], [1180, -600, SALT], [1260, -1000, SALT],
  [1200, -1300, SALT],
];
const LAND: XZ[] = [...COAST.map(([x, z]): XZ => [x, z]), [1200, -1340], [-1340, -1340], [-1340, 420]];

export const MORRO = { x: -830, z: 150 };
export const ISLAND = { x: 880, z: 800, rx: 260, rz: 200 };
/** Basin cut into the west side of the island. */
export const MARINA = { x0: 618, x1: 688, z0: 836, z1: 904 };
/** Pool under the waterfall. */
export const POOL = { x: -198, z: -796, y: 41.5, r: 14 };

/** Estrada da Mata with its heights. The mountains are shaped around it, so it needs little cut or fill. */
export const MOUNTAIN_ROAD: ReadonlyArray<readonly [number, number, number]> = [
  [-300, -424, 5], [-302, -492, 11], [-420, -520, 23], [-558, -535, 37], [-627, -560, 44], [-560, -585, 50],
  [-400, -600, 66], [-252, -615, 81], [-185, -640, 88], [-252, -665, 94], [-420, -680, 111], [-598, -690, 129],
  [-667, -715, 136], [-598, -740, 142], [-430, -760, 159], [-360, -792, 166], [-420, -828, 175], [-530, -858, 186],
  [-620, -900, 196], [-720, -930, 204], [-790, -1000, 214], [-780, -1082, 222], [-680, -1132, 210],
  [-520, -1120, 193], [-360, -1150, 176], [-220, -1182, 161], [-148, -1150, 153], [-200, -1104, 146],
  [-350, -1060, 130], [-442, -1018, 120], [-450, -960, 113], [-380, -940, 106], [-230, -962, 90], [-120, -920, 78],
  [-168, -860, 70], [-100, -790, 61], [40, -800, 47], [160, -872, 33], [262, -882, 23], [340, -830, 12],
  [421, -820, 3],
];
/** Dirt shortcut from the mountain down to the city. */
export const MOUNTAIN_SHORTCUT: ReadonlyArray<readonly [number, number, number]> = [
  [40, -800, 47], [62, -700, 33], [52, -600, 21], [74, -500, 11], [60, -406, 5],
];

/** Peaks, saddles and foothills that the mountains pass through besides the road. */
const PEAKS: ReadonlyArray<readonly [number, number, number]> = [
  [-1060, -1060, 240], [-960, -760, 168], [-890, -1220, 218], [-830, -1150, 234], [-450, -1270, 206],
  [0, -1210, 150], [200, -1150, 92], [-1220, -900, 170], [-1210, -500, 112], [-1230, -150, 86], [-1200, 150, 58],
  [-960, -560, 84], [-730, -640, 62], [-550, -430, 5], [-400, -430, 5], [-200, -430, 5], [0, -430, 5], [200, -430, 6],
  [370, -430, 5], [-700, -330, 14], [-900, -300, 30], [-1070, -130, 40], [380, -600, 3], [390, -740, 3],
  [380, -960, 8], [380, -1160, 28], [-232, -852, 72], [POOL.x, POOL.z, POOL.y],
];
const ANCHORS = [...MOUNTAIN_ROAD, ...MOUNTAIN_SHORTCUT, ...PEAKS];
const ROAD_LINES = [MOUNTAIN_ROAD, MOUNTAIN_SHORTCUT];

const scratch = new Float64Array(4);
export interface Shore { /** Signed distance to the waterline, positive inland. */ d: number; type: ShoreType }

/** Fills `scratch` with the distance to each kind of shore and returns the signed distance to the nearest. */
const coastDistances = (x: number, z: number): number => {
  scratch.fill(1e9);
  for (let i = 0; i + 1 < COAST.length; i++) {
    const [ax, az, t] = COAST[i], [bx, bz] = COAST[i + 1];
    const d = segDist(x, z, ax, az, bx, bz);
    if (d < scratch[t]) scratch[t] = d;
  }
  const d = Math.min(scratch[0], scratch[1], scratch[2], scratch[3]);
  return inPolygon(x, z, LAND) ? d : -d;
};

const landProfile = (t: number, d: number, base: number): number => {
  if (t === BEACH) return Math.min(base, 0.1 + d * 0.042);
  if (t === ROCK) return Math.min(base + 1.5, 0.4 + d * 0.3);
  if (t === QUAY) return base;
  return Math.min(base, 0.2 + d * 0.06);
};
const seaProfile = (t: number, e: number): number => {
  if (t === BEACH) return -Math.min(14, 0.25 + e * 0.055);
  if (t === ROCK) return -Math.min(14, 1 + e * 0.14);
  if (t === QUAY) return -Math.min(14, 7 + e * 0.1);
  return -Math.min(9, 0.2 + e * 0.04);
};
/** Blends the shore profiles so that neighbouring kinds of coast meet without a step. */
const shoreHeight = (d: number, base: number): number => {
  const near = Math.abs(d);
  let sum = 0, weight = 0;
  for (let t = 0; t < 4; t++) {
    const off = scratch[t] - near;
    if (off > 50) continue;
    const w = Math.exp(-off / 12);
    sum += w * (d >= 0 ? landProfile(t, d, base) : seaProfile(t, -d));
    weight += w;
  }
  return sum / weight;
};

/** Level of the built plains: city plateau, port quay and salt flats. */
export const plainHeight = (x: number, z: number): number => {
  const hills = 3.2 + 1.7 * fbm2(x / 240, z / 240, 3, 11) + 1.5 * smoothstep(-60, -380, z);
  const city = lerp(hills, 3.2, smoothstep(330, 420, z));
  const salt = smoothstep(395, 455, x) * smoothstep(-330, -400, z);
  const port = smoothstep(390, 440, x) * (1 - salt);
  return lerp(lerp(city, 3, port), 1.35, salt);
};

/** The Morro is a rounded cone with a flat summit. */
export const morroCone = (r: number): number =>
  r >= 300 ? 0 : r >= 240 ? 18 * ((300 - r) / 60) ** 2 : 0.6 * (270 - Math.max(r, 45));

const roadDistance = (x: number, z: number): number => {
  let best = 1e9;
  for (const line of ROAD_LINES) {
    for (let i = 0; i + 1 < line.length; i++) {
      best = Math.min(best, segDist(x, z, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
    }
  }
  return best;
};
const mataHeight = (x: number, z: number): number => {
  let sum = 0, weight = 0;
  for (const [ax, az, h] of ANCHORS) {
    const d2 = (ax - x) ** 2 + (az - z) ** 2 + 700;
    const w = 1 / (d2 * d2);
    sum += w * h;
    weight += w;
  }
  const rough = smoothstep(18, 110, roadDistance(x, z));
  if (rough <= 0) return sum / weight;
  const ridges = (fbm2(x / 170, z / 170, 4, 3) - 0.5) * 64 + (fbm2(x / 46, z / 46, 3, 9) - 0.5) * 11;
  return Math.max(2, sum / weight + ridges * rough);
};
/** 0 on the plains, 1 in the mountains. */
export const mataWeight = (x: number, z: number): number => {
  const north = smoothstep(-428, -545, z) * smoothstep(412, 300, x);
  const northWest = smoothstep(-565, -720, x) * smoothstep(40, -160, z);
  const farWest = smoothstep(-1095, -1200, x);
  return Math.max(north, northWest, farWest);
};

/** Signed distance to the island's waterline, positive on land. */
export const islandDistance = (x: number, z: number): number => {
  const dx = x - ISLAND.x, dz = z - ISLAND.z;
  // Far out at sea the exact value does not matter.
  if (Math.abs(dx) > 460 || Math.abs(dz) > 400) return -200;
  const rho = Math.hypot(dx / ISLAND.rx, dz / ISLAND.rz);
  const a = Math.atan2(dz, dx);
  return (1 + 0.06 * Math.sin(3 * a + 1) + 0.035 * Math.sin(5 * a) - rho) * 225;
};
/** The south of the island is sand, the rest rock. */
export const islandBeach = (x: number, z: number): boolean => (z - ISLAND.z) / (Math.hypot(x - ISLAND.x, z - ISLAND.z) || 1) > 0.45;
const islandHeight = (x: number, z: number, d: number): number => {
  const beach = islandBeach(x, z);
  if (d < 0) return -Math.min(14, 0.25 - d * (beach ? 0.06 : 0.13));
  const base = 3.3 + 1.6 * fbm2(x / 90, z / 90, 3, 21);
  return Math.min(base, beach ? 0.15 + d * 0.06 : 1.4 + d * 0.4);
};
export const inMarina = (x: number, z: number): boolean => x > MARINA.x0 && x < MARINA.x1 && z > MARINA.z0 && z < MARINA.z1;

/** Signed distance to the nearest water, positive on land, and the kind of shore there. */
export const shoreAt = (x: number, z: number): Shore => {
  const d = coastDistances(x, z);
  const island = islandDistance(x, z);
  if (island > d) return { d: island, type: islandBeach(x, z) ? BEACH : ROCK };
  let type: ShoreType = BEACH;
  for (let t = 1; t < 4; t++) if (scratch[t] < scratch[type]) type = t as ShoreType;
  return { d, type };
};

/** Terrain height before roads are cut into it. */
export const naturalHeight = (x: number, z: number): number => {
  const d = coastDistances(x, z);
  let h: number;
  if (d < 0) h = shoreHeight(d, 0);
  else {
    h = shoreHeight(d, plainHeight(x, z));
    const r = Math.hypot(x - MORRO.x, z - MORRO.z);
    const cone = morroCone(r);
    if (cone > 0) {
      const bumps = (fbm2(x / 36, z / 36, 3, 5) - 0.5) * 7 * smoothstep(290, 230, r) * smoothstep(48, 85, r);
      h += (cone + bumps) * smoothstep(0, 40, d);
    }
    const w = mataWeight(x, z) * smoothstep(12, 130, d);
    if (w > 0) h = lerp(h, Math.max(h, mataHeight(x, z)), w);
    const pool = Math.hypot(x - POOL.x, z - POOL.z);
    if (pool < POOL.r + 9) h = lerp(h, POOL.y, smoothstep(POOL.r + 9, POOL.r, pool));
  }
  const island = islandDistance(x, z);
  if (island > -150) h = Math.max(h, islandHeight(x, z, island));
  return inMarina(x, z) ? Math.min(h, -5) : h;
};
