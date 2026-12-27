/**
 * Chunk streaming. Near chunks have detail meshes, colliders, props and lamps and are built a few lots
 * per fixed step (deterministic); every chunk also has a light silhouette shown when it is not near.
 */
import type RAPIER from '@dimforge/rapier3d-simd-compat';
import * as THREE from 'three';
import type { ChunkInfo, DistrictStyle, Landmark, PropInstance } from '../../contracts/city';
import type { GameContext, Vec3Like } from '../../contracts/core';
import { Groups } from '../../contracts/physics';
import { districtStyles, landmarks } from '../../contracts/registries';
import type { DistrictId, Lot, WorldService } from '../../contracts/world';
import { inPolygon } from '../../core/math';
import { Rng } from '../../core/rng';
import { planStreets, type Furniture } from './dress';
import type { FarLayer } from './far';
import { trimForFootways } from './footway';
import type { LampField } from './lamps';
import { MeshData } from './mesh';
import type { PropEntry, PropField } from './props';
import type { SignalHead } from './signals';
import type { SignAtlas } from './signs';
import { Sink, emptyLists, type ColliderSpec, type LampSpec, type SinkLists } from './sink';
import { buildReserved, defaultStyle, isBuilding } from './styles';

export const CHUNK_SIZE = 130;
/** Lots (or comparable pieces) built per fixed step. */
const UNITS_PER_STEP = 4;
const HYSTERESIS = 45;
/** The player's surroundings stay loaded even when the streaming centre is elsewhere. */
const AROUND_PLAYER = 70;

interface Footprint { x: number; z: number; hx: number; hz: number; cos: number; sin: number; top: number }
interface Near {
  /** One per quarter of the chunk, so that what is behind the camera is not drawn. */
  meshes: THREE.Mesh[];
  pools: THREE.Mesh | null;
  colliders: RAPIER.Collider[];
  footprints: Footprint[];
  props: PropEntry[];
  lamps: LampSpec[];
  heads: SignalHead[];
}
interface Chunk {
  cx: number;
  cz: number;
  minX: number;
  minZ: number;
  lots: Lot[];
  landmarks: Landmark[];
  furniture: Furniture[];
  districts: Set<DistrictId>;
  /** Has something above 40 m: its silhouette stays at any distance. */
  tall: boolean;
  near: Near | null;
  far: number | null;
  /** Fixed tick until which `ensure` holds it loaded. */
  keep: number;
}
export interface Visuals { scene: THREE.Scene; material: THREE.Material; signs: SignAtlas; lamps: LampField; far: FarLayer }

const keyOf = (cx: number, cz: number): number => (cx + 512) * 1024 + (cz + 512);
const distanceTo = (c: Chunk, p: Vec3Like): number =>
  Math.hypot(Math.max(c.minX - p.x, 0, p.x - c.minX - CHUNK_SIZE), Math.max(c.minZ - p.z, 0, p.z - c.minZ - CHUNK_SIZE));

export class Streamer {
  private chunks = new Map<number, Chunk>();
  private queue: Chunk[] = [];
  private active: { chunk: Chunk; job: Generator<void, void, void> } | null = null;
  private farQueue: Chunk[] = [];
  private data = new MeshData(8192);
  private farData = new MeshData(4096);
  private custom = new Map<DistrictId, { style: DistrictStyle; dress: DistrictStyle[] }>();
  private claimed = new Set<string>();
  private trimmed = new Map<number, Lot | null>();
  /** Set when the set of near chunks changes. */
  changed = true;

  constructor(
    private ctx: GameContext,
    private world: WorldService,
    private props: PropField,
    private view: Visuals | null,
  ) {}

