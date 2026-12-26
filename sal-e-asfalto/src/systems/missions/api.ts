import * as THREE from 'three';
import {
  FIXED_DT, type Blip, type BrainSpec, type Character, type DrivePlan, type Entity, type Faction, type GoToOptions, type Line,
  type MissionDef, type Place, type Shot, type SpawnCharacterOptions, type SpawnVehicleOptions, type Vec3Like, type Vehicle,
} from '../../contracts';
import type { Co } from '../../core/coroutines';
import { tr, type LText } from '../../core/i18n';
import { clamp, dist2 } from '../../core/math';
import type { MissionEngine, Run } from './engine';
import { Strand } from './strand';
import type { MissionTask } from './tasks';
import type { ChapterApi, Hero, UseOptions } from './types';
import { SAY, getBack, ordinal, sunk, wrecked } from './words';

/** Thrown by m.fail(): unwinds the script and ends the attempt. */
export class MissionFailed extends Error {
  constructor(readonly reason: LText) { super(tr(reason)); }
}

const NAMES: Record<Hero, LText> = { lucia: { pt: 'a Lúcia', en: 'Lúcia' }, jason: { pt: 'o Jason', en: 'Jason' } };
const clock = (s: number): string => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
const isEntity = (t: unknown): t is Entity => typeof t === 'object' && t !== null && 'position' in t;

export class Api implements ChapterApi {
  private ids = 0;
  private talking: (() => void) | null = null;

  constructor(private engine: MissionEngine, private run: Run) {}

  get ctx() { return this.engine.ctx; }
  get def(): MissionDef { return this.run.def; }
  get memo() { return this.run.memo; }
  private get player() { return this.ctx.get('player'); }
  private get world() { return this.ctx.get('world'); }
  private id(kind: string): string { return `mission:${kind}:${++this.ids}`; }

  place(p: Place, forCar = false): THREE.Vector3 {
    if (typeof p === 'string') { const poi = this.world.poi(p); return (forCar ? poi.park.pos : poi.pos).clone(); }
    const y = p.y || this.world.groundHeight(p.x, p.z);
    return new THREE.Vector3(p.x, this.world.surfaceHeight(p.x, y + 1, p.z), p.z);
  }

  objective(text: LText | null): void { this.ctx.tryGet('ui')?.objective(text); }
  hint(text: LText, seconds = 8): void { this.ctx.tryGet('ui')?.help(text, seconds); }
  *wait(seconds: number): Co { yield seconds; }
  *until(cond: () => boolean): Co {
    const off = this.task({ kind: 'until' });
    try { yield cond; } finally { off(); }
  }

  private task(t: MissionTask): () => void { return this.run.scope.add(this.engine.board.add(t)); }
  private mark(b: Blip): () => void {
    const map = this.ctx.tryGet('map');
    map?.set(b);
    return this.run.scope.add(() => map?.remove(b.id));
  }
  private signpost(at: Entity | THREE.Vector3, label: LText, route = true): () => void {
    return this.mark({ id: this.id('go'), at, icon: 'objective', label, marker: true, sticky: true, route });
  }
  private guard(v: Vehicle): void {
    if (v.wrecked || !v.alive) this.fail(wrecked(v));
    if (v.submerged) this.fail(sunk(v));
  }

  *goTo(target: Place | Entity, text: LText, opts: GoToOptions = {}): Co {
    const car = opts.vehicle && opts.vehicle !== true ? opts.vehicle : null;
    const entity = isEntity(target) ? target : null;
    const at = entity ? entity.position : this.place(target as Place, !!opts.vehicle);
    const radius = opts.radius ?? (opts.vehicle ? 6 : 3);
    const sign = this.signpost(entity ?? at, text, opts.route ?? true);
    const off = this.task({ kind: 'goto', text, at, entity, radius, vehicle: opts.vehicle ?? null, foot: !!opts.foot, stop: !!opts.stop });
    let shown: LText | null = null, carSign: (() => void) | null = null;
    try {
      for (;;) {
        const v = this.player.vehicle, p = this.player.position;
        if (car) this.guard(car);
        const away = !!car && v !== car;
        let say = text;
        if (away) say = getBack(car!);
        else if (opts.vehicle === true && !v) say = SAY.findVehicle;
        else if (opts.foot && v) say = SAY.getOut;
        else if (dist2(p, at) <= radius && Math.abs(p.y - at.y) < 6) {
          if (!opts.stop || this.player.velocity.lengthSq() < 1.5) return;
          say = SAY.stopHere;
        }
        if (away && !carSign) carSign = this.mark({ id: this.id('car'), at: car!, icon: 'vehicle', marker: true, sticky: true });
        else if (!away && carSign) { carSign(); carSign = null; }
        if (say !== shown) this.objective((shown = say));
        yield;
      }
    } finally { sign(); carSign?.(); off(); this.objective(null); }
  }

