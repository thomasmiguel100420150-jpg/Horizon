import * as THREE from 'three';
import { Mask, type PhysicsService } from '../../contracts';
import { damp } from '../../core/math';
import { type Pose, viewDir } from './pose';

/** Bigger than the near plane, smaller than a person, so a sweep from inside a capsule starts clear. */
const RADIUS = 0.22;
const OPTS = { mask: Mask.CAMERA };

/**
 * Places the camera of a pose without ever entering a wall: it sweeps a ball from inside the subject up
 * to the point looked at, out to the shoulder and then back. Thin things (posts, fences) are ignored.
 */
export class Boom {
  private length = Infinity;
  private dir = new THREE.Vector3();
  private step = new THREE.Vector3();
  private from = new THREE.Vector3();
  private look = new THREE.Vector3();
  private to = new THREE.Vector3();

  reset(): void { this.length = Infinity; }

  place(physics: PhysicsService | undefined, anchor: THREE.Vector3, pose: Pose, dt: number, out: THREE.Vector3): THREE.Vector3 {
    viewDir(pose.yaw, pose.pitch, this.look);
    this.from.copy(anchor);
    this.sweep(physics, pose.pivot);
    this.to.set(this.from.x - Math.cos(pose.yaw) * pose.side, this.from.y, this.from.z + Math.sin(pose.yaw) * pose.side);
    this.sweep(physics, this.to);
    this.to.copy(this.from).addScaledVector(this.look, -pose.dist);
    out.copy(this.from);
    const clear = this.sweep(physics, this.to);
    // Walls pull the camera in at once; it drifts back out slowly.
    this.length = clear < this.length ? clear : damp(this.length, clear, 3.5, dt);
    return out.addScaledVector(this.look, -this.length);
  }

  /** Moves `from` toward `to` as far as the ball can go and returns that distance. */
  private sweep(physics: PhysicsService | undefined, to: THREE.Vector3): number {
    const dir = this.dir.subVectors(to, this.from);
    const max = dir.length();
    if (max < 1e-4) return 0;
    dir.divideScalar(max);
    const hit = physics?.sphereCast(this.from, RADIUS, dir, max, OPTS);
    const travel = hit ? Math.max(0, hit.distance - 0.02) : max;
    this.from.add(this.step.copy(dir).multiplyScalar(travel));
    return travel;
  }
}