  private at(x: number, z: number): Chunk {
    const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE), key = keyOf(cx, cz);
    let chunk = this.chunks.get(key);
    if (!chunk) {
      chunk = {
        cx, cz, minX: cx * CHUNK_SIZE, minZ: cz * CHUNK_SIZE, lots: [], landmarks: [], furniture: [],
        districts: new Set(), tall: false, near: null, far: null, keep: 0,
      };
      this.chunks.set(key, chunk);
    }
    return chunk;
  }

  /** Sorts the whole city into chunks. Call once the layout and the registries are filled. */
  index(): void {
    this.releaseAll();
    this.chunks.clear();
    this.custom.clear();
    for (const style of districtStyles.all()) {
      const entry = this.custom.get(style.district) ?? { style, dress: [] };
      entry.style = style;
      if (style.dress) entry.dress.push(style);
      this.custom.set(style.district, entry);
    }
    for (const lot of this.world.layout.lots) {
      const chunk = this.at(lot.rect.x, lot.rect.z);
      chunk.lots.push(lot);
      chunk.tall ||= lot.maxHeight > 40 && isBuilding(lot.use);
    }
    this.claimed.clear();
    for (const mark of landmarks.all()) {
      const chunk = this.at(mark.pos.x, mark.pos.z);
      chunk.landmarks.push(mark);
      chunk.tall ||= mark.height > 40;
      this.claimed.add(mark.id);
      for (const lot of this.world.layout.lots) if (lot.reserved && inPolygon(mark.pos.x, mark.pos.z, lot.polygon)) this.claimed.add(lot.reserved);
    }
    for (const item of planStreets(this.world)) this.at(item.x, item.z).furniture.push(item);
    this.trimmed = trimForFootways(this.world.walk, this.world.layout.lots);
    for (const chunk of this.chunks.values()) {
      for (let i = 0; i < 9; i++) {
        const x = chunk.minX + CHUNK_SIZE * (0.15 + 0.35 * (i % 3)), z = chunk.minZ + CHUNK_SIZE * (0.15 + 0.35 * Math.floor(i / 3));
        chunk.districts.add(this.world.districtAt(x, z).id);
      }
    }
    this.farQueue = this.view ? [...this.chunks.values()] : [];
  }

  // ───────── building
  private buildLot(plot: Lot, sink: Sink, data: MeshData): void {
    // A car park is all open ground: nothing to pull back.
    const trim = plot.use === 'parking' ? undefined : this.trimmed.get(plot.id);
    if (trim === null) return;
    const lot = trim ?? plot;
    data.ground = lot.ground;
    const rng = new Rng(lot.seed);
    try {
      if (!lot.reserved) (this.custom.get(lot.district)?.style ?? defaultStyle(lot.district)).buildLot(lot, rng, sink);
      else if (!this.claimed.has(lot.reserved)) {
        // Signs in the street are in Portuguese whatever the language of the menus.
        const name = this.world.tryPoi(lot.reserved)?.name;
        buildReserved(lot, rng, sink, typeof name === 'string' ? name : name?.pt);
      }
    } catch (err) {
      this.ctx.reportError(err, `city style ${lot.district}`);
    }
  }

  private buildLandmark(mark: Landmark, sink: Sink, data: MeshData): void {
    data.ground = this.world.groundHeight(mark.pos.x, mark.pos.z);
    try { mark.build(sink, new Rng(mark.id)); } catch (err) { this.ctx.reportError(err, `city landmark ${mark.id}`); }
  }

  private *nearJob(chunk: Chunk): Generator<void, void, void> {
    const data = this.data, lists = emptyLists(), heads: SignalHead[] = [];
    data.reset();
    const sink = new Sink(0, this.view ? data : null, lists, this.view?.signs ?? null);
    const parts: THREE.BufferGeometry[] = [];
    const cut = (): void => {
      if (!data.nv) return;
      parts.push(data.toGeometry());
      data.reset();
    };
    const quarter = (lot: Lot): number => Number(lot.rect.x > chunk.minX + CHUNK_SIZE / 2) + 2 * Number(lot.rect.z > chunk.minZ + CHUNK_SIZE / 2);
    let current = 0;
    for (const lot of [...chunk.lots].sort((a, b) => quarter(a) - quarter(b))) {
      if (quarter(lot) !== current) { current = quarter(lot); cut(); }
      this.buildLot(lot, sink, data);
      yield;
    }
    for (const mark of chunk.landmarks) { this.buildLandmark(mark, sink, data); yield; }
    for (const item of chunk.furniture) {
      if (item.decor && this.custom.get(item.district)?.dress.length) continue;
      sink.prop(item.id, item, item.heading);
      if (item.signal) heads.push({ x: item.x, y: item.y, z: item.z, heading: item.heading, ...item.signal });
    }
    const info: ChunkInfo = { cx: chunk.cx, cz: chunk.cz, minX: chunk.minX, minZ: chunk.minZ, size: CHUNK_SIZE, lots: chunk.lots };
    for (const district of chunk.districts) {
      for (const style of this.custom.get(district)?.dress ?? []) {
        data.ground = this.world.groundHeight(chunk.minX + CHUNK_SIZE / 2, chunk.minZ + CHUNK_SIZE / 2);
        try { style.dress!(info, new Rng(`dress:${chunk.cx}:${chunk.cz}:${district}`), sink); } catch (err) { this.ctx.reportError(err, `city dress ${district}`); }
        yield;
      }
    }
    cut();
    this.commit(chunk, parts, lists, heads);
  }

  private collider(spec: ColliderSpec, footprints: Footprint[]): RAPIER.Collider | null {
    const physics = this.ctx.get('physics');
    if (spec.kind === 'box') {
      if (!(spec.hx > 0 && spec.hy > 0 && spec.hz > 0)) return null;
      footprints.push({ x: spec.x, z: spec.z, hx: spec.hx, hz: spec.hz, cos: Math.cos(spec.yaw), sin: Math.sin(spec.yaw), top: spec.y + spec.hy });
      const thin = spec.hx < 0.25 && spec.hz < 0.25;
      return physics.addBox(spec, { x: spec.hx, y: spec.hy, z: spec.hz }, { x: 0, y: Math.sin(spec.yaw / 2), z: 0, w: Math.cos(spec.yaw / 2) },
        { groups: thin ? Groups.THIN : Groups.STATIC });
    }
    if (spec.kind === 'cylinder') {
      footprints.push({ x: spec.x, z: spec.z, hx: spec.radius * 0.85, hz: spec.radius * 0.85, cos: 1, sin: 0, top: spec.y + spec.halfHeight });
      return physics.addCylinder(spec, spec.halfHeight, spec.radius, { groups: spec.radius < 0.2 ? Groups.THIN : Groups.STATIC });
    }
    const bounds = new THREE.Box3().setFromArray(spec.points);
    footprints.push({
      x: (bounds.min.x + bounds.max.x) / 2, z: (bounds.min.z + bounds.max.z) / 2,
      hx: (bounds.max.x - bounds.min.x) / 2, hz: (bounds.max.z - bounds.min.z) / 2, cos: 1, sin: 0, top: bounds.max.y,
    });
    if (spec.kind === 'mesh') return physics.addTrimesh(spec.points, spec.indices, { groups: Groups.STATIC });
    const hull = physics.R.ColliderDesc.convexHull(spec.points);
    return hull ? physics.world.createCollider(hull.setCollisionGroups(Groups.STATIC).setFriction(0.8)) : null;
  }

  private commit(chunk: Chunk, parts: THREE.BufferGeometry[], lists: SinkLists, heads: SignalHead[]): void {
    const near: Near = { meshes: [], pools: null, colliders: [], footprints: [], props: [], lamps: lists.lamps, heads };
    for (const spec of lists.colliders) {
      const c = this.collider(spec, near.footprints);
      if (c) near.colliders.push(c);
    }
    for (const at of lists.props) {
      const prop = this.props.add(at);
      if (!prop) continue;
      near.props.push(prop);
      near.lamps.push(...prop.lamps);
      // So that the lenses go out with their pole when it is knocked over.
      for (const head of heads) if (head.x === at.x && head.z === at.z) head.prop = prop;
    }
    const view = this.view;
    if (view) {
      for (const geometry of parts) {
        const mesh = new THREE.Mesh(geometry, view.material);
        mesh.name = `city-chunk:${chunk.cx},${chunk.cz}`;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        view.scene.add(mesh);
        near.meshes.push(mesh);
      }
      near.pools = view.lamps.pools(near.lamps);
      if (near.pools) view.scene.add(near.pools);
      if (chunk.far !== null) view.far.show(chunk.far, false);
    }
    chunk.near = near;
    this.changed = true;
  }

  private release(chunk: Chunk): void {
    const near = chunk.near;
    if (!near) return;
    const physics = this.ctx.get('physics');
    for (const c of near.colliders) physics.removeCollider(c);
    for (const p of near.props) this.props.remove(p);
    for (const mesh of [...near.meshes, near.pools]) {
      if (!mesh) continue;
      this.view!.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    chunk.near = null;
    if (chunk.far !== null) this.view!.far.show(chunk.far, true);
    this.changed = true;
  }

  private releaseAll(): void {
    for (const chunk of this.chunks.values()) this.release(chunk);
    this.queue = [];
    this.active = null;
  }

  private finishActive(): void {
    if (!this.active) return;
    while (!this.active.job.next().done);
    this.active = null;
  }

  // ───────── streaming
  /** Decides what should be near. `player` keeps its own surroundings loaded. */
  plan(focus: Vec3Like, player: Vec3Like | null, detail: number, draw: number): void {
    const tick = this.ctx.clock.tick;
    const wanted: { chunk: Chunk; d: number }[] = [];
    for (const chunk of this.chunks.values()) {
      const d = distanceTo(chunk, focus), dp = player ? distanceTo(chunk, player) : Infinity;
      const want = d < detail || dp < AROUND_PLAYER || tick < chunk.keep;
      if (want && !chunk.near) wanted.push({ chunk, d: Math.min(d, dp) });
      else if (!want && chunk.near && d > detail + HYSTERESIS && dp > AROUND_PLAYER + HYSTERESIS) this.release(chunk);
      if (chunk.far !== null) this.view!.far.show(chunk.far, !chunk.near && (chunk.tall || d < draw));
    }
    wanted.sort((a, b) => a.d - b.d);
    this.queue = wanted.map((w) => w.chunk).filter((c) => c !== this.active?.chunk);
  }

  /** Advances the near builds by a fixed amount of work. */
  work(): void {
    for (let units = UNITS_PER_STEP; units > 0; units--) {
      if (!this.active) {
        const chunk = this.queue.shift();
        if (!chunk) return;
        if (chunk.near) continue;
        this.active = { chunk, job: this.nearJob(chunk) };
      }
      if (this.active.job.next().done) this.active = null;
    }
  }

  /** Builds everything within `radius` of a point now and holds it for a few seconds. */
  ensure(pos: Vec3Like, radius: number): void {
    this.finishActive();
    for (const chunk of this.chunks.values()) {
      if (distanceTo(chunk, pos) > radius) continue;
      chunk.keep = this.ctx.clock.tick + 240;
      if (chunk.near) continue;
      this.active = { chunk, job: this.nearJob(chunk) };
      this.finishActive();
    }
    this.queue = this.queue.filter((c) => !c.near);
  }

  /** Builds silhouettes for up to `budget` milliseconds (visual only, so wall-clock time is fine). */
  farWork(budget: number, focus: Vec3Like, draw: number): void {
    const view = this.view;
    if (!view) return;
    const start = performance.now();
    while (this.farQueue.length && performance.now() - start < budget) {
      const chunk = this.farQueue.pop()!, data = this.farData, lists = emptyLists();
      data.reset();
      const sink = new Sink(1, data, lists, view.signs);
      for (const lot of chunk.lots) this.buildLot(lot, sink, data);
      for (const mark of chunk.landmarks) this.buildLandmark(mark, sink, data);
      for (const item of chunk.furniture) {
        if (item.id !== 'street_lamp') continue;
        data.ground = item.y;
        sink.lamp({ x: item.x, y: item.y + 5.3, z: item.z }, 0xffa54a, 9);
      }
      if (!data.nv) continue;
      chunk.far = view.far.add(data.toGeometry());
      view.far.show(chunk.far, !chunk.near && (chunk.tall || distanceTo(chunk, focus) < draw));
    }
  }

  // ───────── queries
  get loading(): number { return this.queue.length + (this.active ? 1 : 0); }

  *nearLamps(): Iterable<readonly LampSpec[]> {
    for (const chunk of this.chunks.values()) if (chunk.near) yield chunk.near.lamps;
  }

  signalHeads(around: Vec3Like, radius: number): SignalHead[] {
    const out: SignalHead[] = [];
    for (const chunk of this.chunks.values()) {
      if (chunk.near && distanceTo(chunk, around) < radius) out.push(...chunk.near.heads.filter((h) => !h.prop?.hidden));
    }
    return out;
  }

  propsNear(pos: Vec3Like, radius: number): PropInstance[] {
    const out: PropInstance[] = [];
    for (const chunk of this.chunks.values()) {
      if (!chunk.near || distanceTo(chunk, pos) > radius) continue;
      for (const p of chunk.near.props) if (!p.hidden && (p.pos.x - pos.x) ** 2 + (p.pos.z - pos.z) ** 2 <= radius * radius) out.push(p);
    }
    return out;
  }

  roofAt(x: number, z: number): number {
    const cx = Math.floor(x / CHUNK_SIZE), cz = Math.floor(z / CHUNK_SIZE);
    const ground = this.world.groundHeight(x, z);
    let top = 0;
    for (let i = cx - 1; i <= cx + 1; i++) {
      for (let j = cz - 1; j <= cz + 1; j++) {
        const chunk = this.chunks.get(keyOf(i, j));
        if (!chunk) continue;
        if (chunk.near) {
          for (const f of chunk.near.footprints) {
            const dx = x - f.x, dz = z - f.z;
            if (Math.abs(dx * f.cos - dz * f.sin) <= f.hx && Math.abs(dx * f.sin + dz * f.cos) <= f.hz) top = Math.max(top, f.top - ground);
          }
        } else {
          // Not built yet: the plot's height limit is a good enough answer from afar.
          for (const lot of chunk.lots) if (isBuilding(lot.use) && inPolygon(x, z, lot.polygon)) top = Math.max(top, lot.maxHeight);
        }
      }
    }
    return top;
  }

  dispose(): void {
    this.releaseAll();
    this.chunks.clear();
    this.farQueue = [];
  }
}
