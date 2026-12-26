/**
 * Stand-in look for any vehicle without a registered model: a chunky bevelled body built from a side
 * profile. One body mesh (paint, glass and lamps in one material) plus one instanced mesh of wheels.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { vehicleModels, type GameContext, type Vec3Like, type Vehicle, type VehicleSpec, type VehicleVisual } from '../../contracts';
import { angleDelta, clamp, damp } from '../../core/math';
import { restSag } from './car';
import { bodyShape, type BodyShape } from './shape';

/** What a vertex is, read by the body shader. */
const Kind = { paint: 0, trim: 1, glass: 2, head: 3, tail: 4, blinkL: 5, blinkR: 6, reverse: 7, sirenRed: 8, sirenBlue: 9 } as const;
const COLOR = {
  white: 0xffffff, shade: 0xb4b4b4, trim: 0x1d1f23, dark: 0x0e0f11, chrome: 0xc4c9cf, glass: 0x2a4550,
  head: 0xfff1c9, tail: 0x9c1712, blink: 0xe8891c, reverse: 0xdfe6e8, plate: 0xd8d8cc, red: 0xd21f1a, blue: 0x1f4fd2,
};

const part = (geometry: THREE.BufferGeometry, color: number, kind: number = Kind.trim): THREE.BufferGeometry => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count;
  const c = new THREE.Color(color);
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n).fill(kind), 1));
  g.clearGroups();
  return g;
};
/** Rounded only when `round` asks for it: thin trims stay 12 triangles. */
const box = (w: number, h: number, l: number, x: number, y: number, z: number, color: number, kind?: number, round = 0): THREE.BufferGeometry =>
  part((round ? new RoundedBoxGeometry(w, h, l, 1, Math.min(round, w / 2.1, h / 2.1, l / 2.1)) : new THREE.BoxGeometry(w, h, l)).translate(x, y, z), color, kind);

/** A side profile (z, y) pushed sideways to `width`, with rounded edges. */
const extrude = (shape: THREE.Shape, width: number, bevel: number): THREE.BufferGeometry => {
  const depth = width - bevel * 2;
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 5,
  });
  return g.rotateY(-Math.PI / 2).translate(depth / 2, 0, 0);
};

/** A flat convex panel facing roughly along `out`. */
const panel = (points: THREE.Vector3[], out: THREE.Vector3, color: number, kind: number): THREE.BufferGeometry => {
  const e1 = new THREE.Vector3().subVectors(points[1], points[0]), e2 = new THREE.Vector3().subVectors(points[2], points[0]);
  const list = e1.cross(e2).dot(out) >= 0 ? points : [...points].reverse();
  const tris: THREE.Vector3[] = [];
  for (let i = 1; i + 1 < list.length; i++) tris.push(list[0], list[i], list[i + 1]);
  const g = new THREE.BufferGeometry().setFromPoints(tris);
  g.computeVertexNormals();
  return part(g, color, kind);
};

const archOf = (radius: number): number => radius + 0.065;

