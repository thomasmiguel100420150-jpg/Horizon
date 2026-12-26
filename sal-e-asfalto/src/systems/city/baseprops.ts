/** The city's own street furniture. Each is built facing local +Z, standing on the ground at the origin. */
import * as THREE from 'three';
import type { GeometrySink, Mat, PropDef } from '../../contracts/city';
import { props } from '../../contracts/registries';

const metal = (color: number): Mat => ({ pattern: 'metal', color, rough: 0.55, metal: 0.45, wear: 0.35 });
const paint = (color: number, wear = 0.2): Mat => ({ pattern: 'plain', color, rough: 0.5, wear });
const wood: Mat = { pattern: 'wood', color: 0x9a6b40, wear: 0.4 };
const IRON = metal(0x2f4a44);
const v = (x: number, y: number, z: number): { x: number; y: number; z: number } => ({ x, y, z });

const streetLamp = (s: GeometrySink): void => {
  s.cylinder(0, 0, 0, 0.14, 0.45, IRON, { sides: 8, top: 0.11 });
  s.cylinder(0, 0.45, 0, 0.09, 4.9, IRON, { sides: 6, top: 0.055 });
  s.tube([v(0, 5.3, 0), v(0, 5.65, 0.25), v(0, 5.72, 0.7), v(0, 5.6, 1.05)], 0.04, IRON);
  s.cylinder(0, 5.36, 1.05, 0.3, 0.22, metal(0x2b2f33), { sides: 8, top: 0.1 });
  s.cylinder(0, 5.27, 1.05, 0.16, 0.1, { pattern: 'emissive', color: 0xffb860, glow: 1 }, { sides: 6, top: 0.22 });
  s.lamp(v(0, 5.25, 1.05), 0xffa54a, 9, 1);
};

const bench = (s: GeometrySink): void => {
  for (const x of [-0.78, 0.78]) {
    s.box(x, 0, 0.02, 0.07, 0.42, 0.46, IRON);
    s.box(x, 0.4, -0.22, 0.07, 0.48, 0.07, IRON);
  }
  for (const z of [-0.14, 0.02, 0.18]) s.box(0, 0.43, z, 1.75, 0.045, 0.13, wood);
  for (const y of [0.6, 0.76]) s.box(0, y, -0.245, 1.75, 0.12, 0.035, wood);
};

const bin = (s: GeometrySink): void => {
  s.cylinder(0, 0, -0.16, 0.03, 1.05, metal(0x55585c), { sides: 5 });
  s.cylinder(0, 0.38, 0.05, 0.17, 0.55, paint(0xe0782a, 0.35), { sides: 9, top: 0.23 });
  s.cylinder(0, 0.93, 0.05, 0.25, 0.06, paint(0x2b2f33), { sides: 9 });
};

const cone = (s: GeometrySink): void => {
  s.box(0, 0, 0, 0.42, 0.05, 0.42, paint(0x2b2f33));
  s.cylinder(0, 0.05, 0, 0.15, 0.26, paint(0xf06a1c), { sides: 8, top: 0.106 });
  s.cylinder(0, 0.31, 0, 0.106, 0.14, paint(0xf3ead7), { sides: 8, top: 0.082 });
  s.cylinder(0, 0.45, 0, 0.082, 0.24, paint(0xf06a1c), { sides: 8, top: 0.04 });
};

const bollard = (s: GeometrySink): void => {
  s.cylinder(0, 0, 0, 0.09, 0.72, metal(0x3b3a3c), { sides: 7, top: 0.07 });
  s.cylinder(0, 0.62, 0, 0.1, 0.05, paint(0xd9a441), { sides: 7 });
  s.cylinder(0, 0.72, 0, 0.1, 0.1, metal(0x3b3a3c), { sides: 7, top: 0.02 });
};

/** Heights of the three lenses of a signal head, top (red) first: the live colours are drawn over them. */
export const SIGNAL_LENSES = [3.72, 3.45, 3.18];
export const SIGNAL_LENS_Z = 0.19;

const trafficLight = (s: GeometrySink): void => {
  s.cylinder(0, 0, 0, 0.11, 0.3, paint(0x2b2f33), { sides: 8 });
  s.cylinder(0, 0.3, 0, 0.07, 2.75, paint(0xd9a441, 0.35), { sides: 7 });
  s.box(0, 3.02, 0, 0.36, 0.9, 0.26, paint(0x23272b, 0.3));
  for (const y of SIGNAL_LENSES) {
    s.cylinder(0, y - 0.11, 0.11, 0.105, 0.02, paint(0x101214), { sides: 8 });
    s.box(0, y + 0.09, 0.19, 0.26, 0.03, 0.14, paint(0x23272b));
  }
};

