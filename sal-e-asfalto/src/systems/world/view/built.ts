/** Everything built above the ground: viaducts, the cable-stayed bridge, piers, quay walls and hillside stairs. */
import * as THREE from 'three';
import { COAST, MARINA, MORRO, QUAY } from '../natural';
import type { City, Pier } from '../generate';
import { STAIRS, STAIR_FOOT, STAIR_TOP } from '../lots';
import { BARRIER_HEIGHT, barrierRuns, pillars, pylons, sideways, underside } from '../structures';
import type { DeckPoint } from '../surface';
import { Builder, type P3 } from './builder';

const CONCRETE = 0xb4aca0, SHADE = 0x8d877e, ASPHALT = 0x4b4a50, PALE = 0xd9d2c4, WOOD = 0x9b7148, TIMBER = 0x6f5138, STEEL = 0xd8382b, CABLE = 0xf1ece0;

/** A band joining two parallel lines along a path, facing up when `a` is to the right of `b`. */
const band = (out: Builder, line: readonly DeckPoint[], a: number, ya: (p: DeckPoint) => number, b: number, yb: (p: DeckPoint) => number, hex: number, kind = 0): void => {
  const at = (i: number, off: number, y: (p: DeckPoint) => number): P3 => {
    const [nx, nz] = sideways(line, i);
    return [line[i].x + nx * off, y(line[i]), line[i].z + nz * off];
  };
  for (let i = 0; i + 1 < line.length; i++) out.quad(at(i, a, ya), at(i + 1, a, ya), at(i + 1, b, yb), at(i, b, yb), hex, kind);
};

/** Top, sides, underside and end faces of a deck. */
const slab = (out: Builder, line: readonly DeckPoint[], half: number, bottom: (p: DeckPoint) => number, top: number, topKind: number, side: number): void => {
  const y = (p: DeckPoint): number => p.y;
  band(out, line, half, y, -half, y, top, topKind);
  band(out, line, half, bottom, half, y, side);
  band(out, line, -half, y, -half, bottom, side);
  band(out, line, -half, bottom, half, bottom, SHADE);
  for (const i of [0, line.length - 1]) {
    const [nx, nz] = sideways(line, i), p = line[i];
    const r: P3 = [p.x + nx * half, p.y, p.z + nz * half], l: P3 = [p.x - nx * half, p.y, p.z - nz * half];
    const lr: P3 = [r[0], bottom(p), r[2]], ll: P3 = [l[0], bottom(p), l[2]];
    if (i === 0) out.quad(r, l, ll, lr, side);
    else out.quad(l, r, lr, ll, side);
  }
};