const lowerBody = (spec: VehicleSpec, s: BodyShape): THREE.BufferGeometry => {
  const { width, length } = spec.size;
  const half = length / 2;
  const radius = spec.wheels[0]?.radius ?? 0.3;
  const arch = archOf(radius);
  const lift = Math.asin(Math.min(1, (radius - s.clearance) / arch));
  const axles = [...new Set(spec.wheels.map((w) => w.z))].sort((a, b) => a - b);
  const floor = s.clearance + 0.34;
  const shape = new THREE.Shape();
  shape.moveTo(-half + 0.1, s.clearance);
  for (const z of axles) shape.absarc(z, radius, arch, Math.PI + lift, -lift, true);
  shape.lineTo(half - 0.1, s.clearance);
  shape.quadraticCurveTo(half, s.clearance, half, s.clearance + 0.14);
  shape.lineTo(half, s.nose - 0.1);
  const noseZ = half - 0.14, noseY = s.nose + 0.015;
  shape.quadraticCurveTo(half, s.nose, noseZ, noseY);
  // A low bonnet swells into a fender where the front wheel needs the room.
  const hood = (z: number): number => noseY + (s.belt - noseY) * clamp((noseZ - z) / (noseZ - s.cowl), 0, 1);
  const axle = axles[axles.length - 1] ?? 0, need = radius + arch + 0.045;
  if (need > hood(axle)) {
    shape.lineTo(axle + arch, hood(axle + arch));
    shape.quadraticCurveTo(axle, need * 2 - hood(axle), axle - arch * 1.15, hood(axle - arch * 1.15));
  }
  shape.lineTo(s.cowl, s.belt);
  if (s.bed) {
    shape.lineTo(s.rear, s.belt);
    shape.lineTo(s.rear - 0.02, floor);
    shape.lineTo(-half + 0.06, floor);
    shape.lineTo(-half, floor - 0.06);
  } else {
    shape.lineTo(s.rear, s.belt);
    shape.lineTo(-half + 0.1, s.tail);
    shape.quadraticCurveTo(-half, s.tail, -half, s.tail - 0.12);
  }
  shape.lineTo(-half, s.clearance + 0.14);
  shape.quadraticCurveTo(-half, s.clearance, -half + 0.1, s.clearance);
  return part(extrude(shape, width, 0.075), COLOR.white, Kind.paint);
};

/** Greenhouse: cabin, windows and pillars, leaning inwards towards the roof. */
const cabin = (spec: VehicleSpec, s: BodyShape): THREE.BufferGeometry[] => {
  const { width, height } = spec.size;
  const full = width * 0.9;
  const halfAt = (y: number): number => (full / 2) * (1 - 0.15 * clamp((y - s.belt) / (height - s.belt), 0, 1));
  const shape = new THREE.Shape();
  shape.moveTo(s.cowl, s.belt - 0.06);
  shape.lineTo(s.roofFront, height - 0.035);
  shape.quadraticCurveTo((s.roofFront + s.roofRear) / 2, height + 0.03, s.roofRear, height - 0.035);
  shape.lineTo(s.rear, s.belt - 0.06);
  const body = extrude(shape, full, 0.06);
  const p = body.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (halfAt(p.getY(i)) / (full / 2)));
  body.computeVertexNormals();
  const out = [part(body, COLOR.white, Kind.paint)];

  const top = height - 0.1, sill = s.belt + 0.025;
  /** z of the front and rear cabin edges at height y. */
  const edge = (base: number, roof: number, y: number): number => base + (roof - base) * clamp((y - s.belt) / (height - s.belt), 0, 1);
  const pillar = s.doors === 4 ? (s.roofFront + s.roofRear) / 2 - 0.04 : s.roofRear + 0.14;
  for (const side of [1, -1]) {
    const at = (z: number, y: number): THREE.Vector3 => new THREE.Vector3(side * (halfAt(y) + 0.006), y, z);
    const way = new THREE.Vector3(side, 0.2, 0);
    out.push(panel([
      at(edge(s.cowl, s.roofFront, sill) - 0.11, sill), at(edge(s.cowl, s.roofFront, top) - 0.07, top),
      at(pillar + 0.04, top), at(pillar + 0.04, sill),
    ], way, COLOR.glass, Kind.glass));
    out.push(panel([
      at(pillar - 0.04, sill), at(pillar - 0.04, top),
      at(Math.min(pillar - 0.05, edge(s.rear, s.roofRear, top) + 0.09), top), at(Math.min(pillar - 0.05, edge(s.rear, s.roofRear, sill) + 0.16), sill),
    ], way, COLOR.glass, Kind.glass));
  }
  for (const [base, roof, dir] of [[s.cowl, s.roofFront, 1], [s.rear, s.roofRear, -1]]) {
    const rise = height - 0.035 - (s.belt - 0.06), run = roof - base;
    const len = Math.hypot(rise, run);
    const n = new THREE.Vector3(0, (dir * -run) / len, (dir * rise) / len);
    const at = (side: number, t: number): THREE.Vector3 => {
      const y = s.belt - 0.06 + rise * t;
      return new THREE.Vector3(side * (halfAt(y) - 0.1), y, base + run * t).addScaledVector(n, 0.012);
    };
    out.push(panel([at(-1, 0.16), at(1, 0.16), at(1, 0.9), at(-1, 0.9)], n, COLOR.glass, Kind.glass));
  }
  return out;
};

