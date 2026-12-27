/** The simple silhouettes of every chunk, batched so the whole skyline is one draw call. */
import * as THREE from 'three';

export class FarLayer {
  readonly mesh: THREE.BatchedMesh;
  private vertices = 0;
  private indices = 0;
  private maxVertices = 1 << 17;
  private maxIndices = 1 << 18;

  constructor(private scene: THREE.Scene, material: THREE.Material) {
    this.mesh = new THREE.BatchedMesh(1024, this.maxVertices, this.maxIndices, material);
    this.mesh.name = 'city-far';
    this.mesh.frustumCulled = false;
    this.mesh.sortObjects = false;
    scene.add(this.mesh);
  }

  add(geometry: THREE.BufferGeometry): number {
    const v = geometry.getAttribute('position').count, i = geometry.getIndex()!.count;
    if (this.vertices + v > this.maxVertices || this.indices + i > this.maxIndices) {
      while (this.vertices + v > this.maxVertices) this.maxVertices *= 2;
      while (this.indices + i > this.maxIndices) this.maxIndices *= 2;
      this.mesh.setGeometrySize(this.maxVertices, this.maxIndices);
    }
    const instance = this.mesh.addInstance(this.mesh.addGeometry(geometry));
    this.vertices += v;
    this.indices += i;
    geometry.dispose();
    return instance;
  }

  show(instance: number, on: boolean): void {
    if (this.mesh.getVisibleAt(instance) !== on) this.mesh.setVisibleAt(instance, on);
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
  }
}
