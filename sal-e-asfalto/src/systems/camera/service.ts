import * as THREE from 'three';
import {
  Mask, SURFACES,
  type CameraMode, type CameraService, type Character, type Entity, type GameContext, type Shot, type Vec3Like, type Vehicle,
} from '../../contracts';
import { angleDelta, clamp, damp, smoothstep, wrapAngle } from '../../core/math';
import { Boom } from './collide';
import { Pose, viewDir } from './pose';
import { FollowRig, PITCH, PRESETS, type RigInput, type Subject } from './rig';
import { Shake } from './shake';
import { ShotRun } from './shots';

/** Narrow screens (phones held upright) widen the view so the road stays visible. */
const WIDE = 1.25, MAX_FOV = 86;
const STILL: RigInput = { lookX: 0, lookY: 0, aim: false, lookBack: false, autoCentre: false };
const headingOf = (e: Entity): number => (e.kind === 'vehicle' ? (e as Vehicle).heading : (e as Character).heading);
const widen = (fov: number, aspect: number): number =>
  aspect >= WIDE ? fov : Math.min(MAX_FOV, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * (WIDE / aspect))));

export class CameraRuntime implements CameraService {
  readonly forward = new THREE.Vector3(0, 0, 1);
  readonly right = new THREE.Vector3(-1, 0, 0);
  readonly aim = new THREE.Vector3(0, 0, 1);
  readonly position = new THREE.Vector3();
  private requested: CameraMode = 'follow';
  private shown: CameraMode = 'follow';
  private rig = new FollowRig();
  private boom = new Boom();
  private fx = new Shake();
  private shot: ShotRun | null = null;
  /** The pose on screen, the one blended from, and the one of scripted and orbiting modes. */
  private view = new Pose();
  private from = new Pose();
  private scripted = new Pose();
  /** `loose`: coming from a composed view, so walls are not considered until it arrives. */
  private blend = { time: 0, length: 0, loose: false, anchor: new THREE.Vector3() };
  private viewYaw = 0;
  private viewPitch: number = PITCH.foot;
  /** Followed entity and its last two simulation poses, for smooth drawing between steps. */
  private entity: Entity | null = null;
  private prev = new THREE.Vector3();
  private cur = new THREE.Vector3();
  private heading = { prev: 0, cur: 0 };
  private subject: Subject = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), heading: 0, kind: 'foot', height: 1.7, length: 0.6, crouch: false, swim: false };
  private input: RigInput = { lookX: 0, lookY: 0, aim: false, lookBack: false, autoCentre: false };
  private cut = true;
  private orbit = 0;
  private fallen = 0;
  private blur = 0;
  private free = { eye: new THREE.Vector3(), yaw: 0, pitch: 0 };
  private tmp = new THREE.Vector3();
  private offs: Array<() => void> = [];

  constructor(private ctx: GameContext) {
    const on = ctx.events.on.bind(ctx.events);
    const mine = (e: Entity | null | undefined): boolean => {
      const p = ctx.tryGet('player');
      return !!p && !!e && (e === p.character || e === p.vehicle);
    };
    this.offs.push(
      on('player:teleported', () => { this.cut = true; }),
      on('player:respawned', () => { this.cut = true; }),
      on('flow:changed', ({ to }) => { if (to === 'playing' && this.requested === 'title') this.requested = 'follow'; }),
      on('vehicle:impact', ({ vehicle, dv }) => { if (mine(vehicle)) this.shake(Math.min(0.7, dv / 16)); }),
      on('combat:explosion', ({ pos }) => this.shake(0.85, pos)),
      on('character:landed', ({ character, speed }) => { if (mine(character) && speed > 7) this.shake(Math.min(0.5, (speed - 6) / 14)); }),
      on('entity:damaged', ({ entity, info }) => { if (mine(entity) && info.kind !== 'vehicle' && info.amount > 4) this.shake(0.2); }),
    );
  }

  get mode(): CameraMode {
    if (this.shot) return 'cinematic';
    return this.ctx.flow.state === 'title' ? 'title' : this.requested;
  }
  get yaw(): number { return this.viewYaw; }
  set yaw(v: number) { this.rig.turn(v); this.viewYaw = wrapAngle(v); this.vectors(); }
  get pitch(): number { return this.viewPitch; }
  set pitch(v: number) { this.viewPitch = this.rig.pitch = clamp(v, -1.25, 0.85); this.vectors(); }

  shake(trauma: number, at?: Vec3Like): void {
    const near = at ? Math.max(0, 1 - Math.hypot(at.x - this.position.x, at.y - this.position.y, at.z - this.position.z) / 60) : 1;
    this.fx.add(trauma * near);
  }
  kick(up: number, side: number): void {
    this.fx.kick(up, side);
    // Part of the climb stays: the player pulls the aim back down.
    if (this.subject.kind === 'foot') this.rig.pitch = clamp(this.rig.pitch + up * 0.3, -1.25, 0.85);
    this.vectors();
  }
  punch(deg: number): void { this.fx.punch(deg); }
  reset(): void { this.cut = true; this.snapToPlayer(); }
  setMode(m: CameraMode): void {
    if (m === 'follow') this.shot = null;
    this.requested = m;
  }
  play(shots: Shot[]): { readonly done: boolean; stop(): void } {
    const run = new ShotRun(shots);
    this.shot = run;
    this.shown = 'cinematic';
    this.blend.length = 0;
    return { get done() { return run.done || run.stopped; }, stop: () => { run.stopped = true; } };
  }

  /** After physics: remember where the followed thing was and is. */
  record(): void {
    const e = this.entity;
    if (!e) return;
    this.prev.copy(this.cur);
    this.cur.copy(e.position);
    this.heading.prev = this.heading.cur;
    this.heading.cur = headingOf(e);
    // A jump this big is a teleport, not motion.
    if (this.prev.distanceToSquared(this.cur) > 100) this.prev.copy(this.cur);
  }

  /** Picks up what to follow and refreshes the drawn pose of it. False without a player. */
  private track(alpha: number): boolean {
    const player = this.ctx.tryGet('player');
    if (!player) { this.entity = null; return false; }
    const c = player.character, v = player.vehicle, e: Entity = v ?? c;
    if (e !== this.entity) this.adopt(e);
    const s = this.subject;
    s.pos.lerpVectors(this.prev, this.cur, clamp(alpha, 0, 1));
    s.vel.copy(e.velocity);
    s.heading = this.heading.prev + angleDelta(this.heading.prev, this.heading.cur) * alpha;
    s.kind = !v ? 'foot' : v.spec.sim === 'heli' ? 'heli' : 'vehicle';
    s.height = v ? v.spec.size.height : c.appearance.height;
    s.length = v ? v.spec.size.length : 0.6;
    s.crouch = !v && c.crouching;
    s.swim = c.state === 'swim';
    return true;
  }
  /** Another thing to follow (got in, got out, switched character): move over smoothly when it can. */
  private adopt(e: Entity): void {
    const was = this.entity;
    this.entity = e;
    this.prev.copy(e.position);
    this.cur.copy(e.position);
    this.heading.prev = this.heading.cur = headingOf(e);
    if (!was || this.cut) { this.cut = true; return; }
    const change = was.kind === 'character' && e.kind === 'character';
    const head = this.tmp.copy(e.position);
    head.y += 1.6;
    const walled = change && !!this.ctx.tryGet('physics')?.blocked(this.view.pivot, head, { mask: Mask.CAMERA });
    if (was.position.distanceTo(e.position) > 60 || walled) this.cut = true;
    else this.startBlend(change ? 1 : 0.6);
  }
  private startBlend(length: number, loose = false): void {
    this.from.copy(this.view);
    this.blend.time = 0;
    this.blend.length = length;
    this.blend.loose = loose;
    this.blend.anchor.copy(this.rig.anchor);
  }
  /** 0 just started .. 1 arrived. */
  private blended(): number { return this.blend.time < this.blend.length ? smoothstep(0, 1, this.blend.time / this.blend.length) : 1; }
  private snapToPlayer(): void {
    this.entity = null;
    if (!this.track(1)) return;
    this.rig.reset(this.subject);
    this.boom.reset();
    this.rig.update(0, this.subject, STILL);
    this.view.copy(this.rig.pose);
    this.viewYaw = this.view.yaw;
    this.viewPitch = this.view.pitch;
    this.vectors();
  }

  private vectors(): void {
    this.forward.set(Math.sin(this.viewYaw), 0, Math.cos(this.viewYaw));
    this.right.set(-this.forward.z, 0, this.forward.x);
    viewDir(this.viewYaw - this.fx.side, this.viewPitch + this.fx.up, this.aim);
  }

  private readInput(): void {
    const input = this.ctx.tryGet('input'), player = this.ctx.tryGet('player'), i = this.input;
    const listening = !!input && this.ctx.flow.state === 'playing' && input.context !== 'menu' && !this.ctx.tryGet('ui')?.menuOpen;
    i.lookX = listening ? input.look.x : 0;
    i.lookY = listening ? input.look.y : 0;
    i.aim = !!player && (player.character.aiming || (listening && player.controllable && input.down('aim')));
    i.lookBack = listening && input.down('lookback');
    i.autoCentre = !!input && input.device !== 'keyboard';
    if (listening && input.tapped('camera')) this.rig.preset = (this.rig.preset + 1) % PRESETS.length;
  }

  frame(dt: number, alpha: number): void {
    if (this.shot && (this.shot.stopped || (this.shot.done && this.ctx.flow.state !== 'cutscene'))) this.shot = null;
    const tracked = this.track(alpha);
    const mode = this.mode;
    if (!tracked && mode === 'follow') return;
    if (this.cut && tracked) { this.snapToPlayer(); this.blend.length = 0; }
    if (mode !== this.shown) {
      if (mode === 'free') { this.free.eye.copy(this.position); this.free.yaw = this.viewYaw; this.free.pitch = this.viewPitch; }
      // Scripted views can be far away: flying there would cross the city, so cut.
      if (this.view.pivot.distanceTo(this.subject.pos) < 80) this.startBlend(mode === 'title' || this.shown === 'title' ? 1.6 : 0.9, true);
      this.shown = mode;
    }
    this.readInput();
    const pose = this.compose(mode, dt);
    this.view.copy(pose);
    this.fall(dt);
    if (this.blend.time < this.blend.length) {
      this.blend.time += dt;
      this.view.blendFrom(this.from, this.blended());
    }
    this.viewYaw = wrapAngle(this.view.yaw);
    this.viewPitch = this.view.pitch;
    this.locate(mode, dt);
    this.fx.update(dt, this.ctx.tryGet('settings')?.data.shake ?? 1);
    this.rumble();
    this.vectors();
    this.apply();
    this.cut = false;
  }

  private compose(mode: CameraMode, dt: number): Pose {
    if (mode === 'follow') return this.rig.update(dt, this.subject, this.input);
    const p = this.scripted, s = this.subject;
    if (this.shot) { this.shot.update(dt, p); return p; }
    if (mode === 'free') return this.fly(p);
    // Title and showcase: a slow circle around the player.
    const wide = mode === 'title';
    this.orbit += this.ctx.clock.realDt * (wide ? 0.06 : 0.22);
    p.pivot.set(s.pos.x, s.pos.y + (wide ? 4 : 1.2), s.pos.z);
    p.yaw = wrapAngle(this.orbit);
    p.pitch = wide ? -0.42 : -0.12;
    p.dist = wide ? 36 : 5.5;
    p.side = 0;
    p.fov = wide ? 52 : 45;
    return p;
  }
  private fly(p: Pose): Pose {
    const input = this.ctx.tryGet('input'), f = this.free;
    if (input) {
      const dt = Math.min(0.1, this.ctx.clock.realDt), speed = (input.down('sprint') ? 36 : 12) * dt;
      f.yaw = wrapAngle(f.yaw - input.look.x);
      f.pitch = clamp(f.pitch + input.look.y, -1.45, 1.45);
      viewDir(f.yaw, f.pitch, this.tmp);
      f.eye.addScaledVector(this.tmp, input.axis('move_y') * speed);
      f.eye.x -= Math.cos(f.yaw) * input.axis('move_x') * speed;
      f.eye.z += Math.sin(f.yaw) * input.axis('move_x') * speed;
      f.eye.y += (Number(input.down('jump')) - Number(input.down('crouch'))) * speed;
    }
    viewDir(f.yaw, f.pitch, this.tmp).add(f.eye);
    p.lookFrom(f.eye, this.tmp);
    p.fov = 60;
    return p;
  }
  /** Knocked out or arrested: the view rises and turns slowly over the scene. */
  private fall(dt: number): void {
    const state = this.ctx.flow.state;
    this.fallen = state === 'down' || state === 'busted' ? this.fallen + dt : 0;
    if (!this.fallen) return;
    const k = smoothstep(0, 2.6, this.fallen), v = this.view;
    v.yaw += this.fallen * 0.12;
    v.pitch += (-0.72 - v.pitch) * k;
    v.dist += (7.5 - v.dist) * k;
    v.side *= 1 - k;
  }

  private locate(mode: CameraMode, dt: number): void {
    const v = this.view, k = this.blended();
    if (mode === 'follow' && !(this.blend.loose && k < 1)) {
      // While moving over to another subject, the sweep starts part of the way there too.
      const anchor = k < 1 ? this.tmp.lerpVectors(this.blend.anchor, this.rig.anchor, k) : this.rig.anchor;
      this.boom.place(this.ctx.tryGet('physics'), anchor, v, dt, this.position);
      const world = this.ctx.tryGet('world');
      if (world && !this.subject.swim && this.position.y < 0.35 && world.isWater(this.position.x, this.position.z)) this.position.y = 0.35;
    } else {
      // Scripted and orbiting views are composed by hand: no collision.
      viewDir(v.yaw, v.pitch, this.tmp);
      this.position.copy(v.pivot).addScaledVector(this.tmp, -v.dist);
      this.boom.reset();
    }
  }

  /** The road under the wheels, and speed, are felt in the camera. */
  private rumble(): void {
    const v = this.ctx.tryGet('player')?.vehicle;
    const speed = v ? Math.abs(v.speed) : 0;
    if (v && speed > 4) {
      for (const w of v.wheels) {
        if (!w.onGround) continue;
        this.fx.hum(Math.sqrt(SURFACES[w.surface].bumps) * smoothstep(4, 28, speed) * 0.34 + smoothstep(32, 58, speed) * 0.2);
        break;
      }
    }
    const screen = this.ctx.tryGet('render')?.screen;
    const streaks = smoothstep(30, 58, speed) * 0.55;
    if (screen && (streaks > 0 || this.blur > 0)) {
      this.blur = damp(this.blur, streaks, 6, this.ctx.clock.realDt);
      if (this.blur < 0.005) this.blur = 0;
      screen.radialBlur = this.blur;
    }
  }

  private apply(): void {
    const camera = this.ctx.tryGet('render')?.camera;
    if (!camera) return;
    const fx = this.fx;
    camera.position.copy(this.position);
    viewDir(this.viewYaw - fx.side + fx.yaw, this.viewPitch + fx.up + fx.pitch, this.tmp);
    camera.lookAt(this.tmp.add(this.position));
    camera.rotateZ(fx.roll);
    const fov = widen(this.view.fov + fx.fov, camera.aspect);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }

  dispose(): void { this.offs.forEach((off) => off()); this.offs = []; }
}
