/** Road paint: centre and lane lines, medians, stop lines and crossings, as thin quads in map-sized tiles. */
import * as THREE from 'three';
import type { RoadEdge } from '../../../contracts/world';
import type { City } from '../generate';
import { Builder, type P3 } from './builder';

const TILE = 384, YELLOW = 0xe9b83a, WHITE = 0xe8e4d8, PLANTED = 0x78864f;
const LIFT = 0.02;

class Painter {
  readonly tiles = new Map<number, Builder>();
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();

  constructor(private readonly city: City) {}

  private point(e: RoadEdge, s: number, offset: number): P3 {
    this.city.roads.pointAt(e, s, this.p, this.t);
    const len = Math.hypot(this.t.x, this.t.z) || 1;
    const x = this.p.x - (this.t.z / len) * offset, z = this.p.z + (this.t.x / len) * offset;
    return [x, (e.elevated ? this.p.y : this.city.terrain.heightAt(x, z)) + LIFT, z];
  }

  /** A stripe from s0 to s1 centred `offset` metres right of the centreline, following the ground. */
  stripe(e: RoadEdge, s0: number, s1: number, offset: number, width: number, hex: number): void {
    const n = Math.max(1, Math.ceil((s1 - s0) / 4));
    for (let i = 0; i < n; i++) {
      const a = s0 + ((s1 - s0) * i) / n, b = s0 + ((s1 - s0) * (i + 1)) / n;
      const q = this.point(e, a, offset + width / 2);
      const key = Math.floor((q[0] + 1300) / TILE) * 64 + Math.floor((q[2] + 1300) / TILE);
      let tile = this.tiles.get(key);
      if (!tile) this.tiles.set(key, (tile = new Builder()));
      tile.quad(q, this.point(e, b, offset + width / 2), this.point(e, b, offset - width / 2), this.point(e, a, offset - width / 2), hex);
    }
  }

  dashed(e: RoadEdge, s0: number, s1: number, offset: number, width: number, hex: number): void {
    for (let s = s0 + 1; s + 3 <= s1; s += 8) this.stripe(e, s, s + 3, offset, width, hex);
  }
}

const paintEdge = (paint: Painter, city: City, e: RoadEdge): void => {
  if (e.kind === 'alley' || e.kind === 'dirt' || (e.surface !== 'asphalt' && e.surface !== 'concrete')) return;
  const { nodes } = city.roads;
  const half = e.width / 2, carriage = e.lanes * e.laneWidth;
  /** Where the lines start at each end, painting the crossing on the way. */
  const mouth = (node: number, atA: boolean): number => {
    const n = nodes[node];
    if (n.edges.length < 3) return 0;
    const inset = Math.min(n.radius + 0.8, e.length * 0.3);
    if (!e.sidewalk || e.elevated || e.kind === 'highway' || e.length < 40) return inset;
    const from = atA ? inset : e.length - inset - 3;
    for (let off = -half + 0.7; off < half - 0.4; off += 1.15) paint.stripe(e, from, from + 3, off, 0.55, WHITE);
    // The stop line spans the lanes that drive into the junction: the right-hand ones.
    const approaching = e.oneWay ? !atA : true;
    if (approaching) {
      const s = atA ? inset + 3.7 : e.length - inset - 4.1;
      const side = atA ? -1 : 1;
      const [lo, hi] = e.oneWay ? [-half + 0.3, half - 0.3] : [e.median / 2 + 0.1, half - 0.3];
      paint.stripe(e, s, s + 0.4, (side * (lo + hi)) / 2, hi - lo, WHITE);
    }
    return inset + 4.6;
  };
  const s0 = mouth(e.a, true), s1 = e.length - mouth(e.b, false);
  if (s1 - s0 < 3) return;
  if (e.kind === 'runway') {
    paint.dashed(e, s0, s1, 0, 0.9, WHITE);
    for (let off = -half + 2; off <= half - 2; off += 3) { paint.stripe(e, s0 + 4, s0 + 18, off, 1.2, WHITE); paint.stripe(e, s1 - 18, s1 - 4, off, 1.2, WHITE); }
    return;
  }
  if (e.oneWay) {
    for (let k = 1; k < e.lanes; k++) paint.dashed(e, s0, s1, -carriage / 2 + k * e.laneWidth, 0.15, WHITE);
  } else {
    if (e.median >= 2) {
      paint.stripe(e, s0 + 1, s1 - 1, 0, e.median - 0.5, PLANTED);
      for (const side of [1, -1]) paint.stripe(e, s0, s1, side * (e.median / 2), 0.2, WHITE);
    } else if (e.median > 0 || e.lanes > 1) {
      for (const side of [1, -1]) paint.stripe(e, s0, s1, side * Math.max(0.18, e.median / 2 - 0.3), 0.14, YELLOW);
    } else paint.dashed(e, s0, s1, 0, 0.14, YELLOW);
    for (let k = 1; k < e.lanes; k++) for (const side of [1, -1]) paint.dashed(e, s0, s1, side * (e.median / 2 + k * e.laneWidth), 0.14, WHITE);
  }
  if (e.kind === 'highway' || e.kind === 'bridge' || e.kind === 'ramp') for (const side of [1, -1]) paint.stripe(e, s0, s1, side * (half - 0.6), 0.18, WHITE);
};

/**
 * For flat things lying on the terrain: pulled a little towards the eye so they never fight it. With `reach`,
 * vertices farther than that collapse out of sight, before the coarse terrain under them could drift away.
 */
export const layMaterial = (reach?: { value: number }): THREE.MeshStandardMaterial => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  const cut = reach ? '\nif (-mvPosition.z > uReach) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);' : '';
  m.onBeforeCompile = (shader) => {
    if (reach) shader.uniforms.uReach = reach;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', reach ? '#include <common>\nuniform float uReach;' : '#include <common>')
      .replace('#include <project_vertex>', `#include <project_vertex>\nmvPosition.xyz *= 0.9985;\ngl_Position = projectionMatrix * mvPosition;${cut}`);
  };
  m.customProgramCacheKey = () => (reach ? 'world-paint' : 'world-lay');
  return m;
};

export const buildMarkings = (city: City, material: THREE.Material): THREE.Mesh[] => {
  const paint = new Painter(city);
  for (const e of city.roads.edges) paintEdge(paint, city, e);
  return [...paint.tiles.values()].map((tile) => {
    const mesh = new THREE.Mesh(tile.geometry(), material);
    mesh.receiveShadow = true;
    return mesh;
  });
};
