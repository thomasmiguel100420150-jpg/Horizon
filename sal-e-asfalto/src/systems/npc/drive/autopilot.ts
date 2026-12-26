/**
 * Drives one vehicle along the lanes: follows its line, keeps its distance, stops for lights, gives way at
 * junctions and works round whatever will not move. `drive` steers a physical car through its controls;
 * `glide` slides a far one along the line for next to nothing.
 */
import * as THREE from 'three';
import type { Character, DrivePlan, Entity, GameContext, RoadEdge, SignalService, Vehicle, WorldService } from '../../../contracts';
import { clamp, lerp, smoothstep } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import { Junctions } from './junctions';
import { deadStates, endNode, laneFor, pickExit, turnOf, type Step } from './route';
import { Track, type Projection } from './track';

export interface DriveEnv {
  ctx: GameContext;
  world: WorldService;
  signals: SignalService | undefined;
  rng: Rng;
  junctions: Junctions;
  dead: Uint8Array;
  pilots: Map<number, Autopilot>;
}

const envs = new WeakMap<GameContext, DriveEnv>();
export const driveEnv = (ctx: GameContext): DriveEnv => {
  let env = envs.get(ctx);
  if (!env) {
    const world = ctx.get('world');
    envs.set(ctx, (env = {
      ctx, world, signals: ctx.tryGet('signals'), rng: ctx.rng.fork('drivers'), junctions: new Junctions(),
      dead: deadStates(world.graph), pilots: new Map(),
    }));
  }
  return env;
};

const ACCEL = 2.2, BRAKE = 2.8, HEADWAY = 1.1, MIN_GAP = 2.2;
/** How far the line is kept built in front of the car. */
const AHEAD = 90;
const SCAN_EVERY = 6;
const DEG = Math.PI / 180;

export type Wait = 'none' | 'signal' | 'junction' | 'traffic';
export interface LanePose { edge: RoadEdge; dir: 1 | -1; lane: number; s: number }

interface Leg { step: Step; lane: number; to: number }
/** A junction on the line: where to stop, and where it is behind us. */
interface Stop { at: number; exit: number; node: number; edge: number; left: boolean; done: boolean }

const p = new THREE.Vector3(), q = new THREE.Vector3(), tan = new THREE.Vector3(), tan2 = new THREE.Vector3(), aim = new THREE.Vector3();
const euler = new THREE.Euler(0, 0, 0, 'YXZ'), quat = new THREE.Quaternion();
const proj: Projection = { s: 0, off: 0, seg: 0 };
const near: Entity[] = [];
const centre = { x: 0, y: 0, z: 0 };

export class Autopilot {
  readonly track = new Track();
  s = 0;
  private seg = 0;
  /** Forward speed while gliding. */
  speed = 0;
  wait: Wait = 'none';
  /** Seconds standing for no good reason. */
  stuck = 0;
  done = false;
  lost = false;
  /** Free metres to whatever is in the way, its speed along the line and what it is. */
  gap = Infinity;
  lead = 0;
  leader: Entity | null = null;
  /** Metres off the line, to the left. */
  off = 0;
  /** Share of the speed limit this driver likes. */
  readonly factor: number;
  private legs: Leg[] = [];
  private stops: Stop[] = [];
  private queued: Step | null = null;
  private route: Step[] | null = null;
  private integral = 0;
  private accel = 0;
  private top = 0;
  /** Sideways shift used to go round something, and where it ends. */
  private bias = 0;
  private biasUntil = 0;
  private reversing = 0;
  private honking = 0;
  private rejoinAt = 0;
  private retarget = 0;
  private direct = false;
  private readonly halfLen: number;
  private readonly halfWid: number;
  private readonly wheelbase: number;
  private readonly rear: number;

