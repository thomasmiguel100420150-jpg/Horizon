import * as THREE from 'three';
import { angleDelta, lerp } from '../../core/math';

/** A camera described by what it looks at: it sits `dist` behind `pivot`, `side` metres to the right. */
export class Pose {
  readonly pivot = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  dist = 4;
  side = 0;
  fov = 60;

  copy(p: Pose): this {
    this.pivot.copy(p.pivot);
    this.yaw = p.yaw; this.pitch = p.pitch; this.dist = p.dist; this.side = p.side; this.fov = p.fov;
    return this;
  }
  /** Turns this pose into a mix that started at `from`: 0 = from, 1 = unchanged. */
  blendFrom(from: Pose, k: number): this {
    this.pivot.lerpVectors(from.pivot, this.pivot, k);
    this.yaw = from.yaw + angleDelta(from.yaw, this.yaw) * k;
    this.pitch = lerp(from.pitch, this.pitch, k);
    this.dist = lerp(from.dist, this.dist, k);
    this.side = lerp(from.side, this.side, k);
    this.fov = lerp(from.fov, this.fov, k);
    return this;
  }
  /** The pose of a camera at `eye` looking at `target`. */
  lookFrom(eye: THREE.Vector3, target: THREE.Vector3): this {
    const dx = target.x - eye.x, dy = target.y - eye.y, dz = target.z - eye.z;
    this.pivot.copy(target);
    this.dist = Math.max(0.01, Math.hypot(dx, dy, dz));
    this.yaw = Math.atan2(dx, dz);
    this.pitch = Math.asin(dy / this.dist);
    this.side = 0;
    return this;
  }
}

/** Unit vector of a view direction. */
export const viewDir = (yaw: number, pitch: number, out: THREE.Vector3): THREE.Vector3 =>
  out.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
