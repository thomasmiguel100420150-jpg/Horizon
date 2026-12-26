import type * as THREE from 'three';
import type { Co } from '../core/coroutines';
import type { LText } from '../core/i18n';
import type { DamageKind, Entity, Faction, GameContext, Vec3Like } from './core';
import type { Character, SpawnCharacterOptions } from './characters';
import type { SpawnVehicleOptions, Vehicle } from './vehicles';

// ───────────────────────── Combat
export type WeaponClass = 'fists' | 'melee' | 'pistol' | 'smg' | 'shotgun' | 'rifle' | 'thrown' | 'tool';
export interface WeaponSpec {
  id: string;
  name: LText;
  class: WeaponClass;
  damage: number;
  /** Shots or swings per second. */
  rate: number;
  auto: boolean;
  mag: number;
  reserve: number;
  reload: number;
  range: number;
  /** Damage multiplier at full range. */
  falloff: number;
  pellets: number;
  /** Degrees, hip and aimed. */
  spread: { hip: number; aim: number; perShot: number; recover: number };
  recoil: { up: number; side: number };
  impulse: number;
  /** Metres at which people hear it. 0 = silent. */
  noise: number;
  price: number;
  ammoPrice: number;
  /** Builds the held model with the grip at the origin and the muzzle along +Z. Not called headless. */
  model(): THREE.Object3D;
  /** Muzzle position in model space. */
  muzzle?: Vec3Like;
  explosive?: { radius: number; damage: number; fuse: number };
}
export interface CombatService {
  readonly weapons: { get(id: string): WeaponSpec; tryGet(id: string): WeaponSpec | undefined; all(): WeaponSpec[] };
  explode(pos: Vec3Like, opts?: { radius?: number; damage?: number; source?: Entity | null; fire?: boolean }): void;
  /** Entity under the player's crosshair. */
  readonly aimTarget: Entity | null;
  /** Current spread of the player's weapon, 0..1, for the crosshair. */
  readonly bloom: number;
}

// ───────────────────────── Police heat ("calor")
export type CrimeKind = 'assault' | 'gunfire' | 'hit_person' | 'kill' | 'kill_police' | 'steal' | 'crash' | 'explosion' | 'trespass' | 'robbery' | 'script';
export interface HeatService {
  /** 0..5 */
  readonly level: number;
  /** Police currently see the player. */
  readonly seen: boolean;
  /** 0..1 progress to losing them while hidden. */
  readonly cooling: number;
  readonly lastKnown: THREE.Vector3 | null;
  /** Reports a crime. Without a witness or police nearby it may go unnoticed. */
  crime(kind: CrimeKind, pos: Vec3Like, opts?: { severity?: number; certain?: boolean }): void;
  set(level: number): void;
  clear(): void;
  /** Missions pin the level (null = free). */
  lock(level: number | null): void;
  /** Multiplier for how fast heat rises. */
  sensitivity: number;
}

// ───────────────────────── Money, items, progress
export interface EconomyService {
  readonly cash: number;
  add(amount: number, reason: LText): void;
  /** False (and nothing happens) if there is not enough. */
  spend(amount: number, reason: LText): boolean;
}
export type StatId = 'distance_foot' | 'distance_road' | 'distance_sea' | 'distance_air' | 'top_speed' | 'jumps' | 'longest_jump' | 'cars_taken' | 'crashes'
  | 'knockouts' | 'shots' | 'hits' | 'busted' | 'down' | 'missions' | 'activities' | 'deliveries' | 'races_won' | 'tapes' | 'earned' | 'spent' | 'heat_max' | 'time_played' | 'swims' | 'kites_cut';
