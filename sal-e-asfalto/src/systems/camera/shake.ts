import { clamp01, damp, noise2 } from '../../core/math';

/** Trauma shake, weapon kick and field-of-view punch: all additive, all fade by themselves. */
export class Shake {
  private trauma = 0;
  private rumble = 0;
  private time = 0;
  /** Weapon kick still on the view, radians. */
  up = 0; side = 0;
  /** Extra field of view, degrees. */
  fov = 0;
  /** Offsets of this frame. */
  yaw = 0; pitch = 0; roll = 0;

  add(trauma: number): void { this.trauma = clamp01(this.trauma + trauma); }
  /** A shake that lasts only while it is called every frame: engine and road. */
  hum(amount: number): void { this.rumble = Math.max(this.rumble, amount); }
  kick(up: number, side: number): void { this.up += up; this.side += side; }
  punch(deg: number): void { this.fov += deg; }
  reset(): void { this.trauma = this.rumble = this.up = this.side = this.fov = this.yaw = this.pitch = this.roll = 0; }

  update(dt: number, strength: number): void {
    this.time += dt;
    const amount = (Math.max(this.trauma, this.rumble) ** 2) * strength, t = this.time * 19;
    this.yaw = (noise2(t, 0.5, 1) - 0.5) * 0.09 * amount;
    this.pitch = (noise2(t, 7.5, 2) - 0.5) * 0.08 * amount;
    this.roll = (noise2(t, 13.5, 3) - 0.5) * 0.07 * amount;
    this.trauma = Math.max(0, this.trauma - 1.5 * dt);
    this.rumble = 0;
    this.up = damp(this.up, 0, 9, dt);
    this.side = damp(this.side, 0, 9, dt);
    this.fov = damp(this.fov, 0, 6, dt);
  }
}
