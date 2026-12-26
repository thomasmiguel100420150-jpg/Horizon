/** What the three kinds of ambient life share. */
import type { CharacterService, GameContext, NpcService, Vec3Like, Vehicle, VehicleService, WorldService } from '../../contracts';
import type { Rng } from '../../core/rng';
import type { DriveEnv } from '../npc/drive/autopilot';
import type { View } from './view';

export interface Zone { x: number; z: number; radius: number }

export interface Env {
  ctx: GameContext;
  world: WorldService;
  vehicles: VehicleService;
  characters: CharacterService;
  npcs: NpcService;
  drive: DriveEnv;
  view: View;
  rng: Rng;
  zones: Zone[];
  /** Cars that stopped being ambient (taken, wrecked, scared off their lane): removed once far and unseen. */
  loose: Set<Vehicle>;
  /** Until this time people and cars may appear in view: the start of the game or a jump across the map. */
  fill: number;
}

export const inZone = (env: Env, p: Vec3Like, margin = 0): boolean =>
  env.zones.some((z) => Math.hypot(p.x - z.x, p.z - z.z) < z.radius + margin);

/** A car a mission or the game has claimed is never removed. */
export const claimed = (v: Vehicle): boolean => v.persistent || v.role === 'mission';

export const filling = (env: Env): boolean => env.ctx.clock.time < env.fill;
