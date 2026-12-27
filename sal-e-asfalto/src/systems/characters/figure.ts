/**
 * Stand-in body used when no humanoid builder is registered: rounded limbs, a face that shows where the person
 * looks, hair and clothes from the appearance. One skinned mesh per person (one draw call) with real bones.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BoneName, CharacterAppearance, CharacterVisual } from '../../contracts';

/** name, parent, rest position in model space for a 1.75 m person (+x is the left side). */
const SKELETON: [BoneName, BoneName | null, number, number, number][] = [
  ['hips', null, 0, 0.93, 0], ['spine', 'hips', 0, 1.03, 0], ['chest', 'spine', 0, 1.21, 0], ['neck', 'chest', 0, 1.44, 0],
  ['head', 'neck', 0, 1.52, 0],
  ['upperarm_l', 'chest', 0.22, 1.37, 0], ['forearm_l', 'upperarm_l', 0.235, 1.09, 0], ['hand_l', 'forearm_l', 0.235, 0.82, 0],
  ['upperarm_r', 'chest', -0.22, 1.37, 0], ['forearm_r', 'upperarm_r', -0.235, 1.09, 0], ['hand_r', 'forearm_r', -0.235, 0.82, 0],
  ['thigh_l', 'hips', 0.1, 0.9, 0], ['shin_l', 'thigh_l', 0.1, 0.48, 0], ['foot_l', 'shin_l', 0.1, 0.08, 0],
  ['thigh_r', 'hips', -0.1, 0.9, 0], ['shin_r', 'thigh_r', -0.1, 0.48, 0], ['foot_r', 'shin_r', -0.1, 0.08, 0],
];
export const BONES = SKELETON.map((b) => b[0]);
const indexOf = (n: BoneName): number => BONES.indexOf(n);

let skinMaterial: THREE.MeshStandardMaterial | null = null;
const material = (): THREE.MeshStandardMaterial => (skinMaterial ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }));

const colour = new THREE.Color();
const parts: THREE.BufferGeometry[] = [];
/** Adds a piece in model space, painted and bound to one bone. */
const add = (bone: BoneName, hex: number, g: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): void => {
  g.scale(sx, sy, sz).translate(x, y, z);
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3), idx = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
  colour.setHex(hex);
  for (let i = 0; i < n; i++) {
    colour.toArray(col, i * 3);
    idx[i * 4] = indexOf(bone);
    weight[i * 4] = 1;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  parts.push(g);
};
/** Share of the segments to use: far figures make do with half. */
let detail = 1;
const n = (segments: number, least: number): number => Math.max(least, Math.round(segments * detail));
const ball = (r: number, w = 10, h = 8): THREE.SphereGeometry => new THREE.SphereGeometry(r, n(w, 5), n(h, 4));
const pill = (r: number, len: number): THREE.CapsuleGeometry => new THREE.CapsuleGeometry(r, len, n(3, 1), n(9, 5));
const box = (x: number, y: number, z: number): THREE.BoxGeometry => new THREE.BoxGeometry(x, y, z);
const tube = (top: number, bottom: number, h: number, open = false): THREE.CylinderGeometry =>
  new THREE.CylinderGeometry(top, bottom, h, n(12, 6), 1, open);
const dome = (r: number, cut = 0.5): THREE.SphereGeometry => new THREE.SphereGeometry(r, n(14, 7), n(8, 4), 0, Math.PI * 2, 0, Math.PI * cut);
const darken = (hex: number, k: number): number => colour.setHex(hex).multiplyScalar(k).getHex();

const HEAD = 1.62;

/** Belly and chest as one skin that bends between the two bones: stacked round shapes leave ragged seams. */
const trunk = (hex: number, a: CharacterAppearance, wide: number, deep: number): void => {
  const belly = 0.98 + a.build * 0.34, waist = 1 - a.curve * 0.16;
  // height, half width, half depth
  const rings = [
    [0.965, 0.118 * belly, 0.11 * deep], [1.02, 0.128 * belly * waist, 0.124 * deep], [1.1, 0.126 * belly * waist, 0.122 * deep],
    [1.2, 0.148 * wide, 0.134 * deep], [1.29, 0.163 * wide, 0.14 * deep], [1.37, 0.158 * wide, 0.125 * deep],
    [1.425, 0.1 * wide, 0.085 * deep], [1.45, 0, 0],
  ];
  const around = n(14, 8);
  const at: number[] = [], index: number[] = [];
  for (const [y, x, z] of rings) for (let j = 0; j < around; j++) {
    const turn = (j / around) * Math.PI * 2;
    at.push(Math.sin(turn) * x, y, Math.cos(turn) * z);
  }
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < around; j++) {
    const low = i * around + j, next = i * around + ((j + 1) % around);
    index.push(low, next, low + around, next, next + around, low + around);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  add('spine', hex, g, 0, 0, 0);
  const bones = g.attributes.skinIndex, weights = g.attributes.skinWeight;
  for (let i = 0; i < bones.count; i++) {
    const up = THREE.MathUtils.clamp((g.attributes.position.getY(i) - 1.08) / 0.18, 0, 1);
    bones.setXY(i, indexOf('spine'), indexOf('chest'));
    weights.setXY(i, 1 - up, up);
  }
};

