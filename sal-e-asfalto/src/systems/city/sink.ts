/**
 * GeometrySink: turns the builders' calls into merged vertex arrays (visuals) and plain lists
 * (colliders, props, lamps). Headless sinks keep the lists and drop the geometry.
 */
import * as THREE from 'three';
import type { GeometrySink, Mat, SignSpec } from '../../contracts/city';
import type { Vec3Like } from '../../contracts/core';
import type { Point2 } from '../../contracts/world';
import type { MeshData } from './mesh';
import type { SignAtlas } from './signs';
import { PAT_DOT, PAT_NEON, PAT_SIGN, encodeMat } from './surfaces';

export type ColliderSpec =
  | { kind: 'box'; x: number; y: number; z: number; hx: number; hy: number; hz: number; yaw: number }
  | { kind: 'cylinder'; x: number; y: number; z: number; radius: number; halfHeight: number }
  | { kind: 'hull'; points: Float32Array }
  | { kind: 'mesh'; points: Float32Array; indices: Uint32Array };
export interface LampSpec { x: number; y: number; z: number; color: number; radius: number; intensity: number }
export interface PropPlacement { id: string; x: number; y: number; z: number; heading: number; scale: number }
export interface SinkLists { colliders: ColliderSpec[]; props: PropPlacement[]; lamps: LampSpec[] }
export const emptyLists = (): SinkLists => ({ colliders: [], props: [], lamps: [] });

type P = readonly [number, number, number];

export class Sink implements GeometrySink {
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private yaw = 0;
  private c = 1;
  private s = 0;

  constructor(
    readonly lod: 0 | 1,
    private data: MeshData | null,
    readonly lists: SinkLists,
    private signs: SignAtlas | null = null,
  ) {}

  // ───────── frame
  private wx(x: number, z: number): number { return this.ox + x * this.c + z * this.s; }
  private wz(x: number, z: number): number { return this.oz - x * this.s + z * this.c; }
  private world(x: number, y: number, z: number): P { return [this.wx(x, z), this.oy + y, this.wz(x, z)]; }

  at(pos: Vec3Like, heading: number, fn: (s: GeometrySink) => void): void {
    const { ox, oy, oz, yaw, c, s } = this;
    this.ox = ox + pos.x * c + pos.z * s;
    this.oy = oy + pos.y;
    this.oz = oz - pos.x * s + pos.z * c;
    this.yaw = yaw + heading;
    this.c = Math.cos(this.yaw); this.s = Math.sin(this.yaw);
    try { fn(this); } finally { this.ox = ox; this.oy = oy; this.oz = oz; this.yaw = yaw; this.c = c; this.s = s; }
  }

  // ───────── raw emission (world coordinates)
  private use(mat: Mat): void { encodeMat(mat, this.data!.mat); }
  private seed(p: P): void {
    this.data!.mat[14] = (Math.imul(Math.round(p[0] * 8), 73856093) ^ Math.imul(Math.round(p[2] * 8), 19349663) ^ Math.imul(Math.round(p[1] * 8), 83492791)) >>> 8;
  }

  /** Four corners counter-clockwise from outside; (0,0), (w,0), (w,h), (0,h) on the surface. */
  private face4(a: P, b: P, c: P, d: P, w: number, h: number, both = false): void {
    const data = this.data!;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    this.seed(a);
    const i = data.vertex(a[0], a[1], a[2], nx, ny, nz, 0, 0, w, h);
    data.vertex(b[0], b[1], b[2], nx, ny, nz, w, 0, w, h);
    data.vertex(c[0], c[1], c[2], nx, ny, nz, w, h, w, h);
    data.vertex(d[0], d[1], d[2], nx, ny, nz, 0, h, w, h);
    data.tri(i, i + 1, i + 2); data.tri(i, i + 2, i + 3);
    if (!both) return;
    const j = data.vertex(a[0], a[1], a[2], -nx, -ny, -nz, 0, 0, w, h);
    data.vertex(b[0], b[1], b[2], -nx, -ny, -nz, w, 0, w, h);
    data.vertex(c[0], c[1], c[2], -nx, -ny, -nz, w, h, w, h);
    data.vertex(d[0], d[1], d[2], -nx, -ny, -nz, 0, h, w, h);
    data.tri(j, j + 2, j + 1); data.tri(j, j + 3, j + 2);
  }

