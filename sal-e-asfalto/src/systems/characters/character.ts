import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import {
  archetypes, weaponSpecs, type Character, type CharacterAppearance, type CharacterIntent, type CharacterState, type CharacterVisual,
  type DamageInfo, type Faction, type GestureId, type SpawnCharacterOptions, type Vec3Like, type Vehicle,
} from '../../contracts';
import { tr, type LText } from '../../core/i18n';
import { clamp, quatOfHeading } from '../../core/math';
import { cancelBoarding, enterVehicle, exitVehicle, leaveSeat, type Boarding } from './boarding';
import type { Climb } from './climb';
import { BODY_GROUPS, floorBelow, type Env } from './env';
import { damage, heal, revive } from './health';
import { defaultLook } from './looks';
import { goLimp, type Limp, type Rising } from './ragdoll';
import { CLEARANCE, CROUCH_HEIGHT, RADIUS, SEAT_DROP, SKIN } from './tuning';

interface Motion {
  /** Own horizontal velocity, without what the floor or a bump adds. */
  vx: number;
  vz: number;
  vy: number;
  airTime: number;
  coyote: number;
  buffer: number;
  jumped: boolean;
  /** Feet height and speed when the last jump started. */
  takeoff: number;
  takeoffSpeed: number;
  /** Highest point of the current fall. */
  peak: number;
  /** Normal of the floor underfoot, and whether only the rim of a ledge holds the feet. */
  floor: THREE.Vector3;
  edge: boolean;
  /** Velocity added by vehicles and bumps, fading fast. */
  push: THREE.Vector2;
  /** Moving thing under the feet, and where on it they are. */
  platform: RAPIER.RigidBody | null;
  local: THREE.Vector3;
  yaw: number;
  winded: boolean;
  /** Seconds since the last sprint. */
  rested: number;
  far: boolean;
  /** Metres since the last footstep. */
  stride: number;
  /** A vehicle that cannot hit this person for a moment. */
  spare: Vehicle | null;
  spareUntil: number;
}

const newIntent = (): CharacterIntent => ({
  moveX: 0, moveZ: 0, pace: 1, jump: false, melee: false, reload: false, crouch: false, aim: false, fire: false, lookX: 0, lookY: 0, lookZ: 1,
});

export class CharacterImpl implements Character {
  readonly kind = 'character' as const;
  readonly id: number;
  readonly isPlayer: boolean;
  readonly archetype: string;
  readonly name: LText | null;
  readonly tags: Set<string>;
  faction: Faction;
  alive = true;
  health: number;
  maxHealth: number;
  armor: number;
  stamina = 1;
  invulnerable = false;
  persistent: boolean;
  weapon: string;
  readonly ammo = new Map<string, { mag: number; reserve: number }>();

  readonly position = new THREE.Vector3();
  readonly quaternion = new THREE.Quaternion();
  readonly velocity = new THREE.Vector3();
  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  readonly intent = newIntent();
  state: CharacterState = 'ground';
  heading: number;
  grounded = true;
  speed = 0;
  crouching = false;
  aiming = false;
  vehicle: Vehicle | null = null;
  seat = -1;
  gesture: GestureId | null = null;
  gestureEnds = Infinity;
  visual: CharacterVisual | null = null;
  speech: { text: string; until: number } | null = null;
  private readonly voice: number;

  readonly motion: Motion;
  boarding: Boarding | null = null;
  climbing: Climb | null = null;
  limp: Limp | null = null;
  rising: Rising | null = null;
  lastHurt = -Infinity;
  disposed = false;
  /** A ragdoll rig is posing the bones of the visual. */
  posed = false;

  /** Pose at the previous fixed step, for drawing between steps. */
  readonly prevPosition = new THREE.Vector3();
  readonly prevQuaternion = new THREE.Quaternion();
  /** Draw-only offset that softens snaps such as stepping up. */
  readonly smooth = new THREE.Vector3();
  private look: CharacterAppearance;

