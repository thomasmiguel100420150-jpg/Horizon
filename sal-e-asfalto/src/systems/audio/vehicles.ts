/** Vehicle sound: engine, tyres, wind, horn, siren, fire, crashes, doors and splashes. */
import {
  SURFACES, sfx, type EngineSound, type GameContext, type SurfaceKind, type Vec3Like, type Vehicle, type VehicleClass,
} from '../../contracts';
import { clamp, clamp01, damp, lerp, smoothstep } from '../../core/math';
import { Rng } from '../../core/rng';
import { ENGINE_RATE, bandWeights, engineSpeeds, renderEngineLoop, type EngineLoop } from './enginesynth';
import type { AudioEngine } from './service';
import { distanceGain } from './spatial';

const HARD: ReadonlySet<SurfaceKind> = new Set(['asphalt', 'concrete', 'cobble', 'sidewalk', 'wood', 'metal', 'rock', 'interior']);
const LOUD: Record<EngineSound, number> = {
  small: 0.85, four: 0.9, six: 0.95, v8: 1.1, diesel: 1, twostroke: 0.6, bike: 0.75, bigbike: 1, electric: 0.3, outboard: 0.85, marine: 1.1, turbine: 1, none: 0,
};
/** Exhausts that crackle when the foot comes off. */
const POPS: ReadonlySet<EngineSound> = new Set(['six', 'v8', 'bike', 'bigbike', 'twostroke']);
const OPEN: ReadonlySet<VehicleClass> = new Set(['moped', 'motorcycle', 'bicycle', 'jetski', 'boat', 'heli', 'buggy']);
const DOORLESS: ReadonlySet<VehicleClass> = new Set(['moped', 'motorcycle', 'bicycle', 'jetski']);
const hornOf = (cls: VehicleClass): string =>
  cls === 'compact' || cls === 'buggy' ? 'veh_horn_small'
    : cls === 'truck' || cls === 'bus' ? 'veh_horn_truck'
      : cls === 'moped' || cls === 'motorcycle' || cls === 'bicycle' ? 'veh_horn_bike'
        : cls === 'boat' ? 'veh_horn_boat' : 'veh_horn_car';
const volumeOf = (id: string): number => sfx.tryGet(id)?.volume ?? 0.5;

interface Band { loop: EngineLoop; buffer: AudioBuffer }

/** A looping source with its own level, started the first time it is heard. */
class Strip {
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private level = 0;
  private rate = 1;
  constructor(private readonly ac: AudioContext, private readonly buffer: () => AudioBuffer, private readonly into: AudioNode) {}

  /** `offset` seconds into the loop: engine bands start together at 0 to stay in step. */
  start(offset: number): void {
    const b = this.buffer();
    this.source = this.ac.createBufferSource();
    this.gain = this.ac.createGain();
    this.source.buffer = b;
    this.source.loop = true;
    this.gain.gain.value = 0;
    this.source.connect(this.gain);
    this.gain.connect(this.into);
    this.source.start(0, offset % b.duration);
  }

  set(level: number, rate = 1, tau = 0.04): void {
    if (!this.source) {
      if (level < 0.004) return;
      this.start(Math.random() * 3);
    }
    const now = this.ac.currentTime;
    if (Math.abs(level - this.level) > 0.003) this.gain!.gain.setTargetAtTime((this.level = level), now, tau);
    if (Math.abs(rate - this.rate) > 0.002) this.source!.playbackRate.setTargetAtTime((this.rate = rate), now, tau);
  }

  /** Stops at audio time `at`; returns the source so that its end can be heard. */
  stop(at: number): AudioBufferSourceNode | null {
    const source = this.source, gain = this.gain;
    if (!source || !gain) return null;
    gain.gain.setTargetAtTime(0, this.ac.currentTime, 0.03);
    source.onended = () => { source.disconnect(); gain.disconnect(); };
    source.stop(at);
    return source;
  }
}

