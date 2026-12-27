/** Held weapons: one merged, vertex-coloured mesh each. Grip at the origin, muzzle along +Z. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const WOOD = 0x7a4a2a, BRASS = 0xc19a4a, TEAL = 0x2f8f7a, DARK = 0x23272e, SALT = 0xf4efe4;

const paint = (g: THREE.BufferGeometry, color: number, x: number, y: number, z: number): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  if (flat !== g) g.dispose();
  flat.deleteAttribute('uv');
  flat.translate(x, y, z);
  const n = flat.getAttribute('position').count, c = new THREE.Color(color), colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colors, i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return flat;
};
const box = (w: number, h: number, l: number, color: number, x: number, y: number, z: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, l), color, x, y, z);
/** A round bar along z, from radius `back` to radius `front`. */
const tube = (back: number, front: number, l: number, color: number, x: number, y: number, z: number): THREE.BufferGeometry =>
  paint(new THREE.CylinderGeometry(front, back, l, 8).rotateX(Math.PI / 2), color, x, y, z);

const PARTS: Record<string, () => THREE.BufferGeometry[]> = {
  remo: () => [tube(0.02, 0.02, 1.0, WOOD, 0, 0, 0.3), box(0.17, 0.025, 0.32, WOOD, 0, 0, 0.9), box(0.175, 0.028, 0.08, SALT, 0, 0, 1.0), tube(0.03, 0.03, 0.06, DARK, 0, 0, -0.2)],
  pistol: () => [box(0.038, 0.05, 0.17, TEAL, 0, 0.04, 0.05), tube(0.016, 0.018, 0.07, BRASS, 0, 0.045, 0.16), box(0.032, 0.1, 0.045, WOOD, 0, -0.02, -0.01), tube(0.022, 0.022, 0.05, SALT, 0, 0.08, 0.01)],
  smg: () => [box(0.05, 0.065, 0.3, DARK, 0, 0.04, 0.08), tube(0.02, 0.02, 0.11, BRASS, 0, 0.045, 0.28), box(0.032, 0.14, 0.045, TEAL, 0, -0.04, 0.12), box(0.032, 0.09, 0.045, WOOD, 0, -0.015, -0.01), box(0.03, 0.05, 0.14, WOOD, 0, 0.025, -0.13), tube(0.04, 0.04, 0.07, SALT, 0, 0.1, 0.08)],
  shotgun: () => [box(0.045, 0.06, 0.22, WOOD, 0, 0.02, -0.04), box(0.04, 0.1, 0.1, WOOD, 0, -0.01, -0.17), tube(0.026, 0.028, 0.38, BRASS, 0, 0.05, 0.25), tube(0.028, 0.062, 0.12, BRASS, 0, 0.05, 0.5), box(0.05, 0.02, 0.05, DARK, 0, 0.09, 0.06)],
};

const geometries = new Map<string, THREE.BufferGeometry>();
let material: THREE.MeshStandardMaterial | null = null;

export const heldModel = (id: string): THREE.Object3D => {
  const build = PARTS[id];
  if (!build) return new THREE.Group();
  let g = geometries.get(id);
  if (!g) {
    const parts = build();
    geometries.set(id, (g = mergeGeometries(parts, false)));
    for (const p of parts) p.dispose();
  }
  material ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
  const mesh = new THREE.Mesh(g, material);
  mesh.castShadow = true;
  return mesh;
};

export const disposeHeldModels = (): void => {
  for (const g of geometries.values()) g.dispose();
  geometries.clear();
  material?.dispose();
  material = null;
};