const viaducts = (city: City): { road: Builder; bridge: Builder } => {
  const road = new Builder(), bridge = new Builder();
  const ground = (x: number, z: number): number => city.terrain.heightAt(x, z);
  for (const e of city.roads.edges) {
    if (!e.elevated) continue;
    slab(e.kind === 'bridge' ? bridge : road, e.points, e.width / 2 + e.sidewalk, underside(ground), ASPHALT, 1, CONCRETE);
  }
  for (const run of barrierRuns(city.roads)) {
    const top = (p: DeckPoint): number => p.y + BARRIER_HEIGHT, foot = (p: DeckPoint): number => p.y - 0.1;
    band(road, run, 0.18, top, -0.18, top, PALE);
    band(road, run, 0.18, foot, 0.18, top, PALE);
    band(road, run, -0.18, top, -0.18, foot, PALE);
  }
  for (const p of pillars(city)) road.box(p.x, p.y0, p.z, p.w, p.y1 - p.y0, p.d, p.heading, CONCRETE);
  for (const tower of pylons(city)) {
    const [a, b] = tower.legs;
    for (const leg of tower.legs) bridge.box(leg.x, leg.y0, leg.z, leg.w, leg.y1 - leg.y0, leg.d, leg.heading, STEEL, 3);
    const span = Math.hypot(b.x - a.x, b.z - a.z), turn = Math.atan2(b.x - a.x, b.z - a.z);
    for (const y of [tower.deck.y - 2.2, a.y1 - 2]) bridge.box((a.x + b.x) / 2, y, (a.z + b.z) / 2, 1.2, 1.4, span, turn, STEEL, 3);
    const p = new THREE.Vector3();
    for (const leg of tower.legs) {
      const side = leg === a ? 1 : -1;
      for (let reach = 14; reach <= 84; reach += 14) {
        for (const way of [1, -1]) {
          const s = tower.s + reach * way;
          if (s < 8 || s > tower.edge.length - 8) continue;
          city.roads.pointAt(tower.edge, s, p);
          const next = city.roads.pointAt(tower.edge, s + 1, new THREE.Vector3());
          const len = Math.hypot(next.x - p.x, next.z - p.z) || 1, off = (tower.edge.width / 2 + tower.edge.sidewalk - 0.2) * side;
          const x = p.x - ((next.z - p.z) / len) * off, z = p.z + ((next.x - p.x) / len) * off;
          const high = leg.y1 - 3 - (84 - reach) * 0.12;
          // Two faces, so the cable shows from both sides.
          const from: P3 = [leg.x, high, leg.z], to: P3 = [x, p.y + 0.3, z];
          const lift = (q: P3): P3 => [q[0], q[1] + 0.22, q[2]];
          bridge.quad(from, to, lift(to), lift(from), CABLE, 3);
          bridge.quad(to, from, lift(from), lift(to), CABLE, 3);
        }
      }
    }
  }
  return { road, bridge };
};

const pierWorks = (out: Builder, city: City, pier: Pier): void => {
  const half = pier.width / 2;
  slab(out, pier.line, half, (p) => p.y - 0.4, WOOD, 2, TIMBER);
  for (let i = 1; i < pier.line.length; i++) {
    const a = pier.line[i - 1], b = pier.line[i], len = Math.hypot(b.x - a.x, b.z - a.z), turn = Math.atan2(b.x - a.x, b.z - a.z);
    const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len;
    for (let s = 3; s < len; s += 7) {
      const t = s / len, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t;
      const bed = city.terrain.heightAt(x, z);
      if (y - bed < 0.8) continue;
      for (let off = -half + 0.6; off <= half - 0.5; off += Math.max(2, (pier.width - 1.2) / Math.ceil(pier.width / 8))) {
        out.box(x + nx * off, bed - 0.5, z + nz * off, 0.45, y - 0.4 - bed + 0.5, 0.45, turn, TIMBER);
      }
    }
    if (!pier.rails) continue;
    for (const side of [half - 0.15, -half + 0.15]) {
      for (let s = 0; s <= len; s += 3) {
        const t = s / len;
        out.box(a.x + (b.x - a.x) * t + nx * side, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t + nz * side, 0.12, 1, 0.12, turn, PALE);
      }
      out.box((a.x + b.x) / 2 + nx * side, (a.y + b.y) / 2 + 0.95, (a.z + b.z) / 2 + nz * side, 0.14, 0.1, len, turn, PALE);
    }
  }
};

/** A vertical wall along a shore, from the sea bed to just above the quay. */
const quayWall = (out: Builder, city: City, ax: number, az: number, bx: number, bz: number, inland: [number, number]): void => {
  const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 12);
  const line: DeckPoint[] = Array.from({ length: n + 1 }, (_, i) => {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
    return { x, z, y: city.terrain.heightAt(x + inland[0] * 6, z + inland[1] * 6) + 0.12 };
  });
  const [nx, nz] = sideways(line, 0);
  const toLand = Math.sign(nx * inland[0] + nz * inland[1]) || 1;
  const low = (): number => -9, top = (p: DeckPoint): number => p.y;
  band(out, line, 1.2 * toLand, top, -0.4 * toLand, top, PALE);
  const face = -0.4 * toLand;
  if (toLand > 0) band(out, line, face, top, face, low, CONCRETE);
  else band(out, line, face, low, face, top, CONCRETE);
};

