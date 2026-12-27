import type * as THREE from 'three';
import type { LText } from '../core/i18n';
import type { Rng } from '../core/rng';
import type { Vec3Like } from './core';

export type SurfaceKind =
  | 'asphalt' | 'concrete' | 'cobble' | 'sidewalk' | 'sand' | 'wetsand' | 'grass' | 'dirt' | 'mud'
  | 'salt' | 'rock' | 'wood' | 'metal' | 'water' | 'interior';
export interface SurfaceProps {
  /** Tyre friction multiplier, dry. */ grip: number;
  /** Rolling resistance multiplier. */ rolling: number;
  /** Bumpiness 0..1 for shake and sound. */ bumps: number;
  /** Dust or spray thrown by wheels 0..1. */ dust: number;
  color: number;
  /** Grip lost when fully wet, 0..1. */ wetLoss: number;
}
export const SURFACES: Record<SurfaceKind, SurfaceProps> = {
  asphalt: { grip: 1, rolling: 1, bumps: 0.05, dust: 0.02, color: 0x3a3b40, wetLoss: 0.28 },
  concrete: { grip: 0.97, rolling: 1, bumps: 0.06, dust: 0.03, color: 0x8d8a84, wetLoss: 0.3 },
  cobble: { grip: 0.88, rolling: 1.3, bumps: 0.35, dust: 0.03, color: 0x77716a, wetLoss: 0.35 },
  sidewalk: { grip: 0.95, rolling: 1.1, bumps: 0.12, dust: 0.03, color: 0xb9b2a6, wetLoss: 0.3 },
  sand: { grip: 0.55, rolling: 5, bumps: 0.25, dust: 0.8, color: 0xe3cf9e, wetLoss: -0.1 },
  wetsand: { grip: 0.68, rolling: 3, bumps: 0.12, dust: 0.3, color: 0xb59c6c, wetLoss: 0 },
  grass: { grip: 0.62, rolling: 2.4, bumps: 0.25, dust: 0.15, color: 0x5d8a3c, wetLoss: 0.35 },
  dirt: { grip: 0.7, rolling: 1.9, bumps: 0.35, dust: 0.9, color: 0x94663f, wetLoss: 0.35 },
  mud: { grip: 0.45, rolling: 4.5, bumps: 0.3, dust: 0.4, color: 0x5b4330, wetLoss: 0.1 },
  salt: { grip: 0.74, rolling: 1.2, bumps: 0.08, dust: 0.7, color: 0xf1ece6, wetLoss: 0.3 },
  rock: { grip: 0.8, rolling: 1.6, bumps: 0.5, dust: 0.2, color: 0x7f776e, wetLoss: 0.35 },
  wood: { grip: 0.85, rolling: 1.1, bumps: 0.2, dust: 0.02, color: 0x8a6844, wetLoss: 0.35 },
  metal: { grip: 0.78, rolling: 1, bumps: 0.08, dust: 0, color: 0x8b9096, wetLoss: 0.4 },
  water: { grip: 0.2, rolling: 14, bumps: 0, dust: 1, color: 0x2f8f9d, wetLoss: 0 },
  interior: { grip: 0.9, rolling: 1, bumps: 0, dust: 0, color: 0x9a8f80, wetLoss: 0 },
};

export type DistrictId =
  | 'centro' | 'orla' | 'torres' | 'cais' | 'morro' | 'bromelia' | 'operaria' | 'salinas' | 'mata' | 'coroa' | 'mar';
export type Point2 = readonly [x: number, z: number];
export interface District {
  id: DistrictId;
  name: LText;
  polygon: Point2[];
  /** 0..1 multipliers for population. */
  traffic: number;
  peds: number;
  /** 0 poor .. 1 rich: car mix, outfits, police response. */
  wealth: number;
}

export type RoadKind = 'avenue' | 'street' | 'alley' | 'highway' | 'ramp' | 'bridge' | 'dirt' | 'mountain' | 'runway';
export interface RoadNode {
  id: number;
  pos: THREE.Vector3;
  edges: number[];
  /** Radius of the paved junction area. */
  radius: number;
  signal: boolean;
}
export interface RoadEdge {
  id: number;
  a: number;
  b: number;
  kind: RoadKind;
  name: string;
  /** Lanes PER DIRECTION. A one-way edge only has a→b lanes. */
  lanes: number;
  oneWay: boolean;
  laneWidth: number;
  /** Width of the central median (0 if none). */
  median: number;
  /** Curb to curb. */
  width: number;
  /** Sidewalk width on each side (0 = none). */
  sidewalk: number;
  /** Speed limit m/s. */
  speed: number;
  /** Centreline from a to b, y = road surface. At least 2 points, about every 6-10 m on curves. */
  points: THREE.Vector3[];
  /** Cumulative distance per point. */
  dist: Float32Array;
  length: number;
  /** Deck above the ground (bridge, viaduct): needs its own mesh, collider, pillars and railings. */
  elevated: boolean;
  surface: SurfaceKind;
  district: DistrictId;
}
export interface RoadHit { edge: RoadEdge; s: number; point: THREE.Vector3; tangent: THREE.Vector3; distance: number }
export interface RouteStep { edge: RoadEdge; dir: 1 | -1 }
export interface RoadRoute { steps: RouteStep[]; length: number; points: THREE.Vector3[] }

