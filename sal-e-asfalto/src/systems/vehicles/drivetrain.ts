import type { VehicleSpec } from '../../contracts';
import { clamp, clamp01, damp, lerp } from '../../core/math';

const EFFICIENCY = 0.88;
const RHO = 1.225;
export const ROLLING = 0.013;

/** Torque shape over rpm / redline. */
const CURVE: [number, number][] = [[0, 0.62], [0.15, 0.76], [0.35, 0.93], [0.55, 1], [0.75, 0.97], [0.9, 0.88], [1, 0.76]];
const DIESEL: [number, number][] = [[0, 0.7], [0.2, 0.92], [0.35, 1], [0.6, 0.97], [0.8, 0.86], [1, 0.66]];

const curveAt = (curve: [number, number][], x: number): number => {
  let i = 1;
  while (i < curve.length - 1 && x > curve[i][0]) i++;
  const [x0, y0] = curve[i - 1], [x1, y1] = curve[i];
  return lerp(y0, y1, clamp01((x - x0) / (x1 - x0)));
};

export interface DriveInput {
  /** +1 forwards, -1 reverse, 0 no drive wanted. */
  dir: -1 | 0 | 1;
  /** Accelerator 0..1. */
  pedal: number;
  /** Ground speed along the car, m/s. */
  speed: number;
  /** Surface speed of the driven wheels (higher than `speed` when they spin). */
  wheelSpeed: number;
  running: boolean;
  grounded: boolean;
  /** Upgrade multiplier for torque and power. */
  tune: number;
}

/** Engine plus automatic gearbox. After `step`, `force` and `braking` are totals at the driven wheels, in newtons. */
export class Drivetrain {
  gear = 0;
  rpm = 0;
  /** Signed drive force (negative in reverse). */
  force = 0;
  /** Engine braking force, always positive. */
  braking = 0;
  /** Drag area, lowered if the engine could not otherwise reach the listed top speed. */
  readonly cda: number;
  private readonly final: number;
  private readonly curve: [number, number][];
  private readonly reverseTop: number;
  private shiftLeft = 0;

  constructor(private readonly spec: VehicleSpec, private readonly radius: number) {
    const { engine, topSpeed, gears, mass } = spec;
    this.curve = engine.sound === 'diesel' ? DIESEL : CURVE;
    const topRpm = this.wheelRpm(topSpeed) * gears[gears.length - 1] * spec.finalDrive;
    this.final = spec.finalDrive * Math.min(1, (0.93 * engine.redline) / topRpm);
    this.reverseTop = Math.min(12, topSpeed * 0.25);
    const rolling = ROLLING * mass * 9.81;
    const available = this.fullForce(topSpeed, gears.length, 1);
    this.cda = Math.min(spec.aero.cda, Math.max(0, (available / 1.15 - rolling) / (0.5 * RHO * topSpeed ** 2)));
  }

  reset(): void { this.gear = 0; this.rpm = 0; this.force = 0; this.braking = 0; this.shiftLeft = 0; }

  private wheelRpm(speed: number): number { return (Math.abs(speed) / this.radius) * (30 / Math.PI); }
  private ratio(gear: number): number { return (gear < 0 ? this.spec.gears[0] * 0.9 : this.spec.gears[gear - 1] ?? 0) * this.final; }
  private torque(rpm: number, tune: number): number {
    const { torque, kw, redline } = this.spec.engine;
    if (rpm > redline) return 0;
    return Math.min(torque * curveAt(this.curve, rpm / redline), (kw * 1000) / Math.max(1, rpm * (Math.PI / 30))) * tune;
  }
  private fullForce(speed: number, gear: number, tune: number): number {
    const ratio = this.ratio(gear);
    return (this.torque(Math.max(this.spec.engine.idle, this.wheelRpm(speed) * ratio), tune) * ratio * EFFICIENCY) / this.radius;
  }

  private shift(i: DriveInput): void {
    if (i.dir < 0) { this.gear = -1; return; }
    if (i.dir === 0) { if (this.gear < 0 && Math.abs(i.speed) < 0.5) this.gear = 0; return; }
    if (this.gear <= 0) this.gear = 1;
    if (this.shiftLeft > 0 || !i.grounded) return;
    const { redline } = this.spec.engine;
    const rpm = this.wheelRpm(i.speed) * this.ratio(this.gear);
    if (this.gear < this.spec.gears.length && rpm > redline * lerp(0.5, 0.93, i.pedal)) {
      this.gear++; this.shiftLeft = 0.45;
    } else if (this.gear > 1) {
      const lower = rpm * (this.ratio(this.gear - 1) / this.ratio(this.gear));
      const kickdown = i.pedal > 0.85 && lower < redline * 0.82
        && this.fullForce(i.speed, this.gear - 1, i.tune) > this.fullForce(i.speed, this.gear, i.tune) * 1.12;
      if (rpm < redline * lerp(0.22, 0.4, i.pedal) || kickdown) { this.gear--; this.shiftLeft = 0.45; }
    }
  }

  step(dt: number, i: DriveInput): void {
    this.shiftLeft = Math.max(0, this.shiftLeft - dt);
    this.force = 0;
    this.braking = 0;
    const { idle, redline, torque } = this.spec.engine;
    if (!i.running) { this.gear = 0; this.rpm = damp(this.rpm, 0, 6, dt); return; }
    this.shift(i);
    const ratio = this.ratio(this.gear || 1);
    const geared = this.gear ? this.wheelRpm(i.wheelSpeed) * ratio : 0;
    // Clutch slip: pulling away, the engine may sit well above the wheels.
    const launch = i.pedal * redline * (this.gear === 0 || Math.abs(this.gear) === 1 ? 0.45 : 0);
    const target = Math.min(redline, Math.max(idle + (this.gear === 0 ? i.pedal * redline * 0.5 : 0), geared, launch));
    this.rpm = damp(this.rpm, target, 14, dt);
    if (this.gear === 0) return;

    if (i.pedal > 0) {
      const limit = i.dir < 0 ? this.reverseTop : this.spec.topSpeed * (1 + (i.tune - 1) * 0.3);
      // Electronic limiter: holds the listed top speed whatever the gearing allows.
      const fade = clamp((limit * 1.015 - Math.abs(i.speed)) / (limit * 0.05), 0, 1);
      const cut = this.shiftLeft > 0.33 ? 0.25 : 1;
      const at = Math.max(idle, this.wheelRpm(i.wheelSpeed) * ratio, launch);
      this.force = Math.sign(i.dir) * i.pedal * fade * cut * ((this.torque(at, i.tune) * ratio * EFFICIENCY) / this.radius);
    } else {
      this.braking = (torque * 0.16 * clamp01((geared - idle) / redline + 0.2) * ratio) / this.radius;
    }
  }
}
