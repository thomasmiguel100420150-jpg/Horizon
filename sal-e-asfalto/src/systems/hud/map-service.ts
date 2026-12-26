import * as THREE from 'three';
import type { Blip, GameContext, MapService, Vec3Like } from '../../contracts';
import { dist2 } from '../../core/math';
import { UiRuntime } from '../ui/service';
import { Cartography } from './cartography';
import { FullMap } from './fullmap';

/** Metres: close enough to a waypoint, off the line enough to plan again. */
const ARRIVED = 14, STRAYED = 15, GOAL_MOVED = 8;
const EVERY = 0.6;

export const blipPos = (b: Blip): Vec3Like => ('position' in b.at ? b.at.position : b.at);

/** Marks, the player's waypoint and the road line to it. All of it works headless. */
export class MapRuntime implements MapService {
  private marks = new Map<string, Blip>();
  private list: Blip[] = [];
  private point: THREE.Vector3 | null = null;
  private line: THREE.Vector3[] | null = null;
  private since = 0;
  private planned = { from: new THREE.Vector3(), to: new THREE.Vector3() };
  private paper: Cartography | null = null;

  constructor(private ctx: GameContext) {}

  set(b: Blip): void {
    const routed = b.route || this.marks.get(b.id)?.route;
    this.marks.set(b.id, b);
    this.list = [...this.marks.values()];
    if (routed) this.plan();
  }
  remove(id: string): void {
    const gone = this.marks.get(id);
    if (!gone) return;
    this.marks.delete(id);
    this.list = [...this.marks.values()];
    if (gone.route) this.plan();
  }
  blips(): ReadonlyArray<Blip> { return this.list; }

  get waypoint(): THREE.Vector3 | null { return this.point; }
  set waypoint(at: THREE.Vector3 | null) {
    this.point = at ? at.clone() : null;
    this.plan();
  }
  get route(): ReadonlyArray<THREE.Vector3> | null { return this.line; }

  /** Where the line leads: the player's own mark first, then the newest blip that asks for one. */
  private goal(): Vec3Like | null {
    if (this.point) return this.point;
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].route) return blipPos(this.list[i]);
    return null;
  }
  /** The player, or the camera before there is one. */
  here(): Vec3Like {
    return this.ctx.tryGet('player')?.position ?? this.ctx.tryGet('camera')?.position ?? this.planned.from;
  }

  private plan(): void {
    const goal = this.goal();
    this.since = 0;
    if (!goal) { this.line = null; return; }
    const from = this.here(), graph = this.ctx.tryGet('world')?.graph;
    // People on foot may go against the traffic.
    const road = graph?.route(from, goal, { ignoreOneWay: !this.ctx.tryGet('player')?.vehicle });
    const points = road?.points ?? [new THREE.Vector3(from.x, from.y, from.z)];
    const end = points[points.length - 1];
    if (!end || dist2(end, goal) > 4) points.push(new THREE.Vector3(goal.x, goal.y, goal.z));
    this.line = points;
    this.planned.from.set(from.x, from.y, from.z);
    this.planned.to.set(goal.x, goal.y, goal.z);
  }

  update(dt: number): void {
    const goal = this.goal();
    if (!goal) return;
    const here = this.here();
    if (this.point && dist2(here, this.point) < ARRIVED) {
      this.waypoint = null;
      this.ctx.tryGet('ui')?.toast({ pt: 'Você chegou', en: 'You are there' }, { seconds: 2 });
      return;
    }
    if ((this.since += dt) < EVERY) return;
    if (!this.line || dist2(here, this.planned.from) > STRAYED || dist2(goal, this.planned.to) > GOAL_MOVED) this.plan();
  }

  /** The printed base map, started on first use. Null headless or before there is a world. */
  chart(): Cartography | null {
    if (this.paper || this.ctx.headless) return this.paper;
    const world = this.ctx.tryGet('world');
    return world ? (this.paper = new Cartography(world)) : null;
  }

  openFull(): void {
    const ui = this.ctx.tryGet('ui');
    if (ui instanceof UiRuntime) ui.push(new FullMap(this.ctx, this, ui));
  }
}