const details = (spec: VehicleSpec, s: BodyShape): THREE.BufferGeometry[] => {
  const { width: w, height: h, length: l } = spec.size;
  const half = l / 2;
  const radius = spec.wheels[0]?.radius ?? 0.3;
  const out: THREE.BufferGeometry[] = [];
  const nose = s.nose - 0.14, tail = s.bed ? s.belt - 0.2 : s.tail - 0.19;
  out.push(box(w * 0.99, 0.17, 0.2, 0, s.clearance + 0.11, half - 0.06, COLOR.trim, Kind.trim, 0.07));
  out.push(box(w * 0.99, 0.17, 0.2, 0, s.clearance + 0.11, -half + 0.06, COLOR.trim, Kind.trim, 0.07));
  out.push(box(w * 0.4, 0.13, 0.06, 0, nose, half - 0.005, COLOR.dark));
  for (let i = -1; i <= 1; i++) out.push(box(w * 0.36, 0.014, 0.02, 0, nose + i * 0.036, half + 0.026, COLOR.chrome));
  out.push(box(0.34, 0.1, 0.02, 0, s.clearance + 0.12, half + 0.045, COLOR.plate), box(0.34, 0.1, 0.02, 0, s.clearance + 0.12, -half - 0.045, COLOR.plate));
  for (const side of [1, -1]) {
    out.push(box(0.25, 0.12, 0.06, side * (w / 2 - 0.27), nose, half - 0.005, COLOR.head, Kind.head, 0.045));
    out.push(box(0.08, 0.1, 0.06, side * (w / 2 - 0.09), nose, half - 0.025, COLOR.blink, side > 0 ? Kind.blinkL : Kind.blinkR));
    out.push(box(0.2, 0.12, 0.06, side * (w / 2 - 0.19), tail, -half + 0.005, COLOR.tail, Kind.tail));
    out.push(box(0.09, 0.07, 0.06, side * (w / 2 - 0.06), tail, -half + 0.02, COLOR.blink, side > 0 ? Kind.blinkL : Kind.blinkR));
    out.push(box(0.09, 0.07, 0.04, side * (w / 2 - 0.37), tail, -half - 0.005, COLOR.reverse, Kind.reverse));
    out.push(box(0.13, 0.1, 0.13, side * (w / 2 + 0.055), s.belt + 0.09, s.cowl - 0.13, COLOR.shade, Kind.paint, 0.04));
    out.push(box(0.08, 0.035, 0.05, side * (w / 2 + 0.005), s.belt + 0.05, s.cowl - 0.13, COLOR.trim));
    // Door gaps and handles.
    const doors = s.doors === 4 ? [s.cowl - 0.14, (s.roofFront + s.roofRear) / 2 - 0.04, s.rear + 0.36] : [s.cowl - 0.14, s.roofRear + 0.1];
    for (let i = 0; i < doors.length; i++) {
      out.push(box(0.012, s.belt - s.clearance - 0.12, 0.012, side * (w / 2), (s.belt + s.clearance) / 2 + 0.03, doors[i], COLOR.dark));
      if (i > 0) out.push(box(0.025, 0.028, 0.11, side * (w / 2 + 0.006), s.belt - 0.09, doors[i] + 0.12, COLOR.chrome));
    }
    for (const z of new Set(spec.wheels.map((wheel) => wheel.z))) {
      const flare = new THREE.TorusGeometry(archOf(radius) + 0.006, 0.03, 4, 10, Math.PI).rotateY(Math.PI / 2).translate(side * (w / 2 - 0.012), radius, z);
      out.push(part(flare, COLOR.trim));
    }
    out.push(box(0.05, 0.1, Math.max(0.3, axleGap(spec) - radius * 2 - 0.2), side * (w / 2 - 0.02), s.clearance + 0.05, axleCentre(spec), COLOR.trim));
  }
  const wheel = spec.wheels[0];
  if (wheel) {
    // Fills the wheel wells so nobody sees through the arches.
    const inner = Math.max(0.3, Math.abs(wheel.x) * 2 - wheel.width - 0.06);
    // Never taller than the nose or tail, or it would poke through a low bonnet.
    const tall = Math.min(radius + 0.14, Math.min(s.nose, s.tail) - s.clearance - 0.06);
    out.push(box(inner, tall, l * 0.88, 0, s.clearance + tall / 2 - 0.02, 0, COLOR.dark));
  }
  out.push(part(new THREE.CylinderGeometry(0.045, 0.045, 0.18, 6).rotateX(Math.PI / 2).translate(-w / 2 + 0.34, s.clearance + 0.03, -half + 0.02), COLOR.chrome));
  if (s.bed) {
    const floor = s.clearance + 0.34, long = s.rear + half, mid = (s.rear - half) / 2, high = s.belt - floor + 0.05;
    for (const side of [1, -1]) out.push(box(0.09, high, long, side * (w / 2 - 0.05), floor + high / 2 - 0.04, mid, COLOR.white, Kind.paint, 0.035));
    out.push(box(w - 0.03, high, 0.09, 0, floor + high / 2 - 0.04, -half + 0.055, COLOR.white, Kind.paint, 0.035));
    out.push(box(w - 0.2, 0.03, long - 0.1, 0, floor + 0.01, mid, COLOR.trim));
    for (const x of [-0.3, 0, 0.3]) out.push(box(0.06, 0.02, long - 0.14, x, floor + 0.03, mid, COLOR.dark));
  }
  if (spec.siren) {
    out.push(box(w * 0.55, 0.06, 0.28, 0, h + 0.03, (s.roofFront + s.roofRear) / 2, COLOR.trim));
    for (const side of [1, -1]) {
      out.push(box(w * 0.22, 0.11, 0.22, side * w * 0.14, h + 0.1, (s.roofFront + s.roofRear) / 2, side > 0 ? COLOR.red : COLOR.blue, side > 0 ? Kind.sirenRed : Kind.sirenBlue, 0.04));
    }
  }
  if (spec.taxi) out.push(box(0.42, 0.14, 0.2, 0, h + 0.07, (s.roofFront + s.roofRear) / 2, COLOR.head, Kind.head, 0.04));
  return out;
};

