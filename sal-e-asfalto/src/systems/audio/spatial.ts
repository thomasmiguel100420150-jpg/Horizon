/** Where the ears are, and what that does to a sound at some point. */
import * as THREE from 'three';
import type { GameContext, Vec3Like } from '../../contracts';
import { clamp } from '../../core/math';

export class Listener {
  readonly position = new THREE.Vector3();
  readonly right = new THREE.Vector3(-1, 0, 0);
  readonly velocity = new THREE.Vector3();
  private focus: THREE.Vector3 | null = null;

  update(ctx: GameContext): void {
    const camera = ctx.tryGet('camera'), player = ctx.tryGet('player');
    this.focus = player?.position ?? null;
    if (camera) {
      this.position.copy(camera.position);
      this.right.copy(camera.right);
    } else if (player) this.position.copy(player.position);
    if (player) this.velocity.copy(player.velocity);
    else this.velocity.set(0, 0, 0);
  }

  /** Metres to the ears. The player counts too, so their own noises stay loud when the camera is far back. */
  distance(at: Vec3Like): number {
    const d = Math.hypot(at.x - this.position.x, at.y - this.position.y, at.z - this.position.z);
    const f = this.focus;
    return f ? Math.min(d, Math.hypot(at.x - f.x, at.y - f.y, at.z - f.z) + 3) : d;
  }

  /** -1 left .. 1 right. Close sounds stay near the middle. */
  pan(at: Vec3Like): number {
    const dx = at.x - this.position.x, dz = at.z - this.position.z;
    return clamp((dx * this.right.x + dz * this.right.z) / Math.max(8, Math.hypot(dx, dz)), -1, 1) * 0.8;
  }
}

/** 1 within `near`, falling off like a real source and reaching 0 at `far`. */
export const distanceGain = (d: number, near: number, far: number): number =>
  d <= near ? 1 : d >= far ? 0 : (near / (near + (d - near) * 0.6)) * Math.min(1, (far - d) / ((far - near) * 0.35));