export interface AchievementDef { id: string; name: LText; desc: LText; secret?: boolean; test?(p: ProgressService): boolean }
export interface ProgressService {
  stat(id: StatId): number;
  bump(id: StatId, by?: number): void;
  best(id: StatId, value: number): void;
  has(flag: string): boolean;
  set(flag: string, on?: boolean): void;
  unlock(achievement: string): void;
  unlocked(achievement: string): boolean;
  /** 0..100 game completion. */
  completion(): number;
  /** Adds a part to the completion total. */
  registerGoal(id: string, weight: number, value: () => number): void;
}
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export interface SaveSlotInfo { slot: number; when: string; mission: string; completion: number; cash: number; playtime: number }
export interface SaveService {
  /** Each system saves its own part. load gets undefined for a new game. */
  register(key: string, part: { save(): Json; load(data: Json | undefined): void }): void;
  save(slot: number): boolean;
  load(slot: number): boolean;
  newGame(): void;
  slots(): (SaveSlotInfo | null)[];
  /** Text a player can copy to another device. */
  exportCode(slot: number): string | null;
  importCode(slot: number, code: string): boolean;
}
export interface SettingsData {
  lang: 'pt' | 'en';
  quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra';
  volMaster: number; volMusic: number; volSfx: number; volVoice: number;
  sensMouse: number; sensPad: number; sensTouch: number;
  invertY: boolean;
  aimAssist: number;
  shake: number;
  subtitles: boolean;
  bigText: boolean;
  colorAssist: boolean;
  /** 0 as driven .. 1 heavy help. */
  driveAssist: number;
  units: 'kmh' | 'mph';
  hud: 'full' | 'minimal' | 'off';
  reduceFlashes: boolean;
  touchLayout: 'right' | 'left';
}
export interface SettingsService {
  readonly data: Readonly<SettingsData>;
  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void;
  onChange(fn: (key: keyof SettingsData) => void): () => void;
}

// ───────────────────────── Interaction and map
export interface Interaction {
  id: string;
  /** Fixed point or something that moves. */
  at: Vec3Like | Entity;
  radius: number;
  label: LText;
  /** Seconds the button must be held. 0 = tap. */
  hold?: number;
  priority?: number;
  enabled?(): boolean;
  onUse(who: Character): void;
}
export interface InteractService {
  add(i: Interaction): () => void;
  readonly current: Interaction | null;
}
export type BlipIcon = 'player' | 'objective' | 'mission' | 'side' | 'shop' | 'garage' | 'home' | 'hospital' | 'police' | 'vehicle' | 'enemy' | 'ally' | 'race' | 'phone' | 'activity' | 'tape' | 'waypoint' | 'dock' | 'helipad' | 'cop';
export interface Blip {
  id: string;
  at: Vec3Like | Entity;
  icon: BlipIcon;
  label?: LText;
  color?: number;
  /** Stays on the rim of the minimap when far. */
  sticky?: boolean;
  /** Draw a GPS line to it. */
  route?: boolean;
  /** Show a marker in the 3D world. */
  marker?: boolean;
  radius?: number;
}
export interface MapService {
  set(b: Blip): void;
  remove(id: string): void;
  blips(): ReadonlyArray<Blip>;
  waypoint: THREE.Vector3 | null;
  /** Current GPS polyline or null. */
  readonly route: ReadonlyArray<THREE.Vector3> | null;
}

/** Density of ambient cars and people around the player. */
export interface PopulationService {
  trafficScale: number;
  pedScale: number;
  /** No ambient spawns inside, and existing ones are removed. Returns undo. */
  clearArea(center: Vec3Like, radius: number): () => void;
  readonly counts: { cars: number; peds: number; parked: number };
}

