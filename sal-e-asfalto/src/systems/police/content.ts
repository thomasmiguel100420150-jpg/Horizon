/** The patrol car and the officers who drive it. */
import { archetypes, vehicleSpecs, type Archetype, type VehicleSpec } from '../../contracts';

export const PATROL_CAR = 'viatura';
export const OFFICER = 'cop';
export const NAVY = 0x1d2f5e;

const car: VehicleSpec = {
  id: PATROL_CAR, name: 'Viatura', maker: 'Marejada', class: 'emergency', sim: 'car', model: PATROL_CAR, price: 30000, mass: 1340,
  size: { width: 1.76, height: 1.45, length: 4.45 }, com: { x: 0, y: 0.5, z: 0.12 },
  engine: { kw: 105, torque: 205, idle: 850, redline: 6400, sound: 'four' },
  gears: [3.5, 2.05, 1.4, 1.0, 0.78], finalDrive: 3.9, topSpeed: 52, brakeG: 1.05,
  steer: { maxDeg: 38, highSpeedDeg: 10 },
  suspension: { travel: 0.18, hz: 1.8, damping: 0.65, antiRoll: 0.75 },
  tire: { grip: 1.14, rearBias: 1.08, drift: 0.35 }, aero: { cda: 0.7, down: 0.08 },
  wheels: [1, -1].flatMap((end) => [1, -1].map((side) => ({
    x: side * 0.76, y: 0.31, z: end * 1.34, radius: 0.31, width: 0.21, steer: end > 0, handbrake: end < 0, drive: end > 0,
  }))),
  seats: [-0.15, -1].flatMap((z) => [1, -1].map((side) => ({ x: side * 0.5, y: 0.55, z, door: { x: side * 1.43, z: z + 0.15 }, pose: 'car' as const }))),
  health: 1300, colors: [NAVY], spawn: {}, siren: true,
};

const SKIN = [0x6b4128, 0x8d5a3b, 0xa86f48, 0xc68b62, 0xe0ac84];
const HAIR = [0x17110d, 0x2b1d12, 0x4a2f1b, 0x777777];

const officer: Archetype = {
  id: OFFICER, faction: 'police', health: 120, bravery: 1, weapon: 'fists', voice: 135,
  look: (random) => {
    const from = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
    const woman = random() < 0.35;
    return {
      height: 1.68 + random() * 0.18, build: 0.35 + random() * 0.45, curve: woman ? 0.7 : 0.1, skin: from(SKIN),
      hair: { style: woman ? 'bun' : from(['short', 'buzz'] as const), color: from(HAIR) },
      beard: !woman && random() < 0.25,
      top: { style: 'uniform', color: 0x26396b, accent: 0xd8d2bd }, bottom: { style: 'pants', color: 0x19223c },
      shoes: 0x141419, hat: { style: 'policecap', color: 0x19223c },
    };
  },
};

vehicleSpecs.add(car);
archetypes.add(officer);
