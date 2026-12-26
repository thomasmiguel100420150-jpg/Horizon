/**
 * The wanted level. Crimes count when someone notices them: an officer at once, a civilian after a moment on the
 * phone (unless knocked out first). Out of every officer's sight it cools down, faster outside the search area.
 */
import * as THREE from 'three';
import { Mask, type Character, type CrimeKind, type Entity, type GameContext, type HeatService, type Vec3Like, type Vehicle } from '../../contracts';
import { clamp } from '../../core/math';
import type { Rng } from '../../core/rng';
import { COOL, CRIMES, RADIUS, SIGHT, THRESHOLD } from './rules';

/** Metres at which a civilian notices what they can see. */
const EYEWITNESS = 22;
/** Metres at which an officer needs no line of sight to know something is wrong. */
const EARSHOT = 20;

const eyes = new THREE.Vector3(), spot = new THREE.Vector3();
const near: Entity[] = [];
const flat = (a: Vec3Like, b: Vec3Like): number => Math.hypot(a.x - b.x, a.z - b.z);

interface Report {
  at: number;
  kind: CrimeKind;
  pos: THREE.Vector3;
  severity: number;
  witness: Character;
}

export class Heat implements HeatService {
  level = 0;
  seen = false;
  cooling = 0;
  lastKnown: THREE.Vector3 | null = null;
  sensitivity = 1;
  private points = 0;
  private pinned: number | null = null;
  private look = 0;
  /** Radius of the search area on the map; 0 = not shown. */
  private shown = 0;
  private readonly known = new THREE.Vector3();
  private readonly last = new Map<string, number>();
  private readonly pending: Report[] = [];
  private readonly rng: Rng;
  private readonly offs: (() => void)[];

  constructor(private readonly ctx: GameContext) {
    this.rng = ctx.rng.fork('heat');
    const on = ctx.events.on.bind(ctx.events);
    this.offs = [
      on('combat:shot', ({ shooter, from, noise }) => {
        if (noise > 0 && shooter.isPlayer) this.report('gunfire', from, 1, 'gunfire', false, noise);
      }),
      on('entity:damaged', ({ entity, info }) => {
        if (!this.byPlayer(info.source) || !entity.alive) return;
        if (entity.kind === 'character' && !(entity as Character).isPlayer) {
          if (info.kind !== 'melee' && info.kind !== 'bullet' && info.kind !== 'vehicle') return;
          const kind = info.kind === 'vehicle' ? 'hit_person' : 'assault';
          this.report(kind, entity.position, entity.faction === 'police' ? 2 : 1, `${kind}:${entity.id}`);
        } else if (info.kind === 'bullet' && (entity as Vehicle).role === 'police') {
          this.report('assault', entity.position, 1, `assault:${entity.id}`);
        }
      }),
      on('entity:died', ({ entity, info }) => {
        if (entity.kind !== 'character' || (entity as Character).isPlayer || !this.byPlayer(info.source)) return;
        const kind = entity.faction === 'police' ? 'kill_police' : 'kill';
        this.report(kind, entity.position, 1, `${kind}:${entity.id}`);
      }),
      on('combat:explosion', ({ pos, source }) => {
        if (this.byPlayer(source)) this.report('explosion', pos);
      }),
      on('character:entered', ({ character, vehicle, stolen }) => {
        // A patrol car is theft even when empty, and a serious one.
        const police = vehicle.role === 'police';
        if (character.isPlayer && (stolen || police)) this.report('steal', vehicle.position, police ? 4 : 1);
      }),
      on('vehicle:impact', ({ vehicle, other, dv }) => {
        if (this.level > 0 || dv < 3 || other?.kind !== 'vehicle') return;
        const police = vehicle.role === 'police' ? vehicle : (other as Vehicle).role === 'police' ? (other as Vehicle) : null;
        const theirs = police === vehicle ? (other as Vehicle) : vehicle;
        if (police?.driver && theirs.driver?.isPlayer) this.report('crash', police.position);
      }),
      on('player:busted', () => this.clear()),
      on('player:down', () => this.clear()),
      on('player:respawned', () => this.clear()),
    ];
  }

  crime(kind: CrimeKind, pos: Vec3Like, opts: { severity?: number; certain?: boolean } = {}): void {
    this.report(kind, pos, opts.severity ?? 1, kind, opts.certain);
  }

  set(level: number): void {
    const l = clamp(Math.round(level), 0, 5);
    if (l === 0) return this.clear();
    this.points = THRESHOLD[l];
    const player = this.ctx.tryGet('player')?.position;
    if (player) this.known.copy(player);
    this.lastKnown = this.known;
    this.cooling = 0;
    this.become(l);
  }

  clear(): void {
    this.pinned = null;
    this.points = this.cooling = 0;
    this.seen = false;
    this.lastKnown = null;
    this.pending.length = 0;
    this.last.clear();
    this.become(0);
    this.mapArea();
  }

  lock(level: number | null): void {
    if (level === null) {
      this.pinned = null;
      return;
    }
    this.set(level);
    this.pinned = clamp(Math.round(level), 0, 5);
  }

