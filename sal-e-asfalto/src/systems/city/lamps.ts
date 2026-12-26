/** Night light: cheap additive pools on the ground for every lamp, a few real lights for the closest. */
import * as THREE from 'three';
import type { WorldService } from '../../contracts/world';
import type { LampSpec } from './sink';

const GRID = 4;

const glowTexture = (): THREE.Texture => {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.min(1, Math.hypot(x - 31.5, y - 31.5) / 31.5), v = Math.round(255 * (1 - d) * (1 - d * d));
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

export class LampField {
  private texture = glowTexture();
  private material: THREE.MeshBasicMaterial;
  private lights: THREE.PointLight[] = [];
  private held: (LampSpec | null)[] = [];
  private timer = 0;

  constructor(private scene: THREE.Scene, private world: WorldService) {
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    });
  }

  /** One merged mesh of light pools draped over the ground under the given lamps. */
  pools(lamps: readonly LampSpec[]): THREE.Mesh | null {
    const positions: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
    const color = new THREE.Color();
    for (const lamp of lamps) {
      const base = this.world.surfaceHeight(lamp.x, lamp.y - 0.4, lamp.z);
      const height = lamp.y - base;
      if (height > 9 || height < -0.5) continue;
      const radius = lamp.radius * 0.85, strength = lamp.intensity * 0.32 * Math.min(1, 5 / Math.max(2.5, height));
      color.set(lamp.color).multiplyScalar(strength);
      const first = positions.length / 3;
      for (let j = 0; j <= GRID; j++) {
        for (let i = 0; i <= GRID; i++) {
          const u = i / GRID, v = j / GRID;
          const x = lamp.x + (u * 2 - 1) * radius, z = lamp.z + (v * 2 - 1) * radius;
          positions.push(x, this.world.surfaceHeight(x, base + 0.3, z) + 0.09, z);
          uvs.push(u, v);
          colors.push(color.r, color.g, color.b);
        }
      }
      for (let j = 0; j < GRID; j++) {
        for (let i = 0; i < GRID; i++) {
          const a = first + j * (GRID + 1) + i, b = a + GRID + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    if (!indices.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, this.material);
    mesh.name = 'city-pools';
    mesh.renderOrder = 1;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }

  setCount(n: number): void {
    while (this.lights.length > n) { const l = this.lights.pop()!; this.scene.remove(l); l.dispose(); this.held.pop(); }
    while (this.lights.length < n) {
      const light = new THREE.PointLight(0xffa54a, 0, 20, 2);
      light.name = 'city-lamp';
      this.scene.add(light);
      this.lights.push(light);
      this.held.push(null);
    }
  }

  /** `lamps` is 0..1 (night and not blacked out). */
  update(dt: number, eye: THREE.Vector3, lamps: number, near: () => Iterable<readonly LampSpec[]>): void {
    this.material.opacity = lamps;
    this.material.visible = lamps > 0.01;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 0.25;
      const best: { lamp: LampSpec; d: number }[] = [];
      if (lamps > 0.01) {
        for (const list of near()) {
          for (const lamp of list) {
            const d = (lamp.x - eye.x) ** 2 + (lamp.z - eye.z) ** 2;
            if (d > 3600) continue;
            if (best.length === this.lights.length && d >= best[best.length - 1].d) continue;
            best.push({ lamp, d });
            best.sort((a, b) => a.d - b.d);
            if (best.length > this.lights.length) best.pop();
          }
        }
      }
      const wanted = new Set(best.map((b) => b.lamp));
      this.held = this.held.map((l) => (l && wanted.has(l) ? l : null));
      for (const { lamp } of best) {
        if (this.held.includes(lamp)) continue;
        const free = this.held.indexOf(null);
        if (free < 0) break;
        this.held[free] = lamp;
        const light = this.lights[free];
        light.position.set(lamp.x, lamp.y - 0.25, lamp.z);
        light.color.set(lamp.color);
        light.distance = lamp.radius * 2.2;
        light.intensity = 0;
      }
    }
    const k = 1 - Math.exp(-6 * dt);
    this.lights.forEach((light, i) => {
      const lamp = this.held[i];
      const target = lamp ? lamp.intensity * 26 * lamps : 0;
      light.intensity += (target - light.intensity) * k;
    });
  }

  dispose(): void {
    this.setCount(0);
    this.material.dispose();
    this.texture.dispose();
  }
}
