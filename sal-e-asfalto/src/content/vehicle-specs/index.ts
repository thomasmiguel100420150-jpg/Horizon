import { vehicleSpecs, type SeatSpec, type VehicleSpec, type WheelSpec } from '../../contracts';

/**
 * The four everyday cars. Units the car sim expects: antiRoll is a fraction of one wheel's spring rate,
 * damping is a damping ratio, tire.drift 0..1 is how loose the tail gets on the handbrake,
 * aero.cda and aero.down are areas in m² (drag and downforce).
 */
type Drive = 'fwd' | 'rwd' | 'awd';

const wheels = (track: number, base: number, radius: number, width: number, drive: Drive): WheelSpec[] =>
  [1, -1].flatMap((end) => [1, -1].map((side) => ({
    x: (side * track) / 2, y: radius, z: (end * base) / 2, radius, width,
    steer: end > 0, handbrake: end < 0,
    drive: drive === 'awd' || (drive === 'fwd') === (end > 0),
  })));

/** Left-hand drive: the driver sits on +x. Rows are hip z positions, front first. */
const seats = (halfWidth: number, y: number, rows: number[]): SeatSpec[] =>
  rows.flatMap((z) => [1, -1].map((side) => ({
    x: side * (halfWidth - 0.38), y, z, door: { x: side * (halfWidth + 0.55), z: z + 0.15 }, pose: 'car' as const,
  })));

const specs: VehicleSpec[] = [
  {
    id: 'marreco', name: 'Marreco', maker: 'Pitanga', class: 'compact', sim: 'car', model: 'marreco', price: 9500, mass: 920,
    size: { width: 1.6, height: 1.46, length: 3.5 }, com: { x: 0, y: 0.5, z: 0.14 },
    engine: { kw: 55, torque: 108, idle: 850, redline: 6200, sound: 'small' },
    gears: [3.65, 2.1, 1.42, 1.03, 0.79], finalDrive: 4.1, topSpeed: 44, brakeG: 0.98,
    steer: { maxDeg: 38, highSpeedDeg: 10 },
    suspension: { travel: 0.18, hz: 1.8, damping: 0.55, antiRoll: 0.55 },
    tire: { grip: 1.06, rearBias: 1.06, drift: 0.45 }, aero: { cda: 0.66, down: 0 },
    wheels: wheels(1.4, 2.34, 0.28, 0.18, 'fwd'), seats: seats(0.8, 0.56, [-0.05, -0.8]), health: 850,
    colors: [0xe8503a, 0x2f8fb0, 0xf2b632, 0xf3ead7, 0x7fb77e, 0x8d4f86],
    spawn: { centro: 3, bromelia: 3, operaria: 3, orla: 2, morro: 2, torres: 1, cais: 1, salinas: 1, coroa: 0.3 },
    blurb: { pt: 'Pequeno, teimoso e cabe em qualquer vaga.', en: 'Small, stubborn and fits any parking space.' },
  },
  {
    id: 'gaivota', name: 'Gaivota', maker: 'Marejada', class: 'sedan', sim: 'car', model: 'gaivota', price: 22000, mass: 1240,
    size: { width: 1.74, height: 1.43, length: 4.4 }, com: { x: 0, y: 0.5, z: 0.12 },
    engine: { kw: 90, torque: 172, idle: 800, redline: 6300, sound: 'four' },
    gears: [3.5, 2.05, 1.4, 1.0, 0.76], finalDrive: 3.9, topSpeed: 53, brakeG: 1.02,
    steer: { maxDeg: 36, highSpeedDeg: 9 },
    suspension: { travel: 0.2, hz: 1.55, damping: 0.62, antiRoll: 0.6 },
    tire: { grip: 1.08, rearBias: 1.06, drift: 0.4 }, aero: { cda: 0.68, down: 0.06 },
    wheels: wheels(1.5, 2.66, 0.31, 0.2, 'fwd'), seats: seats(0.87, 0.55, [-0.15, -1.0]), health: 1000,
    colors: [0xf1eee6, 0x2b4a6f, 0x8b1f2f, 0x9aa3a8, 0x1f5c55, 0xc9a227],
    spawn: { torres: 3, orla: 2.5, centro: 2, bromelia: 2, coroa: 1.5, operaria: 1, cais: 1, salinas: 1 },
    blurb: { pt: 'O sedã de família de Santa Maré: macio e sem pressa.', en: 'Santa Maré\'s family sedan: soft and unhurried.' },
  },
  {
    id: 'tucunare', name: 'Tucunaré', maker: 'Ventania', class: 'sports', sim: 'car', model: 'tucunare', price: 68000, mass: 1180,
    size: { width: 1.82, height: 1.25, length: 4.2 }, com: { x: 0, y: 0.42, z: 0.02 },
    engine: { kw: 142, torque: 252, idle: 950, redline: 7000, sound: 'six' },
    gears: [3.3, 2.1, 1.5, 1.16, 0.92, 0.76], finalDrive: 3.7, topSpeed: 64, brakeG: 1.14,
    steer: { maxDeg: 36, highSpeedDeg: 9 },
    suspension: { travel: 0.15, hz: 2.15, damping: 0.7, antiRoll: 0.9 },
    tire: { grip: 1.18, rearBias: 1.04, drift: 0.7 }, aero: { cda: 0.6, down: 0.3 },
    wheels: wheels(1.56, 2.54, 0.32, 0.25, 'rwd'), seats: seats(0.9, 0.44, [-0.35]), health: 950,
    colors: [0xd8382b, 0x14202b, 0xf2b632, 0x1f8a7d, 0xe97823],
    spawn: { coroa: 2, torres: 1, orla: 1, salinas: 0.5, centro: 0.3 },
    blurb: { pt: 'Baixo, barulhento e de traseira solta.', en: 'Low, loud and loose at the back.' },
  },
  {
    id: 'jumento', name: 'Jumento', maker: 'Lajedo', class: 'pickup', sim: 'car', model: 'jumento', price: 34000, mass: 1760,
    size: { width: 1.86, height: 1.82, length: 4.9 }, com: { x: 0, y: 0.7, z: 0.3 },
    engine: { kw: 98, torque: 292, idle: 750, redline: 4200, sound: 'diesel' },
    gears: [4.0, 2.3, 1.45, 1.0, 0.76], finalDrive: 4.1, topSpeed: 46, brakeG: 0.92,
    steer: { maxDeg: 34, highSpeedDeg: 8 },
    suspension: { travel: 0.26, hz: 1.6, damping: 0.58, antiRoll: 0.55 },
    tire: { grip: 1.02, rearBias: 1.08, drift: 0.5 }, aero: { cda: 1.02, down: 0 },
    wheels: wheels(1.6, 3.04, 0.37, 0.27, 'awd'), seats: seats(0.93, 0.86, [0.3]), health: 1300,
    colors: [0x8a5a36, 0x5d7a46, 0xc4633c, 0xd9d3c3, 0x3b4b5c],
    spawn: { salinas: 3, mata: 3, cais: 2.5, operaria: 2, morro: 1, bromelia: 0.5, orla: 0.5 },
    blurb: { pt: 'Carrega sal, areia e o que mais jogarem na caçamba.', en: 'Hauls salt, sand and whatever else lands in the bed.' },
  },
];
vehicleSpecs.add(...specs);
