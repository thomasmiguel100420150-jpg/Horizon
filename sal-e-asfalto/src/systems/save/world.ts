import type { GameContext, Json } from '../../contracts';

/** Where the story starts: the afternoon of day 0, at home. */
const START = { day: 0, hours: 17 };
interface Saved { day?: number; hours?: number; at?: [number, number, number]; heading?: number }

/** The part of a save that no one system owns: the calendar and where the player stands. */
export const worldPart = (ctx: GameContext): { save(): Json; load(data: Json | undefined): void } => ({
  save() {
    const time = ctx.tryGet('time'), player = ctx.tryGet('player');
    const p = player?.position;
    return {
      day: time?.day ?? START.day, hours: time?.hours ?? START.hours, heading: player?.character.heading ?? 0,
      ...(p ? { at: [p.x, p.y, p.z].map((v) => Math.round(v * 10) / 10) } : {}),
    };
  },
  load(data) {
    const saved = (data ?? {}) as Saved, player = ctx.tryGet('player');
    ctx.tryGet('time')?.set(saved.hours ?? START.hours, saved.day ?? START.day);
    ctx.tryGet('heat')?.clear();
    if (!player) return;
    const who = player.character, home = ctx.tryGet('world')?.tryPoi('casa_jo');
    if (who.vehicle) who.exit({ instant: true });
    if (!who.alive) who.revive();
    who.heal(who.maxHealth);
    const at = saved.at ? { x: saved.at[0], y: saved.at[1], z: saved.at[2] } : home?.pos;
    if (at) player.teleport(at, saved.at ? saved.heading : home?.heading);
    ctx.tryGet('camera')?.reset();
  },
});
