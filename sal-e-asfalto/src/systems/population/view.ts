/** Where the player is and what they can see, so that nothing pops in or out in front of them. */
import * as THREE from 'three';
import { Mask, type GameContext, type Vec3Like } from '../../contracts';

/** Beyond this even something in front of the camera is too small to matter. */
const SIGHT = 190;
const eye = new THREE.Vector3(), target = new THREE.Vector3(), forward = new THREE.Vector3();

export class View {
  readonly focus = new THREE.Vector3();

  constructor(private readonly ctx: GameContext) {}

  update(): void {
    const at = this.ctx.tryGet('player')?.position ?? this.ctx.entities.characters().find((c) => c.isPlayer)?.position ??
      this.ctx.tryGet('render')?.camera.position;
    if (at) this.focus.copy(at);
  }

  distance(p: Vec3Like): number {
    return Math.hypot(p.x - this.focus.x, p.z - this.focus.z);
  }

  /** Outside the camera's view, behind something, or too far to notice. */
  hidden(p: Vec3Like): boolean {
    const camera = this.ctx.tryGet('render')?.camera;
    if (!camera) return this.distance(p) > 25;
    eye.copy(camera.position);
    const dx = p.x - eye.x, dz = p.z - eye.z, d = Math.hypot(dx, dz);
    if (d > SIGHT) return true;
    if (d < 6) return false;
    forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const flat = Math.hypot(forward.x, forward.z);
    if (flat > 0.2) {
      const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.2;
      if ((dx * forward.x + dz * forward.z) / (d * flat) < Math.cos(half)) return true;
    }
    target.set(p.x, p.y + 1.4, p.z);
    return this.ctx.get('physics').blocked(eye, target, { mask: Mask.GROUND });
  }
}