  /** A flat convex polygon (world points, counter-clockwise from outside) with surface coordinates in metres. */
  private polygon(points: P[], both = false): void {
    const data = this.data!;
    const [a, b] = points;
    let nx = 0, ny = 0, nz = 0;
    for (let i = 2; i < points.length && nx * nx + ny * ny + nz * nz < 1e-12; i++) {
      const c = points[i];
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
    }
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len; ny /= len; nz /= len;
    // u runs level across the face, v up it (roof tiles follow the slope).
    let tx = nz, tz = -nx;
    const tl = Math.hypot(tx, tz);
    if (tl < 0.02) { tx = 1; tz = 0; } else { tx /= tl; tz /= tl; }
    const bx = ny * tz, by = nz * tx - nx * tz, bz = -ny * tx;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    const uv = points.map((p) => {
      const u = p[0] * tx + p[2] * tz, v = p[0] * bx + p[1] * by + p[2] * bz;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      return [u, v];
    });
    this.seed(a);
    for (const side of both ? [1, -1] : [1]) {
      const first = data.nv;
      points.forEach((p, i) => data.vertex(p[0], p[1], p[2], nx * side, ny * side, nz * side, uv[i][0] - u0, uv[i][1] - v0, u1 - u0, v1 - v0));
      for (let i = 2; i < points.length; i++) {
        if (side > 0) data.tri(first, first + i - 1, first + i);
        else data.tri(first, first + i, first + i - 1);
      }
    }
  }

  private skip(size: number): boolean { return !this.data || (this.lod === 1 && size < 1.5); }

