import type { CharacterAppearance } from '../../contracts';

/** The two people the player switches between. Looks are given in full so that nothing is left to chance. */
export const CAST: ReadonlyArray<{ archetype: 'lucia' | 'jason'; name: string; look: CharacterAppearance }> = [
  {
    archetype: 'lucia',
    name: 'Lúcia',
    look: {
      height: 1.68, build: 0.34, curve: 0.55, skin: 0x9a6743, hair: { style: 'ponytail', color: 0x17100d }, beard: false,
      top: { style: 'jacket', color: 0xf2b632, accent: 0xf4ead2 }, bottom: { style: 'cargo', color: 0x6d7442 }, shoes: 0xf5f2ea,
      hat: { style: 'none', color: 0 }, glasses: false, backpack: null,
    },
  },
  {
    archetype: 'jason',
    name: 'Jason',
    look: {
      height: 1.82, build: 0.6, curve: 0.08, skin: 0x5f3d29, hair: { style: 'buzz', color: 0x120d0b }, beard: false,
      top: { style: 'shirt', color: 0x4fb3a5, accent: 0xf4f2ea }, bottom: { style: 'shorts', color: 0xd9c08c }, shoes: 0x7a5233,
      hat: { style: 'none', color: 0 }, glasses: false, backpack: null,
    },
  },
];
