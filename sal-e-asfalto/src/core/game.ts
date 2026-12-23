import * as THREE from 'three';
import { FIXED_DT, type FlowController, type FlowState, type GameClock, type GameContext, type GameSystem } from '../contracts/core';
import type { ServiceKey, Services } from '../contracts/services';
import { Entities } from './entities';
import { EventBus } from './events';
import { Physics, initPhysics } from './physics';
import { Rng } from './rng';

export interface GameOptions {
  headless?: boolean;
  testMode?: boolean;
  seed?: number | string;
  params?: URLSearchParams;
  systems: GameSystem[];
  onProgress?(done: number, total: number, id: string): void;
}
export interface GameError { where: string; message: string; count: number; stack?: string }

class Flow implements FlowController {
  state: FlowState = 'boot';
  constructor(private game: Game) {}
  get simulating(): boolean { return this.state !== 'paused' && this.state !== 'boot'; }
  to(next: FlowState): void {
    const from = this.state;
    if (from === next) return;
    this.state = next;
    this.game.events.emit('flow:changed', { from, to: next });
  }
}
class Clock implements GameClock {
  tick = 0; time = 0; realDt = 0; realTime = 0; timeScale = 1;
  constructor(private flow: Flow) {}
  get paused(): boolean { return !this.flow.simulating; }
}

/** Owns the loop and the services. All features live in GameSystem modules. */
export class Game implements GameContext {
  readonly headless: boolean;
  readonly testMode: boolean;
  readonly params: URLSearchParams;
  readonly scene = new THREE.Scene();
  readonly events = new EventBus();
  readonly entities = new Entities(this.events);
  readonly rng: Rng;
  readonly flow = new Flow(this);
  readonly clock = new Clock(this.flow);
  readonly physics = new Physics();
  readonly errors: GameError[] = [];
  /** Average ms per system, for the profiler. */
  readonly timings = new Map<string, number>();
  systems: GameSystem[] = [];
  private services = new Map<ServiceKey, unknown>();
  private acc = 0;
  private raf = 0;
  private last = 0;

  private constructor(opts: GameOptions) {
    this.headless = opts.headless ?? typeof document === 'undefined';
    this.testMode = opts.testMode ?? this.headless;
    this.params = opts.params ?? new URLSearchParams();
    this.rng = new Rng(opts.seed ?? 1999);
    this.events.onError = (e, w) => this.reportError(e, w);
    this.provide('physics', this.physics);
  }

  static async create(opts: GameOptions): Promise<Game> {
    await initPhysics();
    const g = new Game(opts);
    await g.boot(opts);
    return g;
  }

  get<K extends ServiceKey>(key: K): Services[K] {
    const s = this.services.get(key);
    if (!s) throw new Error(`Service "${key}" is not available. Declare it in requires/uses, or load the system that provides it.`);
    return s as Services[K];
  }
  tryGet<K extends ServiceKey>(key: K): Services[K] | undefined { return this.services.get(key) as Services[K] | undefined; }
  provide<K extends ServiceKey>(key: K, impl: Services[K]): void {
    if (this.services.has(key)) console.warn(`Service "${key}" provided twice`);
    this.services.set(key, impl);
  }
  reportError(err: unknown, where: string): void {
    const message = err instanceof Error ? err.message : String(err);
    const old = this.errors.find((e) => e.where === where && e.message === message);
    if (old) { old.count++; return; }
    this.errors.push({ where, message, count: 1, stack: err instanceof Error ? err.stack : undefined });
    console.error(`[${where}]`, err);
  }

