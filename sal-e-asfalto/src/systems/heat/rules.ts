/** The numbers of the law: what each crime is worth and how hard each level is to shake off. */
import type { CrimeKind } from '../../contracts';

/** Points that reach each level. */
export const THRESHOLD = [0, 1, 4, 9, 16, 26];

export interface Crime {
  points: number;
  /** The lowest level it raises to. */
  floor: number;
  /** Seconds before the same offence counts again. */
  gap: number;
  /** Metres at which officers hear it through walls; civilians hear half as far. */
  heard: number;
}

export const CRIMES: Record<CrimeKind, Crime> = {
  trespass: { points: 1, floor: 1, gap: 6, heard: 0 },
  assault: { points: 1, floor: 1, gap: 1.5, heard: 0 },
  gunfire: { points: 1.5, floor: 0, gap: 4, heard: 45 },
  hit_person: { points: 1.5, floor: 0, gap: 2, heard: 0 },
  kill: { points: 2.5, floor: 1, gap: 0, heard: 0 },
  kill_police: { points: 6, floor: 3, gap: 0, heard: 0 },
  steal: { points: 1, floor: 0, gap: 1, heard: 0 },
  crash: { points: 1, floor: 0, gap: 5, heard: 30 },
  explosion: { points: 5, floor: 2, gap: 1, heard: 120 },
  robbery: { points: 5, floor: 3, gap: 5, heard: 0 },
  script: { points: 1, floor: 1, gap: 0, heard: 0 },
};

/** By level: how far an officer sees, seconds out of sight to lose them, and the radius of the search. */
export const SIGHT = [0, 40, 55, 65, 75, 85];
export const COOL = [0, 10, 16, 22, 28, 36];
export const RADIUS = [0, 60, 80, 100, 130, 160];
