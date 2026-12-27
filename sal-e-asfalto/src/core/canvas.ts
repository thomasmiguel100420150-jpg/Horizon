import * as THREE from 'three';

export const hasDom = typeof document !== 'undefined';

/** Draws a texture with canvas 2D. In headless Node returns a 1×1 placeholder, so callers need no special case. */
export const canvasTexture = (
  width: number,
  height: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: { srgb?: boolean; repeat?: boolean; mipmaps?: boolean; anisotropy?: number } = {},
): THREE.Texture => {
  let tex: THREE.Texture;
  if (!hasDom) {
    tex = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
  } else {
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    const g = c.getContext('2d', { willReadFrequently: false })!;
    draw(g, width, height);
    tex = new THREE.CanvasTexture(c);
  }
  if (opts.srgb !== false) tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (opts.mipmaps === false) { tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; }
  tex.anisotropy = opts.anisotropy ?? 4;
  tex.needsUpdate = true;
  return tex;
};
