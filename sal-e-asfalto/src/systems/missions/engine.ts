import { missions, type GameContext, type Json, type MissionDef, type MissionService, type MissionStage, type Vec3Like, type Vehicle } from '../../contracts';
import { formatMoney, tr, type LText } from '../../core/i18n';
import { headingOf } from '../../core/math';
import { Api, MissionFailed } from './api';
import { Offers } from './offers';
import { Scope } from './scope';
import { Strand } from './strand';
import { TaskBoard } from './tasks';
import type { StoryMission } from './types';
import { Widgets } from './widgets';
import { SAY } from './words';

/** Seconds between "DEU RUIM" and the question; failures before a part may be skipped. */
const ASK_AFTER = 2.2, SKIP_AFTER = 3;

export type Memo = Record<string, number | string | boolean>;
interface Check { cond(): boolean; reason: LText }

/** One attempt at a mission: everything it opened is closed when it ends, however it ends. */
export class Run {
  readonly scope: Scope;
  readonly vehicles = new Map<string, Vehicle>();
  readonly checks = new Set<Check>();
  readonly ticks = new Set<(dt: number) => void>();
  strand: Strand | null = null;
  index = 0;
  constructor(readonly def: MissionDef, readonly memo: Memo, report: (err: unknown) => void) {
    this.scope = new Scope(report);
  }
}

interface Lost { def: MissionDef; index: number; memo: Memo; reason: LText; askAt: number; asked: boolean }
interface Resume { id: string; index: number; memo: Memo }

export class MissionEngine implements MissionService {
  readonly board = new TaskBoard();
  readonly widgets: Widgets;
  readonly offers: Offers;
  private run: Run | null = null;
  private lost: Lost | null = null;
  private resume: Resume | null = null;
  private finished = new Set<string>();
  private failures = new Map<string, number>();
  private offs: Array<() => void>;
  private struck: LText | null = null;

  constructor(readonly ctx: GameContext) {
    this.widgets = new Widgets(ctx);
    this.offers = new Offers(ctx, this);
    this.offs = [
      // Only noted here: these arrive while a vehicle or a body is mid step, too soon to take the mission apart.
      ctx.events.on('player:down', () => { this.struck = SAY.down; }),
      ctx.events.on('player:busted', () => { this.struck = SAY.busted; }),
    ];
  }

  get active(): MissionDef | null { return this.run?.def ?? null; }
  get stage(): string | null { return this.run ? this.run.def.stages[this.run.index].id : null; }
  /** What the player has to do right now (tests play the missions through this). */
  get task() { return this.board.current; }
  /** Set between a failure and the player's answer. */
  get failure(): { id: string; reason: LText } | null { return this.lost && { id: this.lost.def.id, reason: this.lost.reason }; }

  done(id: string): boolean { return this.finished.has(id); }

  available(): MissionDef[] {
    return missions.all()
      .filter((d) => (d.repeat || !this.finished.has(d.id)) && (d.requires ?? []).every((r) => this.finished.has(r)) && (d.available?.(this.ctx) ?? true))
      .sort((a, b) => a.order - b.order);
  }

  start(id: string, stage = 0): boolean {
    const def = missions.tryGet(id);
    if (this.run || !def || !def.stages[stage]) return false;
    if ((this.ctx.tryGet('heat')?.level ?? 0) > 0) { this.ctx.tryGet('ui')?.toast(SAY.heatFirst); return false; }
    this.forget();
    this.struck = null;
    this.ctx.events.emit('mission:started', { id });
    this.begin(def, stage, {}, stage > 0);
    return true;
  }

  retry(): void {
    const f = this.lost;
    if (!f) return;
    this.forget();
    this.begin(f.def, f.index, f.memo, true);
  }

  /** Passes over the part that keeps failing. */
  skip(): void {
    const f = this.lost;
    if (!f) return;
    this.forget();
    if (f.def.stages[f.index + 1]) this.begin(f.def, f.index + 1, f.memo, true);
    else this.reward(f.def);
  }

  abort(): void {
    const had = this.run || this.lost;
    if (this.run) this.drop(this.run, false);
    this.forget();
    this.resume = null;
    if (had) this.ctx.tryGet('ui')?.toast(SAY.aborted);
  }

