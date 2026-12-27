import type RAPIER from '@dimforge/rapier3d-simd-compat';
import type * as THREE from 'three';
import type { LText } from '../core/i18n';
import type { DamageInfo, Entity, Faction, Vec3Like } from './core';
import type { Vehicle } from './vehicles';

export type CharacterState = 'ground' | 'air' | 'swim' | 'climb' | 'ragdoll' | 'getup' | 'vehicle' | 'entering' | 'scripted' | 'dead';

/** What a brain (player input or AI) wants. Written every fixed step, read by the controller. */
export interface CharacterIntent {
  /** Desired direction on the ground, world space, length 0..1. */
  moveX: number;
  moveZ: number;
  /** 0 walk, 1 jog, 2 sprint. */
  pace: 0 | 1 | 2;
  /** One-step pulses: the controller clears them. */
  jump: boolean;
  melee: boolean;
  reload: boolean;
  crouch: boolean;
  aim: boolean;
  fire: boolean;
  /** Unit vector used while aiming or firing. */
  lookX: number;
  lookY: number;
  lookZ: number;
}

export type HairStyle = 'none' | 'short' | 'buzz' | 'curly' | 'afro' | 'long' | 'ponytail' | 'braids' | 'bun' | 'mohawk';
export type TopStyle = 'tshirt' | 'tank' | 'shirt' | 'jacket' | 'hoodie' | 'suit' | 'uniform' | 'dress' | 'bare' | 'vest' | 'apron';
export type BottomStyle = 'jeans' | 'shorts' | 'skirt' | 'pants' | 'swim' | 'cargo';
export type HatStyle = 'none' | 'cap' | 'bucket' | 'straw' | 'helmet' | 'policecap' | 'beanie' | 'hardhat' | 'visor';
export interface CharacterAppearance {
  height: number; // 1.5 .. 1.95
  build: number; // 0 slim .. 1 heavy
  /** 0 straight .. 1 curvy torso. */
  curve: number;
  skin: number;
  hair: { style: HairStyle; color: number };
  beard?: boolean;
  top: { style: TopStyle; color: number; accent?: number };
  bottom: { style: BottomStyle; color: number };
  shoes: number;
  hat?: { style: HatStyle; color: number };
  glasses?: boolean;
  backpack?: number | null;
}

export type BoneName =
  | 'hips' | 'spine' | 'chest' | 'neck' | 'head'
  | 'upperarm_l' | 'forearm_l' | 'hand_l' | 'upperarm_r' | 'forearm_r' | 'hand_r'
  | 'thigh_l' | 'shin_l' | 'foot_l' | 'thigh_r' | 'shin_r' | 'foot_r';
export type GestureId =
  | 'wave' | 'talk' | 'phone' | 'cheer' | 'dance' | 'dance2' | 'sit' | 'sitground' | 'lean' | 'handsup' | 'cower' | 'point'
  | 'smokebreak' | 'sunbathe' | 'sweep' | 'fish' | 'kite' | 'juggle' | 'repair' | 'carry' | 'knock' | 'call' | 'cuffed' | 'drink';

export interface CharacterVisual {
  readonly root: THREE.Object3D;
  update(c: Character, dt: number, lod: 0 | 1 | 2): void;
  setAppearance(a: CharacterAppearance): void;
  bone(name: BoneName): THREE.Object3D;
  /** One-shot body reactions: 'hit_f','hit_b','punch_l','punch_r','kick','throw','recoil','land','reload','stomp'. */
  pulse(id: string, strength?: number): void;
  /** Ragdoll: world transforms per bone override the animation until released. */
  drive(bones: Map<BoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }> | null): void;
  dispose(): void;
}

