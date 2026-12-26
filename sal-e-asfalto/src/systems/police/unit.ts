/** A patrol: one car (until somebody takes it) and the officers who came in it. */
import type * as THREE from 'three';
import type { Character, Vehicle } from '../../contracts';

export interface Officer {
  c: Character;
  /** The last order given, so that it is not given again every tick. */
  order: string;
  /** Seconds standing still under an order to move. */
  still: number;
  /** Where a walking order leads; changed in place, so the brain follows it. */
  goal: THREE.Vector3;
}

export interface Unit {
  id: number;
  car: Vehicle | null;
  officers: Officer[];
  /** Holding a roadblock: where, and the way the player is expected to come through. */
  block: { at: THREE.Vector3; along: THREE.Vector3 } | null;
  afoot: boolean;
  order: string;
  /** Clock time until which the order stands. */
  until: number;
  /** Where the car was last sent. */
  aim: THREE.Vector3;
  waiting: number;
  stuck: number;
  /** Seconds since being stood down; -1 while on the job. */
  leaving: number;
}
