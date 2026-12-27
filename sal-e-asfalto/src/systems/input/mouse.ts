import { ACTIONS_BY_CODE } from './bindings';
import type { DeviceHooks } from './devices';

/** A locked pointer sometimes reports one wild jump: ignore anything bigger. */
const MAX_MOVE = 250;
/** Drag-to-look: a still, short press is a shot; holding still shoots on; moving only looks. */
const CLICK_MS = 220, CLICK_PX = 7;

export interface MouseHooks extends DeviceHooks {
  /** True while clicks belong to the game and not to a menu. */
  playing(): boolean;
}
interface Drag { button: number; at: number; moved: number; fired: boolean; x: number; y: number }

/**
 * Mouse look with pointer lock. Where the lock is not allowed (a sandboxed frame), holding a button
 * and dragging looks around instead, so the game stays playable.
 */
export class Mouse {
  /** Pixels moved since the last read. */
  dx = 0; dy = 0;
  private locked = false;
  private everLocked = false;
  private releasing = false;
  private failures = 0;
  private drag: Drag | null = null;
  private wheelAt = 0;
  private offs: Array<() => void> = [];

  constructor(private canvas: HTMLElement, private doc: Document, private hooks: MouseHooks) {
    const on = (t: EventTarget, type: string, fn: (e: MouseEvent & WheelEvent) => void, opts?: AddEventListenerOptions): void => {
      t.addEventListener(type, fn as EventListener, opts);
      this.offs.push(() => t.removeEventListener(type, fn as EventListener, opts));
    };
    on(canvas, 'mousedown', (e) => this.down(e));
    on(doc, 'mousemove', (e) => this.move(e));
    on(doc, 'mouseup', (e) => this.up(e));
    on(canvas, 'wheel', (e) => this.wheel(e), { passive: true });
    on(canvas, 'contextmenu', (e) => e.preventDefault());
    on(doc, 'pointerlockchange', () => this.lockChanged());
    on(doc, 'pointerlockerror', () => { this.failures++; });
  }

  private down(e: MouseEvent): void {
    this.hooks.used('keyboard');
    this.canvas.focus({ preventScroll: true });
    if (!this.hooks.playing()) return;
    e.preventDefault();
    if (this.locked) { this.button(e.button, true); return; }
    if (e.button !== 0 && e.button !== 2) return;
    if (e.button === 2) this.button(2, true);
    this.drag = { button: e.button, at: performance.now(), moved: 0, fired: false, x: e.clientX, y: e.clientY };
    this.requestLock();
  }
  private move(e: MouseEvent): void {
    if (!this.locked && !this.drag) return;
    let mx = e.movementX, my = e.movementY;
    if (!this.locked && this.drag) {
      mx = e.clientX - this.drag.x; my = e.clientY - this.drag.y;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      this.drag.moved += Math.abs(mx) + Math.abs(my);
    }
    if (Math.abs(mx) > MAX_MOVE || Math.abs(my) > MAX_MOVE) return;
    this.dx += mx; this.dy += my;
    if (Math.abs(mx) + Math.abs(my) > 1) this.hooks.used('keyboard');
  }
  private up(e: MouseEvent): void {
    const d = this.drag;
    if (d && d.button === e.button) {
      this.drag = null;
      if (e.button === 0) {
        if (d.fired) this.button(0, false);
        else if (d.moved <= CLICK_PX) { this.button(0, true); this.button(0, false); }
        return;
      }
    }
    this.button(e.button, false);
  }
  private wheel(e: WheelEvent): void {
    const now = performance.now();
    if (!this.hooks.playing() || !e.deltaY || now - this.wheelAt < 90) return;
    this.wheelAt = now;
    this.hooks.used('keyboard');
    const code = e.deltaY > 0 ? 'WheelDown' : 'WheelUp';
    for (const id of ACTIONS_BY_CODE.get(code) ?? []) this.hooks.actions.tap(id, `mouse:${code}`);
  }
  private button(n: number, on: boolean): void {
    for (const id of ACTIONS_BY_CODE.get(`Mouse${n}`) ?? [])
      if (on) this.hooks.actions.press(id, `mouse:${n}`); else this.hooks.actions.release(id, `mouse:${n}`);
  }

  /** Call once per frame: a still left button held long enough becomes held fire. */
  tick(): void {
    const d = this.drag;
    if (d && d.button === 0 && !d.fired && d.moved <= CLICK_PX && performance.now() - d.at > CLICK_MS) { d.fired = true; this.button(0, true); }
  }
  requestLock(): void {
    if (this.locked || (!this.everLocked && this.failures >= 2) || !this.canvas.requestPointerLock) return;
    try {
      // Newer browsers answer with a promise; a refusal also fires 'pointerlockerror', which counts it.
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch(() => {});
    } catch { this.failures++; }
  }
  exitLock(): void {
    if (!this.locked) return;
    this.releasing = true;
    this.doc.exitPointerLock();
  }
  private lockChanged(): void {
    const now = this.doc.pointerLockElement === this.canvas;
    if (now) {
      this.everLocked = true; this.releasing = false; this.failures = 0;
      // The click that captured the pointer is not a shot.
      this.drag = null;
    } else if (this.locked) {
      // Losing the lock without asking means the player pressed Escape.
      if (!this.releasing && this.doc.hasFocus() && !this.doc.hidden) this.hooks.actions.tap('pause', 'mouse:lock');
      this.releasing = false;
      this.hooks.actions.releaseAll('mouse:');
    }
    this.locked = now;
  }
  reset(): void { this.drag = null; this.dx = this.dy = 0; this.hooks.actions.releaseAll('mouse:'); }
  dispose(): void {
    this.exitLock();
    this.offs.forEach((off) => off());
    this.reset();
  }
}
