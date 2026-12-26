/**
 * People: the player and every NPC are one class driven only by `intent`. Locomotion, climbing, swimming, vehicles,
 * being run over, health and ragdoll live in the files beside this one.
 */
import type RAPIER from '@dimforge/rapier3d-simd-compat';
import { ORDER, type CharacterService, type GameContext, type GameSystem, type GestureId, type Vec3Like } from '../../contracts';
import { cancelBoarding, followSeat, leaveSeat, stepBoarding, stepSeated } from './boarding';
import { CharacterImpl } from './character';
import { stepClimb } from './climb';
import { fits, type Env } from './env';
import { recover } from './health';
import { intentSteer, locomote, ride } from './motor';
import { followLimp, goLimp, updateLimp, updateRising } from './ragdoll';
import './sounds';
import { speechSystem } from './speech';
import { swim } from './swim';
import { resolveTraffic } from './traffic';
import { FAR_IN, FAR_OUT, MAX_SLOPE, SKIN } from './tuning';
import { createVisual, drawCharacter } from './visuals';

export { setRagdollDriver, type BoneTransform, type RagdollDriver, type RagdollRig, type RagdollStart } from './ragdoll';

/** Gestures that carry on while walking. */
const MOBILE = new Set<GestureId>(['phone', 'carry', 'cuffed', 'handsup', 'talk', 'drink', 'wave', 'point', 'smokebreak']);

/** One per game: the module's system object is shared between games (tests run several). */
const games = new WeakMap<GameContext, { env: Env; off: () => void; at: { x: number; y: number; z: number } }>();

const createEnv = (ctx: GameContext): Env => {
  const phys = ctx.get('physics'), { R, world } = phys;
  const kcc: RAPIER.KinematicCharacterController = world.createCharacterController(SKIN);
  kcc.setMaxSlopeClimbAngle(MAX_SLOPE);
  kcc.setMinSlopeSlideAngle(MAX_SLOPE);
  return {
    ctx, phys, R, world, land: ctx.get('world'), rng: ctx.rng.fork('characters'), kcc, hit: new R.CharacterCollision(),
    moved: { x: 0, y: 0, z: 0 }, want: { x: 0, y: 0, z: 0 }, list: [],
  };
};

/** Where the person playing is: detail is spent around them. Null means everyone gets it. */
const focus = (env: Env): Vec3Like | null =>
  env.ctx.tryGet('player')?.position ?? env.list.find((c) => c.isPlayer)?.position ??
  (env.ctx.headless ? null : env.ctx.tryGet('render')?.camera.position ?? null);

const setDistance = (env: Env, c: CharacterImpl, from: Vec3Like | null): void => {
  const m = c.motion;
  if (c.isPlayer || !from) {
    m.far = false;
    return;
  }
  const d = Math.hypot(c.position.x - from.x, c.position.z - from.z);
  if (!m.far && d > FAR_IN) m.far = true;
  else if (m.far && d < FAR_OUT) {
    m.far = false;
    // Far walkers ignore walls: free anyone left inside one.
    const p = c.position;
    for (let i = 0; i < 16 && !fits(env, c, p, c.height); i++) {
      const a = i * (Math.PI / 4);
      const x = p.x + Math.sin(a) * (0.5 + i * 0.1), z = p.z + Math.cos(a) * (0.5 + i * 0.1);
      c.place(x, env.land.surfaceHeight(x, p.y + 0.5, z) + SKIN, z);
    }
  }
};

const expire = (env: Env, c: CharacterImpl): void => {
  const now = env.ctx.clock.time;
  if (c.speech && now >= c.speech.until) c.speech = null;
  if (c.gesture && (now >= c.gestureEnds || (c.speed > 0.8 && !c.vehicle && !MOBILE.has(c.gesture)) || c.state === 'ragdoll' || c.state === 'swim')) c.gesture = null;
};

