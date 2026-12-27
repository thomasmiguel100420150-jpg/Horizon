/** Growable vertex arrays in the layout the shared city material reads. */
import * as THREE from 'three';

/** Byte attributes, four each, in the order `encodeMat` writes them. */
const BYTE_ATTRIBUTES = [['cColor', true], ['cAccent', true], ['cParam', false], ['cParam2', false]] as const;

export class MeshData {
  nv = 0;
  ni = 0;
  /** Ground height under what is being built: drives contact shade, damp and street light on walls. */
  ground = 0;
  /** Bytes of the current material, copied onto every vertex. */
  readonly mat = new Uint8Array(16);
  private cap = 0;
  private icap = 0;
  private pos = new Float32Array(0);
  private nrm = new Int8Array(0);
  private face = new Float32Array(0);
  private bytes = BYTE_ATTRIBUTES.map(() => new Uint8Array(0));
  private gnd = new Float32Array(0);
  private idx = new Uint32Array(0);

  constructor(vertices = 1024) {
    this.grow(vertices);
    this.growIndex(vertices * 2);
  }

  private grow(cap: number): void {
    const pos = new Float32Array(cap * 3); pos.set(this.pos); this.pos = pos;
    const nrm = new Int8Array(cap * 4); nrm.set(this.nrm); this.nrm = nrm;
    const face = new Float32Array(cap * 4); face.set(this.face); this.face = face;
    this.bytes = this.bytes.map((old) => { const next = new Uint8Array(cap * 4); next.set(old); return next; });
    const gnd = new Float32Array(cap); gnd.set(this.gnd); this.gnd = gnd;
    this.cap = cap;
  }
  private growIndex(cap: number): void {
    const idx = new Uint32Array(cap); idx.set(this.idx); this.idx = idx;
    this.icap = cap;
  }

  reset(): void { this.nv = 0; this.ni = 0; this.ground = 0; }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, w: number, h: number): number {
    if (this.nv === this.cap) this.grow(this.cap * 2);
    const i = this.nv++, p = i * 3, q = i * 4, m = this.mat;
    const pos = this.pos, nrm = this.nrm, face = this.face;
    pos[p] = x; pos[p + 1] = y; pos[p + 2] = z;
    nrm[q] = Math.round(nx * 127); nrm[q + 1] = Math.round(ny * 127); nrm[q + 2] = Math.round(nz * 127);
    face[q] = u; face[q + 1] = v; face[q + 2] = w; face[q + 3] = h;
    for (let a = 0; a < 4; a++) {
      const out = this.bytes[a];
      out[q] = m[a * 4]; out[q + 1] = m[a * 4 + 1]; out[q + 2] = m[a * 4 + 2]; out[q + 3] = m[a * 4 + 3];
    }
    this.gnd[i] = this.ground;
    return i;
  }

  tri(a: number, b: number, c: number): void {
    if (this.ni + 3 > this.icap) this.growIndex(this.icap * 2);
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }

  /** A geometry that owns copies, so this buffer can be reused at once. */
  toGeometry(): THREE.BufferGeometry {
    const n = this.nv, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, n * 4), 4, true));
    g.setAttribute('cFace', new THREE.BufferAttribute(this.face.slice(0, n * 4), 4));
    BYTE_ATTRIBUTES.forEach(([name, normalized], a) => g.setAttribute(name, new THREE.BufferAttribute(this.bytes[a].slice(0, n * 4), 4, normalized)));
    g.setAttribute('cGround', new THREE.BufferAttribute(this.gnd.slice(0, n), 1));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? this.idx.slice(0, this.ni) : new Uint16Array(this.idx.subarray(0, this.ni)), 1));
    return g;
  }
}