/** Everything one vehicle is doing right now. `mine` gets the whole treatment. */
class VehicleVoice {
  private readonly ac: AudioContext;
  private readonly panner: StereoPannerNode;
  private readonly near: GainNode;
  private readonly far: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly loops: EngineLoop[];
  private readonly bands: Strip[];
  private readonly squeal: Strip;
  private readonly gravel: Strip;
  private readonly water: Strip;
  private readonly roll: Strip;
  private readonly wind: Strip;
  private readonly horn: Strip;
  private readonly siren: Strip;
  private readonly fire: Strip;
  private readonly hornId: string;
  private readonly weights = [0, 0, 0];
  private rpm: number;
  private load = 0;
  private on: number;
  private gear: number;
  private running: boolean;
  private crank = 0;
  private shifting = 0;
  private popIn = 0.2;
  private readonly sent = { near: -1, far: -1, pan: 0, cutoff: 0 };

  constructor(private readonly audio: AudioEngine, private readonly game: GameContext, readonly v: Vehicle, readonly mine: boolean, bank: Band[]) {
    const ac = (this.ac = audio.context!);
    this.panner = ac.createStereoPanner();
    this.panner.connect(audio.bus('sfx')!);
    this.near = ac.createGain();
    this.far = ac.createGain();
    this.tone = ac.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 2000;
    this.near.gain.value = this.far.gain.value = mine ? 1 : 0;
    this.tone.connect(this.near);
    this.near.connect(this.panner);
    this.far.connect(this.panner);
    this.loops = bank.map((b) => b.loop);
    this.bands = bank.map((b) => new Strip(ac, () => b.buffer, this.tone));
    for (const band of this.bands) band.start(0);
    const strip = (id: string, into: AudioNode): Strip => new Strip(ac, () => audio.sound(sfx.get(id))!, into);
    this.squeal = strip('veh_squeal', this.near);
    this.gravel = strip('veh_gravel', this.near);
    this.water = strip('veh_water', this.near);
    this.roll = strip('veh_roll', this.near);
    this.wind = strip('veh_wind', this.near);
    this.hornId = hornOf(v.spec.class);
    this.horn = strip(this.hornId, this.far);
    this.siren = strip('veh_siren', this.far);
    this.fire = strip('veh_fire', this.near);
    this.running = v.engineOn && !v.wrecked;
    this.on = this.running ? 1 : 0;
    this.gear = v.gear;
    this.rpm = Math.max(v.spec.engine.idle, v.rpm * v.spec.engine.redline);
  }

  update(dt: number, time: number): void {
    const v = this.v, doppler = this.mine ? 1 : this.place();
    this.motor(dt, time, doppler);
    this.ground();
    this.horn.set(v.controls.horn && !v.wrecked ? volumeOf(this.hornId) : 0, doppler, 0.012);
    this.siren.set(v.siren ? volumeOf('veh_siren') : 0, doppler, 0.05);
    this.fire.set(v.onFire ? volumeOf('veh_fire') : 0);
  }

  /** Distance, side and Doppler shift of somebody else's vehicle. */
  private place(): number {
    const v = this.v, ears = this.audio.listener, now = this.ac.currentTime;
    const d = ears.distance(v.position);
    const near = distanceGain(d, 9, 75), far = distanceGain(d, 14, 230), pan = ears.pan(v.position);
    if (Math.abs(near - this.sent.near) > 0.005) this.near.gain.setTargetAtTime((this.sent.near = near), now, 0.08);
    if (Math.abs(far - this.sent.far) > 0.005) this.far.gain.setTargetAtTime((this.sent.far = far), now, 0.08);
    if (Math.abs(pan - this.sent.pan) > 0.02) this.panner.pan.setTargetAtTime((this.sent.pan = pan), now, 0.08);
    const p = ears.position, u = ears.velocity;
    const away = ((v.position.x - p.x) * (v.velocity.x - u.x) + (v.position.z - p.z) * (v.velocity.z - u.z)) / Math.max(1, d);
    return clamp(343 / (343 + away), 0.88, 1.14);
  }