// ───────────────────────── Missions
export type CastId = 'lucia' | 'jason' | 'valvula' | 'bigorna' | 'iara' | 'cida' | 'pardal' | 'marlene' | 'anselmo' | 'tarrafa' | 'crab' | 'firma' | 'cop' | 'civil' | 'radio';
export interface Line { who: CastId; text: LText; seconds?: number; mood?: 'calm' | 'angry' | 'happy' | 'worried' | 'whisper' }
export interface Shot {
  /** Camera position and the point it looks at. `follow` makes both relative to an entity. */
  from: Vec3Like; look: Vec3Like; to?: Vec3Like; lookTo?: Vec3Like; follow?: Entity; seconds: number; fov?: number;
}
export type Place = string | Vec3Like; // POI id or point
export interface GoToOptions {
  radius?: number;
  /** Must be inside this vehicle (true = any). */
  vehicle?: Vehicle | true;
  /** Must arrive on foot. */
  foot?: boolean;
  /** Must come to a halt. */
  stop?: boolean;
  route?: boolean;
}
/** Everything a mission script needs. Things spawned through it are cleaned up when the mission ends. */
export interface MissionApi {
  readonly ctx: GameContext;
  readonly def: MissionDef;
  /** Scratch values that survive a retry from a checkpoint. */
  readonly memo: Record<string, number | string | boolean>;
  place(p: Place): THREE.Vector3;
  objective(text: LText | null): void;
  hint(text: LText, seconds?: number): void;
  wait(seconds: number): Co;
  until(cond: () => boolean): Co;
  goTo(target: Place | Entity, text: LText, opts?: GoToOptions): Co;
  enter(v: Vehicle, text: LText): Co;
  /** Subtitled talk while the player keeps control. */
  talk(lines: Line[]): Co;
  /** Letterboxed scene: control off, camera from shots, lines on top. Skippable. */
  scene(shots: Shot[], lines: Line[]): Co;
  defeat(targets: Character[], text: LText): Co;
  collect(items: Array<{ pos: Vec3Like; label: LText }>, text: LText): Co;
  /** Lose the police. */
  loseHeat(text?: LText): Co;
  /** Stay between min and max metres of a moving target until done() is true. */
  tail(target: Entity, min: number, max: number, text: LText, done: () => boolean): Co;
  /** Checkpoint race. Resolves with the player's final position (1 = won). */
  race(points: Vec3Like[], rivals: Vehicle[], opts?: { laps?: number; radius?: number }): Co<number>;
  /** Shows a countdown. onEnd defaults to failing the mission. Returns stop(). */
  timer(seconds: number, label: LText, onEnd?: () => void): { stop(): void; add(s: number): void; readonly left: number };
  bar(label: LText, value: () => number): () => void;
  /** Checked every step until the mission ends or the returned function is called. */
  failIf(cond: () => boolean, reason: LText): () => void;
  fail(reason: LText): never;
  vehicle(spec: string, at: Omit<SpawnVehicleOptions, 'pos' | 'heading'> & { at: Place; heading?: number }): Vehicle;
  npc(archetype: string, at: Place, opts?: Partial<SpawnCharacterOptions>): Character;
  /** Several hostile characters near a place. */
  squad(archetype: string, faction: Faction, at: Place, count: number, spread?: number, weapon?: string): Character[];
  blip(id: string, at: Place | Entity, label?: LText, color?: number): () => void;
  onCleanup(fn: () => void): void;
  /** 'calm','tense','chase','fight','triumph','night' or null for the radio. */
  music(mood: string | null): void;
  fade(to: 0 | 1, seconds?: number): Co;
}
export interface MissionStage {
  id: string;
  /** Where a retry puts the player. */
  start: { at: Place; heading?: number; vehicle?: string; hour?: number };
  run(m: MissionApi, resumed: boolean): Co;
}
export interface MissionDef {
  id: string;
  kind: 'story' | 'side' | 'activity';
  /** Story order. */
  order: number;
  act?: 1 | 2 | 3;
  title: LText;
  brief: LText;
  /** POI where it starts, and who offers it. */
  start: string;
  giver?: CastId;
  requires?: string[];
  available?(ctx: GameContext): boolean;
  reward: { cash: number; items?: string[]; unlock?: string[] };
  /** Activities can be repeated. */
  repeat?: boolean;
  stages: MissionStage[];
}
export interface MissionService {
  readonly active: MissionDef | null;
  readonly stage: string | null;
  start(id: string, stage?: number): boolean;
  abort(): void;
  /** After a failure: back to the last stage. */
  retry(): void;
  done(id: string): boolean;
  available(): MissionDef[];
  /** For tests: marks as finished with rewards. */
  complete(id: string): void;
}
export type { DamageKind };
