import * as THREE from 'three';
import { DOME_FRAGMENT, DOME_VERTEX } from './shaders';

const colour = (): { value: THREE.Color } => ({ value: new THREE.Color() });

/** One set of values shared by the dome and the environment map. */
export const createSkyUniforms = (noise: THREE.Texture) => ({
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uZenith: colour(), uMid: colour(), uHorizonSun: colour(), uHorizonAway: colour(), uGlow: colour(), uBelt: colour(),
  uCloudLit: colour(), uCloudShade: colour(), uCirrus: colour(), uCityGlow: colour(), uHaze: colour(), uGround: colour(),
  uCover: { value: 0 }, uCirrusAmount: { value: 0.7 }, uHazeHeight: { value: 0.04 },
  uWindA: { value: new THREE.Vector2(0.13, 0.41) }, uWindB: { value: new THREE.Vector2(0.62, 0.27) },
  uNoise: { value: noise },
  uExposure: { value: 1 }, uSunDisc: colour(), uSunVisible: { value: 1 }, uStars: { value: 0 }, uMilky: { value: 0 },
  uMoonDir: { value: new THREE.Vector3(0, -1, 0) }, uMoonLight: { value: new THREE.Vector3(0, 0, 1) },
  uMoonGlow: { value: 0 }, uMoonAlpha: { value: 0 }, uTime: { value: 0 },
});
export type SkyUniforms = ReturnType<typeof createSkyUniforms>;

/** A full-screen triangle at the far plane, drawn after the opaque scene so covered pixels cost nothing. */
export const createDome = (uniforms: SkyUniforms): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const material = new THREE.ShaderMaterial({
    name: 'sky-dome', uniforms, vertexShader: DOME_VERTEX, fragmentShader: DOME_FRAGMENT, depthWrite: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1000;
  return mesh;
};