  *enter(v: Vehicle, text: LText): Co {
    if (this.player.vehicle === v) return;
    const off = this.task({ kind: 'enter', text, vehicle: v });
    const sign = this.mark({ id: this.id('car'), at: v, icon: 'vehicle', label: text, marker: true, sticky: true });
    this.objective(text);
    try {
      while (this.player.vehicle !== v) { this.guard(v); yield; }
    } finally { sign(); off(); this.objective(null); }
  }

  /** One subtitled, voiced line; ends early when skipped. */
  private *line(line: Line, skipped: () => boolean): Co {
    const text = tr(line.text), seconds = line.seconds ?? clamp(1.3 + text.length * 0.055, 2, 7);
    this.ctx.tryGet('ui')?.subtitle(line, seconds);
    this.ctx.tryGet('audio')?.babble(line.who, text, { bus: 'voice' });
    for (let t = 0; t < seconds && !skipped(); t += FIXED_DT) yield;
  }

  *talk(lines: Line[]): Co {
    let skip = false;
    const off = this.task({ kind: 'talk', skip: () => { skip = true; } });
    try {
      for (const line of lines) {
        if (skip) break;
        yield* this.line(line, () => skip);
      }
    } finally { off(); this.ctx.tryGet('ui')?.subtitle(null); }
  }

  chatter(lines: Line[]): void {
    this.talking?.();
    const strand = new Strand(this.talk(lines));
    const tick = (dt: number): void => { if (strand.step(dt)) stop(); };
    const stop = this.run.scope.add(() => { this.run.ticks.delete(tick); strand.cancel(); });
    this.run.ticks.add(tick);
    this.talking = stop;
  }

  *scene(shots: Shot[], lines: Line[]): Co {
    this.talking?.();
    let skip = false;
    const off = this.task({ kind: 'scene', skip: () => { skip = true; } });
    const flow = this.ctx.flow, camera = this.ctx.tryGet('camera'), screen = this.ctx.tryGet('render')?.screen;
    if (flow.state === 'playing') flow.to('cutscene');
    const play = camera?.play(shots);
    if (screen) screen.letterbox = 1;
    const button = this.engine.widgets.button(SAY.skip, () => { skip = true; });
    const end = this.run.scope.add(() => {
      play?.stop();
      button();
      if (screen) screen.letterbox = 0;
      if (flow.state === 'cutscene') flow.to('playing');
    });
    const input = this.ctx.tryGet('input');
    const skipped = (): boolean => (skip ||= !!input?.pressed('skip'));
    try {
      // The press that started the scene must not end it.
      yield 0.2;
      for (const line of lines) {
        if (skipped()) break;
        yield* this.line(line, skipped);
      }
      if (!lines.length) for (let t = shots.reduce((s, x) => s + x.seconds, 0); t > 0 && !skipped(); t -= FIXED_DT) yield;
    } finally { end(); off(); this.ctx.tryGet('ui')?.subtitle(null); }
  }

  *defeat(targets: Character[], text: LText): Co {
    const signs = targets.map((t) => this.mark({ id: this.id('foe'), at: t, icon: 'enemy', marker: true }));
    const off = this.task({ kind: 'defeat', text, targets });
    this.objective(text);
    try {
      while (targets.some((t) => t.alive)) {
        // Nobody else lands punches yet: without a combat system the script does.
        const input = this.ctx.tryGet('input'), who = this.player.character;
        if (!this.ctx.tryGet('combat') && input?.pressed('melee')) {
          const hit = targets.find((t) => t.alive && dist2(t.position, who.position) < 1.8);
          hit?.applyDamage({ amount: 40, kind: 'melee', source: who });
        }
        yield;
      }
    } finally { signs.forEach((s) => s()); off(); this.objective(null); }
  }

