/** Shot streaks and muzzle glints for as long as no fx service draws them: one line buffer, one draw call. */
import * as THREE from 'three';

const MAX = 16;
const LIFE = 0.07;

export class Tracers {
  private readonly ends = new Float32Array(MAX * 6);
  private readonly life = new Float32Array(MAX);
  private readonly lines: THREE.LineSegments;
  private next = 0;

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 6), 3));
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xfff1c9, transparent: true, opacity: 0.85 }));
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    scene.add(this.lines);
  }

  add(from: THREE.Vector3, to: THREE.Vector3): void {
    from.toArray(this.ends, this.next * 6);
    to.toArray(this.ends, this.next * 6 + 3);
    this.life[this.next] = LIFE;
    this.next = (this.next + 1) % MAX;
  }

  frame(dt: number): void {
    const attr = this.lines.geometry.getAttribute('position') as THREE.BufferAttribute, out = attr.array as Float32Array;
    let n = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      for (let k = 0; k < 6; k++) out[n * 6 + k] = this.ends[i * 6 + k];
      n++;
    }
    this.lines.visible = n > 0;
    this.lines.geometry.setDrawRange(0, n * 2);
    attr.needsUpdate = n > 0;
  }

  dispose(): void {
    this.lines.removeFromParent();
    this.lines.geometry.dispose();
    (this.lines.material as THREE.Material).dispose();
  }
}
