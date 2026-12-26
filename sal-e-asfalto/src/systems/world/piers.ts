/** The wooden structures over the sea: the Ferris wheel pier and the jetties. */

export interface PlankDeck {
  width: number;
  /** x, deck height (null: flush with the ground there), z. */
  line: [x: number, y: number | null, z: number][];
  /** Railings along the sides. */
  rails: boolean;
}

/** Spots on the piers that places are pinned to. */
export const DECK_PLANKS = { wheel: [150, 622] as const, start: [251, 601] as const };

export const PLANK_DECKS: PlankDeck[] = [
  { width: 12, rails: true, line: [[150, null, 486], [150, 3.6, 500], [150, 3.6, 598]] },
  // The platform that carries the Ferris wheel.
  { width: 38, rails: true, line: [[150, 3.6, 598], [150, 3.6, 650]] },
  { width: 6, rails: false, line: [[250, null, 486], [250, 1.7, 520], [250, 1.7, 610]] },
  { width: 4, rails: false, line: [[-1072, null, 508], [-1072, 1.2, 534], [-1072, 1.2, 570]] },
  { width: 3.4, rails: false, line: [[690, null, 850], [676, 1, 850], [634, 1, 850]] },
  { width: 3.4, rails: false, line: [[690, null, 888], [676, 1, 888], [634, 1, 888]] },
];