  private motor(dt: number, time: number, doppler: number): void {
    const v = this.v, { idle, redline, sound } = v.spec.engine;
    if (!this.bands.length) return;
    const running = v.engineOn && !v.wrecked;
    if (running && !this.running && this.mine) {
      this.audio.play('veh_start', { at: v.position });
      this.crank = 0.55;
    }
    this.running = running;
    this.crank = Math.max(0, this.crank - dt);
    this.on = damp(this.on, running && this.crank === 0 ? 1 : 0, running ? 10 : 6, dt);

    this.rpm = damp(this.rpm, running ? Math.max(idle, v.rpm * redline) : idle * 0.6, 22, dt);
    let rpm = this.rpm;
    // An idling engine never quite holds still.
    if (rpm < idle * 1.2) rpm *= 1 + 0.02 * Math.sin(time * 21 + v.id) * Math.sin(time * 5.7 + v.id * 3);
    const revs = clamp01((rpm - idle) / (redline - idle));
    const pedal = v.braking ? 0 : clamp01(v.gear < 0 ? -v.controls.throttle : v.controls.throttle);
    this.load = damp(this.load, pedal, 11, dt);

    if (v.gear !== this.gear) {
      if (v.gear > 0 && this.gear > 0 && sound !== 'electric') {
        this.shifting = 0.13;
        if (this.mine) this.audio.play('veh_shift', { at: v.position });
        if (this.mine && POPS.has(sound) && v.gear > this.gear && pedal > 0.7) this.audio.play('veh_pop', { at: v.position, delay: 0.06 });
      }
      this.gear = v.gear;
    }
    this.shifting = Math.max(0, this.shifting - dt);
    if (this.mine && running && POPS.has(sound) && this.load < 0.05 && revs > 0.45) {
      this.popIn -= dt;
      if (this.popIn <= 0) {
        this.audio.play('veh_pop', { at: v.position, volume: revs });
        this.popIn = 0.07 + Math.random() * 0.4;
      }
    }

    const level = LOUD[sound] * this.on * (this.shifting > 0 ? 0.4 : 1) * (0.42 + 0.5 * this.load + 0.25 * revs) * (this.mine ? 0.8 : 0.6);
    bandWeights(rpm, this.loops, this.weights);
    for (let i = 0; i < this.bands.length; i++) this.bands[i].set(level * this.weights[i], (rpm / this.loops[i].rpm) * doppler, 0.03);
    // Open throttle brightens the exhaust, closing it muffles.
    const cutoff = lerp(900 + 2200 * revs, 3200 + 7000 * revs, this.load);
    if (Math.abs(cutoff - this.sent.cutoff) > 40) this.tone.frequency.setTargetAtTime((this.sent.cutoff = cutoff), this.ac.currentTime, 0.05);
  }