  constructor(readonly env: Env, opts: SpawnCharacterOptions) {
    const def = archetypes.tryGet(opts.archetype ?? 'civilian');
    this.id = env.ctx.entities.allocId();
    this.isPlayer = opts.isPlayer ?? false;
    this.archetype = opts.archetype ?? (this.isPlayer ? 'player' : 'civilian');
    this.name = opts.name ?? null;
    this.tags = new Set(opts.tags);
    this.faction = opts.faction ?? def?.faction ?? (this.isPlayer ? 'player' : 'civilian');
    this.maxHealth = opts.health ?? def?.health ?? 100;
    this.health = this.maxHealth;
    this.armor = opts.armor ?? 0;
    this.persistent = opts.persistent ?? this.isPlayer;
    this.weapon = opts.weapon ?? def?.weapon ?? 'fists';
    if (this.weapon !== 'fists') this.give(this.weapon);
    const random = env.rng.fork(this.id);
    this.look = { ...(def?.look(() => random.next()) ?? defaultLook(random)), ...opts.appearance };
    this.voice = def?.voice ?? random.range(110, 230);

    this.heading = opts.heading ?? 0;
    quatOfHeading(this.heading, this.quaternion);
    this.prevQuaternion.copy(this.quaternion);
    this.position.set(opts.pos.x, opts.pos.y + SKIN, opts.pos.z);
    this.prevPosition.copy(this.position);
    const { R, world } = env;
    this.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(this.position.x, this.position.y, this.position.z));
    this.collider = world.createCollider(
      R.ColliderDesc.capsule((this.look.height - CLEARANCE) / 2 - RADIUS, RADIUS)
        .setTranslation(0, (this.look.height + CLEARANCE) / 2, 0).setCollisionGroups(BODY_GROUPS).setFriction(0),
      this.body,
    );
    env.phys.link(this.collider, this);
    this.motion = {
      vx: 0, vz: 0, vy: 0, airTime: 0, coyote: 0, buffer: 0, jumped: false, takeoff: this.position.y, takeoffSpeed: 0, peak: this.position.y,
      floor: new THREE.Vector3(0, 1, 0), edge: false,
      push: new THREE.Vector2(), platform: null, local: new THREE.Vector3(), yaw: 0, winded: false, rested: 1, far: false, stride: 0, spare: null, spareUntil: 0,
    };
  }

  get object3d(): THREE.Object3D | null { return this.visual?.root ?? null; }
  get appearance(): CharacterAppearance { return this.look; }
  set appearance(a: CharacterAppearance) {
    this.look = a;
    this.resize();
    this.visual?.setAppearance(a);
  }
  setAppearance(a: CharacterAppearance): void { this.appearance = a; }

  /** Current capsule height. */
  get height(): number { return this.crouching ? CROUCH_HEIGHT : this.look.height; }
  resize(): void {
    this.collider.setHalfHeight((this.height - CLEARANCE) / 2 - RADIUS);
    this.collider.setTranslationWrtParent({ x: 0, y: (this.height + CLEARANCE) / 2, z: 0 });
  }

  setHeading(h: number): void {
    this.heading = h;
    quatOfHeading(h, this.quaternion);
  }
  face(heading: number): void {
    this.setHeading(heading);
    this.prevQuaternion.copy(this.quaternion);
  }

  /** Puts the feet at (x, y, z) at once, with nothing carried over from the old place. */
  place(x: number, y: number, z: number): void {
    this.position.set(x, y, z);
    this.prevPosition.copy(this.position);
    this.smooth.set(0, 0, 0);
    this.body.setTranslation(this.position, true);
    this.body.setNextKinematicTranslation(this.position);
    this.env.world.propagateModifiedBodyPositionsToColliders();
    const m = this.motion;
    m.vx = m.vz = m.vy = 0;
    m.push.set(0, 0);
    m.platform = null;
    m.floor.set(0, 1, 0);
    m.edge = false;
    m.airTime = 0;
    m.jumped = false;
    m.peak = y;
    this.velocity.set(0, 0, 0);
    this.speed = 0;
  }

  teleport(pos: Vec3Like, heading?: number): void {
    if (this.disposed) return;
    cancelBoarding(this);
    if (this.vehicle) leaveSeat(this.env, this);
    this.limp?.rig.dispose();
    this.limp = this.rising = this.climbing = null;
    this.collider.setEnabled(true);
    this.face(heading ?? this.heading);
    const floor = floorBelow(this.env, pos.x, pos.y + 0.5, pos.z, 1, this.body);
    this.place(pos.x, (floor ?? pos.y) + SKIN, pos.z);
    this.grounded = floor !== null;
    if (this.alive) this.state = this.grounded ? 'ground' : 'air';
    else goLimp(this.env, this, 0);
  }

  eye(out: THREE.Vector3): THREE.Vector3 {
    if (this.limp) return out.set(0, this.look.height / 2 - 0.15, 0).applyQuaternion(this.limp.q1).add(this.limp.c1);
    const up = this.vehicle ? SEAT_DROP + 0.72 : this.height - 0.13;
    return out.copy(this.position).setY(this.position.y + up);
  }

  enter(v: Vehicle, seat?: number, opts?: { instant?: boolean; steal?: boolean }): boolean {
    return !this.disposed && enterVehicle(this.env, this, v, seat, opts);
  }
  exit(opts?: { instant?: boolean; bail?: boolean }): void {
    if (!this.disposed) exitVehicle(this.env, this, opts);
  }
  ragdoll(seconds: number, impulse?: Vec3Like): void {
    if (!this.disposed) goLimp(this.env, this, seconds, { impulse });
  }
  playGesture(id: GestureId | null, opts?: { seconds?: number }): void {
    this.gesture = id;
    this.gestureEnds = opts?.seconds ? this.env.ctx.clock.time + opts.seconds : Infinity;
  }
  say(text: LText, seconds = 3): void {
    if (this.disposed) return;
    const line = tr(text);
    this.speech = { text: line, until: this.env.ctx.clock.time + seconds };
    this.env.ctx.tryGet('audio')?.babble(this.voice, line, { at: this.position, bus: 'voice' });
  }
  give(weapon: string, rounds?: number): void {
    const spec = weaponSpecs.tryGet(weapon);
    const mag = spec?.mag ?? 0;
    const total = rounds ?? mag * 3;
    const held = this.ammo.get(weapon);
    if (held) held.reserve += total;
    else this.ammo.set(weapon, { mag: clamp(total, 0, mag), reserve: Math.max(0, total - mag) });
    if (this.weapon === 'fists') this.weapon = weapon;
  }
  heal(hp: number): void { heal(this, hp); }
  revive(hp?: number): void { revive(this, hp); }
  applyDamage(info: DamageInfo): void {
    if (!this.disposed) damage(this.env, this, info);
  }

  dispose(): void {
    if (this.disposed) return;
    cancelBoarding(this);
    if (this.vehicle) leaveSeat(this.env, this);
    this.disposed = true;
    this.speech = null;
    this.limp?.rig.dispose();
    this.limp = null;
    this.env.phys.removeBody(this.body);
    this.visual?.root.removeFromParent();
    this.visual?.dispose();
    this.visual = null;
    const i = this.env.list.indexOf(this);
    if (i >= 0) this.env.list.splice(i, 1);
    this.env.ctx.entities.remove(this);
  }
}