  step(dt: number): void {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const r = this.pending[i];
      if (!r || this.ctx.clock.time < r.at) continue;
      this.pending.splice(i, 1);
      if (r.witness.alive) this.register(r.kind, r.pos, r.severity);
    }
    const player = this.ctx.tryGet('player')?.position;
    if (!this.level || !player) return;
    if ((this.look -= dt) <= 0) {
      this.look = 0.2;
      this.seen = this.watched(player);
    }
    if (this.seen) {
      this.known.copy(player);
      this.cooling = 0;
    } else if (this.pinned === null) {
      const inside = flat(player, this.known) < RADIUS[this.level];
      this.cooling = Math.min(1, this.cooling + dt / (COOL[this.level] * (inside ? 2 : 1)));
      if (this.cooling >= 1) return this.clear();
    }
    this.mapArea();
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.clear();
  }

  private byPlayer(source: Entity | null | undefined): boolean {
    if (source?.kind === 'character') return (source as Character).isPlayer;
    if (source?.kind !== 'vehicle') return false;
    const v = source as Vehicle;
    return v.driver ? v.driver.isPlayer : this.ctx.tryGet('player')?.lastVehicle === v;
  }

  private report(kind: CrimeKind, pos: Vec3Like, severity = 1, key: string = kind, certain = false, heard = CRIMES[kind].heard): void {
    const now = this.ctx.clock.time;
    if (now - (this.last.get(key) ?? -Infinity) < CRIMES[kind].gap) return;
    this.last.set(key, now);
    if (certain || this.policeNotice(pos, heard)) return this.register(kind, pos, severity);
    const witness = this.witness(pos, heard / 2);
    if (!witness) return;
    witness.say({ pt: 'Chama a polícia!', en: 'Somebody call the police!' }, 2);
    this.pending.push({ at: now + this.rng.range(1.5, 3.5), kind, pos: new THREE.Vector3(pos.x, pos.y, pos.z), severity, witness });
  }

  private register(kind: CrimeKind, pos: Vec3Like, severity: number): void {
    this.ctx.events.emit('crime', { kind, pos: new THREE.Vector3(pos.x, pos.y, pos.z), severity });
    if (this.pinned !== null) return;
    this.points = Math.max(this.points + CRIMES[kind].points * severity * this.sensitivity, THRESHOLD[CRIMES[kind].floor]);
    let level = 0;
    while (level < 5 && this.points >= THRESHOLD[level + 1]) level++;
    if (!level) return;
    if (!this.level || !this.seen) this.known.set(pos.x, pos.y, pos.z);
    this.lastKnown = this.known;
    this.cooling = 0;
    this.become(level);
  }

  private become(level: number): void {
    const from = this.level;
    if (level === from) return;
    this.level = level;
    if (level > from) this.ctx.tryGet('progress')?.best('heat_max', level);
    this.ctx.events.emit('heat:changed', { from, to: level });
  }

  private clearSight(from: Character, to: Vec3Like): boolean {
    spot.set(to.x, to.y + 1.2, to.z);
    return !this.ctx.get('physics').blocked(from.eye(eyes), spot, { mask: Mask.GROUND });
  }

  /** Does any officer on their feet or in a seat see this spot? */
  private watched(at: Vec3Like): boolean {
    const range = SIGHT[this.level];
    near.length = 0;
    for (const e of this.ctx.entities.near(at, range, 'character', near)) {
      const c = e as Character;
      if (c.faction === 'police' && c.alive && c.state !== 'ragdoll' && this.clearSight(c, at)) return true;
    }
    return false;
  }

  private policeNotice(pos: Vec3Like, heard: number): boolean {
    const sight = SIGHT[Math.max(1, this.level)];
    near.length = 0;
    for (const e of this.ctx.entities.near(pos, Math.max(sight, heard), 'character', near)) {
      const c = e as Character;
      if (c.faction !== 'police' || !c.alive) continue;
      const d = flat(c.position, pos);
      if (d <= Math.max(EARSHOT, heard) || (d <= sight && this.clearSight(c, pos))) return true;
    }
    return false;
  }

  /** The nearest civilian who saw or heard it. */
  private witness(pos: Vec3Like, heard: number): Character | null {
    let best: Character | null = null, bestD = Infinity;
    near.length = 0;
    for (const e of this.ctx.entities.near(pos, Math.max(EYEWITNESS, heard), 'character', near)) {
      const c = e as Character;
      if (c.faction !== 'civilian' || !c.alive || c.state === 'ragdoll') continue;
      const d = flat(c.position, pos);
      if (d >= bestD || (d > heard && (d > EYEWITNESS || !this.clearSight(c, pos)))) continue;
      best = c;
      bestD = d;
    }
    return best;
  }

  private mapArea(): void {
    const map = this.ctx.tryGet('map');
    const radius = this.level && !this.seen ? RADIUS[this.level] : 0;
    if (!map || radius === this.shown) return;
    this.shown = radius;
    if (radius) map.set({ id: 'heat-search', at: this.known, icon: 'cop', radius, color: 0xffd23f });
    else map.remove('heat-search');
  }
}