  constructor(private readonly env: DriveEnv, readonly v: Vehicle, public plan: DrivePlan) {
    const { size, wheels } = v.spec;
    this.halfLen = size.length / 2;
    this.halfWid = size.width / 2;
    const front = wheels.length ? Math.max(...wheels.map((w) => w.z)) : size.length * 0.3;
    this.rear = wheels.length ? Math.min(...wheels.map((w) => w.z)) : -size.length * 0.3;
    this.wheelbase = Math.max(1, front - this.rear);
    this.factor = env.rng.range(0.72, 0.95);
    env.pilots.set(v.id, this);
  }

  private get reckless(): boolean {
    const k = this.plan;
    return k.kind === 'flee' || k.kind === 'chase' || (k.kind === 'to' && !!k.reckless);
  }

  private speedOn(edge: RoadEdge): number {
    const k = this.plan;
    if (k.kind === 'path') return k.speed;
    if ((k.kind === 'cruise' || k.kind === 'to') && k.speed) return k.speed;
    if (this.reckless) return Math.max(16, edge.speed * 1.4);
    return edge.speed * this.factor * (edge.kind === 'alley' ? 0.7 : 1);
  }

  setPlan(plan: DrivePlan): void {
    this.plan = plan;
    this.done = false;
    this.join();
  }

  /** Metres the paved junction takes off the end of an edge. */
  private trim(node: number, edge: RoadEdge): number {
    return Math.min(this.env.world.graph.nodes[node].radius + 1, edge.length * 0.4);
  }

  /** Builds the line from a known lane pose, or from the nearest lane going the car's way. */
  join(at?: LanePose): boolean {
    this.clearStops();
    this.track.clear();
    this.legs.length = 0;
    this.queued = this.route = null;
    this.s = this.seg = 0;
    this.bias = 0;
    this.direct = false;
    this.lost = false;
    const { v } = this, pos = v.position;
    this.track.push(pos.x, pos.y, pos.z, this.plan.kind === 'path' ? this.plan.speed : 30);
    if (this.plan.kind === 'path') {
      this.extend();
      return true;
    }
    const pose = at ?? this.nearestLane();
    if (!pose) {
      this.lost = true;
      return false;
    }
    if (this.plan.kind === 'to') this.plot(this.plan.target);
    this.addLane(pose, pose.lane, pose.s + (at ? 2 : 6));
    this.addStop(pose);
    this.extend();
    return true;
  }

  private nearestLane(): LanePose | null {
    const { graph } = this.env.world, { v } = this;
    const hit = graph.nearest(v.position, 25, (e) => e.kind !== 'runway');
    if (!hit) return null;
    const { edge } = hit;
    const dir = edge.oneWay || Math.sin(v.heading) * hit.tangent.x + Math.cos(v.heading) * hit.tangent.z >= 0 ? 1 : -1;
    const s = dir === 1 ? hit.s : edge.length - hit.s;
    let lane = 0, best = Infinity;
    for (let i = 0; i < edge.lanes; i++) {
      const d = graph.laneAt(edge, dir, i, s, p).distanceToSquared(v.position);
      if (d < best) { best = d; lane = i; }
    }
    return { edge, dir, lane, s };
  }

  private plot(target: { x: number; y: number; z: number }): void {
    const found = this.env.world.graph.route(this.v.position, target);
    if (!found) return;
    this.route = found.steps.slice(1);
  }

  private addLane(step: Step, lane: number, from: number): void {
    const { graph } = this.env.world, { edge, dir } = step;
    let to = edge.length - this.trim(endNode(step), edge);
    // The last stretch of a journey ends beside the target.
    if (this.plan.kind === 'to' && this.route?.length === 0) {
      const hit = graph.nearest(this.plan.target, 200, (e) => e === edge);
      if (hit) to = clamp(dir === 1 ? hit.s : edge.length - hit.s, 2, to);
    }
    const start = Math.min(from, to), n = Math.max(1, Math.ceil((to - start) / 3.5)), limit = this.speedOn(edge);
    for (let i = 0; i <= n; i++) {
      graph.laneAt(edge, dir, lane, start + ((to - start) * i) / n, p);
      this.track.push(p.x, p.y, p.z, limit);
    }
    this.legs.push({ step, lane, to: this.track.end });
  }

