import type * as THREE from 'three';
import type { DamageInfo, Entity, FlowState } from './core';
import type { Character } from './characters';
import type { CrimeKind } from './gameplay';
import type { Vehicle } from './vehicles';
import type { District } from './world';
import type { WeatherKind } from './presentation';

/** Past-tense facts. Emit after the state changed. */
export interface GameEvents {
  'flow:changed': { from: FlowState; to: FlowState };
  'entity:added': { entity: Entity };
  'entity:removed': { entity: Entity };
  'entity:damaged': { entity: Entity; info: DamageInfo };
  /** Character knocked out or vehicle wrecked. */
  'entity:died': { entity: Entity; info: DamageInfo };
  'player:down': { info: DamageInfo | null };
  'player:busted': Record<string, never>;
  'player:respawned': { kind: 'hospital' | 'police' };
  'player:teleported': { pos: THREE.Vector3 };
  'character:entered': { character: Character; vehicle: Vehicle; seat: number; stolen: boolean };
  'character:exited': { character: Character; vehicle: Vehicle };
  'character:landed': { character: Character; speed: number };
  'vehicle:impact': { vehicle: Vehicle; other: Entity | null; /** m/s lost */ dv: number; point: THREE.Vector3; normal: THREE.Vector3 };
  'vehicle:landed': { vehicle: Vehicle; airTime: number; distance: number };
  'combat:shot': { shooter: Character; weapon: string; from: THREE.Vector3; to: THREE.Vector3; noise: number };
  'combat:hit': { shooter: Entity | null; target: Entity; info: DamageInfo };
  'combat:explosion': { pos: THREE.Vector3; radius: number; source: Entity | null };
  'prop:broken': { id: string; pos: THREE.Vector3; by: Entity | null };
  'crime': { kind: CrimeKind; pos: THREE.Vector3; severity: number };
  'heat:changed': { from: number; to: number };
  'mission:started': { id: string };
  'mission:stage': { id: string; stage: string };
  'mission:completed': { id: string; first: boolean };
  'mission:failed': { id: string; reason: string };
  'money:changed': { from: number; to: number; reason: string };
  'time:hour': { hour: number; day: number };
  'weather:changed': { from: WeatherKind; to: WeatherKind };
  'district:entered': { district: District };
  'save:done': { slot: number };
  'save:loaded': { slot: number | null };
  'radio:changed': { station: string | null };
  'collect:tape': { id: number; total: number };
  'fireworks': { pos: THREE.Vector3 };
}
