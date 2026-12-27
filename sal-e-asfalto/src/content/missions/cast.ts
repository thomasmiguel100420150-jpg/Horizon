/** The people of the story and the two gangs: registered looks, so missions only name them. */
import { archetypes, type Archetype, type CharacterAppearance, type Faction } from '../../contracts';

type Random = () => number;
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)];
const SKIN = [0xe8b98f, 0xc68e63, 0x96603f, 0x6e4429];
const look = (a: Partial<CharacterAppearance> & Pick<CharacterAppearance, 'top' | 'bottom'>): CharacterAppearance => ({
  height: 1.72, build: 0.45, curve: 0.1, skin: 0x9a6743, hair: { style: 'short', color: 0x1c1410 }, shoes: 0x2a2a2e, ...a,
});
const one = (id: string, faction: Faction, voice: number, a: CharacterAppearance): Archetype => ({ id, faction, voice, look: () => a, bravery: 0.5 });
const gang = (id: string, faction: Faction, dress: (random: Random) => CharacterAppearance): Archetype => ({ id, faction, look: dress, bravery: 0.9 });

archetypes.add(
  gang('crab', 'crabs', (r) => look({
    height: 1.68 + r() * 0.18, build: 0.4 + r() * 0.4, skin: pick(r, SKIN), hair: { style: 'buzz', color: 0x17110e }, beard: r() < 0.4,
    top: { style: 'tank', color: pick(r, [0x2f3a46, 0xe9e6de, 0x4a4e55]) }, bottom: { style: 'cargo', color: 0x4f5a3c }, hat: { style: 'beanie', color: 0xf07b20 },
  })),
  gang('firma', 'firma', (r) => look({
    height: 1.76 + r() * 0.12, build: 0.6 + r() * 0.3, skin: pick(r, SKIN), glasses: true,
    top: { style: 'suit', color: 0x7a1f3d, accent: 0xf4ead2 }, bottom: { style: 'pants', color: 0x231d22 },
  })),
  one('despachante', 'civilian', 190, look({ height: 1.66, build: 0.6, glasses: true, hair: { style: 'short', color: 0x8b8782 }, top: { style: 'shirt', color: 0x2f6f9f }, bottom: { style: 'pants', color: 0x3b3a3c }, hat: { style: 'visor', color: 0x1f8a7d } })),
  one('valvula', 'ally', 120, look({ height: 1.66, build: 0.3, skin: 0xc68e63, glasses: true, hair: { style: 'short', color: 0xc9c6bf }, beard: true, top: { style: 'shirt', color: 0xd9c08c }, bottom: { style: 'pants', color: 0x6b5a48 } })),
  one('bigorna', 'ally', 90, look({ height: 1.94, build: 1, skin: 0x7d5135, hair: { style: 'none', color: 0 }, beard: true, top: { style: 'apron', color: 0x4a4e55, accent: 0x8a4b2f }, bottom: { style: 'cargo', color: 0x3b3a3c } })),
  one('iara', 'ally', 210, look({ height: 1.7, curve: 0.6, skin: 0xb9805a, hair: { style: 'braids', color: 0x17110e }, top: { style: 'tank', color: 0x1f8a7d }, bottom: { style: 'shorts', color: 0x2f4a6d }, hat: { style: 'cap', color: 0xf4ead2 } })),
  one('cida', 'ally', 200, look({ height: 1.58, build: 0.75, curve: 0.8, skin: 0x8a5a3c, hair: { style: 'bun', color: 0xc9c6bf }, top: { style: 'dress', color: 0xd8382b, accent: 0xf4ead2 }, bottom: { style: 'skirt', color: 0xd8382b } })),
);