  *collect(items: Array<{ pos: Vec3Like; label: LText }>, text: LText): Co {
    const left = items.map((i) => this.place(i.pos));
    const signs = left.map((at, i) => this.signpost(at, items[i].label, false));
    const off = this.task({ kind: 'collect', text, left, radius: 2 });
    try {
      while (left.length) {
        this.objective(left.length > 1 ? { pt: `${tr(text)} (${left.length})`, en: `${tr(text)} (${left.length})` } : text);
        const p = this.player.position, reach = this.player.vehicle ? 4 : 2;
        for (let i = left.length - 1; i >= 0; i--) {
          if (dist2(p, left[i]) > reach || Math.abs(p.y - left[i].y) > 3) continue;
          signs.splice(i, 1)[0]();
          left.splice(i, 1);
          this.ctx.tryGet('audio')?.play('pickup', { bus: 'ui' });
        }
        yield;
      }
    } finally { signs.forEach((s) => s()); off(); this.objective(null); }
  }

  *loseHeat(text: LText = SAY.loseHeat): Co {
    const heat = this.ctx.tryGet('heat');
    if (!heat?.level) return;
    const off = this.task({ kind: 'heat', text });
    this.objective(text);
    try { while (heat.level > 0) yield; } finally { off(); this.objective(null); }
  }

  *tail(target: Entity, min: number, max: number, text: LText, done: () => boolean): Co {
    const sign = this.mark({ id: this.id('tail'), at: target, icon: 'enemy', marker: true, sticky: true });
    const off = this.task({ kind: 'tail', text, target, min, max });
    const meter = this.engine.widgets.meter(SAY.distance, () => dist2(this.player.position, target.position) / (max * 1.2));
    let far = 0, near = 0, shown: LText | null = null;
    try {
      while (!done()) {
        if (!target.alive) this.fail(SAY.targetGone);
        const d = dist2(this.player.position, target.position);
        far = d > max ? far + FIXED_DT : Math.max(0, far - FIXED_DT * 2);
        near = d < min ? near + FIXED_DT : 0;
        if (far > 8) this.fail(SAY.lostTarget);
        if (near > 3) this.fail(SAY.spotted);
        const say = d > max ? SAY.tooFar : d < min ? SAY.tooClose : text;
        if (say !== shown) this.objective((shown = say));
        yield;
      }
    } finally { sign(); meter(); off(); this.objective(null); }
  }

  *shake(pursuers: ReadonlyArray<Entity>, distance: number, text: LText, seconds = 4): Co {
    const signs = pursuers.map((p) => this.mark({ id: this.id('foe'), at: p, icon: 'enemy', marker: true, sticky: true }));
    const off = this.task({ kind: 'shake', text, pursuers, distance });
    this.objective(text);
    try {
      for (let clear = 0; clear < seconds; yield) {
        const p = this.player.position;
        // A wrecked car has stopped following.
        clear = pursuers.some((q) => q.alive && !(q as Partial<Vehicle>).wrecked && dist2(q.position, p) < distance) ? 0 : clear + FIXED_DT;
      }
    } finally { signs.forEach((s) => s()); off(); this.objective(null); }
  }

  *playAs(who: Hero): Co {
    if (this.player.character.archetype === who) return;
    const name = NAMES[who] as { pt: string; en: string };
    const text = { pt: `Troque para ${name.pt}: a pé, aperte {action:special}`, en: `Switch to ${name.en}: on foot, press {action:special}` };
    const off = this.task({ kind: 'switch', text, who });
    this.objective(text);
    try {
      while (this.player.character.archetype !== who) yield;
    } finally { off(); this.objective(null); }
  }

  *use(at: Place, text: LText, prompt: LText, opts: UseOptions = {}): Co {
    const pos = this.place(at), radius = opts.radius ?? 2.4, hold = opts.hold ?? 0;
    let used = false;
    const sign = this.signpost(pos, text);
    const off = this.task({ kind: 'use', text, at: pos, radius, hold, safe: opts.safe ?? (() => true) });
    const unhook = this.ctx.tryGet('interact')?.add({ id: this.id('use'), at: pos, radius, label: prompt, hold, priority: 5, onUse: () => { used = true; } });
    const undo = this.run.scope.add(() => unhook?.());
    this.objective(text);
    try { while (!used) yield; } finally { undo(); sign(); off(); this.objective(null); }
  }

