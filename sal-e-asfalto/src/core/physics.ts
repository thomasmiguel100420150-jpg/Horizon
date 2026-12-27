import RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import { FIXED_DT, type Entity, type QuatLike, type Vec3Like } from '../contracts/core';
import { Groups, Mask, groups, type Impact, type PhysicsService, type QueryOptions, type RayHit, type StaticOptions } from '../contracts/physics';

const IDENTITY: QuatLike = { x: 0, y: 0, z: 0, w: 1 };
interface Bound { body: RAPIER.RigidBody; obj: THREE.Object3D; p0: THREE.Vector3; q0: THREE.Quaternion; p1: THREE.Vector3; q1: THREE.Quaternion }

let ready: Promise<void> | null = null;
export const initPhysics = (): Promise<void> => (ready ??= RAPIER.init());

/** Thin layer over Rapier: queries return THREE vectors and entities, poses are interpolated for rendering. */
export class Physics implements PhysicsService {
  readonly R = RAPIER;
  readonly world: RAPIER.World;
  readonly stats = { bodies: 0, colliders: 0, stepMs: 0 };
  private queue = new RAPIER.EventQueue(true);
  private staticBody: RAPIER.RigidBody;
  private bound = new Map<number, Bound>();
  private owners = new Map<number, Entity>();
  private impactFns = new Set<(i: Impact) => void>();
  private sensorFns = new Map<number, Set<(other: RAPIER.Collider, entered: boolean) => void>>();
  private ball = new Map<number, RAPIER.Ball>();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = FIXED_DT;
    this.staticBody = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  }

  bind(body: RAPIER.RigidBody, obj: THREE.Object3D): void {
    const t = body.translation(), r = body.rotation();
    const b: Bound = {
      body, obj,
      p0: new THREE.Vector3(t.x, t.y, t.z), q0: new THREE.Quaternion(r.x, r.y, r.z, r.w),
      p1: new THREE.Vector3(t.x, t.y, t.z), q1: new THREE.Quaternion(r.x, r.y, r.z, r.w),
    };
    this.bound.set(body.handle, b);
    obj.position.copy(b.p1); obj.quaternion.copy(b.q1);
  }
  unbind(body: RAPIER.RigidBody): void { this.bound.delete(body.handle); }
  teleport(body: RAPIER.RigidBody, pos: Vec3Like, rot?: QuatLike, keepVelocity = false): void {
    body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    if (rot) body.setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w }, true);
    if (body.isKinematic()) {
      body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
      if (rot) body.setNextKinematicRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w });
    } else if (!keepVelocity) {
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    const b = this.bound.get(body.handle);
    if (b) {
      b.p0.set(pos.x, pos.y, pos.z); b.p1.copy(b.p0);
      const r = rot ?? body.rotation();
      b.q0.set(r.x, r.y, r.z, r.w); b.q1.copy(b.q0);
      b.obj.position.copy(b.p1); b.obj.quaternion.copy(b.q1);
    }
  }

  link(c: RAPIER.Collider, e: Entity): void { this.owners.set(c.handle, e); }
  entityOf(c: RAPIER.Collider | number): Entity | null { return this.owners.get(typeof c === 'number' ? c : c.handle) ?? null; }

  private finish(desc: RAPIER.ColliderDesc, opts: StaticOptions = {}): RAPIER.Collider {
    desc.setCollisionGroups(opts.groups ?? Groups.STATIC).setFriction(opts.friction ?? 0.8).setRestitution(opts.restitution ?? 0);
    return this.world.createCollider(desc, opts.body ?? this.staticBody);
  }
  addBox(c: Vec3Like, h: Vec3Like, rot: QuatLike = IDENTITY, opts?: StaticOptions): RAPIER.Collider {
    return this.finish(RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z).setTranslation(c.x, c.y, c.z).setRotation(rot), opts);
  }
  addCylinder(c: Vec3Like, halfHeight: number, radius: number, opts?: StaticOptions): RAPIER.Collider {
    return this.finish(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(c.x, c.y, c.z), opts);
  }
  addTrimesh(v: Float32Array, i: Uint32Array, opts?: StaticOptions): RAPIER.Collider {
    // FIX_INTERNAL_EDGES (16 | 2 | 1 style flags) removes ghost bumps between triangles.
    return this.finish(RAPIER.ColliderDesc.trimesh(v, i, RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES), { groups: Groups.TERRAIN, ...opts });
  }
  removeCollider(c: RAPIER.Collider): void {
    this.owners.delete(c.handle); this.sensorFns.delete(c.handle);
    if (c.isValid()) this.world.removeCollider(c, false);
  }
  removeBody(b: RAPIER.RigidBody): void {
    if (!b.isValid()) return;
    for (let i = 0; i < b.numColliders(); i++) { const h = b.collider(i).handle; this.owners.delete(h); this.sensorFns.delete(h); }
    this.bound.delete(b.handle);
    this.world.removeRigidBody(b);
  }

  private q(opts?: QueryOptions): number { return groups(0xffff, opts?.mask ?? Mask.SOLID); }
  raycast(o: Vec3Like, d: Vec3Like, maxDist: number, opts?: QueryOptions): RayHit | null {
    const len = Math.hypot(d.x, d.y, d.z);
    if (len < 1e-9) return null;
    this.ray.origin = { x: o.x, y: o.y, z: o.z };
    this.ray.dir = { x: d.x / len, y: d.y / len, z: d.z / len };
    const h = this.world.castRayAndGetNormal(
      this.ray, maxDist, opts?.solid ?? true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.q(opts),
      opts?.excludeCollider ?? undefined, opts?.excludeBody ?? undefined, opts?.filter,
    );
    if (!h) return null;
    const t = h.timeOfImpact;
    return {
      point: new THREE.Vector3(o.x + this.ray.dir.x * t, o.y + this.ray.dir.y * t, o.z + this.ray.dir.z * t),
      normal: new THREE.Vector3(h.normal.x, h.normal.y, h.normal.z), distance: t, collider: h.collider, entity: this.entityOf(h.collider),
    };
  }
  blocked(a: Vec3Like, b: Vec3Like, opts?: QueryOptions): boolean {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return false;
    this.ray.origin = { x: a.x, y: a.y, z: a.z };
    this.ray.dir = { x: dx / len, y: dy / len, z: dz / len };
    return this.world.castRay(this.ray, len, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, groups(0xffff, opts?.mask ?? Mask.SIGHT),
      opts?.excludeCollider ?? undefined, opts?.excludeBody ?? undefined, opts?.filter) !== null;
  }
  private ballOf(r: number): RAPIER.Ball {
    let b = this.ball.get(r);
    if (!b) this.ball.set(r, (b = new RAPIER.Ball(r)));
    return b;
  }
  sphereCast(o: Vec3Like, radius: number, d: Vec3Like, maxDist: number, opts?: QueryOptions): RayHit | null {
    const len = Math.hypot(d.x, d.y, d.z);
    if (len < 1e-9) return null;
    const dir = { x: d.x / len, y: d.y / len, z: d.z / len };
    const h = this.world.castShape({ x: o.x, y: o.y, z: o.z }, IDENTITY, dir, this.ballOf(radius), 0, maxDist, opts?.solid ?? true,
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.q(opts), opts?.excludeCollider ?? undefined, opts?.excludeBody ?? undefined, opts?.filter);
    if (!h) return null;
    return {
      point: new THREE.Vector3(h.witness1.x, h.witness1.y, h.witness1.z),
      normal: new THREE.Vector3(h.normal1.x, h.normal1.y, h.normal1.z), distance: h.time_of_impact, collider: h.collider, entity: this.entityOf(h.collider),
    };
  }
  private overlap(c: Vec3Like, rot: QuatLike, shape: RAPIER.Shape, opts?: QueryOptions): RAPIER.Collider[] {
    const out: RAPIER.Collider[] = [];
    this.world.intersectionsWithShape({ x: c.x, y: c.y, z: c.z }, rot, shape, (col) => { out.push(col); return true; },
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, this.q(opts), opts?.excludeCollider ?? undefined, opts?.excludeBody ?? undefined, opts?.filter);
    return out;
  }
  overlapSphere(c: Vec3Like, r: number, opts?: QueryOptions): RAPIER.Collider[] { return this.overlap(c, IDENTITY, this.ballOf(r), opts); }
  overlapBox(c: Vec3Like, h: Vec3Like, rot: QuatLike = IDENTITY, opts?: QueryOptions): RAPIER.Collider[] {
    return this.overlap(c, rot, new RAPIER.Cuboid(h.x, h.y, h.z), opts);
  }

  pushSphere(c: Vec3Like, radius: number, impulse: number, upward = 0.35): Array<{ entity: Entity; falloff: number }> {
    const found = new Map<Entity, number>();
    const bodies = new Set<number>();
    for (const col of this.overlapSphere(c, radius, { mask: Mask.BULLET })) {
      const e = this.entityOf(col);
      const b = col.parent();
      const t = b && !b.isFixed() ? b.translation() : col.translation();
      const dx = t.x - c.x, dy = t.y - c.y, dz = t.z - c.z;
      const d = Math.max(0.5, Math.hypot(dx, dy, dz));
      const falloff = Math.max(0, 1 - (d / radius) ** 1.5);
      if (e) found.set(e, Math.max(falloff, found.get(e) ?? 0));
      if (b && b.isDynamic() && !bodies.has(b.handle)) {
        bodies.add(b.handle);
        const j = impulse * falloff;
        b.applyImpulse({ x: (dx / d) * j, y: (dy / d) * j + upward * j, z: (dz / d) * j }, true);
        b.applyTorqueImpulse({ x: (dz / d) * j * 0.25, y: 0, z: (-dx / d) * j * 0.25 }, true);
      }
    }
    return [...found].map(([entity, falloff]) => ({ entity, falloff }));
  }

  watchImpacts(c: RAPIER.Collider, minForce: number): void {
    c.setActiveEvents(c.activeEvents() | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS);
    c.setContactForceEventThreshold(minForce);
  }
  onImpact(fn: (i: Impact) => void): () => void { this.impactFns.add(fn); return () => this.impactFns.delete(fn); }
  onSensor(c: RAPIER.Collider, fn: (o: RAPIER.Collider, entered: boolean) => void): () => void {
    c.setActiveEvents(c.activeEvents() | RAPIER.ActiveEvents.COLLISION_EVENTS);
    let set = this.sensorFns.get(c.handle);
    if (!set) this.sensorFns.set(c.handle, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  }

  /** Called by the game once per fixed step. */
  step(): void {
    const t0 = performance.now();
    this.world.step(this.queue);
    this.stats.stepMs += (performance.now() - t0 - this.stats.stepMs) * 0.05;
    this.stats.bodies = this.world.bodies.len();
    this.stats.colliders = this.world.colliders.len();
    for (const b of this.bound.values()) {
      const t = b.body.translation(), r = b.body.rotation();
      b.p0.copy(b.p1); b.q0.copy(b.q1);
      b.p1.set(t.x, t.y, t.z); b.q1.set(r.x, r.y, r.z, r.w);
    }
    // Copy events out first: handlers may create or remove bodies.
    const forces: Array<[number, number, number, THREE.Vector3]> = [];
    this.queue.drainContactForceEvents((e) => {
      const f = e.totalForce();
      forces.push([e.collider1(), e.collider2(), e.totalForceMagnitude(), new THREE.Vector3(f.x, f.y, f.z)]);
    });
    const hits: Array<[number, number, boolean]> = [];
    this.queue.drainCollisionEvents((a, b, started) => { hits.push([a, b, started]); });
    if (this.impactFns.size) for (const [ha, hb, mag, dir] of forces) {
      const a = this.world.getCollider(ha), b = this.world.getCollider(hb);
      if (!a?.isValid() || !b?.isValid()) continue;
      const point = new THREE.Vector3(); const normal = new THREE.Vector3(); let n = 0;
      this.world.contactPair(a, b, (m, flipped) => {
        const nn = m.normal(); const s = flipped ? -1 : 1;
        normal.set(nn.x * s, nn.y * s, nn.z * s);
        for (let i = 0; i < m.numSolverContacts(); i++) { const p = m.solverContactPoint(i); if (p) { point.x += p.x; point.y += p.y; point.z += p.z; n++; } }
      });
      if (n) point.divideScalar(n); else { const p = (a.parent()?.isDynamic() ? a : b).translation(); point.set(p.x, p.y, p.z); }
      if (normal.lengthSq() < 0.5) normal.copy(dir).normalize();
      const hit: Impact = { colliderA: a, colliderB: b, entityA: this.entityOf(ha), entityB: this.entityOf(hb), impulse: mag * FIXED_DT, point, normal };
      for (const fn of this.impactFns) fn(hit);
    }
    for (const [ha, hb, started] of hits) {
      const fa = this.sensorFns.get(ha), fb = this.sensorFns.get(hb);
      if (fa) { const o = this.world.getCollider(hb); if (o?.isValid()) for (const fn of [...fa]) fn(o, started); }
      if (fb) { const o = this.world.getCollider(ha); if (o?.isValid()) for (const fn of [...fb]) fn(o, started); }
    }
  }
  /** Called by the game before update. */
  interpolate(alpha: number): void {
    for (const b of this.bound.values()) {
      b.obj.position.lerpVectors(b.p0, b.p1, alpha);
      b.obj.quaternion.slerpQuaternions(b.q0, b.q1, alpha);
    }
  }
}
