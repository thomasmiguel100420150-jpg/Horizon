import * as THREE from 'three';
import type { Vec3Like, VehicleSpec, WorldService } from '../../contracts';

const euler = new THREE.Euler(0, 0, 0, 'YXZ');

/**
 * Rotation and height for a vehicle placed at `pos`: tilted to lie on the ground under its wheels, so a car
 * left on a hill does not start with a jolt. Poses away from the ground (drops, decks in the air) stay level.
 */
export const groundPose = (world: WorldService, spec: VehicleSpec, pos: Vec3Like, heading: number, out: THREE.Quaternion): number => {
  let pitch = 0, roll = 0, y = pos.y;
  if (spec.sim === 'car' && spec.wheels.length >= 4) {
    const s = Math.sin(heading), c = Math.cos(heading);
    let front = 0, rear = 0, leftSide = 0, rightSide = 0, base = 0, track = 0, near = true;
    for (const w of spec.wheels) {
      const x = pos.x + w.x * c + w.z * s, z = pos.z - w.x * s + w.z * c;
      const h = world.surfaceHeight(x, pos.y, z);
      near &&= Math.abs(h - pos.y) < 1.2;
      if (w.z > 0) front += h / 2; else rear += h / 2;
      if (w.x > 0) leftSide += h / 2; else rightSide += h / 2;
      base = Math.max(base, Math.abs(w.z) * 2);
      track = Math.max(track, Math.abs(w.x) * 2);
    }
    if (near) {
      pitch = Math.atan2(rear - front, base);
      roll = Math.atan2(leftSide - rightSide, track);
      y = (front + rear) / 2;
    }
  }
  out.setFromEuler(euler.set(pitch, heading, roll));
  return y;
};
