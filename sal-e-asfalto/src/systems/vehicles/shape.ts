import type { VehicleClass, VehicleSpec } from '../../contracts';

/** Proportions of a car body, shared by the colliders and the stand-in model. Heights and z in metres. */
export interface BodyShape {
  clearance: number;
  belt: number;
  nose: number;
  tail: number;
  /** Windshield base, roof front, roof rear and rear window base. */
  cowl: number;
  roofFront: number;
  roofRear: number;
  rear: number;
  bed: boolean;
  doors: 2 | 4;
}

/** belt, nose, tail as fractions of height; cowl, roofFront, roofRear, rear as fractions of length. */
type Row = [number, number, number, number, number, number, number];
const SEDAN: Row = [0.57, 0.47, 0.56, 0.17, 0.02, -0.17, -0.3];
const ROWS: Partial<Record<VehicleClass, Row>> = {
  compact: [0.57, 0.47, 0.57, 0.21, 0.06, -0.39, -0.47],
  sports: [0.6, 0.45, 0.6, 0.1, -0.07, -0.2, -0.39],
  classic: [0.57, 0.52, 0.52, 0.14, 0.04, -0.2, -0.29],
  pickup: [0.56, 0.52, 0.54, 0.22, 0.11, -0.06, -0.08],
  van: [0.5, 0.45, 0.5, 0.38, 0.26, -0.47, -0.485],
  emergency: [0.57, 0.47, 0.56, 0.17, 0.02, -0.17, -0.3],
  buggy: [0.55, 0.45, 0.5, 0.14, 0.04, -0.2, -0.26],
  truck: [0.42, 0.4, 0.42, 0.46, 0.43, 0.22, 0.2],
  bus: [0.4, 0.4, 0.4, 0.49, 0.47, -0.47, -0.485],
};

export const bodyShape = (spec: VehicleSpec): BodyShape => {
  const { height: h, length: l } = spec.size;
  const [belt, nose, tail, cowl, roofFront, roofRear, rear] = ROWS[spec.class] ?? SEDAN;
  const radius = spec.wheels[0]?.radius ?? 0.3;
  return {
    clearance: radius * 0.74, belt: belt * h, nose: nose * h, tail: tail * h,
    cowl: cowl * l, roofFront: roofFront * l, roofRear: roofRear * l, rear: rear * l,
    bed: spec.class === 'pickup', doors: spec.seats.length > 2 ? 4 : 2,
  };
};