  private async boot(opts: GameOptions): Promise<void> {
    const order = sortForInit(opts.systems, (id, missing) =>
      this.reportError(new Error(`needs missing service(s): ${missing.join(', ')}`), `system ${id} skipped`));
    const alive: GameSystem[] = [];
    let i = 0;
    for (const s of order) {
      opts.onProgress?.(i++, order.length, s.id);
      const missing = (s.requires ?? []).filter((k) => !this.services.has(k));
      if (missing.length) { this.reportError(new Error(`needs service(s) that failed: ${missing.join(', ')}`), `system ${s.id} skipped`); continue; }
      try { await s.init?.(this); alive.push(s); } catch (err) { this.reportError(err, `init ${s.id}`); }
    }
    this.systems = alive.sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || (a.id < b.id ? -1 : 1));
    for (const s of this.systems) { try { await s.ready?.(this); } catch (err) { this.reportError(err, `ready ${s.id}`); } }
    opts.onProgress?.(order.length, order.length, 'ready');
  }

  private run(s: GameSystem, phase: 'fixedUpdate' | 'postPhysics', dt: number): void {
    const f = s[phase];
    if (!f) return;
    const t0 = performance.now();
    try { f.call(s, this, dt); } catch (err) { this.reportError(err, `${phase} ${s.id}`); }
    this.time(`${s.id}.${phase}`, performance.now() - t0);
  }
  private runFrame(s: GameSystem, phase: 'update' | 'lateUpdate', dt: number, alpha: number): void {
    const f = s[phase];
    if (!f) return;
    const t0 = performance.now();
    try { f.call(s, this, dt, alpha); } catch (err) { this.reportError(err, `${phase} ${s.id}`); }
    this.time(`${s.id}.${phase}`, performance.now() - t0);
  }
  private time(id: string, ms: number): void { const o = this.timings.get(id) ?? ms; this.timings.set(id, o + (ms - o) * 0.05); }

  /** One fixed simulation step. */
  fixedStep(): void {
    this.clock.tick++;
    this.clock.time += FIXED_DT;
    for (const s of this.systems) this.run(s, 'fixedUpdate', FIXED_DT);
    try { this.physics.step(); } catch (err) { this.reportError(err, 'physics step'); }
    for (const s of this.systems) this.run(s, 'postPhysics', FIXED_DT);
    this.entities.rebuildGrid();
  }
  /** One rendered frame without the simulation part. */
  present(realDt: number, simDt: number, alpha: number): void {
    this.clock.realDt = realDt;
    this.clock.realTime += realDt;
    this.physics.interpolate(alpha);
    for (const s of this.systems) this.runFrame(s, 'update', simDt, alpha);
    for (const s of this.systems) this.runFrame(s, 'lateUpdate', simDt, alpha);
  }
  /** Normal frame: variable dt in, as many fixed steps as needed. */
  frame(realDt: number): void {
    realDt = Math.min(realDt, 0.1);
    const paused = this.clock.paused;
    const simDt = paused ? 0 : realDt * this.clock.timeScale;
    let steps = 0;
    if (!paused) {
      this.acc += simDt;
      while (this.acc >= FIXED_DT && steps < 6) { this.fixedStep(); this.acc -= FIXED_DT; steps++; if (this.clock.paused) break; }
      if (steps === 6) this.acc = Math.min(this.acc, FIXED_DT);
    }
    this.present(realDt, simDt, Math.min(1, this.acc / FIXED_DT));
    const r = this.tryGet('render');
    if (r) { try { r.render(); } catch (err) { this.reportError(err, 'render'); } }
  }
  /** Test helper: simulate seconds at 60 Hz, presenting every other step, without rendering. */
  advance(seconds: number, each?: (time: number) => boolean | void): void {
    const n = Math.round(seconds / FIXED_DT);
    for (let i = 0; i < n; i++) {
      if (!this.clock.paused) this.fixedStep();
      if (i % 2 === 1) this.present(FIXED_DT * 2, this.clock.paused ? 0 : FIXED_DT * 2, 1);
      if (each?.(i * FIXED_DT) === true) return;
    }
  }
  start(): void {
    this.last = performance.now();
    const loop = (): void => {
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.max(0, (now - this.last) / 1000);
      this.last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }
  stop(): void { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  dispose(): void {
    this.stop();
    for (const s of [...this.systems].reverse()) { try { s.dispose?.(this); } catch (err) { this.reportError(err, `dispose ${s.id}`); } }
    this.physics.world.free();
  }
}

/** Providers before users. Systems with a missing requirement are reported and dropped. */
export const sortForInit = (systems: GameSystem[], onSkip: (id: string, missing: ServiceKey[]) => void): GameSystem[] => {
  const providers = new Map<ServiceKey, GameSystem>();
  let list = [...systems].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || (a.id < b.id ? -1 : 1));
  for (let changed = true; changed;) {
    changed = false;
    providers.clear();
    for (const s of list) for (const k of s.provides ?? []) providers.set(k, s);
    list = list.filter((s) => {
      const missing = (s.requires ?? []).filter((k) => k !== 'physics' && !providers.has(k));
      if (missing.length) { onSkip(s.id, missing); changed = true; return false; }
      return true;
    });
  }
  const out: GameSystem[] = [];
  const state = new Map<GameSystem, 1 | 2>();
  const visit = (s: GameSystem, trail: string[]): void => {
    const st = state.get(s);
    if (st === 2) return;
    if (st === 1) { console.warn(`Circular service dependency: ${[...trail, s.id].join(' → ')}`); return; }
    state.set(s, 1);
    for (const k of [...(s.requires ?? []), ...(s.uses ?? [])]) { const p = providers.get(k); if (p && p !== s) visit(p, [...trail, s.id]); }
    state.set(s, 2);
    out.push(s);
  };
  // Hard requirements first so that an optional cycle never breaks them.
  for (const s of list) visit(s, []);
  return out;
};
