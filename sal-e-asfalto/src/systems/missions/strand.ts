import type { Co, CoYield } from '../../core/coroutines';

/**
 * One coroutine stepped by hand. The core CoRunner drives independent tasks; missions need scripts that run
 * inside other scripts, whose errors (also those of a wait condition) reach the parent at its own `yield`.
 */
export class Strand<T = unknown> {
  done = false;
  value: T | undefined;
  private wait: CoYield = undefined;
  private inside = false;
  private cancelled = false;
  constructor(private readonly gen: Co<T>) {}

  /** Advances by dt seconds. True once finished. Throws what the script throws. */
  step(dt: number): boolean {
    if (this.done) return true;
    if (typeof this.wait === 'number') {
      this.wait -= dt;
      if (this.wait > 1e-6) return false;
    }
    this.inside = true;
    try {
      let r: IteratorResult<CoYield, T> | undefined;
      if (typeof this.wait === 'function') {
        try { if (!this.wait()) return false; } catch (err) { r = this.gen.throw(err); }
      }
      r ??= this.gen.next();
      if (r.done) { this.done = true; this.value = r.value; } else this.wait = r.value;
    } catch (err) {
      this.done = true;
      throw err;
    } finally {
      this.inside = false;
      if (this.cancelled && !this.done) this.cancel();
    }
    return this.done;
  }

  /** Stops it and runs its `finally` blocks. Called from inside its own step, it stops when that step ends. */
  cancel(): void {
    if (this.done) return;
    if (this.inside) { this.cancelled = true; return; }
    this.done = true;
    this.gen.return(undefined as never);
  }
}
