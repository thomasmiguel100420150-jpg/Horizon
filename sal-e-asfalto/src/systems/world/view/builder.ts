/** Collects flat-shaded, vertex-coloured triangles and turns them into one geometry. */
import * as THREE from 'three';

export type P3 = [x: number, y: number, z: number];

export class Builder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly kinds: number[] = [];
  private readonly color = new THREE.Color();

  get empty(): boolean { return !this.positions.length; }

  /** Corners counter-clockwise seen from the visible side. `kind` selects a shader pattern. */
  quad(a: P3, b: P3, c: P3, d: P3, hex: number, kind = 0): void {
    this.color.setHex(hex);
    for (const p of [a, b, c, a, c, d]) {
      this.positions.push(p[0], p[1], p[2]);
      this.colors.push(this.color.r * 255, this.color.g * 255, this.color.b * 255);
      this.kinds.push(kind);
    }
  }

  /** A box standing on y0, turned by `heading` about the vertical. */
  box(x: number, y0: number, z: number, w: number, h: number, d: number, heading: number, hex: number, kind = 0): void {
    const fx = Math.sin(heading) * (d / 2), fz = Math.cos(heading) * (d / 2);
    const rx = Math.cos(heading) * (w / 2), rz = -Math.sin(heading) * (w / 2);
    const corner = (sr: number, sf: number, y: number): P3 => [x + rx * sr + fx * sf, y, z + rz * sr + fz * sf];
    const ring: [number, number][] = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (let i = 0; i < 4; i++) {
      const [ar, af] = ring[i], [br, bf] = ring[(i + 1) % 4];
      this.quad(corner(ar, af, y0 + h), corner(ar, af, y0), corner(br, bf, y0), corner(br, bf, y0 + h), hex, kind);
    }
    this.quad(corner(1, 1, y0 + h), corner(1, -1, y0 + h), corner(-1, -1, y0 + h), corner(-1, 1, y0 + h), hex, kind);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.positions), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.colors), 3, true));
    g.setAttribute('kind', new THREE.BufferAttribute(new Uint8Array(this.kinds), 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