  complete(id: string): void {
    const def = missions.tryGet(id);
    if (!def || (this.finished.has(id) && !def.repeat)) return;
    if (this.run?.def === def) this.drop(this.run, true);
    this.reward(def);
  }

  step(dt: number): void {
    if (this.struck) {
      this.fail(this.struck);
      this.struck = null;
    }
    const flow = this.ctx.flow.state;
    if (flow !== 'playing' && flow !== 'cutscene') return;
    if (this.resume) this.restore(this.resume);
    this.offers.step(dt);
    if (this.lost) this.ask(this.lost);
    const run = this.run;
    if (!run) return;
    try {
      for (const c of run.checks) if (c.cond()) throw new MissionFailed(c.reason);
      for (const tick of run.ticks) tick(dt);
      if (this.run === run && run.strand!.step(dt)) this.advance(run);
    } catch (err) {
      if (this.run !== run) return;
      if (err instanceof MissionFailed) this.fail(err.reason);
      else {
        this.ctx.reportError(err, `mission ${run.def.id}`);
        this.fail(SAY.crash);
      }
    }
  }

  private begin(def: MissionDef, index: number, memo: Memo, resumed: boolean): void {
    const run = new Run(def, memo, (err) => this.ctx.reportError(err, `mission ${def.id} cleanup`));
    this.run = run;
    try {
      if (resumed) this.place(run, def.stages[index].start);
      this.enter(run, index, resumed);
    } catch (err) {
      this.ctx.reportError(err, `mission ${def.id}`);
      this.fail(SAY.crash);
    }
  }

  private enter(run: Run, index: number, resumed: boolean): void {
    run.index = index;
    const stage = run.def.stages[index], time = this.ctx.tryGet('time');
    if (stage.start.hour !== undefined) time?.set(stage.start.hour, (run.def as StoryMission).day ?? time.day);
    run.strand = new Strand(stage.run(new Api(this, run), resumed));
    this.ctx.events.emit('mission:stage', { id: run.def.id, stage: stage.id });
  }

  private advance(run: Run): void {
    if (run.def.stages[run.index + 1]) this.enter(run, run.index + 1, false);
    else {
      this.drop(run, true);
      this.reward(run.def);
    }
  }

  /** Puts the player where a part begins, at the wheel if the part starts in a car. */
  private place(run: Run, start: MissionStage['start']): void {
    const player = this.ctx.tryGet('player'), world = this.ctx.tryGet('world');
    if (!player || !world) return;
    let spot: Vec3Like, heading = start.heading ?? 0;
    if (typeof start.at === 'string') {
      const poi = world.poi(start.at);
      spot = start.vehicle ? poi.park.pos : poi.pos;
      heading = start.heading ?? (start.vehicle ? poi.park.heading : poi.heading);
    } else {
      // A bare point: a car goes on the nearest road, a person on the ground.
      const { x, z } = start.at, road = start.vehicle ? world.graph.nearest(start.at, 40) : null;
      spot = road?.point ?? { x, y: world.surfaceHeight(x, (start.at.y || world.groundHeight(x, z)) + 1, z), z };
      if (road) heading = start.heading ?? headingOf(road.tangent.x, road.tangent.z);
    }
    const who = player.character;
    if (who.vehicle) who.exit({ instant: true });
    if (!who.alive) who.revive();
    who.heal(who.maxHealth);
    player.teleport(spot, heading);
    if (start.vehicle) {
      this.ctx.tryGet('population')?.clearArea(spot, 8)();
      const car = this.ctx.get('vehicles').spawn(start.vehicle, { pos: spot, heading, role: 'mission', persistent: true });
      run.vehicles.set('ride', car);
      run.scope.add(() => this.release(car));
      who.enter(car, 0, { instant: true });
    }
    this.ctx.tryGet('camera')?.reset();
  }

  /** Mission cars go away with the mission, unless the player is still in them. */
  release(car: Vehicle): void {
    if (this.ctx.tryGet('player')?.character.vehicle === car) car.persistent = false;
    else car.dispose();
  }

