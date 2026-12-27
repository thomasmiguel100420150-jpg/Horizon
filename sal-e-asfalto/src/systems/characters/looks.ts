import type { CharacterAppearance, HairStyle, TopStyle, BottomStyle } from '../../contracts';
import type { Rng } from '../../core/rng';

const SKINS = [0xf2c9a5, 0xdca77c, 0xb9805a, 0x96603f, 0x6e4429, 0x4e301d];
const HAIRS = [0x17110e, 0x17110e, 0x3b2417, 0x6b4226, 0xc99a4b, 0x9a9a9a];
const TOPS = [0xf3ead7, 0xd8382b, 0x1f8a7d, 0x2f6f9f, 0xd9a441, 0xd98c7a, 0x7d9150, 0x4a4e69];
const BOTTOMS = [0x2f4a6d, 0x3b3a3c, 0x8a6844, 0xc9b08a, 0x5b6b73];
const SHOES = [0xf1ece6, 0x2a2a2e, 0x8a4b2f];

/** A plain, sunny townsperson for archetypes that do not say otherwise. */
export const defaultLook = (rng: Rng): CharacterAppearance => ({
  height: rng.range(1.6, 1.84),
  build: rng.range(0.15, 0.6),
  curve: rng.range(0, 0.5),
  skin: rng.pick(SKINS),
  hair: { style: rng.pick<HairStyle>(['short', 'buzz', 'curly', 'ponytail', 'long', 'bun']), color: rng.pick(HAIRS) },
  top: { style: rng.pick<TopStyle>(['tshirt', 'tshirt', 'shirt', 'tank']), color: rng.pick(TOPS) },
  bottom: { style: rng.pick<BottomStyle>(['jeans', 'shorts', 'pants']), color: rng.pick(BOTTOMS) },
  shoes: rng.pick(SHOES),
  hat: rng.chance(0.12) ? { style: 'cap', color: rng.pick(TOPS) } : undefined,
});