export interface Character extends Entity {
  readonly kind: 'character';
  readonly isPlayer: boolean;
  readonly archetype: string;
  readonly name: LText | null;
  /** Feet position is Entity.position. Capsule: radius 0.3, total height appearance.height. */
  readonly body: RAPIER.RigidBody;
  readonly intent: CharacterIntent;
  readonly state: CharacterState;
  readonly heading: number;
  readonly grounded: boolean;
  /** Horizontal speed m/s. Walk 1.5, jog 3.6, sprint 6.4. */
  readonly speed: number;
  readonly crouching: boolean;
  readonly aiming: boolean;
  /** 0..1 */
  stamina: number;
  armor: number;
  invulnerable: boolean;
  persistent: boolean;
  /** Id in the weapon registry, or 'fists'. */
  weapon: string;
  /** Rounds in the magazine and in reserve per weapon id. */
  readonly ammo: Map<string, { mag: number; reserve: number }>;
  readonly vehicle: Vehicle | null;
  readonly seat: number;
  readonly gesture: GestureId | null;
  appearance: CharacterAppearance;
  readonly visual: CharacterVisual | null;
  /** Head position. */
  eye(out: THREE.Vector3): THREE.Vector3;
  teleport(pos: Vec3Like, heading?: number): void;
  face(heading: number): void;
  setAppearance(a: CharacterAppearance): void;
  /** Walks to the door and gets in. steal throws out whoever sits there. Returns false if impossible. */
  enter(v: Vehicle, seat?: number, opts?: { instant?: boolean; steal?: boolean }): boolean;
  exit(opts?: { instant?: boolean; bail?: boolean }): void;
  /** Limp for at least `seconds`, then gets up if alive. */
  ragdoll(seconds: number, impulse?: Vec3Like): void;
  playGesture(id: GestureId | null, opts?: { seconds?: number }): void;
  /** Floating speech above the head. */
  say(text: LText, seconds?: number): void;
  give(weapon: string, rounds?: number): void;
  heal(hp: number): void;
  revive(hp?: number): void;
  applyDamage(info: DamageInfo): void;
}

export interface SpawnCharacterOptions {
  pos: Vec3Like;
  heading?: number;
  archetype?: string;
  faction?: Faction;
  appearance?: Partial<CharacterAppearance>;
  name?: LText;
  weapon?: string;
  health?: number;
  armor?: number;
  persistent?: boolean;
  isPlayer?: boolean;
  tags?: string[];
}
/** A kind of person: look, voice and behaviour hints. */
export interface Archetype {
  id: string;
  faction: Faction;
  /** Deterministic look from a seed in [0,1) numbers. */
  look(random: () => number): CharacterAppearance;
  health?: number;
  /** 0 runs from trouble .. 1 fights back. */
  bravery?: number;
  weapon?: string;
  /** Babble voice pitch in Hz. */
  voice?: number;
  barks?: { greet?: LText[]; hit?: LText[]; scared?: LText[]; angry?: LText[]; idle?: LText[] };
}
export interface CharacterService {
  spawn(opts: SpawnCharacterOptions): Character;
  list(): ReadonlyArray<Character>;
  nearest(pos: Vec3Like, radius: number, filter?: (c: Character) => boolean): Character | null;
}

/** The person holding the controls. */
export interface PlayerService {
  readonly character: Character;
  readonly vehicle: Vehicle | null;
  /** Position of the character or of the vehicle they sit in. */
  readonly position: THREE.Vector3;
  readonly velocity: THREE.Vector3;
  /** Last vehicle used: shown on the map. */
  readonly lastVehicle: Vehicle | null;
  /** Scripts take control away with a reason and must give it back with the same reason. */
  block(reason: string): void;
  unblock(reason: string): void;
  readonly controllable: boolean;
  /** Moves the player (and vehicle, if any) and makes sure the area is loaded. */
  teleport(pos: Vec3Like, heading?: number): void;
  /** Where to wake up after being knocked out or arrested. */
  respawn(kind: 'hospital' | 'police'): void;
}

export type Attitude = 'friendly' | 'neutral' | 'hostile';
export interface NpcService {
  /** Hands a character to an AI brain. Replaces the previous brain. */
  setBrain(c: Character, brain: BrainSpec): void;
  clearBrain(c: Character): void;
  attitude(a: Faction, b: Faction): Attitude;
  setAttitude(a: Faction, b: Faction, value: Attitude): void;
  /** Something loud or scary happened: people nearby react. */
  alarm(pos: Vec3Like, radius: number, source?: Entity | null): void;
}
export type BrainSpec =
  | { kind: 'idle'; gesture?: GestureId }
  | { kind: 'wander'; radius?: number }
  | { kind: 'goto'; target: Vec3Like; pace?: 0 | 1 | 2; then?: BrainSpec }
  | { kind: 'follow'; leader: Character; distance?: number; combat?: boolean }
  | { kind: 'flee'; from: Entity | Vec3Like }
  | { kind: 'guard'; pos: Vec3Like; heading?: number; radius?: number; sight?: number; fovDeg?: number }
  | { kind: 'patrol'; points: Vec3Like[]; sight?: number; fovDeg?: number }
  | { kind: 'attack'; target: Entity }
  | { kind: 'drive'; vehicle: Vehicle; plan: DrivePlan };
export type DrivePlan =
  | { kind: 'cruise'; speed?: number }
  | { kind: 'to'; target: Vec3Like; speed?: number; reckless?: boolean; stopAtEnd?: boolean }
  | { kind: 'chase'; target: Entity; ram?: boolean }
  | { kind: 'flee'; from: Entity }
  | { kind: 'path'; points: Vec3Like[]; speed: number; loop?: boolean };
