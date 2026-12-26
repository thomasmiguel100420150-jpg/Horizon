/** The CityService: decides what to stream, and keeps the look of the city in step with the hour. */
import * as THREE from 'three';
import './baseprops';
import type { CityService, PropInstance } from '../../contracts/city';
import type { GameContext, Vec3Like } from '../../contracts/core';
import { FarLayer } from './far';
import { LampField } from './lamps';
import { cityUniforms, createCityMaterial, setLowDetail, type CityUniforms } from './material';
import { PropField } from './props';
import { SignalLenses } from './signals';
import { SignAtlas, loadSignFonts } from './signs';
import { CHUNK_SIZE, Streamer, type Visuals } from './stream';

/** Fixed ticks between streaming decisions. */
const PLAN_EVERY = 10;
/** A focus pinned by `setFocus` is let go once the player or camera has travelled this far. */
const PIN_RELEASE = 40;
const ENSURE_RADIUS = 100;
const ORIGIN = new THREE.Vector3();

export interface Look extends Visuals {
  uniforms: CityUniforms;
  lenses: SignalLenses;
  dispose(): void;
}

/** Everything that only exists with a renderer. Null when headless. */
export const createLook = async (ctx: GameContext): Promise<Look | null> => {
  const render = ctx.tryGet('render');
  if (ctx.headless || !render) return null;
  await loadSignFonts();
  const uniforms = cityUniforms(), signs = new SignAtlas();
  uniforms.uCityAtlas.value = signs.texture;
  const material = createCityMaterial(uniforms, render.quality.tier === 'low');
  const lamps = new LampField(ctx.scene, ctx.get('world'));
  lamps.setCount(render.quality.lights);
  const far = new FarLayer(ctx.scene, material), lenses = new SignalLenses(ctx.scene);
  const unsubscribe = render.onQuality((q) => {
    setLowDetail(material, q.tier === 'low');
    lamps.setCount(q.lights);
  });
  return {
    scene: ctx.scene, material, signs, lamps, far, uniforms, lenses,
    dispose() {
      unsubscribe();
      for (const part of [lamps, far, lenses, material, signs]) part.dispose();
    },
  };
};

export class City implements CityService {
  readonly chunkSize = CHUNK_SIZE;
  private props: PropField;
  private streamer: Streamer;
  private pin: THREE.Vector3 | null = null;
  private pinnedFrom = new THREE.Vector3();
  private auto = new THREE.Vector3();
  private sincePlan = 0;

  constructor(private ctx: GameContext, private look: Look | null) {
    this.props = new PropField(ctx.get('physics'), look ? ctx.scene : null, look?.material ?? null, look?.signs ?? null);
    this.streamer = new Streamer(ctx, ctx.get('world'), this.props, look);
  }

  /** Reads the layout and the registries and builds the surroundings. Call again if lots are added later. */
  reload(): void {
    this.streamer.index();
    this.ensure(this.focus());
    this.plan();
    // Behind the loading screen; a test or a screenshot wants the whole skyline at once.
    this.streamer.farWork(this.ctx.testMode ? Infinity : 500, this.focus(), this.drawDistance);
  }

  private get drawDistance(): number { return this.ctx.tryGet('render')?.quality.drawDistance ?? 1400; }

  /** The player while the camera follows them, otherwise wherever the camera is. */
  private follow(): THREE.Vector3 {
    const player = this.ctx.tryGet('player'), camera = this.ctx.tryGet('camera'), render = this.ctx.tryGet('render');
    if (player && (!camera || camera.mode === 'follow')) return this.auto.copy(player.position);
    return this.auto.copy(render?.camera.position ?? player?.position ?? ORIGIN);
  }

  private focus(): THREE.Vector3 {
    const at = this.follow();
    if (this.pin && at.distanceTo(this.pinnedFrom) > PIN_RELEASE) this.pin = null;
    return this.pin ?? at;
  }

  private plan(): void {
    this.sincePlan = 0;
    const detail = this.ctx.tryGet('render')?.quality.detailDistance ?? 240;
    this.streamer.plan(this.focus(), this.ctx.tryGet('player')?.position ?? null, detail, this.drawDistance);
  }

  step(): void {
    if (++this.sincePlan >= PLAN_EVERY) this.plan();
    this.streamer.work();
  }

  frame(): void {
    const look = this.look;
    if (!look) return;
    const render = this.ctx.get('render'), time = this.ctx.tryGet('time'), dt = this.ctx.clock.realDt;
    const u = look.uniforms;
    u.uCityNight.value = time?.night ?? render.uniforms.uNight.value;
    const lit = time ? time.lampsOn && !time.blackout : u.uCityNight.value > 0.5;
    u.uCityLamps.value = THREE.MathUtils.damp(u.uCityLamps.value, lit ? 1 : 0, 5, dt);
    u.uCityDark.value = time?.blackout ? 1 : 0;
    u.uCityWet.value = render.uniforms.uWet.value;
    u.uCitySky.value.copy(render.uniforms.uFogColor.value);
    this.streamer.farWork(3, this.focus(), this.drawDistance);
    this.props.update(render.camera, render.quality.detailDistance / 240);
    look.lamps.update(dt, render.camera.position, u.uCityLamps.value, () => this.streamer.nearLamps());
    if (this.streamer.changed) {
      this.streamer.changed = false;
      look.lenses.dirty = true;
    }
    look.lenses.update(dt, this.ctx.tryGet('signals'), () => this.streamer.signalHeads(render.camera.position, 250));
  }

  ensure(pos: Vec3Like, radius = ENSURE_RADIUS): void { this.streamer.ensure(pos, radius); }

  setFocus(pos: Vec3Like): void {
    this.pinnedFrom.copy(this.follow());
    this.pin = new THREE.Vector3(pos.x, pos.y, pos.z);
    this.sincePlan = PLAN_EVERY;
  }

  propsNear(pos: Vec3Like, radius: number): PropInstance[] { return this.streamer.propsNear(pos, radius); }

  detachProp(p: PropInstance): void {
    this.props.detach(p);
    if (this.look) this.look.lenses.dirty = true;
  }

  propOf(colliderHandle: number): PropInstance | null { return this.props.owner(colliderHandle); }
  propMesh(id: string): THREE.Object3D | null { return this.props.standalone(id); }
  roofAt(x: number, z: number): number { return this.streamer.roofAt(x, z); }
  get loading(): number { return this.streamer.loading; }

  dispose(): void {
    this.streamer.dispose();
    this.props.dispose();
    this.look?.dispose();
  }
}
