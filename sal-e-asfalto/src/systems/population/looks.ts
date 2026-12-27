/** The people of the city: what each kind wears, and where and when you meet them. All grown-ups. */
import { archetypes, type Archetype, type BottomStyle, type CharacterAppearance, type DistrictId, type HairStyle, type HatStyle, type TopStyle } from '../../contracts';
import type { Rng } from '../../core/rng';

type Random = () => number;
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)];
const range = (random: Random, a: number, b: number): number => a + (b - a) * random();

const SKINS = [0xf2c9a5, 0xe8b98f, 0xdca77c, 0xc68e63, 0xb9805a, 0x96603f, 0x7d5135, 0x6e4429, 0x4e301d];
const HAIRS = [0x17110e, 0x17110e, 0x2a1a12, 0x3b2417, 0x6b4226, 0x8a4b2f, 0xc99a4b, 0xa8322a];
const GREYS = [0x9a9a9a, 0xc9c6bf, 0x6f6a66];
const BRIGHT = [0xf3ead7, 0xd8382b, 0x1f8a7d, 0x2f6f9f, 0xd9a441, 0xd98c7a, 0x7d9150, 0x4a4e69, 0xe0699b, 0x58b4c8, 0xf08a3c, 0x8d5fa8];
const SOBER = [0xe9e6de, 0x31405c, 0x4a4e55, 0x7b6c5a, 0x2c3a35, 0x8a3b3f, 0xb8c4cc];
const BOTTOMS = [0x2f4a6d, 0x3b3a3c, 0x8a6844, 0xc9b08a, 0x5b6b73, 0x27303f];
const SHOES = [0xf1ece6, 0x2a2a2e, 0x8a4b2f, 0x5b4636, 0xd8382b];

interface Wardrobe {
  tops: TopStyle[];
  bottoms: BottomStyle[];
  colours?: number[];
  hats?: HatStyle[];
  hatChance?: number;
  hair?: HairStyle[];
  greys?: number;
  glasses?: number;
  bag?: number;
}

const dress = (random: Random, w: Wardrobe): CharacterAppearance => {
  const curvy = random() < 0.5;
  const old = random() < (w.greys ?? 0.06);
  let top = pick(random, w.tops), bottom = pick(random, w.bottoms);
  if (top === 'dress' && !curvy) top = 'shirt';
  if (bottom === 'skirt' && !curvy) bottom = 'pants';
  if (top === 'dress') bottom = 'skirt';
  const hair = pick(random, w.hair ?? (curvy
    ? (['long', 'ponytail', 'bun', 'curly', 'afro', 'braids', 'short'] as const)
    : (['short', 'short', 'buzz', 'curly', 'afro', 'none', 'braids'] as const)));
  const colours = w.colours ?? BRIGHT;
  return {
    height: range(random, curvy ? 1.54 : 1.64, curvy ? 1.78 : 1.9),
    build: range(random, 0.1, 0.8),
    curve: curvy ? range(random, 0.45, 0.95) : range(random, 0, 0.2),
    skin: pick(random, SKINS),
    hair: { style: hair, color: pick(random, old ? GREYS : HAIRS) },
    beard: !curvy && random() < 0.28,
    top: { style: top, color: pick(random, colours), accent: pick(random, BRIGHT) },
    bottom: { style: bottom, color: bottom === 'swim' || top === 'dress' ? pick(random, BRIGHT) : pick(random, BOTTOMS) },
    shoes: pick(random, SHOES),
    hat: w.hats && random() < (w.hatChance ?? 0.3) ? { style: pick(random, w.hats), color: pick(random, BRIGHT) } : undefined,
    glasses: random() < (w.glasses ?? 0.12),
    backpack: random() < (w.bag ?? 0.1) ? pick(random, BRIGHT) : null,
  };
};

export const PEOPLE_KINDS = ['civ_casual', 'civ_beach', 'civ_office', 'civ_worker', 'civ_elder', 'civ_jogger', 'civ_vendor', 'civ_night'] as const;
export type PeopleKind = (typeof PEOPLE_KINDS)[number];

const WARDROBES: Record<PeopleKind, [Wardrobe, number]> = {
  civ_casual: [{ tops: ['tshirt', 'tshirt', 'shirt', 'tank', 'dress', 'hoodie'], bottoms: ['jeans', 'jeans', 'shorts', 'pants', 'skirt'], hats: ['cap', 'cap', 'bucket'], hatChance: 0.18 }, 0.3],
  civ_beach: [{ tops: ['bare', 'tank', 'tank', 'tshirt', 'dress'], bottoms: ['swim', 'shorts', 'shorts', 'skirt'], hats: ['straw', 'visor', 'cap', 'bucket'], hatChance: 0.45, glasses: 0.4 }, 0.3],
  civ_office: [{ tops: ['shirt', 'shirt', 'suit', 'jacket', 'dress'], bottoms: ['pants', 'pants', 'skirt'], colours: SOBER, glasses: 0.3, bag: 0.3 }, 0.15],
  civ_worker: [{ tops: ['vest', 'tshirt', 'shirt'], bottoms: ['cargo', 'jeans', 'pants'], hats: ['hardhat', 'cap', 'helmet'], hatChance: 0.45 }, 0.55],
  civ_elder: [{ tops: ['shirt', 'shirt', 'dress', 'tshirt'], bottoms: ['pants', 'shorts', 'skirt'], colours: SOBER, hats: ['straw', 'cap'], greys: 1, glasses: 0.5 }, 0.08],
  civ_jogger: [{ tops: ['tank', 'tshirt'], bottoms: ['shorts'], hats: ['visor', 'cap'], hatChance: 0.4 }, 0.35],
  civ_vendor: [{ tops: ['apron'], bottoms: ['pants', 'shorts', 'jeans'], hats: ['straw', 'cap'], hatChance: 0.7 }, 0.45],
  civ_night: [{ tops: ['shirt', 'dress', 'dress', 'jacket', 'tank'], bottoms: ['jeans', 'pants', 'skirt'], glasses: 0.05 }, 0.35],
};

archetypes.add(...PEOPLE_KINDS.map((id): Archetype => {
  const [wardrobe, bravery] = WARDROBES[id];
  return { id, faction: 'civilian', bravery, look: (random) => dress(random, wardrobe) };
}));

const BEACH: DistrictId[] = ['orla', 'coroa', 'salinas'];
const BUSINESS: DistrictId[] = ['centro', 'torres'];
const WORKS: DistrictId[] = ['cais', 'operaria', 'mata'];

export const pickPerson = (district: DistrictId, hours: number, rng: Rng): PeopleKind => {
  const night = hours >= 19 || hours < 5, early = hours >= 5 && hours < 9;
  const beach = BEACH.includes(district), business = BUSINESS.includes(district), works = WORKS.includes(district);
  return rng.weighted(PEOPLE_KINDS, (k) => ({
    civ_casual: 5,
    civ_beach: beach ? (night ? 1.5 : 5) : 0.3,
    civ_office: business && !night ? 5 : 0.4,
    civ_worker: works && !night ? 5 : 0.4,
    civ_elder: night ? 0.3 : 1.2,
    civ_jogger: early || (hours >= 17 && hours < 20) ? (beach ? 1.5 : 0.6) : 0.1,
    civ_vendor: night ? 0.2 : 0.5,
    civ_night: night ? 3 : 0.1,
  })[k]);
};
