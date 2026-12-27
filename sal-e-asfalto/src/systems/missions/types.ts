import type { BrainSpec, CastId, Character, DrivePlan, Entity, Line, MissionApi, MissionDef, Place, Vehicle } from '../../contracts';
import type { Co } from '../../core/coroutines';
import type { LText } from '../../core/i18n';

/** How a story mission reaches the player: a mark on the map, a ringing street phone or a pager message. */
export interface MissionCall { via: 'marker' | 'phone' | 'pager'; from: CastId; text: LText }

export interface StoryMission extends MissionDef {
  call: MissionCall;
  /** Calendar day (0 = 20 December). */
  day: number;
}

export type Hero = 'lucia' | 'jason';
export interface UseOptions {
  /** Seconds the button is held. 0 = tap. */
  hold?: number;
  radius?: number;
  /** False while doing it now would be a bad idea (someone is looking). */
  safe?(): boolean;
}

/** What the story's own scripts may use on top of MissionApi. */
export interface ChapterApi extends MissionApi {
  /** Waits until the player controls this one, asking for the swap. */
  playAs(who: Hero): Co;
  /** Subtitled talk that runs on its own while the script goes on. */
  chatter(lines: Line[]): void;
  /** Something done at a spot with the interaction button. */
  use(at: Place, text: LText, prompt: LText, opts?: UseOptions): Co;
  /** Keep every pursuer further than `distance` for a few seconds. */
  shake(pursuers: ReadonlyArray<Entity>, distance: number, text: LText, seconds?: number): Co;
  /** A mission vehicle that lasts through stages: the same one while it is whole, a new one otherwise. */
  own(key: string, spec: string, at: Place, opts?: { paint?: number; heading?: number }): Vehicle;
  /** Hands a character to an AI brain. */
  think(c: Character, brain: BrainSpec): void;
  /** Puts someone at the wheel with a driving plan. */
  chauffeur(v: Vehicle, who: string, plan: DrivePlan): Character;
}
