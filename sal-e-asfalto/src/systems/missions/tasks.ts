import type * as THREE from 'three';
import type { Character, Entity, Vehicle } from '../../contracts';
import type { LText } from '../../core/i18n';

/**
 * What the player has to do right now, in a form a program can read. The test player performs it and
 * other systems may look at it. Vectors are live: copy them if you keep them.
 */
export type MissionTask =
  | { kind: 'goto'; text: LText; at: THREE.Vector3; entity: Entity | null; radius: number; vehicle: Vehicle | true | null; foot: boolean; stop: boolean }
  | { kind: 'enter'; text: LText; vehicle: Vehicle }
  | { kind: 'defeat'; text: LText; targets: ReadonlyArray<Character> }
  | { kind: 'collect'; text: LText; left: ReadonlyArray<THREE.Vector3>; radius: number }
  | { kind: 'heat'; text: LText }
  | { kind: 'tail'; text: LText; target: Entity; min: number; max: number }
  | { kind: 'shake'; text: LText; pursuers: ReadonlyArray<Entity>; distance: number }
  | { kind: 'race'; text: LText; gate: THREE.Vector3; radius: number; passed: number; total: number }
  | { kind: 'use'; text: LText; at: THREE.Vector3; radius: number; hold: number; safe(): boolean }
  | { kind: 'switch'; text: LText; who: 'lucia' | 'jason' }
  | { kind: 'talk'; skip(): void }
  | { kind: 'scene'; skip(): void }
  | { kind: 'until' }
  | { kind: 'wait' };
export type TaskKind = MissionTask['kind'];

/** Nothing for the player to do but listen or wait. */
const PASSIVE: ReadonlySet<TaskKind> = new Set<TaskKind>(['talk', 'scene', 'until', 'wait']);

/** Several things can go on at once: a drive, a radio talk on top and a timer in the background. */
export class TaskBoard {
  private readonly open: MissionTask[] = [];
  get all(): ReadonlyArray<MissionTask> { return this.open; }

  add(task: MissionTask): () => void {
    this.open.push(task);
    return () => { const i = this.open.indexOf(task); if (i >= 0) this.open.splice(i, 1); };
  }

  /** A scene has the player's hands tied, so it comes first; then the newest thing to do; then what is being said. */
  get current(): MissionTask | null {
    let best: MissionTask | null = null;
    for (let i = this.open.length - 1; i >= 0; i--) {
      const t = this.open[i];
      if (t.kind === 'scene') return t;
      if (!best || (PASSIVE.has(best.kind) && !PASSIVE.has(t.kind))) best = t;
    }
    return best;
  }
}