  *race(points: Vec3Like[], rivals: Vehicle[], opts: { laps?: number; radius?: number } = {}): Co<number> {
    const laps = opts.laps ?? 1, radius = opts.radius ?? 12, total = points.length * laps;
    const gates = points.map((p) => this.place(p));
    const task: MissionTask & { kind: 'race' } = { kind: 'race', text: SAY.gate, gate: gates[0], radius, passed: 0, total };
    const off = this.task(task);
    const id = this.id('gate');
    const sign = (i: number): void => { this.ctx.tryGet('map')?.set({ id, at: gates[i % gates.length], icon: 'race', marker: true, sticky: true, route: true, radius: radius / 2 }); };
    const unsign = this.run.scope.add(() => this.ctx.tryGet('map')?.remove(id));
    sign(0);
    const ui = this.ctx.tryGet('ui');
    this.player.block('countdown');
    const release = this.run.scope.add(() => this.player.unblock('countdown'));
    const car = this.player.vehicle;
    if (car) car.controls.handbrake = 1;
    for (const n of ['3', '2', '1']) {
      ui?.banner(n, undefined, 'info', 0.9);
      this.ctx.tryGet('audio')?.play('race_tick', { bus: 'ui' });
      yield 1;
    }
    ui?.banner(SAY.go, undefined, 'good', 1.2);
    this.ctx.tryGet('audio')?.play('race_go', { bus: 'ui' });
    if (car) car.controls.handbrake = 0;
    release();
    const path = [gates[0], ...this.roadThrough(Array.from({ length: total }, (_, i) => gates[i % gates.length]))];
    // Each leaves its own grid slot straight ahead and only then joins the road.
    rivals.forEach((r, i) => {
      const off = { x: r.position.x + Math.sin(r.heading) * 40, y: r.position.y, z: r.position.z + Math.cos(r.heading) * 40 };
      this.chauffeur(r, 'crab', { kind: 'path', points: [off, ...path], speed: 25 - i * 3 });
    });
    const progress = rivals.map(() => 0);
    let passed = 0, ahead = 0, away = 0, shown = -1;
    try {
      while (passed < total) {
        if (dist2(this.player.position, gates[passed % gates.length]) < radius) {
          passed++;
          task.passed = passed;
          task.gate = gates[passed % gates.length];
          this.ctx.tryGet('audio')?.play('race_tick', { bus: 'ui' });
          if (laps > 1 && passed < total && passed % gates.length === 0) ui?.banner(`${tr(SAY.lap)} ${passed / gates.length + 1}`, undefined, 'info', 1.5);
          if (passed < total) sign(passed);
        }
        rivals.forEach((r, i) => {
          if (progress[i] < total && dist2(r.position, gates[progress[i] % gates.length]) < radius * 1.6 && ++progress[i] === total) ahead++;
        });
        away = this.player.vehicle ? 0 : away + FIXED_DT;
        if (away > 8) this.fail(SAY.leftRace);
        const place = 1 + ahead + progress.filter((p) => p < total && p > passed).length;
        const state = passed * 100 + place;
        if (state !== shown) {
          shown = state;
          const at = ordinal(place) as { pt: string; en: string };
          this.objective({ pt: `${SAY.gate.pt} ${Math.min(passed + 1, total)} ${SAY.of.pt} ${total} · ${at.pt} lugar`, en: `${SAY.gate.en} ${Math.min(passed + 1, total)} ${SAY.of.en} ${total} · ${at.en} place` });
        }
        yield;
      }
      return 1 + ahead;
    } finally { unsign(); off(); this.objective(null); }
  }

  /** A line along the roads through the points, for drivers to follow. */
  private roadThrough(points: ReadonlyArray<Vec3Like>): Vec3Like[] {
    const line: Vec3Like[] = [];
    for (let i = 1; i < points.length; i++) {
      const leg = this.world.graph.route(points[i - 1], points[i], { ignoreOneWay: true })?.points;
      line.push(...(leg ?? [points[i - 1]]), points[i]);
    }
    return line.filter((p, i) => !i || dist2(p, line[i - 1]) > 1);
  }