const hair = ({ style, color }: CharacterAppearance['hair']): void => {
  if (style === 'none') return;
  const cap = (r: number, cut: number, tilt: number): void => add('head', color, dome(r, cut).rotateX(tilt), 0, HEAD + 0.02, -0.008, 1, 1.08, 1.02);
  if (style === 'buzz') return cap(0.119, 0.42, -0.35);
  if (style === 'mohawk') {
    cap(0.118, 0.35, -0.3);
    for (let i = 0; i < 5; i++) add('head', color, box(0.035, 0.09, 0.05), 0, HEAD + 0.135 - Math.abs(i - 2) * 0.014, 0.07 - i * 0.038);
    return;
  }
  cap(style === 'afro' ? 0.17 : 0.128, style === 'afro' ? 0.6 : 0.52, -0.55);
  if (style === 'curly' || style === 'afro') {
    const r = style === 'afro' ? 0.15 : 0.108;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      add('head', color, ball(style === 'afro' ? 0.06 : 0.042, 7, 6), Math.sin(a) * r * 0.95, HEAD + 0.075 + Math.cos(a * 3) * 0.012, Math.cos(a) * r * 0.8 - 0.035);
    }
  }
  if (style === 'long') add('head', color, pill(0.085, 0.16), 0, HEAD - 0.08, -0.075, 1.25, 1, 0.55);
  if (style === 'ponytail') {
    add('head', color, ball(0.052), 0, HEAD + 0.05, -0.13);
    add('head', color, pill(0.04, 0.15).rotateX(0.35), 0, HEAD - 0.07, -0.165);
  }
  if (style === 'bun') add('head', color, ball(0.062), 0, HEAD + 0.12, -0.075);
  if (style === 'braids') for (const s of [-1, 1]) add('head', color, pill(0.028, 0.24).rotateX(0.12), s * 0.085, HEAD - 0.12, -0.06);
};

const hat = ({ style, color }: NonNullable<CharacterAppearance['hat']>): void => {
  const top = HEAD + 0.07;
  if (style === 'none') return;
  if (style === 'cap' || style === 'visor') {
    if (style === 'cap') add('head', color, dome(0.134), 0, top - 0.015, -0.005);
    else add('head', color, tube(0.124, 0.124, 0.04, true), 0, top - 0.01, 0);
    add('head', color, box(0.15, 0.018, 0.11), 0, top - 0.015, 0.155);
  } else if (style === 'bucket') {
    add('head', color, tube(0.1, 0.13, 0.1), 0, top + 0.04, 0);
    add('head', color, tube(0.135, 0.19, 0.04, true), 0, top - 0.02, 0);
  } else if (style === 'straw') {
    add('head', color, tube(0.25, 0.25, 0.012), 0, top, 0);
    add('head', color, tube(0.095, 0.115, 0.095), 0, top + 0.05, 0);
    add('head', 0x8a2f2a, tube(0.117, 0.117, 0.024), 0, top + 0.015, 0);
  } else if (style === 'helmet') add('head', color, dome(0.158, 0.62).rotateX(-0.28), 0, HEAD + 0.02, -0.01);
  else if (style === 'policecap') {
    add('head', color, tube(0.14, 0.118, 0.075), 0, top + 0.035, 0);
    add('head', 0x14202b, box(0.14, 0.014, 0.085), 0, top, 0.14);
    add('head', 0xd9a441, box(0.04, 0.035, 0.02), 0, top + 0.035, 0.132);
  } else if (style === 'beanie') add('head', color, dome(0.132, 0.55), 0, HEAD + 0.03, -0.01, 1, 1.25, 1);
  else {
    add('head', color, dome(0.145), 0, top - 0.02, 0);
    add('head', color, tube(0.165, 0.165, 0.016), 0, top - 0.02, 0.01);
  }
};

