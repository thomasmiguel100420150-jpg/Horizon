/** The live red, yellow and green lenses of the traffic lights near the camera. */
import * as THREE from 'three';
import type { SignalColor, SignalService } from '../../contracts/world';
import { SIGNAL_LENSES, SIGNAL_LENS_Z } from './baseprops';

export interface SignalHead { x: number; y: number; z: number; heading: number; node: number; edge: number; prop?: { readonly hidden: boolean } }

const ORDER: SignalColor[] = ['red', 'yellow', 'green'];
const LIT = [new THREE.Color(1.6, 0.12, 0.05), new THREE.Color(1.6, 0.85, 0.05), new THREE.Color(0.1, 1.5, 0.55)];
const DARK = [new THREE.Color(0.09, 0.012, 0.008), new THREE.Color(0.08, 0.05, 0.006), new THREE.Color(0.008, 0.07, 0.035)];

export class SignalLenses {
  private geometry = new THREE.CircleGeometry(0.085, 10);
  private material = new THREE.MeshBasicMaterial();
  private mesh: THREE.InstancedMesh | null = null;
  private heads: SignalHead[] = [];
  private timer = 0;
  dirty = true;

  constructor(private scene: THREE.Scene) {}

  private rebuild(all: SignalHead[]): void {
    this.heads = all;
    const count = Math.max(1, all.length * 3);
    if (!this.mesh || this.mesh.instanceMatrix.count < count) {
      if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); }
      this.mesh = new THREE.InstancedMesh(this.geometry, this.material, count * 2);
      this.mesh.name = 'city-signal-lenses';
      this.mesh.frustumCulled = false;
      this.scene.add(this.mesh);
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    all.forEach((h, i) => {
      q.setFromAxisAngle(up, h.heading);
      SIGNAL_LENSES.forEach((y, k) => {
        p.set(h.x + Math.sin(h.heading) * SIGNAL_LENS_Z, h.y + y, h.z + Math.cos(h.heading) * SIGNAL_LENS_Z);
        this.mesh!.setMatrixAt(i * 3 + k, m.compose(p, q, one));
        this.mesh!.setColorAt(i * 3 + k, DARK[k]);
      });
    });
    this.mesh.count = all.length * 3;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.timer = 0;
  }

  update(dt: number, signals: SignalService | undefined, collect: () => SignalHead[]): void {
    if (this.dirty) { this.dirty = false; this.rebuild(collect()); }
    this.timer -= dt;
    if (this.timer > 0 || !this.mesh || !this.heads.length) return;
    this.timer = 0.2;
    this.heads.forEach((h, i) => {
      const on = ORDER.indexOf(signals?.forCar(h.node, h.edge) ?? 'green');
      for (let k = 0; k < 3; k++) this.mesh!.setColorAt(i * 3 + k, k === on ? LIT[k] : DARK[k]);
    });
    this.mesh.instanceColor!.needsUpdate = true;
  }

  dispose(): void {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); }
    this.geometry.dispose();
    this.material.dispose();
  }
}
