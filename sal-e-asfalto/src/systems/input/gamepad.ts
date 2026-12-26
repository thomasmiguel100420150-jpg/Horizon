import type { ActionId } from '../../contracts';
import { padMap } from './bindings';
import type { DeviceHooks } from './devices';

/** The part of the Gamepad object that is read (standard mapping). */
export interface PadLike {
  connected: boolean;
  mapping: string;
  buttons: ReadonlyArray<{ pressed: boolean; value: number }>;
  axes: ReadonlyArray<number>;
}
/** Sticks rest inside this radius; the outer value is what a worn stick still reaches. */
const DEAD = 0.18, FULL = 0.95;

export class Pad {
  lx = 0; ly = 0; rx = 0; ry = 0; lt = 0; rt = 0; lb = 0; rb = 0;
  private held = new Map<number, readonly ActionId[]>();
  private flick = { x: 0, y: 0 };

  poll(hooks: DeviceHooks, pads: ReadonlyArray<PadLike | null>): void {
    const pad = pads.find((p) => p?.connected && p.mapping === 'standard') ?? pads.find((p) => p?.connected);
    if (!pad) { this.reset(hooks); return; }
    let active = false;
    const map = padMap(hooks.context());
    for (let i = 0; i < pad.buttons.length; i++) {
      const b = pad.buttons[i], on = b.pressed || b.value > 0.4;
      const was = this.held.get(i);
      // A held button keeps the meaning it had when pressed, even if the context changes under it.
      if (on && !was) {
        const ids = map[i] ?? [];
        this.held.set(i, ids);
        for (const id of ids) hooks.actions.press(id, `pad:${i}`);
        active = true;
      } else if (!on && was) {
        for (const id of was) hooks.actions.release(id, `pad:${i}`);
        this.held.delete(i);
      }
    }
    [this.lx, this.ly] = stick(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    [this.rx, this.ry] = stick(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    this.lt = trigger(pad.buttons[6]?.value ?? 0);
    this.rt = trigger(pad.buttons[7]?.value ?? 0);
    this.lb = pad.buttons[4]?.pressed ? 1 : 0;
    this.rb = pad.buttons[5]?.pressed ? 1 : 0;
    this.navigate(hooks, 'x', this.lx, 'left', 'right');
    this.navigate(hooks, 'y', this.ly, 'up', 'down');
    if (active || Math.hypot(this.lx, this.ly) > 0.35 || Math.hypot(this.rx, this.ry) > 0.35 || this.rt > 0.3 || this.lt > 0.3) hooks.used('gamepad');
  }
  /** A flick of the left stick moves through menus like the d-pad. */
  private navigate(hooks: DeviceHooks, axis: 'x' | 'y', v: number, neg: ActionId, pos: ActionId): void {
    const now = Math.abs(v) > 0.6 ? Math.sign(v) : Math.abs(v) < 0.4 ? 0 : this.flick[axis];
    if (now === this.flick[axis]) return;
    if (this.flick[axis]) hooks.actions.release(this.flick[axis] < 0 ? neg : pos, `pad:stick-${axis}`);
    if (now) hooks.actions.press(now < 0 ? neg : pos, `pad:stick-${axis}`);
    this.flick[axis] = now;
  }
  reset(hooks: DeviceHooks): void {
    if (this.held.size || this.flick.x || this.flick.y) hooks.actions.releaseAll('pad:');
    this.held.clear();
    this.flick.x = this.flick.y = 0;
    this.lx = this.ly = this.rx = this.ry = this.lt = this.rt = this.lb = this.rb = 0;
  }
}

/** Radial dead zone, rescaled so movement starts from zero at its edge. */
const stick = (x: number, y: number): [number, number] => {
  const m = Math.hypot(x, y);
  if (m <= DEAD) return [0, 0];
  const s = Math.min(1, (m - DEAD) / (FULL - DEAD)) / m;
  return [x * s, y * s];
};
const trigger = (v: number): number => (v <= 0.06 ? 0 : Math.min(1, (v - 0.06) / 0.89));