const phoneBooth = (s: GeometrySink): void => {
  s.cylinder(0, 0, -0.28, 0.06, 1.55, paint(0xf2b632, 0.3), { sides: 7 });
  const shell = new THREE.SphereGeometry(1, 14, 10, Math.PI * 0.82, Math.PI * 1.36, 0, Math.PI * 0.84);
  const place = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.62, 0), new THREE.Quaternion(), new THREE.Vector3(0.48, 0.6, 0.46));
  s.mesh(shell, paint(0x1f8a7d, 0.25), place);
  // The lining is the same shell a little smaller, turned inside out.
  const lining = shell.clone().scale(-0.93, 0.93, 0.93);
  s.mesh(lining, paint(0x17332f, 0.1), place);
  shell.dispose(); lining.dispose();
  s.box(0, 1.28, -0.3, 0.3, 0.44, 0.14, paint(0x2b2f33));
  s.box(0, 1.46, -0.22, 0.14, 0.14, 0.02, paint(0xf2b632));
  s.tube([v(-0.14, 1.5, -0.22), v(-0.2, 1.25, -0.16), v(-0.05, 1.12, -0.2), v(0.05, 1.3, -0.22)], 0.014, paint(0x101214));
};

const fence = (s: GeometrySink): void => {
  const iron = paint(0x2c3b36, 0.45);
  for (const x of [-0.96, 0.96]) s.box(x, 0, 0, 0.08, 1.25, 0.08, iron);
  for (const y of [0.18, 0.98]) s.box(0, y, 0, 1.92, 0.05, 0.04, iron);
  for (let x = -0.78; x < 0.8; x += 0.195) s.box(x, 0.08, 0, 0.026, 1.08, 0.026, iron);
};

const crate = (s: GeometrySink): void => {
  s.box(0, 0.02, 0, 0.84, 0.84, 0.84, { pattern: 'planks', color: 0xb98a52, wear: 0.45, scale: 1.2 });
  const edge: Mat = { pattern: 'wood', color: 0x7a5732, wear: 0.5 };
  for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) s.box(x, 0, z, 0.07, 0.9, 0.07, edge);
  for (const y of [0, 0.83]) {
    for (const z of [-0.42, 0.42]) s.box(0, y, z, 0.91, 0.07, 0.07, edge);
    for (const x of [-0.42, 0.42]) s.box(x, y, 0, 0.07, 0.07, 0.91, edge);
  }
};

const barrel = (s: GeometrySink): void => {
  s.cylinder(0, 0, 0, 0.29, 0.9, { pattern: 'rust', color: 0x2f6f9f, accent: 0xa4492b, wear: 0.6 }, { sides: 12 });
  for (const y of [0.02, 0.3, 0.6, 0.86]) s.cylinder(0, y, 0, 0.305, 0.035, metal(0x3b3a3c), { sides: 12 });
  s.cylinder(0.12, 0.9, 0.05, 0.05, 0.025, metal(0x3b3a3c), { sides: 6 });
};

const planter = (s: GeometrySink): void => {
  s.box(0, 0, 0, 1.2, 0.5, 1.2, { pattern: 'concrete', color: 0xb4aca0, wear: 0.4 });
  const bush = new THREE.IcosahedronGeometry(1, 1);
  s.mesh(bush, { pattern: 'foliage', color: 0x6f9a3e, accent: 0x2f5d3a }, new THREE.Matrix4().compose(new THREE.Vector3(0, 0.82, 0), new THREE.Quaternion(), new THREE.Vector3(0.62, 0.48, 0.62)));
  bush.dispose();
};

export const BASE_PROPS: PropDef[] = [
  { id: 'street_lamp', build: streetLamp, collider: { shape: 'cylinder', radius: 0.11, height: 5.6 }, thin: true, drawDistance: 240 },
  { id: 'bench', build: bench, collider: { shape: 'box', size: [1.8, 0.85, 0.6] }, mass: 35, onBreak: 'splinters', drawDistance: 100 },
  { id: 'bin', build: bin, collider: { shape: 'cylinder', radius: 0.24, height: 1 }, mass: 9, onBreak: 'paper', thin: true, drawDistance: 80 },
  { id: 'cone', build: cone, collider: { shape: 'cylinder', radius: 0.18, height: 0.7 }, mass: 3, thin: true, drawDistance: 90 },
  { id: 'bollard', build: bollard, collider: { shape: 'cylinder', radius: 0.1, height: 0.8 }, thin: true, drawDistance: 70 },
  { id: 'traffic_light', build: trafficLight, collider: { shape: 'cylinder', radius: 0.12, height: 3.9 }, thin: true, drawDistance: 200 },
  { id: 'phone_booth', build: phoneBooth, collider: { shape: 'cylinder', radius: 0.42, height: 2.2 }, drawDistance: 120 },
  { id: 'fence', build: fence, collider: { shape: 'box', size: [2, 1.25, 0.1] }, mass: 30, onBreak: 'sparks', thin: true, drawDistance: 100 },
  { id: 'crate', build: crate, collider: { shape: 'box', size: [0.9, 0.9, 0.9] }, mass: 18, onBreak: 'splinters', drawDistance: 100 },
  { id: 'barrel', build: barrel, collider: { shape: 'cylinder', radius: 0.31, height: 0.92 }, mass: 24, drawDistance: 100 },
  { id: 'planter', build: planter, collider: { shape: 'box', size: [1.2, 0.9, 1.2] }, drawDistance: 110 },
];

props.add(...BASE_PROPS);
