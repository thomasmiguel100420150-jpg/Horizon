import type RAPIER from '@dimforge/rapier3d-simd-compat';
import { Groups, type PhysicsService, type VehicleSpec, type Vec3Like, type QuatLike } from '../../contracts';
import { bodyShape } from './shape';

/** Box in vehicle space: y and z extents, width, corner radius. */
interface Hull { y0: number; y1: number; z0: number; z1: number; width: number; round: number }

const hullsOf = (spec: VehicleSpec): Hull[] => {
  const { width: w, height: h, length: l } = spec.size;
  switch (spec.sim) {
    case 'car': {
      const s = bodyShape(spec);
      return [
        { y0: s.clearance, y1: s.belt, z0: -l / 2, z1: l / 2, width: w * 0.98, round: 0.13 },
        { y0: s.belt - 0.15, y1: h, z0: s.rear + 0.04, z1: (s.cowl + s.roofFront) / 2, width: w * 0.82, round: 0.16 },
      ];
    }
    case 'boat': return [{ y0: -h * 0.3, y1: h * 0.5, z0: -l / 2, z1: l / 2, width: w, round: 0.2 }];
    case 'bike': return [{ y0: 0.34, y1: h * 0.85, z0: -l * 0.4, z1: l * 0.4, width: w * 0.55, round: 0.1 }];
    default: return [{ y0: 0.3, y1: h * 0.85, z0: -l / 2, z1: l / 2, width: w * 0.75, round: 0.2 }];
  }
};

export interface Chassis { body: RAPIER.RigidBody; colliders: RAPIER.Collider[] }

/** Rigid body with its origin on the ground under the vehicle; mass comes from the spec alone. */
export const createChassis = (physics: PhysicsService, spec: VehicleSpec, pos: Vec3Like, rot: QuatLike): Chassis => {
  const { R, world } = physics;
  const { width: w, height: h, length: l } = spec.size;
  const k = spec.mass / 12;
  // Extra roll inertia keeps the car from tipping on every kerb.
  const inertia = { x: k * (h * h + l * l), y: k * (w * w + l * l), z: k * (w * w + h * h) * 1.35 };
  const body = world.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(pos.x, pos.y, pos.z)
    .setRotation(rot)
    .setAdditionalMassProperties(spec.mass, spec.com, inertia, { x: 0, y: 0, z: 0, w: 1 })
    .setAngularDamping(0.05)
    .setCcdEnabled(true));
  const colliders = hullsOf(spec).map((b) => {
    const round = Math.min(b.round, (b.y1 - b.y0) / 2 - 0.02, b.width / 2 - 0.02);
    const desc = R.ColliderDesc.roundCuboid(b.width / 2 - round, (b.y1 - b.y0) / 2 - round, (b.z1 - b.z0) / 2 - round, round)
      .setTranslation(0, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2)
      .setDensity(0)
      // Slippery and dull: scraping a wall or a kerb should slide, not stick or bounce.
      .setFriction(0.25)
      .setFrictionCombineRule(R.CoefficientCombineRule.Min)
      .setRestitution(0.08)
      .setCollisionGroups(Groups.VEHICLE);
    return world.createCollider(desc, body);
  });
  body.recomputeMassPropertiesFromColliders();
  return { body, colliders };
};
