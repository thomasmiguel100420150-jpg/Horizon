import * as THREE from 'three';
import { ENV_FRAGMENT, ENV_VERTEX } from './shaders';
import type { SkyUniforms } from './dome';

const SIZE = 64;
/**
 * One entry per mip level. three reads level L as roughness 1 - sqrt(1 - L/4), and the last level as diffuse
 * light, so each level averages the sky over a wider cone. Far cheaper than filtering with PMREMGenerator,
 * which is what lets the reflections follow the clock without a hitch.
 */
const LEVELS = [
  { samples: 1, cone: 0, cosine: 0 },
  { samples: 8, cone: 5, cosine: 0 },
  { samples: 16, cone: 13, cosine: 0 },
  { samples: 28, cone: 32, cosine: 0 },
  { samples: 48, cone: 90, cosine: 1 },
];

export class SkyEnvironment {
  private readonly target = new THREE.WebGLCubeRenderTarget(SIZE, {
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType,
    colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false,
  });
  private readonly camera = new THREE.CubeCamera(0.1, 10, this.target);
  private readonly scene = new THREE.Scene();
  private readonly box: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  private readonly samples = { value: 1 };
  private readonly coneCos = { value: 1 };
  private readonly cosine = { value: 0 };

  constructor(uniforms: SkyUniforms) {
    const texture = this.target.texture as THREE.CubeTexture & { isPMREMTexture: boolean };
    texture.mipmaps = LEVELS.map((_, level) => ({ width: SIZE >> level, height: SIZE >> level })) as unknown as THREE.CubeTexture['mipmaps'];
    texture.isPMREMTexture = true;
    texture.name = 'sky-environment';
    const material = new THREE.ShaderMaterial({
      name: 'sky-environment',
      uniforms: { ...uniforms, uSamples: this.samples, uConeCos: this.coneCos, uCosine: this.cosine },
      vertexShader: ENV_VERTEX, fragmentShader: ENV_FRAGMENT, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
    });
    this.box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
    this.scene.add(this.box);
  }

  get texture(): THREE.Texture { return this.target.texture; }

  render(renderer: THREE.WebGLRenderer): void {
    for (let level = 0; level < LEVELS.length; level++) {
      const l = LEVELS[level];
      this.samples.value = l.samples;
      this.coneCos.value = Math.cos((l.cone * Math.PI) / 180);
      this.cosine.value = l.cosine;
      // The renderer uses the target viewport as it is, whatever the mip level.
      this.target.viewport.set(0, 0, SIZE >> level, SIZE >> level);
      this.camera.activeMipmapLevel = level;
      this.camera.update(renderer, this.scene);
    }
    this.target.viewport.set(0, 0, SIZE, SIZE);
  }

  dispose(): void {
    this.target.dispose();
    this.box.geometry.dispose();
    this.box.material.dispose();
  }
}
