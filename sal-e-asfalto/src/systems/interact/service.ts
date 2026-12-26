import type * as THREE from 'three';
import type { Character, Entity, GameContext, InteractService, Interaction } from '../../contracts';

/** How much a thing ahead beats one behind, how sticky the current choice is, and the speed that hides prompts in a car. */
const FACING = 0.6, STICKY = 0.15, ROLLING = 2;

const pointOf = (at: Interaction['at']): { x: number; y: number; z: number } => ('position' in at ? (at as Entity).position : at);

/** Offers the one interaction the player means: in reach, preferably in front, priority first. */
export class InteractRuntime implements InteractService {
  current: Interaction | null = null;
  private list = new Set<Interaction>();
  private held = 0;
  /** A button already used, or already down when prompts come back, must be let go first. */
  private spent = false;
  private wasOpen = false;
  private shown = '';

  constructor(private ctx: GameContext) {}

  add(i: Interaction): () => void {
    this.list.add(i);
    return () => {
      this.list.delete(i);
      if (this.current === i) this.choose(null);
    };
  }

  step(dt: number): void {
    const who = this.ctx.tryGet('player');
    const input = this.ctx.tryGet('input');
    const open = !!who?.controllable && input?.context !== 'menu' && input?.context !== 'minigame' && !this.ctx.tryGet('ui')?.menuOpen;
    if (open && !this.wasOpen && input?.down('interact')) this.spent = true;
    else if (!input?.down('interact')) this.spent = false;
    this.wasOpen = open;
    this.choose(open && Math.abs(who!.vehicle?.speed ?? 0) < ROLLING ? this.find(who!.character, who!.position) : null);
    const i = this.current;
    if (!i) return this.prompt();
    if (!i.hold) {
      if (input?.pressed('interact') && !this.spent) this.use(i, who!.character);
    } else if (input?.down('interact') && !this.spent) {
      this.held += dt / i.hold;
      if (this.held >= 1) { this.held = 0; this.spent = true; this.use(i, who!.character); }
    } else this.held = 0;
    this.prompt();
  }

  private choose(next: Interaction | null): void {
    if (next !== this.current) this.held = 0;
    this.current = next;
    if (!next) this.prompt();
  }

  private find(c: Character, position: THREE.Vector3): Interaction | null {
    const heading = c.vehicle?.heading ?? c.heading, fx = Math.sin(heading), fz = Math.cos(heading);
    let best: Interaction | null = null, bestScore = -Infinity;
    for (const i of this.list) {
      const at = pointOf(i.at);
      const dx = at.x - position.x, dz = at.z - position.z, away = Math.hypot(dx, dz);
      if (away > i.radius || Math.abs(at.y - position.y) > Math.max(2.5, i.radius) || !this.enabled(i)) continue;
      const facing = away > 0.5 ? (dx * fx + dz * fz) / away : 1;
      const score = (i.priority ?? 0) * 10 + (1 - away / i.radius) + facing * FACING + (i === this.current ? STICKY : 0);
      if (score > bestScore) { best = i; bestScore = score; }
    }
    return best;
  }

  private enabled(i: Interaction): boolean {
    try { return i.enabled?.() ?? true; } catch (err) { this.ctx.reportError(err, `interaction ${i.id}`); return false; }
  }
  private use(i: Interaction, who: Character): void {
    try { i.onUse(who); } catch (err) { this.ctx.reportError(err, `interaction ${i.id}`); }
  }

  /** Talks to the UI only when something visible changes, so as not to fight others who use the prompt. */
  private prompt(): void {
    const i = this.current, progress = i?.hold ? Math.min(1, Math.round(this.held * 50) / 50) : undefined;
    const key = i ? `${i.id}|${typeof i.label === 'string' ? i.label : i.label.pt}|${progress ?? ''}` : '';
    if (key === this.shown) return;
    this.shown = key;
    this.ctx.tryGet('ui')?.prompt(i?.label ?? null, 'interact', progress);
  }
}