const build = (a: CharacterAppearance, far = false): THREE.BufferGeometry => {
  detail = far ? 0.5 : 1;
  const { top, bottom, skin } = a;
  const wide = 1 + a.build * 0.32, deep = 0.74 + a.build * 0.42;
  const bare = top.style === 'bare', dress = top.style === 'dress';
  const torso = bare ? skin : top.color;
  const accent = top.accent ?? 0xf3ead7;
  const sleeves = bare || top.style === 'tank' || top.style === 'vest' || dress ? 'none'
    : top.style === 'tshirt' || top.style === 'apron' ? 'short' : 'long';
  const skirt = dress || bottom.style === 'skirt';
  const legs = bottom.style === 'jeans' || bottom.style === 'pants' || bottom.style === 'cargo' ? 'long' : 'short';

  add('hips', skirt ? (dress ? top.color : bottom.color) : bottom.color, pill(0.118, 0.07).rotateZ(Math.PI / 2), 0, 0.93, 0, wide, 1.05, deep * 1.05);
  trunk(torso, a, wide, deep);
  if (!skirt && !bare) add('hips', 0x2a2420, tube(0.136, 0.138, 0.04, true), 0, 1.0, 0, wide, 1, deep);
  if (skirt) {
    const long = dress ? 0.46 : 0.36;
    add('hips', dress ? top.color : bottom.color, tube(0.14 * wide, 0.22 + a.curve * 0.04, long, true), 0, 0.97 - long / 2, 0, 1, 1, 0.82);
  }
  if (top.style === 'suit' || top.style === 'jacket' || top.style === 'hoodie') {
    add('chest', accent, box(top.style === 'suit' ? 0.09 : 0.03, 0.3, 0.02), 0, 1.25, 0.14 * deep);
    if (top.style === 'suit') add('chest', 0x7a1f3d, box(0.035, 0.22, 0.01), 0, 1.23, 0.14 * deep + 0.012);
    if (top.style === 'hoodie') add('chest', top.color, ball(0.11), 0, 1.4, -0.1, 1.15, 0.75, 0.8);
  }
  if (top.style === 'uniform') add('chest', 0xd9a441, box(0.04, 0.045, 0.012), 0.09, 1.31, 0.143 * deep);
  if (top.style === 'apron') add('spine', accent, box(0.24 * wide, 0.5, 0.012), 0, 0.98, 0.135 * deep + 0.012);
  if (a.backpack != null) add('chest', a.backpack, pill(0.11, 0.14), 0, 1.22, -0.2, 1.15, 1, 0.65);

  add('neck', skin, tube(0.05, 0.055, 0.11), 0, 1.475, 0);
  add('head', skin, ball(0.115, 16, 12), 0, HEAD, 0.004, 1, 1.12, 1.02);
  // Nobody can make out a face from far away.
  if (!far) {
    for (const s of [-1, 1]) {
      add('head', 0x1b1413, ball(0.015, 6, 5), s * 0.042, HEAD + 0.012, 0.11);
      add('head', a.hair.style === 'none' ? 0x3b2417 : a.hair.color, box(0.042, 0.01, 0.012), s * 0.043, HEAD + 0.045, 0.11);
      add('head', skin, ball(0.026, 6, 5), s * 0.114, HEAD - 0.005, 0, 0.6, 1, 0.8);
    }
    add('head', darken(skin, 0.82), box(0.022, 0.036, 0.03), 0, HEAD - 0.02, 0.118);
    add('head', darken(skin, 0.5), box(0.044, 0.01, 0.01), 0, HEAD - 0.058, 0.106);
    if (a.beard) add('head', a.hair.color, dome(0.118, 0.42).rotateX(Math.PI - 0.5), 0, HEAD - 0.012, 0.012);
    if (a.glasses) {
      for (const s of [-1, 1]) add('head', 0x14202b, new THREE.TorusGeometry(0.026, 0.005, 4, 10), s * 0.042, HEAD + 0.012, 0.126);
      add('head', 0x14202b, box(0.03, 0.006, 0.006), 0, HEAD + 0.018, 0.128);
    }
  }
  hair(a.hair);
  if (a.hat) hat(a.hat);

  for (const [side, s] of [['l', 1], ['r', -1]] as const) {
    const upper = sleeves === 'none' ? skin : top.color, lower = sleeves === 'long' ? top.color : skin;
    add(`upperarm_${side}`, sleeves === 'none' ? (bare || top.style === 'vest' || dress ? skin : top.color) : top.color, ball(0.062), s * 0.212, 1.355, 0, wide);
    add(`upperarm_${side}`, upper, pill(0.05, 0.2), s * 0.232, 1.23, 0, wide, 1, wide);
    add(`forearm_${side}`, lower, ball(0.048, 8, 6), s * 0.235, 1.09, 0, wide, 1, wide);
    add(`forearm_${side}`, lower, pill(0.042, 0.2), s * 0.235, 0.955, 0, wide, 1, wide);
    add(`hand_${side}`, skin, ball(0.045), s * 0.235, 0.775, 0.008, 0.8, 1.25, 1);
    const shin = legs === 'long' && !skirt ? bottom.color : skin;
    add(`thigh_${side}`, skirt ? skin : bottom.color, pill(0.078, 0.28), s * 0.1, 0.69, 0, wide, 1, wide);
    add(`shin_${side}`, shin, ball(0.064, 9, 7), s * 0.1, 0.48, 0, wide, 1, wide);
    add(`shin_${side}`, shin, pill(0.056, 0.3), s * 0.1, 0.28, 0, wide, 1, wide);
    add(`foot_${side}`, a.shoes, pill(0.052, 0.13).rotateX(Math.PI / 2), s * 0.1, 0.048, 0.045, 1.05, 0.9, 1);
    if (bottom.style === 'cargo') add(`thigh_${side}`, darken(bottom.color, 0.8), box(0.04, 0.11, 0.1), s * (0.1 + 0.078 * wide), 0.63, 0);
  }
  const merged = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  parts.length = 0;
  return merged;
};

