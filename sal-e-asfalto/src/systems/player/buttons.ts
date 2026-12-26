import type { ActionId, GameContext } from '../../contracts';

/** Buttons that mean "do it now". Held ones such as sprint or the handbrake simply carry on after an interruption. */
const TRIGGERS: ActionId[] = ['jump', 'fire', 'melee', 'reload', 'crouch', 'interact', 'enter', 'special', 'weapon_next', 'weapon_prev', 'lights', 'siren'];
/** Seconds without triggers after control comes back. */
const GRACE = 0.1;

/**
 * Input with a memory: a button that is already down when control comes back does nothing until it is let go.
 * The press that closes a menu never also jumps, shoots or opens a door.
 */
export class Buttons {
  private stale = new Set<ActionId>();
  private grace = 0;
  constructor(private ctx: GameContext) {}

  /** Call when control returns to the player. */
  rearm(): void {
    const input = this.ctx.tryGet('input');
    this.grace = GRACE;
    this.stale.clear();
    for (const id of TRIGGERS) if (input?.down(id)) this.stale.add(id);
  }
  step(dt: number): void {
    this.grace = Math.max(0, this.grace - dt);
    if (!this.stale.size) return;
    const input = this.ctx.tryGet('input');
    for (const id of this.stale) if (!input?.down(id)) this.stale.delete(id);
  }
  down(id: ActionId): boolean { return !this.stale.has(id) && (this.ctx.tryGet('input')?.down(id) ?? false); }
  pressed(id: ActionId): boolean { return this.grace <= 0 && !this.stale.has(id) && (this.ctx.tryGet('input')?.pressed(id) ?? false); }
}
