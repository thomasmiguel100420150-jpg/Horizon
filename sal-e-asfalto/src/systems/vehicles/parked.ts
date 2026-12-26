import { vehicleSpecs, type GameContext, type VehicleService, type VehicleSpec, type Poi } from '../../contracts';
import { forwardOf, rightOf } from '../../core/math';
import type { Rng } from '../../core/rng';

const COUNT = 8;
const NEAR = 160;

interface Spot { pos: { x: number; y: number; z: number }; heading: number }

/** Spaces along both kerbs around a POI's parking pose, for maps without marked parking near it. */
const kerbSpots = (home: Poi): Spot[] => {
  const { pos, heading } = home.park;
  const f = forwardOf(heading), r = rightOf(heading);
  return [1, -1, 2, -2, 3, -3, 4, -4].flatMap((k) => [[1.3, 0], [-4.8, Math.PI]].map(([side, turn]) => ({
    pos: { x: pos.x + f.x * k * 7 + r.x * side, y: pos.y, z: pos.z + f.z * k * 7 + r.z * side }, heading: heading + turn,
  })));
};

/** A few cars left around the player's home, so there is always something to drive. */
export const spawnParked = (ctx: GameContext, vehicles: VehicleService, rng: Rng): void => {
  const world = ctx.get('world');
  const home = world.tryPoi('casa_jo');
  if (!home) return;
  const start = home.park.pos;
  const far = (s: Spot, from: { x: number; z: number }): number => Math.hypot(s.pos.x - from.x, s.pos.z - from.z);
  const marked = world.layout.parking.filter((s) => far(s, start) < NEAR).sort((a, b) => far(a, start) - far(b, start));
  const cars = vehicleSpecs.all().filter((s) => s.sim === 'car' && !s.siren && !s.taxi && s.class !== 'bus' && s.class !== 'truck');
  if (!cars.length) return;
  // One of each first, then whatever the district likes.
  const first = rng.shuffle([...cars]);
  let made = 0;
  for (const spot of [...marked, ...kerbSpots(home)]) {
    if (made >= COUNT) break;
    // The home spot itself stays free for the player.
    if (far(spot, start) < 5.5 || far(spot, home.pos) < 4) continue;
    const pos = { x: spot.pos.x, y: world.surfaceHeight(spot.pos.x, spot.pos.y + 1, spot.pos.z), z: spot.pos.z };
    if (world.isWater(pos.x, pos.z) || !vehicles.clearAt(pos, 2.5)) continue;
    const district = world.districtAt(pos.x, pos.z).id;
    const spec: VehicleSpec = first[made] ?? rng.weighted(cars, (s) => s.spawn[district] ?? 0.1);
    vehicles.spawn(spec.id, { pos, heading: spot.heading, role: 'parked' });
    made++;
  }
};