const axleZ = (spec: VehicleSpec): number[] => spec.wheels.map((w) => w.z);
const axleGap = (spec: VehicleSpec): number => (spec.wheels.length ? Math.max(...axleZ(spec)) - Math.min(...axleZ(spec)) : 0);
const axleCentre = (spec: VehicleSpec): number => (spec.wheels.length ? (Math.max(...axleZ(spec)) + Math.min(...axleZ(spec))) / 2 : 0);

const merge = (list: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  const g = mergeGeometries(list, false);
  for (const x of list) x.dispose();
  g.computeBoundingSphere();
  return g;
};

/** Cars get a full body; bikes, boats and helicopters a simple hull until their models arrive. */
const bodyGeometry = (spec: VehicleSpec): THREE.BufferGeometry => {
  const { width: w, height: h, length: l } = spec.size;
  if (spec.sim === 'car') {
    const s = bodyShape(spec);
    return merge([lowerBody(spec, s), ...cabin(spec, s), ...details(spec, s)]);
  }
  const low = spec.sim === 'boat' ? -h * 0.25 : 0.35;
  return merge([
    box(spec.sim === 'bike' ? 0.24 : w * 0.8, h * 0.4, l * 0.8, 0, low + h * 0.2, 0, COLOR.white, Kind.paint, 0.15),
    box(spec.sim === 'bike' ? 0.2 : w * 0.45, h * 0.25, l * 0.3, 0, low + h * 0.5, -l * 0.08, COLOR.trim, Kind.trim, 0.1),
    box(0.16, 0.1, 0.05, 0, low + h * 0.3, l * 0.4, COLOR.head, Kind.head),
    box(0.14, 0.08, 0.05, 0, low + h * 0.3, -l * 0.4, COLOR.tail, Kind.tail),
  ]);
};

