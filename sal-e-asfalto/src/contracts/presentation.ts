import type * as THREE from 'three';
import type { LText } from '../core/i18n';
import type { Entity, Vec3Like } from './core';
import type { CastId, Line, Shot } from './gameplay';

// ───────────────────────── Rendering
export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export interface QualitySettings {
  tier: QualityTier;
  maxPixelRatio: number;
  shadows: boolean;
  shadowMap: number;
  shadowDistance: number;
  /** Metres. Fog hides the edge. */
  drawDistance: number;
  /** Radius of full-detail chunks. */
  detailDistance: number;
  postfx: boolean;
  bloom: boolean;
  ao: boolean;
  antialias: 'none' | 'fxaa' | 'msaa';
  foliage: number;
  trafficMax: number;
  pedMax: number;
  particles: number;
  water: 'simple' | 'full';
  /** Real point lights near the camera. */
  lights: number;
}
/** Full-screen feedback. The owner of an effect sets it and brings it back to its default. */
export interface ScreenEffects {
  /** 0..1 red edges */ damage: number;
  /** 0..1 white */ flash: number;
  /** 0..1 */ blackout: number;
  /** 1 = normal */ saturation: number;
  contrast: number;
  /** 0..1 */ vignette: number;
  /** 0..1 speed streaks */ radialBlur: number;
  chroma: number;
  /** 0..1 cinema bars */ letterbox: number;
  underwater: number;
  /** Exposure multiplier. */ exposure: number;
  tint: THREE.Color;
}
export interface RenderService {
  readonly renderer: THREE.WebGLRenderer | null;
  readonly camera: THREE.PerspectiveCamera;
  readonly quality: Readonly<QualitySettings>;
  setTier(t: QualityTier | 'auto'): void;
  onQuality(fn: (q: QualitySettings) => void): () => void;
  readonly screen: ScreenEffects;
  /** Time-shared uniforms for custom materials: { value } objects, updated each frame. */
  readonly uniforms: {
    uTime: { value: number };
    uNight: { value: number };
    uWet: { value: number };
    uRain: { value: number };
    uWind: { value: THREE.Vector3 };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uFogColor: { value: THREE.Color };
  };
  render(): void;
  /** PNG data URL of the current frame. */
  capture(width?: number, height?: number): string | null;
  readonly stats: { fps: number; calls: number; triangles: number; frameMs: number };
}

export interface TimeService {
  /** 0..24 */
  readonly hours: number;
  /** 0 = 20 December 1999. The story ends on 11 → 12 (31 December → 1 January). */
  readonly day: number;
  /** Game minutes per real second. Default 1 (a day lasts 24 minutes). */
  rate: number;
  /** Unit vector to the sun (or the moon at night). */
  readonly sunDir: THREE.Vector3;
  /** 0 day .. 1 night */
  readonly night: number;
  /** Street lamps are on. */
  readonly lampsOn: boolean;
  /** City blackout: lamps and windows go dark. */
  blackout: boolean;
  set(hours: number, day?: number): void;
  freeze(on: boolean): void;
  dateLabel(): LText;
}
export type WeatherKind = 'clear' | 'cloudy' | 'overcast' | 'rain' | 'storm' | 'fog' | 'haze';
export interface WeatherService {
  readonly kind: WeatherKind;
  readonly rain: number;
  /** Lags behind rain: roads dry slowly. */
  readonly wetness: number;
  readonly clouds: number;
  readonly fog: number;
  /** m/s */
  readonly wind: THREE.Vector3;
  set(kind: WeatherKind, seconds?: number): void;
  /** Missions pin the weather (null = free). */
  lock(kind: WeatherKind | null): void;
}
export interface WaterService {
  /** Sea surface height at a point now, waves included. */
  height(x: number, z: number): number;
  normal(x: number, z: number, out: THREE.Vector3): THREE.Vector3;
  /** 0 calm .. 1 rough */
  swell: number;
}

