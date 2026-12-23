/**
 * Generator coroutines driven by the fixed step. Used by missions, activities and scripted scenes.
 * yield nothing      → wait one fixed step
 * yield 2.5          → wait 2.5 seconds
 * yield () => cond   → wait until the function returns true
 * yield* other()     → run another coroutine inline (and get its return value)
 */
export type CoYield = void | undefined | number | (() => boolean);
export type Co<T = void> = Generator<CoYield, T, void>;

export interface CoHandle {
  readonly done: boolean;
  /** Stops it; `finally` blocks inside the generator run. */
  cancel(): void;
}

class Task implements CoHandle {
  done = false;
  private wait: CoYield = undefined;
  constructor(private gen: Co<unknown>, private onDone?: (err?: unknown) => void) {}
  step(dt: number): void {
    if (this.done) return;
    if (typeof this.wait === 'number') {
      this.wait -= dt;
      if (this.wait > 1e-6) return;
    } else if (typeof this.wait === 'function' && !this.wait()) return;
    try {
      const r = this.gen.next();
      if (r.done) { this.done = true; this.onDone?.(); } else this.wait = r.value;
    } catch (err) {
      this.done = true;
      if (this.onDone) this.onDone(err); else throw err;
    }
  }
  cancel(): void {
    if (this.done) return;
    this.done = true;
    this.gen.return(undefined as never);
  }
}

export class CoRunner {
  private tasks: Task[] = [];
  start(gen: Co<unknown>, onDone?: (err?: unknown) => void): CoHandle {
    const t = new Task(gen, onDone);
    this.tasks.push(t);
    return t;
  }
  update(dt: number): void {
    for (const t of [...this.tasks]) t.step(dt);
    this.tasks = this.tasks.filter((t) => !t.done);
  }
  cancelAll(): void { for (const t of this.tasks) t.cancel(); this.tasks = []; }
  get count(): number { return this.tasks.length; }
}
