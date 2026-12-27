import { achievements, type AchievementDef, type GameContext, type Json, type ProgressService, type StatId } from '../../contracts';

interface Goal { weight: number; value(): number }
interface Saved { stats?: Record<string, number>; flags?: string[]; achievements?: string[] }

/** Numbers, flags and achievements of one playthrough. */
export class Progress implements ProgressService {
  private stats = new Map<StatId, number>();
  private flags = new Set<string>();
  private won = new Set<string>();
  private goals = new Map<string, Goal>();

  constructor(private ctx: GameContext) {}

  stat(id: StatId): number { return this.stats.get(id) ?? 0; }
  bump(id: StatId, by = 1): void { if (Number.isFinite(by)) this.stats.set(id, this.stat(id) + by); }
  best(id: StatId, value: number): void { if (value > this.stat(id)) this.stats.set(id, value); }
  has(flag: string): boolean { return this.flags.has(flag); }
  set(flag: string, on = true): void { if (on) this.flags.add(flag); else this.flags.delete(flag); }

  unlock(id: string): void {
    const def = achievements.tryGet(id);
    if (!def || this.won.has(id)) return;
    this.won.add(id);
    this.ctx.tryGet('ui')?.toast(def.name, { icon: '★', seconds: 4 });
  }
  unlocked(id: string): boolean { return this.won.has(id); }
  check(all: ReadonlyArray<AchievementDef>): void {
    for (const a of all) if (!this.won.has(a.id) && a.test?.(this)) this.unlock(a.id);
  }

  completion(): number {
    let total = 0, got = 0;
    for (const g of this.goals.values()) { total += g.weight; got += g.weight * Math.max(0, Math.min(1, g.value())); }
    return total ? Math.round((got / total) * 100) : 0;
  }
  registerGoal(id: string, weight: number, value: () => number): void { this.goals.set(id, { weight, value }); }

  save(): Json { return { stats: Object.fromEntries(this.stats), flags: [...this.flags], achievements: [...this.won] }; }
  load(data: Json | undefined): void {
    const saved = (data ?? {}) as Saved;
    this.stats = new Map(Object.entries(saved.stats ?? {}).filter(([, v]) => Number.isFinite(v)) as [StatId, number][]);
    this.flags = new Set(saved.flags ?? []);
    this.won = new Set(saved.achievements ?? []);
  }
}
