import type * as THREE from 'three';
import { clamp, clamp01 } from '../../../core/math';

const CAP = 512;
/** Sideways acceleration a calm driver accepts in a bend, m/s². */
const BEND = 2.4;

export interface Projection {
  s: number;
  /** Metres to the LEFT of the line. */
  off: number;
  seg: number;
}

/** A driving line: points with the distance along it and the speed each one allows. */
export class Track {
  private x = new Float64Array(CAP);
  private y = new Float64Array(CAP);
  private z = new Float64Array(CAP);
  private s = new Float64Array(CAP);
  private v = new Float64Array(CAP);
  n = 0;

  get start(): number { return this.n ? this.s[0] : 0; }
  get end(): number { return this.n ? this.s[this.n - 1] : 0; }
  get full(): boolean { return this.n > CAP - 140; }

  clear(): void { this.n = 0; }

  /** Adds a point and slows the corner it makes. */
  push(x: number, y: number, z: number, limit: number): void {
    const n = this.n;
    if (n >= CAP) return;
    const d = n ? Math.hypot(x - this.x[n - 1], z - this.z[n - 1]) : 0;
    if (n && d < 0.3) return;
    this.x[n] = x;
    this.y[n] = y;
    this.z[n] = z;
    this.s[n] = n ? this.s[n - 1] + d : 0;
    this.v[n] = limit;
    if (n >= 2) {
      const ax = this.x[n - 1] - this.x[n - 2], az = this.z[n - 1] - this.z[n - 2], bx = x - this.x[n - 1], bz = z - this.z[n - 1];
      const turn = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz));
      if (turn > 0.04) this.v[n - 1] = Math.min(this.v[n - 1], Math.max(2.5, Math.sqrt((BEND * (this.s[n] - this.s[n - 2])) / (2 * turn))));
    }
    this.n = n + 1;
  }

  /** Unit direction of the last piece into (x, z) of `out`; false with fewer than two points. */
  heading(out: THREE.Vector3): boolean {
    const n = this.n;
    if (n < 2) return false;
    out.set(this.x[n - 1] - this.x[n - 2], 0, this.z[n - 1] - this.z[n - 2]).normalize();
    return true;
  }
  last(out: THREE.Vector3): THREE.Vector3 {
    const n = this.n - 1;
    return out.set(this.x[n], this.y[n], this.z[n]);
  }

  /** Segment holding distance `q`, walking from the hint. */
  seg(q: number, hint: number): number {
    let i = clamp(hint, 0, Math.max(0, this.n - 2));
    while (i < this.n - 2 && this.s[i + 1] < q) i++;
    while (i > 0 && this.s[i] > q) i--;
    return i;
  }

  /** Point (and unit tangent) at distance `q`. */
  at(q: number, hint: number, out: THREE.Vector3, tangent?: THREE.Vector3): number {
    const i = this.seg(q, hint), a = this.s[i], span = this.s[i + 1] - a || 1;
    const t = clamp01((q - a) / span);
    const dx = this.x[i + 1] - this.x[i], dy = this.y[i + 1] - this.y[i], dz = this.z[i + 1] - this.z[i];
    out.set(this.x[i] + dx * t, this.y[i] + dy * t, this.z[i] + dz * t);
    if (tangent) tangent.set(dx, dy, dz).divideScalar(Math.hypot(dx, dz) || 1);
    return i;
  }

  /** Highest speed at `q` that still slows in time for everything within `horizon` metres. */
  limit(q: number, hint: number, horizon: number, brake: number): number {
    let best = this.v[this.seg(q, hint)] ?? 0;
    for (let i = this.seg(q, hint) + 1; i < this.n && this.s[i] - q < horizon; i++) {
      const cap = Math.sqrt(this.v[i] * this.v[i] + 2 * brake * Math.max(0, this.s[i] - q));
      if (cap < best) best = cap;
    }
    return best;
  }

  /** Closest point of the line to (px, pz) from segment `hint` onwards, up to distance `until`. */
  project(px: number, pz: number, hint: number, until: number, out: Projection): boolean {
    let best = Infinity;
    for (let i = Math.max(0, hint); i < this.n - 1 && this.s[i] <= until; i++) {
      const ax = this.x[i], az = this.z[i], dx = this.x[i + 1] - ax, dz = this.z[i + 1] - az;
      const len = dx * dx + dz * dz || 1;
      const t = clamp01(((px - ax) * dx + (pz - az) * dz) / len);
      const ex = px - ax - dx * t, ez = pz - az - dz * t;
      const d = ex * ex + ez * ez;
      if (d >= best) continue;
      best = d;
      out.seg = i;
      out.s = this.s[i] + Math.sqrt(len) * t;
      out.off = (ex * dz - ez * dx) / Math.sqrt(len);
    }
    return best < Infinity;
  }

  /** Forgets the first `count` points; distances keep their values. */
  drop(count: number): void {
    if (count <= 0 || count >= this.n) return;
    for (const a of [this.x, this.y, this.z, this.s, this.v]) a.copyWithin(0, count, this.n);
    this.n -= count;
  }
}
