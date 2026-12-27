import * as THREE from 'three';
import type { Shot, Vec3Like } from '../../contracts';
import { headingOfQuat, lerp, smoothstep } from '../../core/math';
import type { Pose } from './pose';

/** Plays scripted shots one after another, easing each from its start to its end. */
export class ShotRun {
  done: boolean;
  stopped = false;
  private index = 0;
  private time = 0;
  private eye = new THREE.Vector3();
  private at = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  constructor(private shots: readonly Shot[]) { this.done = shots.length === 0; }

  update(dt: number, pose: Pose): void {
    if (!this.shots.length) return;
    this.time += dt;
    let shot = this.shots[this.index];
    while (this.time >= shot.seconds && this.index < this.shots.length - 1) {
      this.time -= shot.seconds;
      shot = this.shots[++this.index];
    }
    this.done = this.index === this.shots.length - 1 && this.time >= shot.seconds;
    const k = smoothstep(0, 1, shot.seconds > 0 ? this.time / shot.seconds : 1);
    this.point(shot, shot.from, shot.to ?? shot.from, k, this.eye);
    this.point(shot, shot.look, shot.lookTo ?? shot.look, k, this.at);
    pose.lookFrom(this.eye, this.at);
    pose.fov = shot.fov ?? 50;
  }

  /** With `follow`, shot points are in the entity's frame: +z ahead of it, +x to its left. */
  private point(shot: Shot, a: Vec3Like, b: Vec3Like, k: number, out: THREE.Vector3): void {
    out.set(lerp(a.x, b.x, k), lerp(a.y, b.y, k), lerp(a.z, b.z, k));
    const e = shot.follow;
    if (!e) return;
    const h = headingOfQuat(e.quaternion), s = Math.sin(h), c = Math.cos(h);
    this.tmp.copy(out);
    out.set(e.position.x + this.tmp.x * c + this.tmp.z * s, e.position.y + this.tmp.y, e.position.z - this.tmp.x * s + this.tmp.z * c);
  }
}