  // ───────── GeometrySink
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: Mat, opts: { rotY?: number; top?: Mat | null; bottom?: boolean; collide?: boolean } = {}): void {
    if (opts.rotY) { this.at({ x, y, z }, opts.rotY, () => this.box(0, 0, 0, sx, sy, sz, mat, { ...opts, rotY: 0 })); return; }
    if (opts.collide) this.collideBox(x, y, z, sx, sy, sz);
    if (this.skip(Math.max(sx, sy, sz))) return;
    const hx = sx / 2, hz = sz / 2, t = y + sy;
    const a = this.world(x - hx, y, z + hz), b = this.world(x + hx, y, z + hz), c = this.world(x + hx, y, z - hz), d = this.world(x - hx, y, z - hz);
    const e = this.world(x - hx, t, z + hz), f = this.world(x + hx, t, z + hz), g = this.world(x + hx, t, z - hz), h = this.world(x - hx, t, z - hz);
    this.use(mat);
    this.face4(a, b, f, e, sx, sy);
    this.face4(b, c, g, f, sz, sy);
    this.face4(c, d, h, g, sx, sy);
    this.face4(d, a, e, h, sz, sy);
    if (opts.top !== null) { if (opts.top) this.use(opts.top); this.face4(e, f, g, h, sx, sz); }
    if (opts.bottom) { this.use(mat); this.face4(d, c, b, a, sx, sz); }
  }

  prism(footprint: Point2[], y0: number, y1: number, wall: Mat, top?: Mat | null, opts: { collide?: boolean } = {}): void {
    if (footprint.length < 3) return;
    let area = 0;
    for (let i = 0; i < footprint.length; i++) {
      const [x0, z0] = footprint[i], [x1, z1] = footprint[(i + 1) % footprint.length];
      area += x0 * z1 - x1 * z0;
    }
    // Positive area = clockwise seen from above, the order lot polygons use.
    const pts = area >= 0 ? footprint : [...footprint].reverse();
    if (opts.collide) this.collidePrism(pts, y0, y1);
    if (this.skip(y1 - y0)) return;
    this.use(wall);
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i], [qx, qz] = pts[(i + 1) % pts.length];
      const len = Math.hypot(qx - px, qz - pz);
      this.face4(this.world(qx, y0, qz), this.world(px, y0, pz), this.world(px, y1, pz), this.world(qx, y1, qz), len, y1 - y0);
    }
    if (top === null) return;
    this.use(top ?? wall);
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) {
      const a = pts[i], b = pts[j], c = pts[k];
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
      this.polygon((up ? [a, b, c] : [a, c, b]).map(([x, z]) => this.world(x, y1, z)));
    }
  }

  quad(a: Vec3Like, b: Vec3Like, c: Vec3Like, d: Vec3Like, mat: Mat, opts: { doubleSided?: boolean } = {}): void {
    if (this.skip(Math.max(Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z), Math.hypot(d.x - b.x, d.y - b.y, d.z - b.z)))) return;
    this.use(mat);
    this.polygon([a, b, c, d].map((p) => this.world(p.x, p.y, p.z)), opts.doubleSided);
  }

  tri(a: Vec3Like, b: Vec3Like, c: Vec3Like, mat: Mat): void {
    if (this.skip(Math.max(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z)))) return;
    this.use(mat);
    this.polygon([a, b, c].map((p) => this.world(p.x, p.y, p.z)));
  }

  cylinder(x: number, y: number, z: number, radius: number, height: number, mat: Mat, opts: { top?: number; sides?: number; collide?: boolean } = {}): void {
    const top = opts.top ?? radius;
    if (opts.collide && this.lod === 0) {
      const [wx, wy, wz] = this.world(x, y + height / 2, z);
      this.lists.colliders.push({ kind: 'cylinder', x: wx, y: wy, z: wz, radius: Math.max(radius, top), halfHeight: height / 2 });
    }
    if (this.skip(Math.max(height, radius * 2))) return;
    const data = this.data!, sides = Math.max(3, this.lod ? Math.min(opts.sides ?? 10, 6) : opts.sides ?? 10);
    const circ = Math.PI * 2 * radius, slope = (radius - top) / height, k = 1 / Math.hypot(1, slope);
    const [cx, cy, cz] = this.world(x, y, z);
    this.use(mat);
    this.seed([cx, cy, cz]);
    const first = data.nv;
    for (let i = 0; i <= sides; i++) {
      // The angle runs so that u grows to the right for someone looking at the side.
      const a = this.yaw + (i / sides) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), u = (i / sides) * circ;
      data.vertex(cx + ca * radius, cy, cz - sa * radius, ca * k, slope * k, -sa * k, u, 0, circ, height);
      data.vertex(cx + ca * top, cy + height, cz - sa * top, ca * k, slope * k, -sa * k, u, height, circ, height);
    }
    for (let i = 0; i < sides; i++) {
      const p = first + i * 2;
      data.tri(p, p + 3, p + 1); data.tri(p, p + 2, p + 3);
    }
    if (top < 0.02) return;
    const cap: P[] = [];
    for (let i = 0; i < sides; i++) {
      const a = this.yaw + (i / sides) * Math.PI * 2;
      cap.push([cx + Math.cos(a) * top, cy + height, cz - Math.sin(a) * top]);
    }
    this.polygon(cap);
  }

  roof(x: number, y: number, z: number, sx: number, sz: number, height: number, mat: Mat, opts: { hip?: boolean; overhang?: number; axis?: 'x' | 'z' } = {}): void {
    if (this.skip(Math.max(sx, sz))) return;
    const axis = opts.axis ?? (sx >= sz ? 'x' : 'z');
    if (axis === 'z') { this.at({ x, y, z }, Math.PI / 2, () => this.roof(0, 0, 0, sz, sx, height, mat, { ...opts, axis: 'x' })); return; }
    const over = this.lod ? 0 : Math.min(opts.overhang ?? 0.35, sz * 0.2);
    const w = sx / 2 + over, d = sz / 2 + over, drop = (over * height) / (sz / 2), low = y - drop, high = y + height;
    const at = (px: number, py: number, pz: number): P => this.world(x + px, py, z + pz);
    const ridge = opts.hip ? Math.max(0, w - d) : w;
    this.use(mat);
    this.polygon([at(-w, low, d), at(w, low, d), at(ridge, high, 0), ...(ridge > 0.01 ? [at(-ridge, high, 0)] : [])]);
    this.polygon([at(w, low, -d), at(-w, low, -d), at(-ridge, high, 0), ...(ridge > 0.01 ? [at(ridge, high, 0)] : [])]);
    if (opts.hip) {
      this.polygon([at(w, low, d), at(w, low, -d), at(ridge, high, 0)]);
      this.polygon([at(-w, low, -d), at(-w, low, d), at(-ridge, high, 0)]);
    } else {
      this.use({ pattern: 'plaster', color: mat.accent ?? 0xe9e0c8, wear: 0.35 });
      const hx = sx / 2, hz = sz / 2;
      this.polygon([at(hx, y, hz), at(hx, y, -hz), at(hx, high, 0)]);
      this.polygon([at(-hx, y, -hz), at(-hx, y, hz), at(-hx, high, 0)]);
    }
    if (this.lod || over < 0.05) return;
    this.use({ pattern: 'planks', color: 0x6e533a });
    this.face4(at(-w, low, -d), at(w, low, -d), at(w, low, d), at(-w, low, d), w * 2, d * 2);
    if (ridge > 0.3) this.box(x, high - 0.07, z, ridge * 2, 0.16, 0.24, { pattern: 'plain', color: 0x7a3b28 });
  }

  tube(path: Vec3Like[], radius: number, mat: Mat, sides = 4): void {
    if (!this.data || this.lod || path.length < 2) return;
    const data = this.data, pts = path.map((p) => this.world(p.x, p.y, p.z));
    this.use(mat);
    this.seed(pts[0]);
    const t = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
    let length = 0;
    const first = data.nv, circ = Math.PI * 2 * radius;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      up.set(0, 1, 0);
      if (Math.abs(t.y) > 0.9) up.set(1, 0, 0);
      side.crossVectors(up, t).normalize();
      up.crossVectors(t, side);
      if (i) length += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      for (let j = 0; j <= sides; j++) {
        const ang = (j / sides) * Math.PI * 2, c = Math.cos(ang), s = Math.sin(ang);
        const nx = side.x * c + up.x * s, ny = side.y * c + up.y * s, nz = side.z * c + up.z * s;
        data.vertex(p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius, nx, ny, nz, (j / sides) * circ, length, circ, length);
      }
    });
    for (let i = 0; i < pts.length - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const p = first + i * (sides + 1) + j, q = p + sides + 1;
        data.tri(p, p + 1, q + 1); data.tri(p, q + 1, q);
      }
    }
  }

  mesh(geometry: THREE.BufferGeometry, mat: Mat, matrix?: THREE.Matrix4): void {
    if (!this.data) return;
    const data = this.data, pos = geometry.getAttribute('position');
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
    const nrm = geometry.getAttribute('normal');
    const normalMatrix = matrix ? new THREE.Matrix3().getNormalMatrix(matrix) : null;
    const p = new THREE.Vector3(), n = new THREE.Vector3();
    const box = new THREE.Box3().setFromBufferAttribute(pos as THREE.BufferAttribute);
    if (matrix) box.applyMatrix4(matrix);
    const size = box.getSize(new THREE.Vector3());
    if (this.skip(Math.max(size.x, size.y, size.z))) return;
    this.use(mat);
    this.seed(this.world(box.min.x, box.min.y, box.min.z));
    const first = data.nv;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      n.fromBufferAttribute(nrm, i);
      if (matrix) { p.applyMatrix4(matrix); n.applyMatrix3(normalMatrix!).normalize(); }
      // Surface coordinates from the two axes the face spreads over.
      const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
      let u: number, v: number, w: number, h: number;
      if (ay >= ax && ay >= az) { u = p.x - box.min.x; v = p.z - box.min.z; w = size.x; h = size.z; }
      else if (ax > az) { u = p.z - box.min.z; v = p.y - box.min.y; w = size.z; h = size.y; }
      else { u = p.x - box.min.x; v = p.y - box.min.y; w = size.x; h = size.y; }
      const [wx, wy, wz] = this.world(p.x, p.y, p.z);
      data.vertex(wx, wy, wz, n.x * this.c + n.z * this.s, n.y, -n.x * this.s + n.z * this.c, u, v, w, h);
    }
    const index = geometry.getIndex();
    const count = index ? index.count : pos.count;
    for (let i = 0; i < count; i += 3) {
      if (index) data.tri(first + index.getX(i), first + index.getX(i + 1), first + index.getX(i + 2));
      else data.tri(first + i, first + i + 1, first + i + 2);
    }
  }

  sign(pos: Vec3Like, heading: number, sign: SignSpec): void {
    if (!this.data || !this.signs || (this.lod && sign.height < 1.5)) return;
    const { u0, v0, u1, v1 } = this.signs.get(sign);
    const w = sign.width / 2, h = sign.height / 2, neon = sign.style === 'neon';
    this.at(pos, heading, () => {
      if (!neon) this.box(0, -h - 0.05, -0.02, sign.width + 0.1, sign.height + 0.1, 0.06, { pattern: 'wood', color: 0x3b2f27 });
      const data = this.data!;
      encodeMat({ pattern: 'plain', color: 0xffffff, rough: 0.55, glow: 1 }, data.mat);
      data.mat[8] = neon ? PAT_NEON : PAT_SIGN;
      const corners = [this.world(-w, -h, 0.035), this.world(w, -h, 0.035), this.world(w, h, 0.035), this.world(-w, h, 0.035)];
      const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
      const first = data.nv;
      corners.forEach((p, i) => data.vertex(p[0], p[1], p[2], this.s, 0, this.c, uv[i][0], uv[i][1], 0, 0));
      data.tri(first, first + 1, first + 2); data.tri(first, first + 2, first + 3);
    });
  }

  lamp(pos: Vec3Like, color: number, radius: number, intensity = 1): void {
    const [x, y, z] = this.world(pos.x, pos.y, pos.z);
    if (this.lod === 0) { this.lists.lamps.push({ x, y, z, color, radius, intensity }); return; }
    if (!this.data) return;
    // Far away a lamp is only a point of light: two crossed flecks.
    encodeMat({ pattern: 'plain', color }, this.data.mat);
    this.data.mat[8] = PAT_DOT;
    const r = 0.45;
    this.face4([x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z], 1, 1, true);
    this.face4([x, y - r, z - r], [x, y - r, z + r], [x, y + r, z + r], [x, y + r, z - r], 1, 1, true);
  }

  prop(id: string, pos: Vec3Like, heading = 0, scale = 1): void {
    if (this.lod) return;
    const [x, y, z] = this.world(pos.x, pos.y, pos.z);
    this.lists.props.push({ id, x, y, z, heading: this.yaw + heading, scale });
  }

  collideBox(x: number, y: number, z: number, sx: number, sy: number, sz: number, rotY = 0): void {
    if (this.lod) return;
    const [wx, wy, wz] = this.world(x, y + sy / 2, z);
    this.lists.colliders.push({ kind: 'box', x: wx, y: wy, z: wz, hx: sx / 2, hy: sy / 2, hz: sz / 2, yaw: this.yaw + rotY });
  }

  private collidePrism(pts: Point2[], y0: number, y1: number): void {
    if (this.lod) return;
    if (pts.length === 4) {
      const [a, b, c, d] = pts;
      const ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - a[0], vz = d[1] - a[1];
      const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
      if (Math.abs(ux * vx + uz * vz) < 0.02 * lu * lv && Math.hypot(a[0] + c[0] - b[0] - d[0], a[1] + c[1] - b[1] - d[1]) < 0.3) {
        this.collideBox((a[0] + c[0]) / 2, y0, (a[1] + c[1]) / 2, lu, y1 - y0, lv, Math.atan2(-uz, ux));
        return;
      }
    }
    const hull = (ring: Point2[]): void => {
      const points = new Float32Array(ring.length * 6);
      ring.forEach(([x, z], i) => { points.set(this.world(x, y0, z), i * 6); points.set(this.world(x, y1, z), i * 6 + 3); });
      this.lists.colliders.push({ kind: 'hull', points });
    };
    let turn = 0;
    const convex = pts.every((p, i) => {
      const q = pts[(i + 1) % pts.length], r = pts[(i + 2) % pts.length];
      const cross = (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]);
      if (Math.abs(cross) < 1e-6) return true;
      turn ||= Math.sign(cross);
      return Math.sign(cross) === turn;
    });
    if (convex) hull(pts);
    else for (const t of THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), [])) hull(t.map((i) => pts[i]));
  }

  collideMesh(geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4): void {
    if (this.lod) return;
    const pos = geometry.getAttribute('position'), index = geometry.getIndex();
    const points = new Float32Array(pos.count * 3), p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      if (matrix) p.applyMatrix4(matrix);
      points.set(this.world(p.x, p.y, p.z), i * 3);
    }
    const indices = new Uint32Array(index ? index.count : pos.count);
    for (let i = 0; i < indices.length; i++) indices[i] = index ? index.getX(i) : i;
    this.lists.colliders.push({ kind: 'mesh', points, indices });
  }
}