  timer(seconds: number, label: LText, onEnd?: () => void): { stop(): void; add(s: number): void; readonly left: number } {
    let left = seconds;
    const meter = this.engine.widgets.meter(label, () => left / seconds, () => clock(left));
    const tick = (dt: number): void => {
      left -= dt;
      if (left > 0) return;
      stop();
      if (onEnd) onEnd(); else this.fail(SAY.time);
    };
    this.run.ticks.add(tick);
    const stop = this.run.scope.add(() => { this.run.ticks.delete(tick); meter(); });
    return { stop, add: (s) => { left += s; }, get left() { return left; } };
  }

  bar(label: LText, value: () => number): () => void { return this.run.scope.add(this.engine.widgets.meter(label, value)); }

  failIf(cond: () => boolean, reason: LText): () => void {
    const check = { cond, reason };
    this.run.checks.add(check);
    return this.run.scope.add(() => this.run.checks.delete(check));
  }
  fail(reason: LText): never { throw new MissionFailed(reason); }

  vehicle(spec: string, at: Omit<SpawnVehicleOptions, 'pos' | 'heading'> & { at: Place; heading?: number }): Vehicle {
    const { at: where, heading, ...rest } = at;
    const poi = typeof where === 'string' ? this.world.poi(where) : null;
    const pos = this.place(where, true);
    this.ctx.tryGet('population')?.clearArea(pos, 6)();
    const car = this.ctx.get('vehicles').spawn(spec, { ...rest, pos, heading: heading ?? poi?.park.heading ?? 0, role: 'mission', persistent: true });
    this.run.scope.add(() => this.engine.release(car));
    return car;
  }

  own(key: string, spec: string, at: Place, opts: { paint?: number; heading?: number } = {}): Vehicle {
    const kept = this.run.vehicles.get(key);
    if (kept?.alive && !kept.wrecked) return kept;
    const car = this.vehicle(spec, { at, ...opts });
    this.run.vehicles.set(key, car);
    return car;
  }

  npc(archetype: string, at: Place, opts: Partial<SpawnCharacterOptions> = {}): Character {
    const heading = typeof at === 'string' ? this.world.poi(at).heading : 0;
    const c = this.ctx.get('characters').spawn({ pos: this.place(at), heading, archetype, persistent: true, ...opts, tags: ['mission', ...(opts.tags ?? [])] });
    this.run.scope.add(() => { this.ctx.tryGet('npcs')?.clearBrain(c); c.dispose(); });
    return c;
  }

  squad(archetype: string, faction: Faction, at: Place, count: number, spread = 3, weapon?: string): Character[] {
    const centre = this.place(at);
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      return this.npc(archetype, { x: centre.x + Math.sin(a) * spread, y: centre.y, z: centre.z + Math.cos(a) * spread }, { faction, weapon });
    });
  }

  think(c: Character, brain: BrainSpec): void { this.ctx.tryGet('npcs')?.setBrain(c, brain); }

  chauffeur(v: Vehicle, who: string, plan: DrivePlan): Character {
    const driver = this.npc(who, { x: v.position.x + 2, y: v.position.y, z: v.position.z });
    driver.enter(v, 0, { instant: true });
    this.think(driver, { kind: 'drive', vehicle: v, plan });
    return driver;
  }

  blip(id: string, at: Place | Entity, label?: LText, color?: number): () => void {
    return this.mark({ id, at: isEntity(at) ? at : this.place(at), icon: 'objective', label, color, marker: true, sticky: true });
  }
  onCleanup(fn: () => void): void { this.run.scope.add(fn); }

  music(mood: string | null): void {
    const radio = this.ctx.tryGet('radio');
    radio?.score(mood);
    if (mood) this.run.scope.add(() => radio?.score(null));
  }

  *fade(to: 0 | 1, seconds = 0.6): Co {
    this.ctx.tryGet('ui')?.fade(to, seconds);
    if (to) this.run.scope.add(() => this.ctx.tryGet('ui')?.fade(0, 0.4));
    yield seconds;
  }
}
