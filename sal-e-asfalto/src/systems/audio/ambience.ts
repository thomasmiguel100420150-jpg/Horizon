/** The sound of where you are: beds that follow district, coast, hour and weather, and calls over them. */
import type { DistrictId, GameContext, LoopHandle, VehicleClass, WorldService } from '../../contracts';
import { clamp01, damp } from '../../core/math';
import type { Rng } from '../../core/rng';
import type { AudioEngine } from './service';

export interface Surroundings {
  district: DistrictId;
  /** 0 inland .. 1 on the water. */
  coast: number;
  night: number;
  hours: number;
  rain: number;
  storm: boolean;
  windSpeed: number;
  altitude: number;
  /** Shut in a car or a building. */
  inside: boolean;
}
const BEDS = ['city', 'sea', 'crickets', 'frogs', 'rain', 'wind'] as const;
/** Chance sounds: [sound, nearest, farthest, lowest, highest]. */
const CALLS = {
  gulls: ['amb_gull', 16, 60, 6, 18], birds: ['amb_bird', 6, 30, 2, 9], dogs: ['amb_dog', 30, 80, 0, 2],
  horns: ['amb_horn', 40, 90, 0, 2], owls: ['amb_owl', 20, 50, 3, 8], thunder: ['amb_thunder', 0, 0, 0, 0],
} as const;
/** Bed levels 0..1 and calls per second. */
export type Mix = Record<(typeof BEDS)[number] | keyof typeof CALLS, number>;

const URBAN: Record<DistrictId, number> = { centro: 1, torres: 0.85, operaria: 0.85, morro: 0.75, cais: 0.7, orla: 0.6, bromelia: 0.35, coroa: 0.25, salinas: 0.15, mata: 0, mar: 0 };
const GREEN: Record<DistrictId, number> = { mata: 1, coroa: 0.6, bromelia: 0.55, morro: 0.25, salinas: 0.2, orla: 0.2, torres: 0.1, operaria: 0.1, centro: 0.08, cais: 0, mar: 0 };
const CLOSED: ReadonlySet<VehicleClass> = new Set(['compact', 'sedan', 'sports', 'classic', 'pickup', 'van', 'truck', 'bus', 'emergency']);

export const ambienceMix = (s: Surroundings): Mix => {
  const urban = URBAN[s.district], green = GREEN[s.district], day = 1 - s.night, dry = 1 - s.rain;
  const sea = Math.max(s.coast, s.district === 'mar' ? 0.8 : 0), walls = s.inside ? 0.5 : 1;
  const dawn = s.hours > 4.5 && s.hours < 8 ? 2 : 1;
  return {
    city: urban * (1 - 0.45 * s.night) * (1 - 0.35 * sea) * walls,
    sea: sea * walls,
    crickets: s.night * dry * Math.max(green, (1 - urban) * 0.6) * walls,
    frogs: s.night * (s.district === 'mata' ? 0.75 : s.district === 'salinas' ? 0.5 : 0) * walls,
    rain: s.rain * (s.inside ? 0.75 : 1),
    wind: clamp01(0.06 + s.altitude / 260 + s.windSpeed / 22 + (s.district === 'mar' ? 0.2 : 0)) * walls,
    gulls: sea * day * dry * 0.16,
    birds: green * day * dry * 0.55 * dawn,
    dogs: urban * s.night * 0.035,
    horns: urban * day * 0.05,
    owls: s.district === 'mata' ? s.night * 0.05 : 0,
    thunder: s.storm ? 0.06 : 0,
  };
};

/** How much water lies around a spot, the near ring counting most. */
export const coastiness = (world: Pick<WorldService, 'isWater'>, x: number, z: number): number => {
  let wet = 0;
  for (const [radius, weight] of [[25, 0.5], [60, 0.3], [130, 0.2]] as const) {
    let n = 0;
    for (let k = 0; k < 8; k++) if (world.isWater(x + Math.cos((k * Math.PI) / 4) * radius, z + Math.sin((k * Math.PI) / 4) * radius)) n++;
    wet += (n / 8) * weight;
  }
  return clamp01(wet * 2.4);
};

export class Ambience {
  private readonly loops = new Map<string, LoopHandle>();
  private readonly level: Record<string, number> = {};
  private mix: Mix | null = null;
  private look = 0;
  private readonly rng: Rng;
  private readonly off: () => void;

  constructor(private readonly ctx: GameContext, private readonly audio: AudioEngine) {
    this.rng = ctx.rng.fork('ambience');
    // The church keeps noon and six.
    this.off = ctx.events.on('time:hour', ({ hour }) => {
      if ((hour === 12 || hour === 18) && (this.mix?.city ?? 0) > 0.3) audio.play('amb_bell', { volume: 0.8 });
    });
  }

  private survey(): Surroundings {
    const p = this.audio.listener.position, ctx = this.ctx;
    const world = ctx.tryGet('world'), time = ctx.tryGet('time'), weather = ctx.tryGet('weather'), car = ctx.tryGet('player')?.vehicle;
    return {
      district: world?.districtAt(p.x, p.z).id ?? 'centro',
      coast: world ? coastiness(world, p.x, p.z) : 0,
      night: time?.night ?? 0,
      hours: time?.hours ?? 12,
      rain: weather?.rain ?? 0,
      storm: weather?.kind === 'storm',
      windSpeed: weather?.wind.length() ?? 0,
      altitude: Math.max(0, p.y),
      inside: car ? CLOSED.has(car.spec.class) : world?.surfaceAt(p.x, p.y, p.z) === 'interior',
    };
  }

  update(dt: number): void {
    if (!this.audio.context) return;
    const p = this.audio.listener.position;
    const world = this.ctx.tryGet('world');
    this.audio.underwater = world?.isWater(p.x, p.z) && p.y < (this.ctx.tryGet('water')?.height(p.x, p.z) ?? 0) ? 1 : 0;
    this.look -= dt;
    if (this.look <= 0 || !this.mix) {
      this.look = 0.3;
      this.mix = ambienceMix(this.survey());
    }
    for (const bed of BEDS) this.bed(bed, this.mix[bed], dt);
    for (const kind in CALLS) if (this.rng.next() < this.mix[kind as keyof typeof CALLS] * dt) this.call(kind as keyof typeof CALLS);
  }

  private bed(name: string, want: number, dt: number): void {
    const level = (this.level[name] = damp(this.level[name] ?? 0, want, 1.6, dt));
    let loop = this.loops.get(name);
    if (!loop) {
      if (want < 0.03 || !this.audio.prepared(`amb_${name}`)) return;
      this.loops.set(name, (loop = this.audio.loop(`amb_${name}`, { bus: 'ambience', volume: 0 })));
    } else if (want < 0.03 && level < 0.03) {
      loop.stop(0.6);
      this.loops.delete(name);
      return;
    }
    loop.set({ volume: level });
  }

  private call(kind: keyof typeof CALLS): void {
    const [id, from, to, low, high] = CALLS[kind], r = this.rng, ears = this.audio.listener.position;
    const angle = r.range(0, Math.PI * 2), d = r.range(from, to);
    const at = to ? { x: ears.x + Math.cos(angle) * d, y: ears.y + r.range(low, high), z: ears.z + Math.sin(angle) * d } : undefined;
    this.audio.play(id, { at, volume: r.range(0.55, 1), pitch: r.range(0.9, 1.1) });
  }

  dispose(): void {
    this.off();
    for (const loop of this.loops.values()) loop.stop(0.1);
    this.loops.clear();
  }
}