  /** The junction at the end of the step just added, if it needs care. */
  private addStop(step: Step): void {
    const node = this.env.world.graph.nodes[endNode(step)], { edge } = step;
    if (!node.signal && node.edges.length < 3) return;
    const zebra = node.edges.length >= 3 && edge.sidewalk > 0 && !edge.elevated && edge.kind !== 'highway' && edge.length >= 40;
    // Behind the painted stop line where there is one.
    const back = zebra ? Math.min(node.radius + 0.8, edge.length * 0.3) + 4.4 : node.radius + 1.2;
    this.stops.push({
      at: this.track.end - Math.max(0, back - this.trim(node.id, edge)), exit: this.track.end + 30,
      node: node.id, edge: edge.id, left: false, done: false,
    });
  }

  private choose(from: Step): Step | null {
    const { env, plan } = this;
    if (plan.kind === 'to') {
      if (this.route) {
        const next = this.route.shift();
        if (next) return next;
        if (plan.stopAtEnd !== false) return null;
        this.route = null;
      }
    }
    const { graph } = env.world;
    if (plan.kind === 'flee') {
      const away = plan.from.position;
      const far = (node: number): number => Math.hypot(graph.nodes[node].pos.x - away.x, graph.nodes[node].pos.z - away.z);
      return pickExit(graph, from, env.rng, env.dead, (x) => (far(endNode(x)) > far(endNode(from)) ? 4 : 0.2));
    }
    return pickExit(graph, from, env.rng, env.dead);
  }