const driveLocal = new THREE.Matrix4(), driveInverse = new THREE.Matrix4();
const driveScale = new THREE.Vector3(), unit = new THREE.Vector3(1, 1, 1);

export class Figure implements CharacterVisual {
  readonly root = new THREE.Group();
  readonly bones = new Map<BoneName, THREE.Bone>();
  readonly mesh: THREE.SkinnedMesh;
  /** Set by a ragdoll driver through drive(); the animation then keeps its hands off. */
  driven = false;
  /** Reactions in progress: id → seconds elapsed and strength. */
  readonly pulses = new Map<string, { t: number; k: number }>();
  /** Animation state: smoothed bone angles (three per bone), hip height offset, step cycle and clocks. */
  readonly pose = new Float32Array(BONES.length * 3);
  drop = 0;
  phase = 0;
  time = 0;
  pending = 0;
  frame = 0;
  readonly rest = new Map<BoneName, THREE.Vector3>();
  private look: CharacterAppearance;
  private near: THREE.BufferGeometry;
  /** Built the first time the figure is seen from far away. */
  private distant: THREE.BufferGeometry | null = null;
  private readonly animate: (f: Figure, c: Parameters<CharacterVisual['update']>[0], dt: number, lod: 0 | 1 | 2) => void;

  constructor(a: CharacterAppearance, animate: Figure['animate']) {
    this.animate = animate;
    const world = new Map<BoneName, THREE.Vector3>();
    for (const [name, parent, x, y, z] of SKELETON) {
      const bone = new THREE.Bone();
      bone.name = name;
      world.set(name, new THREE.Vector3(x, y, z));
      bone.position.set(x, y, z);
      if (parent) {
        bone.position.sub(world.get(parent)!);
        this.bones.get(parent)!.add(bone);
      }
      this.rest.set(name, bone.position.clone());
      this.bones.set(name, bone);
    }
    this.look = a;
    this.near = build(a);
    this.mesh = new THREE.SkinnedMesh(this.near, material());
    this.mesh.add(this.bones.get('hips')!);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(BONES.map((n) => this.bones.get(n)!)));
    this.mesh.castShadow = true;
    // Generous fixed bounds: recomputing them from the bones every frame is not worth it.
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.5);
    this.root.add(this.mesh);
    this.root.scale.setScalar(a.height / 1.75);
  }

  update(c: Parameters<CharacterVisual['update']>[0], dt: number, lod: 0 | 1 | 2): void {
    const geometry = lod === 2 ? (this.distant ??= build(this.look, true)) : this.near;
    if (this.mesh.geometry !== geometry) this.mesh.geometry = geometry;
    this.mesh.castShadow = lod < 2;
    this.animate(this, c, dt, lod);
  }

  setAppearance(a: CharacterAppearance): void {
    this.look = a;
    this.near.dispose();
    this.distant?.dispose();
    this.distant = null;
    this.near = this.mesh.geometry = build(a);
    this.root.scale.setScalar(a.height / 1.75);
  }
  bone(name: BoneName): THREE.Object3D { return this.bones.get(name)!; }
  pulse(id: string, strength = 1): void { this.pulses.set(id, { t: 0, k: strength }); }

  drive(pose: Map<BoneName, { pos: THREE.Vector3; quat: THREE.Quaternion }> | null): void {
    if (!pose) {
      if (this.driven) for (const [name, bone] of this.bones) { bone.position.copy(this.rest.get(name)!); bone.quaternion.identity(); }
      this.driven = false;
      return;
    }
    this.driven = true;
    // Parents come first in BONES, so each parent is up to date before its children.
    for (const name of BONES) {
      const t = pose.get(name), bone = this.bones.get(name)!;
      if (!t) continue;
      bone.parent!.updateWorldMatrix(true, false);
      driveLocal.compose(t.pos, t.quat, unit).premultiply(driveInverse.copy(bone.parent!.matrixWorld).invert());
      driveLocal.decompose(bone.position, bone.quaternion, driveScale);
    }
  }

  dispose(): void {
    this.near.dispose();
    this.distant?.dispose();
    this.mesh.skeleton.dispose();
    this.root.removeFromParent();
  }
}