const step = (env: Env, c: CharacterImpl, from: Vec3Like | null, at: { x: number; y: number; z: number }, dt: number): void => {
  c.prevPosition.copy(c.position);
  c.prevQuaternion.copy(c.quaternion);
  // Someone else moved the body (a script through physics.teleport): follow it.
  if (!c.limp && !c.vehicle) {
    c.body.translation(at);
    if (c.position.distanceToSquared(at) > 0.001) c.position.set(at.x, at.y, at.z);
  }
  expire(env, c);
  recover(env, c, dt);
  switch (c.state) {
    case 'ground':
    case 'air':
      setDistance(env, c, from);
      locomote(env, c, intentSteer(c), dt);
      break;
    case 'swim': swim(env, c, dt); break;
    case 'climb': stepClimb(c, dt); break;
    case 'entering':
      if (c.boarding) stepBoarding(env, c, dt);
      else c.state = 'ground';
      break;
    case 'vehicle': stepSeated(env, c); break;
    case 'ragdoll': updateLimp(env, c, dt); break;
    case 'dead':
      if (c.vehicle) stepSeated(env, c);
      else if (c.limp) updateLimp(env, c, dt);
      break;
    case 'getup': updateRising(c, dt); break;
  }
  const s = c.state;
  if (s === 'ground' || s === 'air' || s === 'swim' || s === 'getup' || s === 'entering') resolveTraffic(env, c, dt);
};

const characterSystem: GameSystem = {
  id: 'characters',
  order: ORDER.CHARACTERS,
  provides: ['characters'],
  requires: ['world'],
  uses: ['vehicles', 'water', 'ui', 'audio', 'fx'],
  init(ctx) {
    const env = createEnv(ctx);
    const service: CharacterService = {
      spawn(opts) {
        const c = new CharacterImpl(env, opts);
        env.list.push(c);
        ctx.entities.add(c);
        c.visual = createVisual(env, c);
        return c;
      },
      list: () => env.list,
      nearest(pos, radius, filter) {
        let best: CharacterImpl | null = null, limit = radius * radius;
        for (const c of env.list) {
          const d = (c.position.x - pos.x) ** 2 + (c.position.y - pos.y) ** 2 + (c.position.z - pos.z) ** 2;
          if (d <= limit && (!filter || filter(c))) {
            best = c;
            limit = d;
          }
        }
        return best;
      },
    };
    ctx.provide('characters', service);
    const off = ctx.events.on('entity:removed', ({ entity }) => {
      if (entity.kind !== 'vehicle') return;
      for (const c of env.list) {
        if (c.boarding?.v === entity) cancelBoarding(c);
        if (c.vehicle !== entity) continue;
        leaveSeat(env, c);
        c.place(c.position.x, c.position.y + 0.2, c.position.z);
        if (!c.alive) goLimp(env, c, 0);
      }
    });
    games.set(ctx, { env, off, at: { x: 0, y: 0, z: 0 } });
  },
  fixedUpdate(ctx, dt) {
    const g = games.get(ctx)!;
    const from = focus(g.env);
    const { list } = g.env;
    for (let i = 0; i < list.length; i++) step(g.env, list[i], from, g.at, dt);
  },
  postPhysics(ctx, dt) {
    const { env } = games.get(ctx)!;
    let carried = false;
    for (const c of env.list) {
      if (c.vehicle) followSeat(c);
      else if (c.limp) followLimp(env, c, dt);
      else if (ride(c)) carried = true;
      c.intent.jump = c.intent.melee = c.intent.reload = false;
    }
    if (carried) env.world.propagateModifiedBodyPositionsToColliders();
  },
  update(ctx, dt, alpha) {
    if (ctx.headless) return;
    const { env } = games.get(ctx)!;
    const render = ctx.tryGet('render');
    const viewer = render?.camera.position ?? null;
    const sight = Math.min(render?.quality.drawDistance ?? 260, 260);
    for (const c of env.list) drawCharacter(c, dt, alpha, viewer, sight);
  },
  dispose(ctx) {
    const g = games.get(ctx);
    if (!g) return;
    g.off();
    for (const c of [...g.env.list]) c.dispose();
    g.env.world.removeCharacterController(g.env.kcc);
    games.delete(ctx);
  },
};

export default [characterSystem, speechSystem];
