import * as THREE from 'three';
import type { ScreenEffects } from '../../contracts';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** All feedback in one premultiplied blend over the finished frame: no render target, so it stays cheap on phones. */
const FRAGMENT = /* glsl */ `
uniform float uVignette, uDamage, uFlash, uBlackout, uLetterbox, uUnderwater, uStreaks, uChroma, uTime, uAspect;
varying vec2 vUv;
vec4 sum = vec4(0.0);
void over(vec3 colour, float alpha) {
  alpha = clamp(alpha, 0.0, 1.0);
  sum = vec4(colour * alpha, alpha) + sum * (1.0 - alpha);
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p) * 0.7071;
  if (uUnderwater > 0.0) {
    float wave = sin(p.x * 9.0 + uTime * 1.7 + sin(p.y * 4.0)) * sin(p.y * 7.0 - uTime * 1.3);
    over(vec3(0.03, 0.27, 0.33), uUnderwater * (0.4 + 0.07 * wave + 0.4 * r * r));
  }
  over(vec3(0.03, 0.01, 0.07), uVignette * smoothstep(0.35, 1.05, r));
  if (uStreaks > 0.0) {
    float a = atan(p.y, p.x * uAspect) * 38.0;
    float seed = fract(sin(floor(a) * 12.9898 + floor(uTime * 22.0) * 78.233) * 43758.5453);
    float line = step(0.8, seed) * (1.0 - smoothstep(0.1, 0.5, abs(fract(a) - 0.5)));
    over(vec3(0.97, 0.95, 0.9), line * smoothstep(0.4, 1.0, r) * uStreaks * 0.55);
  }
  if (uChroma > 0.0) over(p.x < 0.0 ? vec3(1.0, 0.1, 0.25) : vec3(0.1, 0.85, 1.0), uChroma * smoothstep(0.35, 1.0, r) * abs(p.x) * 0.35);
  over(vec3(0.6, 0.03, 0.02), uDamage * smoothstep(0.25, 1.0, r) * 0.9);
  over(vec3(1.0, 0.98, 0.93), uFlash);
  over(vec3(0.0), uBlackout);
  over(vec3(0.02, 0.02, 0.03), step(1.0 - uLetterbox * 0.24, abs(p.y)) * step(0.001, uLetterbox));
  gl_FragColor = sum;
}
`;

export class ScreenOverlay {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly uniforms = {
    uVignette: { value: 0 }, uDamage: { value: 0 }, uFlash: { value: 0 }, uBlackout: { value: 0 }, uLetterbox: { value: 0 },
    uUnderwater: { value: 0 }, uStreaks: { value: 0 }, uChroma: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 },
  };
  private readonly shade: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** A colour filter needs a multiply, which is a second pass, drawn only while the tint is not white. */
  private readonly tint: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  constructor() {
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const flat = { depthTest: false, depthWrite: false, toneMapped: false, transparent: true, premultipliedAlpha: true };
    this.tint = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ ...flat, blending: THREE.MultiplyBlending }));
    this.shade = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({ ...flat, uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    this.shade.renderOrder = 1;
    this.tint.frustumCulled = this.shade.frustumCulled = false;
    this.scene.add(this.tint, this.shade);
  }

  /** `cosmetics` is false on the low tier: vignette and streaks are skipped, gameplay feedback never is. */
  draw(renderer: THREE.WebGLRenderer, fx: ScreenEffects, cosmetics: boolean, time: number, aspect: number): void {
    const u = this.uniforms;
    u.uVignette.value = cosmetics ? fx.vignette : 0;
    u.uStreaks.value = cosmetics ? fx.radialBlur : 0;
    u.uDamage.value = fx.damage;
    u.uFlash.value = fx.flash;
    u.uBlackout.value = fx.blackout;
    u.uLetterbox.value = fx.letterbox;
    u.uUnderwater.value = fx.underwater;
    u.uChroma.value = fx.chroma;
    u.uTime.value = time;
    u.uAspect.value = aspect;
    this.shade.visible = u.uVignette.value + u.uStreaks.value + fx.damage + fx.flash + fx.blackout + fx.letterbox + fx.underwater + fx.chroma > 0.001;
    this.tint.visible = fx.tint.r < 0.999 || fx.tint.g < 0.999 || fx.tint.b < 0.999;
    if (!this.shade.visible && !this.tint.visible) return;
    this.tint.material.color.copy(fx.tint);
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.geometry.dispose();
    this.shade.material.dispose();
    this.tint.material.dispose();
  }
}