/** Tyre, rim and spokes at radius 1 and width 1, axle along x. */
const wheelGeometry = (): THREE.BufferGeometry => {
  const profile = [[0.6, -0.46], [0.86, -0.5], [0.97, -0.38], [1, -0.18], [1, 0.18], [0.97, 0.38], [0.86, 0.5], [0.6, 0.46]].map(([r, y]) => new THREE.Vector2(r, y));
  const list = [part(new THREE.LatheGeometry(profile, 14).rotateZ(-Math.PI / 2), 0x161618)];
  list.push(part(new THREE.CylinderGeometry(0.62, 0.62, 0.84, 14).rotateZ(Math.PI / 2), 0x35383f));
  for (const side of [1, -1]) {
    list.push(part(new THREE.TorusGeometry(0.56, 0.055, 3, 14).rotateY(Math.PI / 2).translate(side * 0.43, 0, 0), COLOR.chrome));
    for (let i = 0; i < 5; i++) list.push(part(new THREE.BoxGeometry(0.07, 0.52, 0.15).translate(side * 0.43, 0.28, 0).rotateX((i / 5) * Math.PI * 2), COLOR.chrome));
    list.push(part(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 6).rotateZ((-side * Math.PI) / 2).translate(side * 0.47, 0, 0), COLOR.chrome));
  }
  return merge(list);
};

interface Look { uPaint: { value: THREE.Color }; uLamps: { value: THREE.Vector4 }; uBlink: { value: THREE.Vector4 }; uChar: { value: number } }