  /** Tyres, road, spray and wind. */
  private ground(): void {
    const v = this.v, speed = Math.abs(v.speed);
    let hard = 0, loose = 0, soft = 0, bumps = 0, down = 0;
    for (const w of v.wheels) {
      if (!w.onGround || w.detached) continue;
      down++;
      bumps += SURFACES[w.surface].bumps;
      if (HARD.has(w.surface)) hard = Math.max(hard, w.slip);
      else {
        loose = Math.max(loose, w.slip);
        soft++;
      }
    }
    const wet = this.game.tryGet('weather')?.wetness ?? 0;
    const squeal = smoothstep(0.12, 0.85, hard) * (1 - 0.65 * wet);
    this.squeal.set(squeal * volumeOf('veh_squeal'), 0.86 + hard * 0.16 + Math.min(speed, 40) * 0.003);
    const dirt = down ? smoothstep(0.05, 0.7, loose) + (soft / down) * smoothstep(1.5, 22, speed) * 0.55 : 0;
    this.gravel.set(Math.min(1, dirt) * volumeOf('veh_gravel'), 0.75 + Math.min(speed, 35) / 70);

    const boat = v.spec.sim === 'boat';
    const spray = boat ? smoothstep(0.5, 18, speed) : down ? wet * smoothstep(5, 30, speed) * 0.4 : 0;
    this.water.set(spray * volumeOf('veh_water'), 0.85 + Math.min(speed, 40) / 130);
    if (!this.mine) return;
    const rumble = down && !boat ? smoothstep(1, 32, speed) * (0.3 + (bumps / down) * 1.3) : 0;
    this.roll.set(Math.min(1, rumble) * volumeOf('veh_roll'), 0.7 + Math.min(speed, 50) / 60);
    const air = clamp01((speed - 8) / 40) ** 2 * (OPEN.has(v.spec.class) ? 1.5 : 0.8);
    this.wind.set(Math.min(1, air) * volumeOf('veh_wind'), 0.8 + Math.min(speed, 60) / 110);
  }

  dispose(fade = 0.15): void {
    const at = this.ac.currentTime + fade;
    let last: AudioBufferSourceNode | null = null;
    for (const s of [...this.bands, this.squeal, this.gravel, this.water, this.roll, this.wind, this.horn, this.siren, this.fire]) last = s.stop(at) ?? last;
    if (!last) return this.panner.disconnect();
    const source = last, done = source.onended;
    source.onended = (e) => {
      done?.call(source, e);
      this.panner.disconnect();
    };
  }
}

export class VehicleSounds {
  private readonly voices = new Map<number, VehicleVoice>();
  private readonly recorded = new Map<string, Band>();
  private readonly queued = new Set<string>();
  private readonly sunk = new Set<number>();
  private readonly offs: (() => void)[];
  private retune = 0;
  private mine = -1;
  private readonly lastCrash = { time: -1, x: 0, z: 0 };

  constructor(private readonly ctx: GameContext, private readonly audio: AudioEngine) {
    const on = ctx.events.on.bind(ctx.events);
    this.offs = [
      on('vehicle:impact', ({ vehicle, dv, point }) => this.impact(vehicle, dv, point)),
      on('vehicle:landed', ({ vehicle, airTime }) => {
        if (airTime > 0.35) audio.play('veh_land', { at: vehicle.position, volume: clamp01(airTime) });
      }),
      on('character:entered', ({ vehicle }) => this.door(vehicle)),
      on('character:exited', ({ vehicle }) => this.door(vehicle)),
      on('player:teleported', () => this.silence()),
    ];
  }

  /** Vehicles with a voice right now. */
  get heard(): number { return this.voices.size; }

  private door(v: Vehicle): void {
    if (!DOORLESS.has(v.spec.class)) this.audio.play('veh_door', { at: v.position });
  }

  private impact(v: Vehicle, dv: number, point: Vec3Like): void {
    if (dv < 1.2) return;
    const now = this.ctx.clock.time, last = this.lastCrash;
    // Both sides of a crash report it: one noise is enough.
    if (now - last.time < 0.1 && Math.hypot(point.x - last.x, point.z - last.z) < 4) return;
    last.time = now; last.x = point.x; last.z = point.z;
    const id = dv < 4 ? 'veh_crash_small' : dv < 9 ? 'veh_crash_mid' : 'veh_crash_big';
    this.audio.play(id, { at: point, volume: clamp(0.3 + dv / 13, 0.3, 1), pitch: 1.08 - Math.min(0.22, dv * 0.012) });
    if (dv > 8 && v === this.ctx.tryGet('player')?.vehicle) this.audio.duck('music', 0.6, 0.9);
  }