// ───────────────────────── Camera
export type CameraMode = 'follow' | 'cinematic' | 'free' | 'title';
export interface CameraService {
  readonly mode: CameraMode;
  /** Radians. yaw is the heading the camera looks along. */
  yaw: number;
  pitch: number;
  /** Flat unit vectors for movement relative to the camera. */
  readonly forward: THREE.Vector3;
  readonly right: THREE.Vector3;
  /** Unit vector through the crosshair. */
  readonly aim: THREE.Vector3;
  readonly position: THREE.Vector3;
  /** 0..1 trauma added; decays by itself. */
  shake(trauma: number, at?: Vec3Like): void;
  /** Weapon kick in radians. */
  kick(up: number, side: number): void;
  /** Behind the player, now. */
  reset(): void;
  play(shots: Shot[]): { readonly done: boolean; stop(): void };
  setMode(m: CameraMode): void;
  /** Extra field of view in degrees that fades out. */
  punch(deg: number): void;
}

// ───────────────────────── Input
export type InputContext = 'foot' | 'vehicle' | 'boat' | 'heli' | 'menu' | 'minigame' | 'none';
export type ActionId =
  | 'jump' | 'sprint' | 'crouch' | 'aim' | 'fire' | 'reload' | 'melee' | 'interact' | 'enter' | 'weapon_next' | 'weapon_prev'
  | 'handbrake' | 'horn' | 'lookback' | 'radio_next' | 'radio_prev' | 'camera' | 'lights' | 'siren'
  | 'map' | 'pager' | 'pause' | 'photo' | 'confirm' | 'back' | 'up' | 'down' | 'left' | 'right' | 'tab_next' | 'tab_prev' | 'skip'
  | 'walk' | 'special';
export type AxisId = 'move_x' | 'move_y' | 'throttle' | 'steer' | 'pitch' | 'roll' | 'lift';
export interface InputService {
  readonly device: 'keyboard' | 'gamepad' | 'touch';
  context: InputContext;
  /** -1..1. move_y +1 = forward, move_x +1 = right, steer +1 = right, throttle +1 = accelerate. */
  axis(id: AxisId): number;
  /** Held. */
  down(id: ActionId): boolean;
  /** Went down since the last fixed step (use in fixedUpdate). */
  pressed(id: ActionId): boolean;
  released(id: ActionId): boolean;
  /** Went down since the last rendered frame (use in update/lateUpdate, menus). */
  tapped(id: ActionId): boolean;
  /** Look movement of this frame in radians, sensitivity applied. x right, y up. */
  readonly look: { x: number; y: number };
  /** Short text for prompts in the current device: 'E', 'Ⓐ', '👆'. */
  glyph(id: ActionId): string;
  rumble(strong: number, weak: number, ms: number): void;
  /** Tests and tutorials: simulated state on top of the real devices. */
  fake(state: { axes?: Partial<Record<AxisId, number>>; down?: ActionId[]; look?: { x: number; y: number } } | null): void;
  /** Hides the pointer for mouse look. Only from a user gesture. */
  capturePointer(on: boolean): void;
}

// ───────────────────────── Audio
export type Bus = 'master' | 'music' | 'sfx' | 'voice' | 'ambience' | 'ui';
export interface PlayOptions { at?: Vec3Like | Entity; volume?: number; pitch?: number; bus?: Bus; /** metres of full volume */ near?: number; far?: number; delay?: number }
export interface LoopHandle {
  set(p: { volume?: number; pitch?: number; at?: Vec3Like; [param: string]: unknown }): void;
  stop(fade?: number): void;
  readonly playing: boolean;
}
/** Renders one sound into a buffer: called once, cached. `out` is mono, values -1..1. */
export interface SfxDef { id: string; seconds: number; variants?: number; volume?: number; bus?: Bus; loop?: boolean; render(out: Float32Array, rate: number, random: () => number): void }
export interface AudioService {
  /** Null when headless or before the first user gesture. */
  readonly context: AudioContext | null;
  /** Unlocks sound. Call from a user gesture. */
  resume(): void;
  bus(b: Bus): AudioNode | null;
  play(id: string, opts?: PlayOptions): void;
  loop(id: string, opts?: PlayOptions): LoopHandle;
  /** Temporarily lowers a bus (dialogue over music). */
  duck(b: Bus, amount: number, seconds: number): void;
  /** Invented babble voice that follows the text length. */
  babble(who: CastId | number, text: string, opts?: PlayOptions): void;
  /** Muffles everything 0..1 (underwater, pause menu). */
  muffle: number;
}
export interface RadioStationDef { id: string; name: string; freq: string; slogan: LText; color: number; songs: string[]; host?: CastId }
export interface RadioService {
  readonly stations: RadioStationDef[];
  /** Null = off. */
  readonly station: RadioStationDef | null;
  readonly nowPlaying: { title: string; artist: string } | null;
  tune(id: string | null): void;
  next(dir?: 1 | -1): void;
  /** Mission score over the radio; null returns to the radio. */
  score(mood: string | null): void;
}

