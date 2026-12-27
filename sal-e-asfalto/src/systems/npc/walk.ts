/** Following the walk graph: keeping right, waiting at the kerb, looking before crossing, turning back when stuck. */
import type { Character, SignalService, Vec3Like, WalkLink, WorldService } from '../../contracts';
import type { Rng } from '../../core/rng';

/** A vehicle on the move, listed once for everyone who has to watch out. */
export interface Mover { x: number; z: number; vx: number; vz: number; halfWidth: number }

export interface WalkEnv {
  world: WorldService;
  signals: SignalService | undefined;
  rng: Rng;
  movers: Mover[];
}

export interface WalkOptions {
  pace: 0 | 1 | 2;
  /** Length of the move vector: a stroll is under 1. */
  scale: number;
  /** Something to get away from. */
  away?: Vec3Like;
  /** Stay within `radius` of this point. */
  home?: { x: number; z: number; radius: number };
}

/** Writes where a character wants to go; the controller does the rest. */
export const move = (c: Character, x: number, z: number, pace: 0 | 1 | 2, scale = 1): void => {
  const i = c.intent, len = Math.hypot(x, z) || 1;
  i.moveX = (x / len) * scale;
  i.moveZ = (z / len) * scale;
  i.pace = pace;
};
export const halt = (c: Character): void => {
  c.intent.moveX = c.intent.moveZ = 0;
};

export class Walker {
  private link: WalkLink | null = null;
  private from = -1;
  private to = -1;
  /** How far right of the path this person likes to walk. */
  private readonly side: number;
  private crossing = false;
  private waited = 0;
  private stuck = 0;
  private turned = 0;

  constructor(private readonly env: WalkEnv) {
    this.side = env.rng.range(0.1, 0.8);
  }

  get attached(): boolean { return this.link !== null; }

  /** Starts along a given link toward one of its ends. */
  follow(link: WalkLink, to: number): void {
    this.link = link;
    this.to = to;
    this.from = link.a === to ? link.b : link.a;
    this.crossing = false;
    this.waited = this.stuck = 0;
  }

  /** Finds the path nearest to where the character stands. False if there is none near. */
  attach(c: Character): boolean {
    const { walk } = this.env.world;
    const node = walk.nearest(c.position, 25);
    if (!node || !node.links.length) return false;
    let best = Infinity, pick = walk.links[node.links[0]];
    for (const id of node.links) {
      const l = walk.links[id], o = walk.nodes[l.a === node.id ? l.b : l.a].pos;
      const dx = o.x - node.pos.x, dz = o.z - node.pos.z, len = dx * dx + dz * dz || 1;
      const t = Math.min(1, Math.max(0, ((c.position.x - node.pos.x) * dx + (c.position.z - node.pos.z) * dz) / len));
      const d = Math.hypot(node.pos.x + dx * t - c.position.x, node.pos.z + dz * t - c.position.z) + (l.crossing ? 2 : 0);
      if (d < best) { best = d; pick = l; }
    }
    this.follow(pick, this.env.rng.chance(0.5) ? pick.a : pick.b);
    return true;
  }

  private choose(at: number, o: WalkOptions): void {
    const { walk } = this.env.world, here = walk.nodes[at].pos, last = this.link;
    const prev = walk.nodes[this.from].pos;
    const hx = here.x - prev.x, hz = here.z - prev.z, hl = Math.hypot(hx, hz) || 1;
    const all = walk.nodes[at].links;
    const ids = all.length > 1 ? all.filter((id) => walk.links[id] !== last) : all;
    const pick = this.env.rng.weighted(ids, (id) => {
      const l = walk.links[id], n = walk.nodes[l.a === at ? l.b : l.a], dx = n.pos.x - here.x, dz = n.pos.z - here.z;
      const straight = (hx * dx + hz * dz) / (hl * (Math.hypot(dx, dz) || 1));
      let w = (1.15 + straight) ** 2 * (l.crossing ? 0.35 : 1) * (n.links.length < 2 ? 0.08 : 1);
      if (o.away) {
        const gain = Math.hypot(n.pos.x - o.away.x, n.pos.z - o.away.z) - Math.hypot(here.x - o.away.x, here.z - o.away.z);
        w *= gain > 0 ? 3 + gain : 0.05;
      }
      if (o.home && Math.hypot(n.pos.x - o.home.x, n.pos.z - o.home.z) > o.home.radius) w *= 0.02;
      return w + 1e-4;
    });
    const l = walk.links[pick];
    this.follow(l, l.a === at ? l.b : l.a);
  }

  /** The light, where there is one, and always a look at the road. */
  private mayCross(c: Character): boolean {
    const { world, signals, movers } = this.env, link = this.link!;
    if (link.roadNode !== null && link.roadEdge !== null && world.graph.nodes[link.roadNode].signal &&
      signals && !signals.walkOpen(link.roadNode, link.roadEdge)) return false;
    const far = world.walk.nodes[this.to].pos;
    const mx = (c.position.x + far.x) / 2, mz = (c.position.z + far.z) / 2;
    const half = Math.hypot(far.x - c.position.x, far.z - c.position.z) / 2;
    for (const m of movers) {
      const dx = mx - m.x, dz = mz - m.z;
      const t = Math.min(3, Math.max(0, (dx * m.vx + dz * m.vz) / (m.vx * m.vx + m.vz * m.vz)));
      if (t > 0 && Math.hypot(dx - m.vx * t, dz - m.vz * t) < half + 1) return false;
    }
    return true;
  }

  /** One decision: heads for the far end of the current link, choosing the next on arrival. */
  step(c: Character, dt: number, o: WalkOptions): void {
    if (!this.link && !this.attach(c)) return halt(c);
    const { walk } = this.env.world;
    let link = this.link!;
    const node = walk.nodes[this.to].pos, prev = walk.nodes[this.from].pos;
    const ux = node.x - prev.x, uz = node.z - prev.z, len = Math.hypot(ux, uz) || 1;
    const side = link.crossing ? this.side * 0.6 : this.side;
    const dx = node.x - (uz / len) * side - c.position.x, dz = node.z + (ux / len) * side - c.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.8 || (d < 2.5 && dx * ux + dz * uz < 0)) {
      this.choose(this.to, o);
      link = this.link!;
      if (link.crossing) halt(c);
      return;
    }
    if (link.crossing && !this.crossing && !o.away) {
      if (!this.mayCross(c)) {
        halt(c);
        this.waited += dt;
        // Tired of waiting: go another way.
        if (this.waited > 22) this.choose(this.from, o);
        return;
      }
      this.crossing = true;
      this.waited = 0;
    }
    move(c, dx, dz, link.crossing && o.pace === 0 && c.speed < 1 ? 1 : o.pace, o.scale);
    this.stuck = c.speed < 0.25 ? this.stuck + dt : 0;
    if (this.stuck > 1.6) {
      // Something in the way: hop, then turn back.
      this.stuck = 0;
      if (this.turned++ % 2 === 0) c.intent.jump = true;
      else this.follow(link, this.from);
    }
  }
}
