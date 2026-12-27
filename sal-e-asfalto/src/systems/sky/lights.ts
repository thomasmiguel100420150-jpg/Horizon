import * as THREE from 'three';
import type { QualitySettings } from '../../contracts';

/** How far behind the focus the light sits: enough for the 150 m towers to cast. */
const REACH = 320;
const right = new THREE.Vector3();
const up = new THREE.Vector3();

/** The sun (or moon) with its shadow frustum, and the sky's fill light. */
export class SkyLights {
  readonly key = new THREE.DirectionalLight(0xffffff, 1);
  readonly fill = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  /** Half the side of the shadowed square, in metres. */
  half = 55;

  constructor(private readonly scene: THREE.Scene) {
    this.key.name = 'sun';
    scene.add(this.key, this.key.target, this.fill);
  }

  setQuality(q: Readonly<QualitySettings>): void {
    const shadow = this.key.shadow;
    this.half = q.shadowDistance / 2;
    this.key.castShadow = q.shadows;
    if (shadow.mapSize.x !== q.shadowMap) {
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.set(q.shadowMap, q.shadowMap);
    }
    const cam = shadow.camera;
    cam.left = cam.bottom = -this.half;
    cam.right = cam.top = this.half;
    cam.near = 20;
    cam.far = REACH + this.half * 3;
    cam.updateProjectionMatrix();
    shadow.bias = -0.00012;
    shadow.normalBias = ((2 * this.half) / q.shadowMap) * 1.6;
    shadow.radius = 1.6;
  }

  /**
   * Centres the shadow square on the focus, moving it in whole texels of the light's view so that shadow edges
   * do not crawl while the camera walks.
   */
  follow(focus: THREE.Vector3, dir: THREE.Vector3): void {
    const texel = (2 * this.half) / this.key.shadow.mapSize.x;
    right.set(dir.z, 0, -dir.x).normalize();
    up.crossVectors(dir, right);
    const x = Math.round(focus.dot(right) / texel) * texel;
    const y = Math.round(focus.dot(up) / texel) * texel;
    const z = focus.dot(dir);
    this.key.target.position.copy(right).multiplyScalar(x).addScaledVector(up, y).addScaledVector(dir, z);
    this.key.position.copy(this.key.target.position).addScaledVector(dir, REACH);
    this.key.target.updateMatrixWorld();
    this.key.updateMatrixWorld();
  }

  dispose(): void {
    this.scene.remove(this.key, this.key.target, this.fill);
    this.key.dispose();
    this.fill.dispose();
  }
}