  private band(v: Vehicle, i: number): Band {
    const { sound, idle, redline } = v.spec.engine, key = `${sound}:${idle}:${redline}:${i}`;
    let band = this.recorded.get(key);
    if (!band) {
      const r = new Rng(key);
      const loop = renderEngineLoop(sound as Exclude<EngineSound, 'none'>, engineSpeeds(sound, idle, redline)[i], () => r.next());
      band = { loop, buffer: this.audio.buffer(`engine:${key}`, ENGINE_RATE, () => loop.samples)! };
      this.recorded.set(key, band);
    }
    return band;
  }

  /** All bands for the player's vehicle; background traffic makes do with the middle one. */
  private bank(v: Vehicle, mine: boolean): Band[] {
    const { sound, idle, redline } = v.spec.engine;
    const all = engineSpeeds(sound, idle, redline).map((_, i) => i);
    return (mine || all.length < 3 ? all : [1]).map((i) => this.band(v, i));
  }

  /** Records the engines around ahead of time, a band at a time, so getting in never stutters. */
  private prepare(v: Vehicle): void {
    const { sound, idle, redline } = v.spec.engine, key = `${sound}:${idle}:${redline}`;
    if (this.queued.has(key)) return;
    this.queued.add(key);
    engineSpeeds(sound, idle, redline).forEach((_, i) => this.audio.later(() => this.band(v, i)));
  }

  update(dt: number): void {
    const vehicles = this.ctx.tryGet('vehicles');
    if (!this.audio.context || !vehicles) return;
    const list = vehicles.list(), mine = this.ctx.tryGet('player')?.vehicle ?? null;
    this.splashes(list);
    this.retune -= dt;
    if (this.retune <= 0 || (mine?.id ?? -1) !== this.mine) {
      this.retune = 0.25;
      this.mine = mine?.id ?? -1;
      this.choose(list, mine);
    }
    for (const voice of this.voices.values()) voice.update(dt, this.ctx.clock.time);
  }

  /** The player's vehicle and the few closest others that are making noise. */
  private choose(list: ReadonlyArray<Vehicle>, mine: Vehicle | null): void {
    const others: { v: Vehicle; rank: number }[] = [];
    for (const v of list) {
      if (v === mine || (!v.alive && !v.onFire)) continue;
      const d = this.audio.listener.distance(v.position);
      if (d < 120) this.prepare(v);
      const heard = (v.engineOn && v.spec.engine.sound !== 'none' && d < 75) || ((v.siren || v.controls.horn) && d < 220) || (v.onFire && d < 60);
      if (heard) others.push({ v, rank: d - (v.siren ? 120 : 0) - (v.controls.horn ? 40 : 0) });
    }
    others.sort((a, b) => a.rank - b.rank);
    const limit = this.ctx.tryGet('render')?.quality.tier === 'low' ? 2 : 4;
    const wanted = new Map<number, Vehicle>(others.slice(0, limit).map((o) => [o.v.id, o.v]));
    if (mine) wanted.set(mine.id, mine);
    for (const [id, voice] of this.voices) {
      if (wanted.get(id) === voice.v && voice.mine === (id === mine?.id)) continue;
      voice.dispose();
      this.voices.delete(id);
    }
    for (const [id, v] of wanted) {
      if (!this.voices.has(id)) this.voices.set(id, new VehicleVoice(this.audio, this.ctx, v, v === mine, this.bank(v, v === mine)));
    }
  }

  private splashes(list: ReadonlyArray<Vehicle>): void {
    for (const v of list) {
      if (!v.submerged) this.sunk.delete(v.id);
      else if (!this.sunk.has(v.id)) {
        this.sunk.add(v.id);
        this.audio.play('veh_splash', { at: v.position });
      }
    }
  }

  silence(): void {
    for (const voice of this.voices.values()) voice.dispose();
    this.voices.clear();
    this.retune = 0;
  }

  dispose(): void {
    this.silence();
    this.offs.forEach((off) => off());
  }
}
