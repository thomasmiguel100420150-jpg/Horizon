import * as THREE from 'three';
import { factories, type BoneName, type CharacterVisual } from '../../contracts';
import { smoothstep } from '../../core/math';
import { animate } from './animate';
import type { CharacterImpl } from './character';
import type { Env } from './env';
import { Figure } from './figure';
import type { BoneTransform } from './ragdoll';
import { SEAT_DROP } from './tuning';

const bones = new Map<BoneName, BoneTransform>();
const offset = new THREE.Vector3();
const lying = new THREE.Vector3();
const turned = new THREE.Quaternion();

export const createVisual = (env: Env, c: CharacterImpl): CharacterVisual | null => {
  if (env.ctx.headless) return null;
  let visual: CharacterVisual | undefined;
  try {
    visual = factories.humanoid?.(env.ctx, c.appearance);
  } catch (err) {
    env.ctx.reportError(err, 'characters humanoid');
  }
  visual ??= new Figure(c.appearance, animate);
  env.ctx.scene.add(visual.root);
  return visual;
};

/** Where the root of a body lying as (center, rotation) goes: at its feet end. */
const feetOf = (center: THREE.Vector3, rotation: THREE.Quaternion, height: number, out: THREE.Vector3): THREE.Vector3 =>
  out.set(0, -height / 2, 0).applyQuaternion(rotation).add(center);

/** Once per rendered frame: place the figure between the last two steps and let it animate. */
export const drawCharacter = (c: CharacterImpl, dt: number, alpha: number, viewer: THREE.Vector3 | null, sight: number): void => {
  const visual = c.visual;
  if (!visual) return;
  const root = visual.root, L = c.limp;
  if (L) {
    root.quaternion.slerpQuaternions(L.q0, L.q1, alpha);
    feetOf(offset.lerpVectors(L.c0, L.c1, alpha), root.quaternion, c.appearance.height, root.position);
    if (L.rig.pose?.(alpha, bones)) {
      visual.drive(bones);
      c.posed = true;
    }
  } else {
    if (c.posed) { visual.drive(null); c.posed = false; }
    root.position.lerpVectors(c.prevPosition, c.position, alpha).add(c.smooth);
    root.quaternion.slerpQuaternions(c.prevQuaternion, c.quaternion, alpha);
    const r = c.rising;
    if (r) {
      // From how the body lay to standing.
      const u = smoothstep(0, 1, r.t);
      root.position.lerpVectors(feetOf(r.center, r.rotation, c.appearance.height, lying), root.position, u);
      root.quaternion.copy(turned.copy(r.rotation).slerp(root.quaternion, u));
    }
  }
  c.smooth.multiplyScalar(Math.exp(-18 * dt));
  const far = viewer ? root.position.distanceTo(viewer) : 0;
  root.visible = far < sight;
  if (!root.visible) return;
  visual.update(c, dt, far < 18 ? 0 : far < 45 ? 1 : 2);
  if (!c.vehicle) return;
  // Whatever the proportions of the figure, the hips belong on the seat.
  offset.set(0, 0, 0);
  for (let o: THREE.Object3D | null = visual.bone('hips'); o && o !== root; o = o.parent) {
    o.updateMatrix();
    offset.applyMatrix4(o.matrix);
  }
  offset.multiply(root.scale).applyQuaternion(root.quaternion);
  root.position.add(lying.set(0, SEAT_DROP, 0).applyQuaternion(root.quaternion)).sub(offset);
};