/** Right-hand traffic: vehicles keep to the right of the centreline in their travel direction. */
export interface RoadGraph {
  readonly nodes: RoadNode[];
  readonly edges: RoadEdge[];
  pointAt(edge: RoadEdge, s: number, out: THREE.Vector3, tangent?: THREE.Vector3): THREE.Vector3;
  /** Centre of a lane. dir 1 = a→b. Lane 0 is next to the centreline. s is measured from the START of travel in that direction. */
  laneAt(edge: RoadEdge, dir: 1 | -1, lane: number, s: number, out: THREE.Vector3, tangent?: THREE.Vector3): THREE.Vector3;
  nearest(pos: Vec3Like, maxDist?: number, filter?: (e: RoadEdge) => boolean): RoadHit | null;
  /** Edges a vehicle may take after leaving `edge` in direction `dir` (no U-turn unless a dead end). */
  exits(edge: RoadEdge, dir: 1 | -1): RouteStep[];
  /** A* over driving time. */
  route(from: Vec3Like, to: Vec3Like, opts?: { avoid?: RoadKind[]; ignoreOneWay?: boolean }): RoadRoute | null;
}

export interface WalkNode { id: number; pos: THREE.Vector3; links: number[] }
export interface WalkLink { id: number; a: number; b: number; length: number; crossing: boolean; roadNode: number | null; roadEdge: number | null }
/** Pavements, squares and promenades for people. */
export interface WalkGraph {
  readonly nodes: WalkNode[];
  readonly links: WalkLink[];
  nearest(pos: Vec3Like, maxDist?: number): WalkNode | null;
  route(from: Vec3Like, to: Vec3Like): THREE.Vector3[] | null;
}

export type LotUse = 'house' | 'shack' | 'residential' | 'commercial' | 'office' | 'industrial' | 'park' | 'plaza' | 'parking' | 'landmark' | 'empty';
export interface Lot {
  id: number;
  block: number;
  district: DistrictId;
  /** Convex, clockwise seen from above (x right, z down). Already inside the sidewalks. */
  polygon: Point2[];
  /** Street side, ordered so that `out` points to the street. */
  front: { a: Point2; b: Point2; out: Point2; edge: number };
  /** Largest rectangle aligned to the street that fits: centre, width along the street, depth, heading facing the street. */
  rect: { x: number; z: number; width: number; depth: number; heading: number };
  ground: number;
  use: LotUse;
  /** Suggested height limit in metres. */
  maxHeight: number;
  corner: boolean;
  seed: number;
  /** Set when a landmark or POI owns this lot: generic builders must skip it. */
  reserved?: string;
}

export type PoiKind = 'mission' | 'shop' | 'garage' | 'home' | 'hospital' | 'police' | 'landmark' | 'activity' | 'phone' | 'spawn' | 'dock' | 'helipad';
export interface Poi {
  id: string;
  kind: PoiKind;
  name: LText;
  pos: THREE.Vector3;
  /** Direction a character arriving there should face. */
  heading: number;
  /** A clear place to leave or spawn a car nearby, with its heading. */
  park: { pos: THREE.Vector3; heading: number };
  lot?: number;
}
export interface ParkingSpot { pos: THREE.Vector3; heading: number; edge: number | null; lot: number | null }

export interface CityLayout {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  districts: District[];
  lots: Lot[];
  pois: Poi[];
  parking: ParkingSpot[];
}

export interface WorldService {
  readonly layout: CityLayout;
  readonly graph: RoadGraph;
  readonly walk: WalkGraph;
  /** Terrain height with roads cut in. Bridge decks and viaducts are NOT included. Sea level is y = 0. */
  groundHeight(x: number, z: number): number;
  groundNormal(x: number, z: number, out: THREE.Vector3): THREE.Vector3;
  /** Highest walkable surface at or just below y (+1.5 m tolerance), including decks. */
  surfaceHeight(x: number, y: number, z: number): number;
  surfaceAt(x: number, y: number, z: number): SurfaceKind;
  districtAt(x: number, z: number): District;
  /** True where the terrain is below sea level. */
  isWater(x: number, z: number): boolean;
  poi(id: string): Poi;
  tryPoi(id: string): Poi | undefined;
  poisOf(kind: PoiKind): Poi[];
  /** A legal lane pose. Null if none was found. */
  randomRoadPose(rng: Rng, near?: Vec3Like, minDist?: number, maxDist?: number): { pos: THREE.Vector3; heading: number; edge: RoadEdge; dir: 1 | -1; lane: number; s: number } | null;
  randomWalkPoint(rng: Rng, near?: Vec3Like, minDist?: number, maxDist?: number): THREE.Vector3 | null;
}

export type SignalColor = 'green' | 'yellow' | 'red';
export interface SignalService {
  /** Light seen by a car on `edge` arriving at `node`. Nodes without lights answer 'green'. */
  forCar(node: number, edge: number): SignalColor;
  /** True while people may cross `edge` at `node`. */
  walkOpen(node: number, edge: number): boolean;
}