const waterfront = (city: City): Builder => {
  const out = new Builder();
  for (const pier of city.piers) pierWorks(out, city, pier);
  for (let i = 0; i + 1 < COAST.length; i++) {
    const [ax, az, type] = COAST[i], [bx, bz] = COAST[i + 1];
    if (type !== QUAY) continue;
    // The quay runs west-east along the south, then south-north along the east: land is to the north-west.
    quayWall(out, city, ax, az, bx, bz, Math.abs(bx - ax) > Math.abs(bz - az) ? [0, -1] : [-1, 0]);
  }
  const m = MARINA;
  quayWall(out, city, m.x1, m.z0, m.x1, m.z1, [1, 0]);
  quayWall(out, city, m.x0, m.z0, m.x1, m.z0, [0, -1]);
  quayWall(out, city, m.x0, m.z1, m.x1, m.z1, [0, 1]);
  return out;
};

const stairways = (city: City): Builder => {
  const out = new Builder();
  const h = (x: number, z: number): number => city.terrain.heightAt(x, z);
  for (const angle of STAIRS) {
    const fx = Math.cos(angle), fz = Math.sin(angle), rx = -fz * 1.3, rz = fx * 1.3;
    for (let r = STAIR_TOP; r < STAIR_FOOT; r += 1.1) {
      const x = MORRO.x + fx * r, z = MORRO.z + fz * r;
      // Where a street crosses, the flight stops.
      const road = city.roads.nearest({ x, y: h(x, z), z }, 12, (e) => !e.elevated);
      if (road && road.distance < road.edge.width / 2 + 0.6) continue;
      const y = h(x, z) + 0.24, down = h(x + fx * 1.1, z + fz * 1.1) + 0.24;
      const a: P3 = [x + rx, y, z + rz], b: P3 = [x - rx, y, z - rz];
      const c: P3 = [x - rx + fx * 1.1, y, z - rz + fz * 1.1], d: P3 = [x + rx + fx * 1.1, y, z + rz + fz * 1.1];
      out.quad(d, c, b, a, r % 2.2 < 1.1 ? PALE : CONCRETE);
      out.quad([d[0], down - 0.3, d[2]], [c[0], down - 0.3, c[2]], c, d, SHADE);
    }
  }
  return out;
};

export const builtMaterial = (): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float kind;\nvarying float vKind;\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = kind;\nvAt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vKind;\nvarying vec3 vAt;\nfloat grain(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        {
          float near = 1.0 - smoothstep(0.1, 0.5, fwidth(vAt.x) + fwidth(vAt.z));
          if (vKind < 0.5) diffuseColor.rgb *= 1.0 + near * 0.16 * (grain(floor(vec2(vAt.x + vAt.z, vAt.y) * 3.0)) - 0.5) - 0.1 * grain(floor((vAt.xz) / 3.0)) * near;
          else if (vKind < 1.5) diffuseColor.rgb *= 1.0 + near * 0.24 * (grain(floor(vAt.xz * 7.0)) - 0.5);
          else if (vKind < 2.5) {
            float board = vAt.z / 0.32;
            diffuseColor.rgb *= 1.0 - near * (0.45 * step(fract(board), 0.09) - 0.28 * (grain(vec2(floor(board), floor(vAt.x / 2.4))) - 0.5));
          }
        }`);
  };
  m.customProgramCacheKey = () => 'world-built';
  return m;
};

/** The stairs lie on the slope, so they are drawn like road paint: nudged forward to survive coarse terrain. */
export const buildStructures = (city: City, material: THREE.Material, onGround: THREE.Material): THREE.Mesh[] => {
  const { road, bridge } = viaducts(city);
  const meshes = [road, bridge, waterfront(city)].map((b) => {
    const mesh = new THREE.Mesh(b.geometry(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  });
  const steps = new THREE.Mesh(stairways(city).geometry(), onGround);
  steps.receiveShadow = true;
  return [...meshes, steps];
};