const bodyMaterial = (look: Look): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.12 });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, look);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aKind;\nvarying float vKind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKind;\nuniform vec3 uPaint;\nuniform vec4 uLamps;\nuniform vec4 uBlink;\nuniform float uChar;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        int kind = int(vKind + 0.5);
        if (kind == 0) diffuseColor.rgb *= uPaint;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.022, 0.018, 0.016), uChar);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (kind == 1) roughnessFactor = 0.7;
        if (kind == 2) roughnessFactor = 0.08;
        roughnessFactor = mix(roughnessFactor, 0.95, uChar);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if (kind == 2) metalnessFactor = 0.35;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float lamp = kind == 3 ? uLamps.x : kind == 4 ? max(uLamps.y * 0.4, uLamps.z) : kind == 5 ? uBlink.x : kind == 6 ? uBlink.y
          : kind == 7 ? uLamps.w : kind == 8 ? uBlink.z : kind == 9 ? uBlink.w : 0.0;
        totalEmissiveRadiance += diffuseColor.rgb * lamp * 2.4 * (1.0 - uChar);`);
  };
  m.customProgramCacheKey = () => 'sal-boxcar';
  return m;
};

const shared = new Map<string, THREE.BufferGeometry>();
let wheelMaterial: THREE.MeshStandardMaterial | null = null;
const cached = (key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry => {
  let g = shared.get(key);
  if (!g) shared.set(key, (g = build()));
  return g;
};
export const disposeSharedLooks = (): void => {
  for (const g of shared.values()) g.dispose();
  shared.clear();
  wheelMaterial?.dispose();
  wheelMaterial = null;
};

const m4 = new THREE.Matrix4(), quat = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
const at = new THREE.Vector3(), scale = new THREE.Vector3();
const TINT = new THREE.Color();

class BoxCar implements VehicleVisual {
  readonly root = new THREE.Group();
  private readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly wheels: THREE.InstancedMesh | null = null;
  private readonly look: Look;
  private readonly sag: number;
  private dented: THREE.BufferGeometry | null = null;
  private readonly torn = new Set<number>();
  private lastSpeed = 0;
  private lastHeading: number | null = null;

  constructor(private readonly ctx: GameContext, private readonly spec: VehicleSpec, paint: number) {
    this.look = { uPaint: { value: new THREE.Color(paint) }, uLamps: { value: new THREE.Vector4() }, uBlink: { value: new THREE.Vector4() }, uChar: { value: 0 } };
    this.body = new THREE.Mesh(cached(spec.id, () => bodyGeometry(spec)), bodyMaterial(this.look));
    this.body.castShadow = this.body.receiveShadow = true;
    this.root.add(this.body);
    this.sag = restSag(spec);
    this.root.name = `vehicle:${spec.id}`;
    if (!spec.wheels.length) return;
    wheelMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 });
    this.wheels = new THREE.InstancedMesh(cached('wheel', wheelGeometry), wheelMaterial, spec.wheels.length);
    this.wheels.castShadow = this.wheels.receiveShadow = true;
    for (let i = 0; i < spec.wheels.length; i++) {
      const w = spec.wheels[i];
      this.wheels.setMatrixAt(i, m4.compose(at.set(w.x, w.y, w.z), quat.identity(), scale.set(w.width, w.radius, w.radius)));
      this.wheels.setColorAt(i, TINT.setScalar(1));
    }
    // Wheels only move a little around the body: one generous sphere serves for culling.
    this.wheels.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, spec.size.height / 2, 0), spec.size.length);
    this.root.add(this.wheels);
  }

  update(v: Vehicle, dt: number): void {
    const time = this.ctx.clock.time;
    const night = this.ctx.tryGet('time')?.night ?? 0;
    const head = v.lights === 'on' || v.lights === 'high' || (v.lights === 'auto' && v.engineOn && night > 0.35);
    this.look.uLamps.value.set(head ? (v.lights === 'high' ? 1.5 : 1) : 0, head ? 1 : 0, v.braking ? 1 : 0, v.engineOn && v.gear < 0 ? 0.8 : 0);
    const blink = (time * 1.6) % 1 < 0.5 ? 1 : 0;
    const beat = v.siren ? ((time * 3) % 1 < 0.5 ? 1 : 2) : 0;
    this.look.uBlink.value.set(v.blinker < 0 ? blink : 0, v.blinker > 0 ? blink : 0, beat === 1 ? 1.6 : 0, beat === 2 ? 1.6 : 0);
    this.lean(v, dt);
    const wheels = this.wheels;
    if (!wheels) return;
    const travel = this.spec.suspension.travel;
    for (let i = 0; i < this.spec.wheels.length; i++) {
      const w = this.spec.wheels[i], state = v.wheels[i];
      const gone = state.detached || this.torn.has(i);
      const r = gone ? 0 : w.radius * (state.flat ? 0.8 : 1);
      at.set(w.x, w.y - this.sag + state.compression * travel, w.z);
      quat.setFromEuler(euler.set(state.spin, state.steer, 0));
      wheels.setMatrixAt(i, m4.compose(at, quat, scale.set(gone ? 0 : w.width * (state.flat ? 1.15 : 1), r, r)));
    }
    wheels.instanceMatrix.needsUpdate = true;
  }

  /** The body rocks a little on its springs beyond what the physics shows: weight you can see. */
  private lean(v: Vehicle, dt: number): void {
    if (dt <= 0 || v.spec.sim !== 'car') return;
    const yaw = this.lastHeading === null ? 0 : angleDelta(this.lastHeading, v.heading) / dt;
    const accel = (v.speed - this.lastSpeed) / dt;
    this.lastHeading = v.heading;
    this.lastSpeed = v.speed;
    const roll = v.airborne ? 0 : clamp(v.speed * yaw * 0.0042, -0.045, 0.045);
    const pitch = v.airborne ? 0 : clamp(-accel * 0.003, -0.03, 0.03);
    this.body.rotation.z = damp(this.body.rotation.z, roll, 7, dt);
    this.body.rotation.x = damp(this.body.rotation.x, pitch, 7, dt);
  }

  dent(local: Vec3Like, dir: Vec3Like, depth: number): void {
    if (!this.dented) this.body.geometry = this.dented = this.body.geometry.clone();
    const p = this.dented.getAttribute('position') as THREE.BufferAttribute;
    const n = this.dented.getAttribute('normal') as THREE.BufferAttribute;
    const reach = 0.75;
    const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const face = new THREE.Triangle();
    for (let i = 0; i < p.count; i += 3) {
      let moved = false;
      for (let k = 0; k < 3; k++) {
        const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k);
        const near = 1 - Math.hypot(x - local.x, y - local.y, z - local.z) / reach;
        if (near <= 0) continue;
        // Uneven push, the same for vertices that share a place, so the seams stay closed.
        const push = depth * near * (0.7 + 0.6 * Math.abs(Math.sin(x * 23 + y * 31 + z * 17)));
        p.setXYZ(i + k, x + dir.x * push, y + dir.y * push, z + dir.z * push);
        moved = true;
      }
      if (!moved) continue;
      for (let k = 0; k < 3; k++) tri[k].fromBufferAttribute(p, i + k);
      face.set(tri[0], tri[1], tri[2]).getNormal(at);
      for (let k = 0; k < 3; k++) n.setXYZ(i + k, at.x, at.y, at.z);
    }
    p.needsUpdate = n.needsUpdate = true;
  }

  setPaint(color: number): void { this.look.uPaint.value.setHex(color); }

  repair(): void {
    if (this.dented) {
      this.dented.dispose();
      this.dented = null;
      this.body.geometry = cached(this.spec.id, () => bodyGeometry(this.spec));
    }
    this.torn.clear();
    this.look.uChar.value = 0;
    this.tintWheels(1);
  }

  detach(name: string): THREE.Object3D | null {
    const i = name.startsWith('wheel_') ? Number(name.slice(6)) : -1;
    const w = this.spec.wheels[i];
    if (!w || !this.wheels || this.torn.has(i)) return null;
    this.torn.add(i);
    const mesh = new THREE.Mesh(this.wheels.geometry, wheelMaterial!);
    mesh.scale.set(w.width, w.radius, w.radius);
    mesh.castShadow = true;
    return mesh;
  }

  char(): void {
    this.look.uChar.value = 1;
    this.tintWheels(0.4);
  }

  private tintWheels(level: number): void {
    if (!this.wheels) return;
    for (let i = 0; i < this.spec.wheels.length; i++) this.wheels.setColorAt(i, TINT.setScalar(level));
    if (this.wheels.instanceColor) this.wheels.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.dented?.dispose();
    this.body.material.dispose();
    this.wheels?.dispose();
  }
}

/** The registered model for this car, or the stand-in. */
export const createVisual = (ctx: GameContext, spec: VehicleSpec, paint: number): VehicleVisual => {
  const model = vehicleModels.tryGet(spec.model);
  if (model) {
    try { return model.build(spec, paint); } catch (err) { ctx.reportError(err, `vehicle model ${spec.model}`); }
  }
  return new BoxCar(ctx, spec, paint);
};
