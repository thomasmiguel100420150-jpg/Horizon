/** The look the city has before any district artist arrives: one builder per district and lot use. */
import type { DistrictStyle, GeometrySink } from '../../../contracts/city';
import type { DistrictId, Lot, LotUse } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';
import { bromeliaBuilding } from './bromelia';
import { centroBuilding } from './centro';
import { morroBuilding } from './morro';
import { empty, park, parking, plaza } from './open';
import { coroaBuilding, orlaBuilding } from './orla';
import { reservedPlace } from './reserved';
import { torresBuilding } from './torres';
import { caisBuilding, operariaBuilding } from './works';

type Builder = DistrictStyle['buildLot'];

const BY_DISTRICT: Partial<Record<DistrictId, Builder>> = {
  centro: centroBuilding, torres: torresBuilding, orla: orlaBuilding, coroa: coroaBuilding, morro: morroBuilding,
  cais: caisBuilding, operaria: operariaBuilding, bromelia: bromeliaBuilding,
};
const BY_USE: Partial<Record<LotUse, Builder>> = { park, plaza, parking, empty, shack: morroBuilding };

export const isBuilding = (use: LotUse): boolean => use !== 'park' && use !== 'plaza' && use !== 'parking' && use !== 'empty';

const styles = new Map<DistrictId, DistrictStyle>();
export const defaultStyle = (district: DistrictId): DistrictStyle => {
  let style = styles.get(district);
  if (!style) {
    const building = BY_DISTRICT[district] ?? bromeliaBuilding;
    style = { district, buildLot: (lot, rng, sink) => (BY_USE[lot.use] ?? building)(lot, rng, sink) };
    styles.set(district, style);
  }
  return style;
};

/** A plot set aside for a named place that no landmark has claimed. */
export const buildReserved = (lot: Lot, rng: Rng, sink: GeometrySink, name = ''): void => {
  if (!reservedPlace(lot, rng, sink, name)) defaultStyle(lot.district).buildLot(lot, rng, sink);
};