  /** Curve through the junction into the next lane. */
  private connect(from: Step, to: Step, lane: number): void {
    const { graph } = this.env.world, { track } = this;
    graph.laneAt(to.edge, to.dir, lane, this.trim(endNode(from), to.edge), q, tan2);
    tan2.y = 0;
    tan2.normalize();
    if (!track.heading(tan)) tan.copy(tan2);
    track.last(p);
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    const k = to.edge === from.edge ? Math.max(d, 7) : d * 0.42;
    const n = Math.max(3, Math.ceil((d + k) / 2.2)), limit = Math.min(this.speedOn(from.edge), this.speedOn(to.edge));
    const ax = p.x, ay = p.y, az = p.z, bx = ax + tan.x * k, bz = az + tan.z * k, cx = q.x - tan2.x * k, cz = q.z - tan2.z * k;
    for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t;
      const a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, e = t * t * t;
      track.push(a * ax + b * bx + c * cx + e * q.x, lerp(ay, q.y, t), a * az + b * bz + c * cz + e * q.z, limit);
    }
  }

  private appendNext(): boolean {
    const last = this.legs[this.legs.length - 1];
    const next = this.queued ?? this.choose(last.step);
    if (!next) return false;
    const { env } = this;
    this.queued = this.choose(next);
    const lane = laneFor(next.edge, this.queued ? turnOf(env.world.graph, next, this.queued) : 0, last.lane, env.rng);
    const stop = this.stops[this.stops.length - 1];
    this.connect(last.step, next, lane);
    if (stop && stop.node === endNode(last.step)) {
      stop.left = turnOf(env.world.graph, last.step, next) > 0.6;
      stop.exit = this.track.end + 3;
    }
    this.addLane(next, lane, this.trim(endNode(last.step), next.edge));
    this.addStop(next);
    return true;
  }

  private extend(): void {
    const { track, plan } = this;
    if (plan.kind === 'path') {
      while (!track.full && track.end - this.s < AHEAD && plan.points.length) {
        const before = track.end;
        for (const pt of plan.points) track.push(pt.x, pt.y, pt.z, plan.speed);
        if (!plan.loop || track.end - before < 1) {
          track.last(p);
          track.push(p.x + 0.4, p.y, p.z, 0);
          return;
        }
      }
      return;
    }
    while (!this.direct && this.legs.length && !track.full && track.end - this.s < AHEAD) {
      if (!this.appendNext()) {
        track.last(p);
        track.heading(tan);
        track.push(p.x + tan.x * 0.4, p.y, p.z + tan.z * 0.4, 0);
        this.legs.length = 0;
      }
    }
  }

  private trimBehind(): void {
    while (this.legs.length > 1 && this.s > this.legs[0].to + 12) this.legs.shift();
    if (this.seg > 90) {
      const count = this.seg - 10;
      this.track.drop(count);
      this.seg -= count;
    }
  }

  private clearStops(): void {
    for (const st of this.stops) this.env.junctions.drop(st.node, this);
    this.stops.length = 0;
  }

  // ───── seeing
  /** Finds the nearest thing on the line ahead. */
  private scan(speed: number): void {
    const { v, track, env } = this, pos = v.position;
    const reach = clamp((speed * speed) / 4 + speed * 1.5 + 14, 22, 65);
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    centre.x = pos.x + fx * reach * 0.5;
    centre.y = pos.y;
    centre.z = pos.z + fz * reach * 0.5;
    near.length = 0;
    env.ctx.entities.near(centre, reach * 0.5 + 8, undefined, near);
    this.gap = Infinity;
    this.lead = 0;
    this.leader = null;
    for (const e of near) {
      if (e === v || Math.abs(e.position.y - pos.y) > 3.5) continue;
      const person = e.kind === 'character';
      if (!person && e.kind !== 'vehicle') continue;
      if (person) {
        const c = e as Character;
        if (c.vehicle) continue;
        // Someone at the door: wait to see what they want.
        if (c.state === 'entering' && Math.hypot(c.position.x - pos.x, c.position.z - pos.z) < this.halfLen + 1.5) {
          this.gap = 0;
          this.leader = c;
          continue;
        }
      }
      if ((e.position.x - pos.x) * fx + (e.position.z - pos.z) * fz < -2) continue;
      if (this.plan.kind === 'chase' && this.plan.ram && e === this.plan.target) continue;
      if (!track.project(e.position.x, e.position.z, this.seg, this.s + reach, proj)) continue;
      const ahead = proj.s - this.s;
      if (ahead < 0.5 || ahead > reach) continue;
      track.at(proj.s, proj.seg, p, tan);
      let along = 0.35, across = 0.35, margin = 0.5;
      if (!person) {
        const o = e as Vehicle, c = Math.abs(Math.sin(o.heading) * tan.x + Math.cos(o.heading) * tan.z), n = Math.sqrt(Math.max(0, 1 - c * c));
        along = (c * o.spec.size.length + n * o.spec.size.width) / 2;
        across = (n * o.spec.size.length + c * o.spec.size.width) / 2;
        margin = 0.15;
      }
      const side = proj.off - this.bias, half = this.halfWid + across + margin;
      // Where it will be by the time we get there.
      const soon = side + (e.velocity.x * tan.z - e.velocity.z * tan.x) * clamp(ahead / Math.max(speed, 3), 0, 1.2);
      if (Math.abs(side) > half && Math.abs(soon) > half && side * soon > 0) continue;
      const gap = ahead - this.halfLen - along;
      if (gap >= this.gap) continue;
      // Two drivers waiting for each other: the older car goes first.
      const other = env.pilots.get(e.id);
      if (other && other.leader === v && speed < 0.5 && Math.abs(other.speed) < 0.5 && v.id < e.id) continue;
      this.gap = gap;
      this.lead = e.velocity.x * tan.x + e.velocity.z * tan.z;
      this.leader = e;
    }
  }

  private oncoming(x: number, z: number): boolean {
    const fx = Math.sin(this.v.heading), fz = Math.cos(this.v.heading);
    near.length = 0;
    centre.x = x;
    centre.y = this.v.position.y;
    centre.z = z;
    for (const e of this.env.ctx.entities.near(centre, 28, 'vehicle', near)) {
      const speed = Math.hypot(e.velocity.x, e.velocity.z);
      if (e === this.v || speed < 2.5) continue;
      if ((e.velocity.x * fx + e.velocity.z * fz) / speed > -0.7) continue;
      if ((x - e.position.x) * e.velocity.x + (z - e.position.z) * e.velocity.z > 0) return true;
    }
    return false;
  }

  // ───── deciding
  /** Intelligent-driver acceleration towards `top`, keeping clear of the leader. */
  private cruise(speed: number): number {
    const top = this.top;
    let a = top < 0.3 ? -BRAKE : ACCEL * (1 - (speed / top) ** 4);
    if (speed > top + 0.5) a = -Math.min(BRAKE, speed - top + 0.5);
    if (this.gap < Infinity) {
      const want = MIN_GAP + Math.max(0, speed * HEADWAY + (speed * (speed - Math.max(0, this.lead))) / (2 * Math.sqrt(ACCEL * BRAKE)));
      a -= ACCEL * (want / Math.max(this.gap, 0.3)) ** 2;
    }
    return Math.max(a, -9);
  }

  private mustStop(st: Stop, room: number, speed: number): boolean {
    if (this.reckless) return false;
    const { env } = this, node = env.world.graph.nodes[st.node];
    if (node.signal) {
      const light = env.signals?.forCar(st.node, st.edge) ?? 'green';
      if (light === 'red' || (light === 'yellow' && room > (speed * speed) / 7)) {
        this.wait = 'signal';
        return true;
      }
      if (st.left && this.oncoming(node.pos.x, node.pos.z) && this.stuck < 8) {
        this.wait = 'junction';
        return true;
      }
    } else {
      if (room > (speed * speed) / (2 * BRAKE) + 10) return false;
      if (!env.junctions.take(st.node, st.edge, this, env.ctx.clock.time)) {
        this.wait = 'junction';
        return true;
      }
    }
    // Never stop inside the junction: wait here until there is room beyond it.
    const rear = this.s + this.halfLen + this.gap;
    if (this.leader?.kind === 'vehicle' && this.lead < 1 && rear > st.at + 1 && rear < st.exit + 2 * this.halfLen + 1) {
      env.junctions.drop(st.node, this);
      this.wait = 'traffic';
      return true;
    }
    return false;
  }

  private lights(a: number, speed: number): number {
    while (this.stops.length && this.s > this.stops[0].exit + this.halfLen) this.env.junctions.drop(this.stops.shift()!.node, this);
    const st = this.stops.find((x) => !x.done);
    if (!st) return a;
    const room = st.at - this.halfLen - 0.3 - this.s;
    // Past the line, or too late to stop: carry on through.
    if (room < -1.5 || (speed > 3 && speed * speed > 13 * Math.max(0.2, room))) {
      st.done = true;
      return a;
    }
    if (room > (speed * speed) / (2 * BRAKE) + speed + 14 || !this.mustStop(st, room, speed)) return a;
    if (room < 0.6) return speed > 0.2 ? -9 : -1;
    const approach = Math.sqrt(1.2 * BRAKE * room);
    return Math.min(a, speed > approach ? (-speed * speed) / (2 * room) : ACCEL * (1 - (speed / approach) ** 2));
  }

  private think(speed: number, dt: number): void {
    if ((this.env.ctx.clock.tick + this.v.id) % SCAN_EVERY === 0) this.scan(Math.max(0, speed));
    else this.gap -= (speed - this.lead) * dt;
    this.wait = this.leader && this.gap < 12 && this.env.pilots.get(this.leader.id) ? 'traffic' : 'none';
    this.top = this.track.limit(this.s, this.seg, 70, BRAKE);
    if (this.bias) this.top = Math.min(this.top, 4.5);
    this.accel = this.lights(this.cruise(Math.max(0, speed)), Math.max(0, speed));
  }

  private watch(speed: number, dt: number): void {
    const ahead = this.wait === 'traffic' && this.leader ? this.env.pilots.get(this.leader.id) : undefined;
    const patient = this.wait === 'signal' || (this.wait === 'junction' && this.stuck < 8) || (ahead && ahead.wait !== 'none' && ahead.stuck < 3) || this.done;
    if (Math.abs(speed) > 1) this.stuck = Math.max(0, this.stuck - dt * 2);
    else if (!patient) this.stuck += dt;
  }

  /** What to do about something that stays in the way: sound the horn, go round it, back off. */
  private impatience(dt: number): void {
    const was = this.stuck - dt;
    if (this.stuck > 3 && was <= 3 && this.leader) this.honking = 0.7;
    if (this.stuck > 6 && !this.bias && this.leader && this.gap < 8 && Math.abs(this.lead) < 0.5) {
      const leg = this.legs[0];
      this.track.at(this.s + 8, this.seg, aim, tan);
      if (leg && !this.oncoming(aim.x, aim.z)) {
        this.bias = leg.step.edge.laneWidth + 0.3;
        this.biasUntil = this.s + this.gap + this.halfLen * 2 + 9;
        // Too close to swing out: back off first.
        if (this.gap < 4.5) this.reversing = 1.5;
      }
    }
    if (this.stuck > 12) {
      this.reversing = 1.3;
      this.stuck = 7;
      this.bias = 0;
    }
  }

  // ───── acting
  private pedals(speed: number, dt: number): void {
    const c = this.v.controls, a = this.accel;
    c.handbrake = 0;
    if (a < -0.3 || (speed < 0.5 && a < 0.3)) {
      c.throttle = 0;
      c.brake = speed < 0.5 ? 0.6 : clamp((-a / (this.v.spec.brakeG * 9.81)) * 1.25, 0.04, 1);
      this.integral *= 0.9;
      return;
    }
    const err = clamp(speed + a * 0.6, 0, this.top) - speed;
    this.integral = clamp(this.integral + err * dt * 0.25, 0, 0.7);
    c.brake = err < -2 ? 0.12 : 0;
    c.throttle = err < -1 ? 0 : clamp(0.08 + err * 0.35 + this.integral, speed < 1 ? 0.3 : 0, this.reckless ? 1 : 0.85);
  }

  private steer(speed: number): void {
    const { v } = this, spec = v.spec;
    this.track.at(this.s + clamp(3.2 + Math.abs(speed) * 0.55, 4, 14), this.seg, aim, tan);
    aim.x += tan.z * this.bias;
    aim.z -= tan.x * this.bias;
    const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
    const dx = aim.x - v.position.x - fx * this.rear, dz = aim.z - v.position.z - fz * this.rear;
    const left = dx * fz - dz * fx, ahead = dx * fx + dz * fz;
    const angle = ahead < 0.5 ? (left >= 0 ? 1 : -1) : Math.atan2(2 * this.wheelbase * left, left * left + ahead * ahead);
    const limit = lerp(spec.steer.maxDeg, spec.steer.highSpeedDeg, smoothstep(3, 30, Math.abs(speed))) * DEG;
    v.controls.steer = clamp(-angle / limit, -1, 1);
  }

  private blink(): void {
    const st = this.stops.find((x) => !x.done);
    this.v.blinker = this.bias ? -1 : st && st.at - this.s < 30 && st.left ? -1 : 0;
  }

  private chase(dt: number): void {
    const plan = this.plan;
    if (plan.kind !== 'chase' || (this.retarget -= dt) > 0) return;
    const t = plan.target, pos = this.v.position;
    const d = Math.hypot(t.position.x - pos.x, t.position.z - pos.z);
    this.retarget = d < 45 ? 0.3 : 2;
    if (d >= 45) {
      if (this.direct) this.join();
      else {
        this.plan = { kind: 'to', target: t.position.clone(), reckless: true, stopAtEnd: false };
        this.join();
        this.plan = plan;
      }
      return;
    }
    this.clearStops();
    this.direct = true;
    this.legs.length = 0;
    this.track.clear();
    this.s = this.seg = 0;
    const speed = plan.ram ? 30 : clamp(Math.hypot(t.velocity.x, t.velocity.z) + (d - 10) * 0.6, 0, 30);
    this.track.push(pos.x, pos.y, pos.z, speed);
    this.track.push(t.position.x + t.velocity.x * 0.6, t.position.y, t.position.z + t.velocity.z * 0.6, speed);
  }

  private follow(): void {
    const pos = this.v.position;
    if (this.track.project(pos.x, pos.z, this.seg - 2, this.s + 16, proj)) {
      this.seg = proj.seg;
      this.s = proj.s;
      this.off = proj.off;
    }
    // Knocked far off the line: find the road again.
    if (!this.direct && this.plan.kind !== 'path' && Math.abs(this.off) > 7 && this.env.ctx.clock.time > this.rejoinAt) {
      this.rejoinAt = this.env.ctx.clock.time + 3;
      this.off = 0;
      this.join();
    }
    if (this.bias && this.s > this.biasUntil) this.bias = 0;
  }

  /** One fixed step of a physical car: writes its controls. */
  drive(dt: number): void {
    const { v } = this, speed = v.speed;
    this.speed = speed;
    this.chase(dt);
    if (this.track.n < 2) return this.halt();
    this.follow();
    this.extend();
    this.trimBehind();
    this.think(speed, dt);
    this.watch(speed, dt);
    this.impatience(dt);
    this.pedals(speed, dt);
    this.steer(speed);
    this.blink();
    this.honking -= dt;
    v.controls.horn = this.honking > 0;
    if ((this.reversing -= dt) > 0) {
      v.controls.brake = 0;
      v.controls.throttle = -0.45;
      v.controls.steer *= -0.6;
    }
    if ((this.plan.kind === 'to' || this.plan.kind === 'path') && !this.legs.length && this.track.end - this.s < 2.5 && Math.abs(speed) < 0.6) this.done = true;
  }

  private halt(): void {
    const c = this.v.controls;
    c.throttle = c.steer = c.handbrake = 0;
    c.brake = 0.6;
  }

  /**
   * One fixed step of a far car: moves its body along the line. Put to sleep each time, it costs no car physics;
   * moving it wakes it for the one physics step that follows.
   */
  glide(dt: number): void {
    const { v, track } = this;
    if (track.n < 2) return;
    this.extend();
    this.trimBehind();
    this.think(this.speed, dt);
    this.speed = clamp(this.speed + this.accel * dt, 0, Math.max(this.top, 0));
    if (this.gap < 0.5) this.speed = 0;
    this.watch(this.speed, dt);
    this.s = Math.min(this.s + this.speed * dt, track.end - 0.05);
    this.seg = track.at(this.s, this.seg, p);
    track.at(Math.max(track.start, this.s - 1.6), this.seg, q);
    track.at(Math.min(track.end, this.s + 1.6), this.seg, aim);
    aim.sub(q);
    const flat = Math.hypot(aim.x, aim.z);
    if (flat < 0.1) return;
    const heading = Math.atan2(aim.x, aim.z);
    quat.setFromEuler(euler.set(-Math.atan2(aim.y, flat), heading, 0));
    const body = v.body;
    body.sleep();
    body.setTranslation(p, false);
    body.setRotation(quat, false);
    aim.multiplyScalar(this.speed / aim.length());
    body.setLinvel(aim, false);
    for (let i = 0; i < v.wheels.length; i++) v.wheels[i].spin = (v.wheels[i].spin + (this.speed * dt) / v.spec.wheels[i].radius) % (Math.PI * 2);
  }

  /** Lets go of the car: junctions are freed and the controls left neutral. */
  release(): void {
    this.clearStops();
    // Another driver may have taken the car over since.
    if (this.env.pilots.get(this.v.id) === this) this.env.pilots.delete(this.v.id);
    const c = this.v.controls;
    c.throttle = c.steer = c.brake = c.handbrake = 0;
    c.horn = false;
    this.v.blinker = 0;
  }
}