// ───────────────────────── Effects
export type FxKind =
  | 'dust' | 'smoke' | 'blacksmoke' | 'tiresmoke' | 'sparks' | 'splash' | 'spray' | 'fire' | 'explosion' | 'glass' | 'debris' | 'splinters'
  | 'muzzle' | 'puff' | 'hit' | 'salt' | 'sand' | 'leaves' | 'water_jet' | 'confetti' | 'firework' | 'steam' | 'paper' | 'feathers' | 'exhaust';
export interface FxOptions { dir?: Vec3Like; scale?: number; color?: number; count?: number; velocity?: Vec3Like }
export interface FxService {
  burst(kind: FxKind, at: Vec3Like, opts?: FxOptions): void;
  /** Continuous emitter. rate is relative, 1 = normal. */
  emitter(kind: FxKind, opts?: FxOptions): { move(at: Vec3Like, dir?: Vec3Like): void; rate: number; stop(): void };
  /** Tyre mark: call every step with the same id while sliding, end with null. */
  skid(id: number, at: Vec3Like | null, normal?: Vec3Like, width?: number, strength?: number): void;
  decal(kind: 'bullet' | 'scorch' | 'oil' | 'puddle' | 'paint', at: Vec3Like, normal: Vec3Like, size?: number): void;
  tracer(from: Vec3Like, to: Vec3Like, color?: number): void;
  /** Short light flash. */
  flash(at: Vec3Like, color: number, radius: number, seconds: number): void;
}

// ───────────────────────── UI
export type UiLayer = 'world' | 'hud' | 'touch' | 'subtitle' | 'panel' | 'menu' | 'modal' | 'fade' | 'toast';
export interface MenuItem {
  id: string;
  label: LText;
  note?: LText;
  /** Right-hand value text, or a control. */
  value?: () => string;
  disabled?: () => boolean;
  onSelect?(): void;
  /** Left/right on sliders and choices. */
  onAdjust?(dir: 1 | -1): void;
  /** Item gets focus: preview something. */
  onFocus?(): void;
}
export interface MenuDef { id: string; title: LText; sub?: LText; items: MenuItem[] | (() => MenuItem[]); onClose?(): void; side?: 'left' | 'center' | 'right' }
export interface UiService {
  /** Null when headless. Append your own elements inside a layer. */
  layer(id: UiLayer): HTMLElement | null;
  /** Injects CSS once per id. */
  css(id: string, text: string): void;
  toast(text: LText, opts?: { icon?: string; seconds?: number }): void;
  /** Teaching box in a corner. {action:jump} becomes the key or button of the current device. */
  help(text: LText, seconds?: number): void;
  objective(text: LText | null): void;
  subtitle(line: Line | null, seconds?: number): void;
  /** Poster-style full-width message: mission done, knocked out, arrested. */
  banner(title: LText, sub?: LText, tone?: 'good' | 'bad' | 'info', seconds?: number): void;
  prompt(text: LText | null, action?: string, progress?: number): void;
  open(menu: MenuDef): void;
  /** Closes the top menu. */
  close(id?: string): void;
  readonly menuOpen: boolean;
  confirm(text: LText, yes: () => void, no?: () => void): void;
  /** 1 = black. */
  fade(to: number, seconds: number): void;
  /** Texts shown so far, newest last: tests read this (works headless). */
  readonly log: ReadonlyArray<{ kind: string; text: string }>;
}
export interface PagerService {
  /** Beeps and stores a message. */
  message(from: CastId, text: LText): void;
  readonly unread: number;
}