  private drop(run: Run, keepRide: boolean): void {
    if (this.run !== run) return;
    this.run = null;
    run.strand?.cancel();
    const who = this.ctx.tryGet('player')?.character;
    // After a failure the part is played again with a fresh car.
    if (!keepRide && who?.vehicle && [...run.vehicles.values()].includes(who.vehicle)) who.exit({ instant: true });
    run.scope.close();
    const ui = this.ctx.tryGet('ui');
    ui?.objective(null);
    ui?.subtitle(null);
    if (this.ctx.flow.state === 'cutscene') this.ctx.flow.to('playing');
  }

  private fail(reason: LText): void {
    const run = this.run;
    if (!run) return;
    this.failures.set(run.def.id, (this.failures.get(run.def.id) ?? 0) + 1);
    this.drop(run, false);
    this.lost = { def: run.def, index: run.index, memo: run.memo, reason, askAt: this.ctx.clock.time + ASK_AFTER, asked: false };
    this.ctx.tryGet('ui')?.banner(SAY.failed, reason, 'bad', 3.5);
    this.ctx.tryGet('audio')?.play('mission_fail', { bus: 'ui' });
    this.ctx.events.emit('mission:failed', { id: run.def.id, reason: tr(reason) });
  }

  private ask(f: Lost): void {
    const ui = this.ctx.tryGet('ui');
    if (f.asked || !ui || ui.menuOpen || this.ctx.flow.state !== 'playing' || this.ctx.clock.time < f.askAt) return;
    f.asked = true;
    ui.open({
      id: 'mission-failed', title: SAY.failed, sub: f.def.title,
      items: [
        { id: 'retry', label: SAY.retry, note: SAY.retryNote, onSelect: () => this.retry() },
        ...((this.failures.get(f.def.id) ?? 0) >= SKIP_AFTER ? [{ id: 'skip', label: SAY.skipStage, note: SAY.skipNote, onSelect: () => this.skip() }] : []),
        { id: 'quit', label: SAY.giveUp, note: SAY.giveUpNote, onSelect: () => this.abort() },
      ],
      onClose: () => { if (this.lost === f) this.abort(); },
    });
  }

  /** The failure has been answered (or no longer matters). */
  private forget(): void {
    this.lost = null;
    this.ctx.tryGet('ui')?.close('mission-failed');
  }

  private reward(def: MissionDef): void {
    const first = !this.finished.has(def.id);
    this.finished.add(def.id);
    this.failures.delete(def.id);
    this.ctx.tryGet('economy')?.add(def.reward.cash, def.title);
    const progress = this.ctx.tryGet('progress');
    progress?.bump('missions');
    progress?.set(`done:${def.id}`);
    for (const flag of def.reward.unlock ?? []) progress?.set(flag);
    this.ctx.tryGet('ui')?.banner(SAY.done, `${tr(def.title)} · ${formatMoney(def.reward.cash)}`, 'good', 4);
    this.ctx.tryGet('audio')?.play('mission_done', { bus: 'ui' });
    this.ctx.events.emit('mission:completed', { id: def.id, first });
    this.offers.completed();
  }

  // ───── saving: what is done, and the part being played
  save(): Json {
    const at = this.run ? { id: this.run.def.id, index: this.run.index, memo: this.run.memo }
      : this.lost ? { id: this.lost.def.id, index: this.lost.index, memo: this.lost.memo } : this.resume;
    return { done: [...this.finished], told: [...this.offers.told], current: at ? { id: at.id, index: at.index, memo: { ...at.memo } } : null };
  }

  load(data: Json | undefined): void {
    if (this.run) this.drop(this.run, false);
    this.forget();
    const saved = (data ?? {}) as { done?: string[]; told?: string[]; current?: Resume | null };
    this.finished = new Set(saved.done ?? []);
    this.failures.clear();
    this.offers.reset(saved.told ?? []);
    this.resume = saved.current ?? null;
  }

  private restore(saved: Resume): void {
    this.resume = null;
    const def = missions.tryGet(saved.id);
    if (def?.stages[saved.index]) this.begin(def, saved.index, saved.memo, true);
  }

  dispose(): void {
    if (this.run) this.drop(this.run, false);
    this.offers.reset([]);
    this.offs.forEach((off) => off());
    this.widgets.dispose();
  }
}
