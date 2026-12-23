// Porto Cobalto: a cidade. Tudo é gerado por código com semente fixa, então o mapa é sempre o mesmo.
import * as THREE from 'three';
import { rng, clamp } from './util.js';

export const RX = [-400, -300, -210, -100, 0, 100, 190, 300, 400];
export const RZ = [-400, -310, -200, -110, 0, 90, 190, 290];
const WX = [12, 12, 12, 12, 18, 12, 12, 12, 14], WZ = [12, 12, 12, 12, 18, 12, 12, 18];
export const NX = RX.length, NZ = RZ.length;
export const SEA_Z = 346, SEA_X = 482, MIN = -424, PIER = { x0: -7, x1: 7, z1: 412 };
const CURB = 0.15, SW = 4;

// ---------- grafo das ruas ----------
export const nodes = [];
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) nodes.push({ id: nodes.length, i, j, x: RX[i], z: RZ[j], out: [] });
const nid = (i, j) => j * NX + i;
export const edges = [];
const cut = new Set(['v2,4', 'h6,1', 'v4,1']);
function link(a, b, w) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L;
  const e = { a, b, w, L, dx, dz }; edges.push(e); a.out.push(e);
}
for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
  if (i < NX - 1 && !cut.has(`h${i},${j}`)) { link(nodes[nid(i, j)], nodes[nid(i + 1, j)], WZ[j]); link(nodes[nid(i + 1, j)], nodes[nid(i, j)], WZ[j]); }
  if (j < NZ - 1 && !cut.has(`v${i},${j}`)) { link(nodes[nid(i, j)], nodes[nid(i, j + 1)], WX[i]); link(nodes[nid(i, j + 1)], nodes[nid(i, j)], WX[i]); }
}
export function nearestNode(x, z) { let b = nodes[0], d = 1e9; for (const n of nodes) { const q = (n.x - x) ** 2 + (n.z - z) ** 2; if (q < d) { d = q; b = n; } } return b; }
export function nearestEdge(x, z) {
  let best = null, bd = 1e9, bt = 0;
  for (const e of edges) { const t = clamp((x - e.a.x) * e.dx + (z - e.a.z) * e.dz, 0, e.L), px = e.a.x + e.dx * t, pz = e.a.z + e.dz * t, d = Math.hypot(px - x, pz - z); if (d < bd - 0.01) { bd = d; best = e; bt = t; } }
  return { e: best, t: bt, d: bd, x: best.a.x + best.dx * bt, z: best.a.z + best.dz * bt };
}
// Rota pelas ruas (Dijkstra; 72 nós, barato)
export function route(x0, z0, x1, z1) {
  const s = nearestEdge(x0, z0), g = nearestEdge(x1, z1);
  const same = s.e === g.e || (s.e.a === g.e.b && s.e.b === g.e.a);
  if (same) return [{ x: s.x, z: s.z }, { x: g.x, z: g.z }];
  const D = new Float64Array(nodes.length).fill(1e9), P = new Int16Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length);
  D[s.e.a.id] = s.t; D[s.e.b.id] = s.e.L - s.t;
  for (;;) {
    let u = -1, m = 1e9; for (let i = 0; i < D.length; i++) if (!done[i] && D[i] < m) { m = D[i]; u = i; }
    if (u < 0) break; done[u] = 1;
    for (const e of nodes[u].out) if (D[u] + e.L < D[e.b.id]) { D[e.b.id] = D[u] + e.L; P[e.b.id] = u; }
  }
  let c = D[g.e.a.id] + g.t < D[g.e.b.id] + g.e.L - g.t ? g.e.a.id : g.e.b.id;
  const pts = [{ x: g.x, z: g.z }];
  while (c >= 0) { pts.push({ x: nodes[c].x, z: nodes[c].z }); c = P[c]; }
  pts.push({ x: s.x, z: s.z });
  return pts.reverse();
}

// ---------- colisores ----------
const CELL = 20, grid = new Map();
export const colliders = [];
let qid = 0;
export function addCol(x0, x1, z0, z1, h) {
  const c = { x0, x1, z0, z1, h, q: 0 }; colliders.push(c);
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
    const k = i * 1000 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(c);
  }
  return c;
}
const qout = [];
export function query(x0, x1, z0, z1) {
  qout.length = 0; qid++;
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
    const a = grid.get(i * 1000 + j); if (a) for (const c of a) if (c.q !== qid && c.x1 > x0 && c.x0 < x1 && c.z1 > z0 && c.z0 < z1) { c.q = qid; qout.push(c); }
  }
  return qout;
}
// fração 0..1 do primeiro choque no segmento (1 = livre)
export function ray(x0, y0, z0, x1, y1, z1, pad = 0) {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; let best = 1;
  for (const c of query(Math.min(x0, x1) - pad, Math.max(x0, x1) + pad, Math.min(z0, z1) - pad, Math.max(z0, z1) + pad)) {
    if (c.x1 - c.x0 < 1 && c.z1 - c.z0 < 1) continue;
    let a = 0, b = best, ok = true;
    const ax = (o, d, lo, hi) => { if (Math.abs(d) < 1e-6) { if (o < lo || o > hi) ok = false; return; } let t = (lo - o) / d, u = (hi - o) / d; if (t > u) [t, u] = [u, t]; if (t > a) a = t; if (u < b) b = u; };
    ax(x0, dx, c.x0 - pad, c.x1 + pad); ax(z0, dz, c.z0 - pad, c.z1 + pad); ax(y0, dy, -1, c.h + pad);
    if (ok && a < b && a < best) best = a;
  }
  return best;
}
export const blocks = [], ramps = [], places = {}, shops = [], parked = [], kites = [], lamps = [];
const slabs = [];
export function groundH(x, z) {
  let h = 0;
  for (const r of ramps) { const u = (x - r.x) * r.dx + (z - r.z) * r.dz, v = Math.abs((x - r.x) * -r.dz + (z - r.z) * r.dx); if (u > 0 && u < r.l && v < r.w / 2) return u / r.l * r.h; }
  if (x > RX[0] - 6 && x < RX[8] + 7 && z > RZ[0] - 6 && z < RZ[7] + 9) {
    for (const b of slabs) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return CURB;
    return h;
  }
  if (z > SEA_Z && x > PIER.x0 && x < PIER.x1) return CURB;
  return h;
}
export const isWater = (x, z) => (z > SEA_Z && !(x > PIER.x0 && x < PIER.x1 && z < PIER.z1) && !(x > 405 && z < 372 && x < SEA_X)) || x > SEA_X;
const DN = { morro: 'Morro do Girassol', centro: 'Centro', orla: 'Orla da Maré', ind: 'Galpões', porto: 'Porto Velho', bairro: 'Vila Ferreira', parque: 'Parque da Lagoa', praia: 'Praia Brava', cais: 'Cais Leste' };
function distOf(i, j) {
  if (j === 4 && (i === 1 || i === 2)) return 'parque';
  if (i < 3 && j < 3) return 'morro';
  if (i >= 5 && j <= 1) return 'ind';
  if (i === 7 && j < 5) return 'porto';
  if (j >= 5) return 'orla';
  if (i >= 3 && i <= 5 && j >= 2) return 'centro';
  return 'bairro';
}
export function districtAt(x, z) {
  if (z > 299) return x > 405 ? DN.cais : DN.praia; if (x > 407) return DN.cais;
  let i = RX.findIndex(v => v > x) - 1, j = RZ.findIndex(v => v > z) - 1; if (i < 0) i = x < 0 ? 0 : 7; if (j < 0) j = z < 0 ? 0 : 6;
  return DN[distOf(i, j)];
}

// ---------- construtor de geometria ----------
const colCache = new Map();
const C = h => { let c = colCache.get(h); if (!c) { const k = new THREE.Color(h); c = [k.r, k.g, k.b]; colCache.set(h, c); } return c; };
export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  quad(a, b, c, d, col, uv) {
    const k = this.p.length / 3, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const q = typeof col === 'number' ? C(col) : col;
    for (const v of [a, b, c, d]) { this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.c.push(q[0], q[1], q[2]); }
    const t = uv || [0, 0, 0, 0]; this.u.push(t[0], t[1], t[2], t[1], t[2], t[3], t[0], t[3]);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  tri(a, b, c, col) { this.quad(a, b, c, c, col); this.i.length -= 3; }
  flat(x0, x1, z0, z1, y, col) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col); }
  box(x, y, z, w, h, d, col, top = col, rot = 0) { // y = base
    const s = Math.sin(rot), c = Math.cos(rot), P = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c]; const X = w / 2, Z = d / 2;
    this.quad(P(-X, 0, Z), P(X, 0, Z), P(X, h, Z), P(-X, h, Z), col); this.quad(P(X, 0, -Z), P(-X, 0, -Z), P(-X, h, -Z), P(X, h, -Z), col);
    this.quad(P(X, 0, Z), P(X, 0, -Z), P(X, h, -Z), P(X, h, Z), col); this.quad(P(-X, 0, -Z), P(-X, 0, Z), P(-X, h, Z), P(-X, h, -Z), col);
    this.quad(P(-X, h, Z), P(X, h, Z), P(X, h, -Z), P(-X, h, -Z), top); if (y > 0.5) this.quad(P(-X, 0, -Z), P(X, 0, -Z), P(X, 0, Z), P(-X, 0, Z), col);
  }
  cyl(x, y, z, r0, r1, h, seg, col, cap = true, lx = 0, lz = 0) {
    for (let i = 0; i < seg; i++) {
      const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, A = [Math.sin(a), Math.cos(a)], B = [Math.sin(b), Math.cos(b)];
      this.quad([x + A[0] * r0, y, z + A[1] * r0], [x + B[0] * r0, y, z + B[1] * r0], [x + lx + B[0] * r1, y + h, z + lz + B[1] * r1], [x + lx + A[0] * r1, y + h, z + lz + A[1] * r1], col);
      if (cap && r1 > 0.01) this.tri([x + lx + A[0] * r1, y + h, z + lz + A[1] * r1], [x + lx + B[0] * r1, y + h, z + lz + B[1] * r1], [x + lx, y + h, z + lz], col);
    }
  }
  blob(x, y, z, r, ry, col, jit) {
    const ico = Geo.ico || (Geo.ico = new THREE.IcosahedronGeometry(1, 1).attributes.position.array), q = C(col), k = this.p.length / 3;
    for (let i = 0; i < ico.length; i += 3) {
      const X = ico[i], Y = ico[i + 1], Z = ico[i + 2], w = 1 + Math.sin(X * 5 + jit) * Math.cos(Z * 4 - jit) * .16, sh = .72 + .34 * (Y * .5 + .5);
      this.p.push(x + X * r * w, y + Y * ry * w, z + Z * r * w); this.n.push(X, Y, Z); this.c.push(q[0] * sh, q[1] * sh, q[2] * sh); this.u.push(0, 0); this.i.push(k + i / 3);
    }
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

// ---------- texturas desenhadas em canvas ----------
function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
function tex(c, rep = true) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
function facade(kind, seed) {
  const r = rng(seed), S = 64, lit = [];
  const base = canvas(256, 256, g => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * S, y = j * S; let w = [14, 12, 36, 40];
      if (kind === 'tower') { w = [3, 8, 58, 50]; g.fillStyle = '#dfe3e6'; g.fillRect(x, y + 58, S, 6); }
      if (kind === 'apt') { w = [10, 14, 44, 38]; g.fillStyle = '#cfcac2'; g.fillRect(x, y + 60, S, 4); }
      if (kind === 'ware') { for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? '#e2e2de' : '#cfcfca'; g.fillRect(x + k * 8, y, 8, S); } w = j === 0 ? [6, 18, 52, 22] : null; }
      if (!w) continue;
      const gr = g.createLinearGradient(x, y, x + 30, y + S); const v = r.r(-8, 14); const T = kind === 'tower' ? [58, 92, 120] : [52, 70, 88];
      gr.addColorStop(0, `rgb(${T[0] + 60 + v},${T[1] + 62 + v},${T[2] + 60 + v})`); gr.addColorStop(.5, `rgb(${T[0] + v},${T[1] + v},${T[2] + v})`); gr.addColorStop(1, `rgb(${T[0] - 14},${T[1] - 14},${T[2] - 10})`);
      if (kind !== 'tower' && kind !== 'ware') { g.fillStyle = '#f7f4ec'; g.fillRect(x + w[0] - 3, y + w[1] - 3, w[2] + 6, w[3] + 6); }
      g.fillStyle = gr; g.fillRect(x + w[0], y + w[1], w[2], w[3]);
      g.fillStyle = 'rgba(245,245,240,.85)';
      if (kind === 'apt') { g.fillRect(x + 31, y + w[1], 2, w[3]); g.fillStyle = '#e9e4da'; g.fillRect(x + 4, y + 44, 56, 14); g.fillStyle = 'rgba(40,46,60,.35)'; for (let k = 0; k < 9; k++) g.fillRect(x + 6 + k * 6, y + 46, 2, 10); }
      if (kind === 'house') { g.fillRect(x + 31, y + w[1], 2, w[3]); g.fillRect(x + w[0], y + 30, w[2], 2); g.fillStyle = 'rgba(70,60,50,.35)'; g.fillRect(x + w[0] - 4, y + 55, w[2] + 8, 3); }
      if (r() < .38) lit.push([x + w[0], y + w[1], w[2], kind === 'apt' ? 30 : w[3], r()]);
    }
  });
  const em = canvas(256, 256, g => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); for (const [x, y, w, h, q] of lit) { g.fillStyle = q < .7 ? '#ffc877' : q < .88 ? '#fff1cf' : '#8fd0ff'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, w * q, h * .3); } });
  return new THREE.MeshLambertMaterial({ map: tex(base), emissiveMap: tex(em), emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true });
}
const SIGNS = ['OFICINA FAÍSCA', 'BANCO ATLÂNTICO', 'DELEGACIA', 'HOSPITAL', 'FERRAGENS NESTOR', 'DESMANCHE', 'PADARIA TRIGAL', 'MERCADINHO', 'JOALHERIA OURIÇO', 'LOTÉRICA', 'CONVENIÊNCIA', 'ELETRO MARÉ', 'FARMÁCIA', 'SORVETERIA', 'MERCEARIA', 'PEIXARIA', 'HOTEL MIRAMAR', 'CHAVEIRO', 'LAN HOUSE', 'PASTELARIA', 'BARBEARIA', 'AÇAÍ', 'BRANDT CONSTRUTORA', 'ARMAZÉM 7'];
const SCOL = [['#ffc52e', '#101a33'], ['#0d3fae', '#fff'], ['#26324d', '#fff'], ['#f4f4ef', '#d8321f'], ['#d8321f', '#fff'], ['#3a3f45', '#ffc52e'], ['#8a4b1f', '#ffeec9'], ['#1b8a4b', '#fff'], ['#14213d', '#f2d27a'], ['#2f62d9', '#ffe14d'], ['#e8542f', '#fff'], ['#0c7f8c', '#fff'], ['#ffffff', '#1b8a4b'], ['#ff8fa8', '#fff'], ['#7a2f1c', '#ffd98a'], ['#0c5f9c', '#fff'], ['#f3e3c0', '#8a2f1c'], ['#ffd23f', '#222'], ['#23232f', '#5ff0c0'], ['#f0a81c', '#7a1c0f'], ['#fff', '#1546c8'], ['#5b2a86', '#fff'], ['#ededed', '#222a38'], ['#39525e', '#fff']];
function signTex() {
  return tex(canvas(1024, 1024, g => SIGNS.forEach((s, i) => {
    const x = (i % 2) * 512, y = (i >> 1) * 85; g.fillStyle = SCOL[i][0]; g.fillRect(x, y, 512, 85); g.strokeStyle = SCOL[i][1]; g.lineWidth = 4; g.strokeRect(x + 7, y + 7, 498, 71);
    g.fillStyle = SCOL[i][1]; g.font = '900 46px "Arial Black",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x + 256, y + 45, 470);
  })), false);
}

// ---------- cidade ----------
export function buildWorld(scene) {
  const r = rng(77031), chunks = new Map(), CH = 150;
  const mats = {
    plain: new THREE.MeshLambertMaterial({ vertexColors: true }), tower: facade('tower', 1), apt: facade('apt', 2), house: facade('house', 3), ware: facade('ware', 4),
    mark: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    sign: new THREE.MeshLambertMaterial({ map: signTex(), vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 }),
    foli: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true })
  };
  mats.sign.emissiveMap = mats.sign.map;
  const G = (m, x, z) => { const k = Math.floor((x + 450) / CH) + ',' + Math.floor((z + 450) / CH); if (!chunks.has(k)) chunks.set(k, {}); const c = chunks.get(k); return c[m] || (c[m] = new Geo()); };
  const plain = (x, z) => G('plain', x, z);

  const sign = (idx, x, y, z, w, s) => { // s = +1 olha pro sul, -1 pro norte
    const u0 = (idx % 2) * .5, v1 = 1 - (idx >> 1) * 85 / 1024, v0 = v1 - 85 / 1024, h = w / 6;
    G('sign', x, z).quad([x - s * w / 2, y, z], [x + s * w / 2, y, z], [x + s * w / 2, y + h, z], [x - s * w / 2, y + h, z], 0xffffff, [u0 + .001, v0 + .001, u0 + .499, v1 - .001]);
  };
  function walls(kind, x, z, w, d, y, h, col, cw, ch) {
    const g = G(kind, x, z), X = w / 2, Z = d / 2, nf = Math.max(1, Math.round(h / ch)) / 4, nu = v => Math.max(1, Math.round(v / cw)) / 4, o = r.i(4) / 4, p = r.i(4) / 4;
    const side = (a, b, L) => g.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], col, [o, p, o + nu(L), p + nf]);
    side([x - X, z + Z], [x + X, z + Z], w); side([x + X, z - Z], [x - X, z - Z], w); side([x + X, z + Z], [x + X, z - Z], d); side([x - X, z - Z], [x - X, z + Z], d);
  }
  const tank = (x, y, z, s = 1) => { const g = plain(x, z); g.cyl(x, y, z, .8 * s, .95 * s, 1.1 * s, 8, 0x2f7fd0); g.cyl(x, y + 1.1 * s, z, 1 * s, .3 * s, .35 * s, 8, 0x3f92e2); };
  function building(kind, x, z, w, d, h, col, o = {}) {
    const g = plain(x, z), y = o.y || 0; if (!o.nocol) addCol(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h);
    const dims = { tower: [3, 3.4], apt: [3.6, 3.2], house: [3.4, 3], ware: [6, 5] }[kind];
    let y0 = y;
    if (kind === 'tower' || (kind === 'apt' && h > 10)) { // térreo comercial
      g.box(x, 0, z, w, 4, d, kind === 'tower' ? 0x4a5058 : 0x8d8478); y0 = 4;
      for (const s of [1, -1]) {
        const n = Math.floor(w / 5); for (let k = 0; k < n; k++) { const px = x - w / 2 + (k + .5) * w / n; g.box(px, .5, z + s * (d / 2 + .04), w / n - .9, 2.6, .1, 0x9ec7d2); }
        if (kind === 'apt' && r() < .8) { const c = r.pick([0xd8432f, 0x1b7f5c, 0xf0a81c, 0x1d57b8, 0xe9e2d0]); g.quad([x - s * w / 2, 3, z + s * (d / 2 + 1.7)], [x + s * w / 2, 3, z + s * (d / 2 + 1.7)], [x + s * w / 2, 3.8, z + s * d / 2], [x - s * w / 2, 3.8, z + s * d / 2], c); sign(16 + r.i(6), x, 3.9, z + s * (d / 2 + .12), Math.min(w * .7, 9), s); }
      }
      for (const s of [1, -1]) { const n = Math.floor(d / 5); for (let k = 0; k < n; k++) g.box(x + s * (w / 2 + .04), .5, z - d / 2 + (k + .5) * d / n, .1, 2.6, d / n - .9, 0x9ec7d2); }
    }
    walls(kind, x, z, w, d, y0, y + h - y0, col, dims[0], dims[1]);
    const t = y + h, rc = o.roof ?? 0x9a9488;
    g.flat(x - w / 2, x + w / 2, z - d / 2, z + d / 2, t, rc);
    if (o.gable) { // telha de barro
      const e = .5, A = [x - w / 2 - e, t, z + d / 2 + e], B = [x + w / 2 + e, t, z + d / 2 + e], D = [x + w / 2 + e, t, z - d / 2 - e], E = [x - w / 2 - e, t, z - d / 2 - e], k = Math.min(w, d) * .28, M = [x - w / 2 - e, t + k, z], N = [x + w / 2 + e, t + k, z];
      g.quad(A, B, N, M, o.gable); g.quad(D, E, M, N, o.gable); g.tri(E, A, M, col); g.tri(B, D, N, col); return;
    }
    const pc = o.para ?? 0xd9d3c6;
    if (kind !== 'ware') { g.box(x, t, z + d / 2 - .15, w, .7, .3, pc); g.box(x, t, z - d / 2 + .15, w, .7, .3, pc); g.box(x + w / 2 - .15, t, z, .3, .7, d - .6, pc); g.box(x - w / 2 + .15, t, z, .3, .7, d - .6, pc); }
    else for (let k = 0; k < 3; k++) g.box(x - w / 3 + k * w / 3, t, z, 1.4, .9, 1.4, 0xb8bbb8);
    if (kind === 'tower' && h > 40) { g.box(x, t, z, w * .4, 4, d * .4, 0xc8ccd0); g.cyl(x, t + 4, z, .15, .05, 10, 4, 0xd0402c, false); }
    else if (kind !== 'ware' && w > 5) tank(x + w * .2, t, z - d * .2);
  }
  const tree = (x, z, s = 1) => { const g = plain(x, z); g.cyl(x, 0, z, .24 * s, .16 * s, 2.6 * s, 5, 0x6a4a30, false); const c = r.pick([0x3f8f3a, 0x55a03c, 0x2f7a45]); g.blob(x, 3.9 * s, z, 1.9 * s, 1.5 * s, c, x); g.blob(x + .9 * s, 3.3 * s, z + .5 * s, 1.2 * s, 1 * s, c, z); if (r() < .25) g.blob(x - .5 * s, 4.6 * s, z, 1.1 * s, .8 * s, r.pick([0xf2c12e, 0xb05ad0]), z + 1); addCol(x - .25, x + .25, z - .25, z + .25, 3); };
  const palm = (x, z, s = 1) => {
    const g = plain(x, z), f = G('foli', x, z), a0 = r() * 6; let px = x, pz = z, H = r.r(6, 8.5) * s, lx = r.r(-.35, .35), lz = r.r(-.35, .35);
    for (let k = 0; k < 4; k++) { g.cyl(px, k * H / 4, pz, .24 - k * .035, .21 - k * .035, H / 4, 5, k % 2 ? 0x9a7a56 : 0x8a6b49, false, lx * (k + 1) * .5, lz * (k + 1) * .5); px += lx * (k + 1) * .5; pz += lz * (k + 1) * .5; }
    for (let k = 0; k < 8; k++) {
      const a = a0 + k * .785, c = Math.cos(a), q = Math.sin(a), pts = [[0, 0, .1], [1.3, .55, .5], [2.6, .1, .42], [3.5, -1.1, .05]], col = [0x3f8a35, 0x4f9d3c, 0x347a35][k % 3];
      for (let m = 0; m < 3; m++) { const [d0, y0, w0] = pts[m], [d1, y1, w1] = pts[m + 1]; f.quad([px + c * d0 - q * w0, H + y0, pz + q * d0 + c * w0], [px + c * d0 + q * w0, H + y0, pz + q * d0 - c * w0], [px + c * d1 + q * w1, H + y1, pz + q * d1 - c * w1], [px + c * d1 - q * w1, H + y1, pz + q * d1 + c * w1], col); }
    }
    g.blob(px, H - .2, pz, .3, .25, 0x7a5a2c, 1); addCol(x - .25, x + .25, z - .25, z + .25, 4);
  };
  const lamp = (x, z, dx, dz) => { const g = plain(x, z); g.cyl(x, 0, z, .11, .07, 6.4, 5, 0x4c565e, false); g.box(x + dx * .9, 6.3, z + dz * .9, .12 + Math.abs(dx) * 1.8, .1, .12 + Math.abs(dz) * 1.8, 0x4c565e); const hx = x + dx * 1.9, hz = z + dz * 1.9; G('glow', x, z).box(hx, 6.12, hz, .55, .14, .55, 0xffe6b0); lamps.push([hx, hz]); addCol(x - .15, x + .15, z - .15, z + .15, 5); };
  const bench = (x, z, rot) => { const g = plain(x, z); g.box(x, .3, z, 1.8, .12, .5, 0xa86a38, 0xb97a45, rot); g.box(x, 0, z, 1.4, .3, .3, 0x5a5f66, 0x5a5f66, rot); };
  const bin = (x, z) => { plain(x, z).cyl(x, 0, z, .3, .36, .9, 7, 0xe8842a); };

  // Lojas abertas pra rua: paredes, balcão e prateleiras de verdade.
  function shop(id, i, j, s, idx, o = {}) {
    const b = blocks.find(q => q.i === i && q.j === j), w = o.w || 14, d = o.d || 11, h = o.h || 4.6, x = o.x ?? (b.x0 + b.x1) / 2, zf = s > 0 ? b.z1 - SW : b.z0 + SW, z = zf - s * d / 2, col = o.col || 0xe9dcc0, g = plain(x, z);
    b.res.push([x - w / 2 - 2, x + w / 2 + 2, Math.min(zf, zf - s * d) - 2, Math.max(zf, zf - s * d) + 2]);
    const W = (cx, cz, ww, dd, hh = h, cc = col, y = CURB) => { g.box(cx, y, cz, ww, hh, dd, cc); addCol(cx - ww / 2, cx + ww / 2, cz - dd / 2, cz + dd / 2, hh); };
    g.flat(x - w / 2, x + w / 2, z - d / 2, z + d / 2, CURB + .02, o.floor || 0xcbbfa6);
    W(x, z - s * (d / 2 - .2), w, .4); W(x - w / 2 + .2, z, .4, d); W(x + w / 2 - .2, z, .4, d);
    g.box(x, h, z, w + .4, .5, d + .4, 0xb9b2a4, 0xa39c8e); g.box(x, h - .6, zf, w, .7, .25, col); sign(idx, x, h - .35, zf + s * .32, Math.min(w * .8, 11), s);
    G('glow', x, z).box(x, h - .15, z, w * .5, .1, .3, 0xfff3d8);
    const c = o.awn || 0xd8432f, n = 8; if (!o.noawn) for (let k = 0; k < n; k++) { const a = x - w / 2 + k * w / n, e = a + w / n, z1 = zf + s * 1.8, z0 = zf + s * .2; g.quad(s > 0 ? [a, 2.9, z1] : [e, 2.9, z1], s > 0 ? [e, 2.9, z1] : [a, 2.9, z1], s > 0 ? [e, 3.5, z0] : [a, 3.5, z0], s > 0 ? [a, 3.5, z0] : [e, 3.5, z0], k % 2 ? 0xfff6e0 : c); }
    const cz = z - s * d * .18;
    if (!o.open) {
      W(x, cz, w * .5, .8, 1.05, 0x8a5a34);
      for (const q of [-1, 1]) { g.box(x + q * (w / 2 - .9), CURB, z, .8, 2, d * .55, 0xd8d2c4); for (let k = 0; k < 8; k++) g.box(x + q * (w / 2 - 1), .5 + (k % 2) * .8, z - d * .22 + k * d * .06, .9, .45, .4, r.pick([0xd8432f, 0xf0a81c, 0x1b7f5c, 0x1d57b8, 0xe8e2d2, 0x8a3fb0])); }
    }
    places[id] = { id, x, z: zf + s * 1.6, ix: x, iz: cz + s * 2, cx: x, cz: cz - s * 1.2, h: s > 0 ? 0 : Math.PI, s, zf, w, d, name: SIGNS[idx] };
    if (o.rob) shops.push(Object.assign(places[id], { rob: o.rob }));
  }

  // --- quarteirões
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const b = { i, j, x0: RX[i] + WX[i] / 2, x1: RX[i + 1] - WX[i + 1] / 2, z0: RZ[j] + WZ[j] / 2, z1: RZ[j + 1] - WZ[j + 1] / 2, kind: distOf(i, j), res: [] };
    blocks.push(b);
  }
  // blocos unidos onde a rua foi cortada
  const B = (i, j) => blocks.find(b => b.i === i && b.j === j);
  const merge = (a, b) => { a.x1 = Math.max(a.x1, b.x1); a.z1 = Math.max(a.z1, b.z1); a.x0 = Math.min(a.x0, b.x0); a.z0 = Math.min(a.z0, b.z0); b.dead = true; };
  merge(B(1, 4), B(2, 4)); merge(B(6, 0), B(6, 1)); merge(B(3, 1), B(4, 1));
  B(6, 0).j1 = 1; B(3, 1).i1 = 4;
  const live = blocks.filter(b => !b.dead); blocks.length = 0; blocks.push(...live); slabs.push(...live);
  B(3, 3).kind = 'praca'; B(1, 1).kind = 'campo';

  shop('garagem', 2, 3, 1, 0, { w: 20, d: 14, h: 5.2, open: true, noawn: true, col: 0xf2c545, floor: 0x8b8b86 });
  shop('banco', 4, 3, 1, 1, { w: 26, d: 18, h: 8, col: 0xe8e4d8, noawn: true, floor: 0xd8d4c8 });
  shop('delegacia', 3, 2, 1, 2, { w: 22, d: 12, h: 6, col: 0xbcc6d4, awn: 0x26324d });
  shop('hospital', 5, 4, 1, 3, { w: 24, d: 12, h: 7, col: 0xf4f4ef, awn: 0xd8321f });
  shop('armas', 1, 3, 1, 4, { col: 0xd9a066 });
  shop('desmanche', 5, 1, 1, 5, { w: 24, d: 16, h: 6, open: true, noawn: true, col: 0x8b9298, floor: 0x77756e });
  shop('padaria', 3, 4, 1, 6, { rob: 320, awn: 0x8a4b1f }); shop('mercadinho', 0, 3, 1, 7, { rob: 260, awn: 0x1b8a4b });
  shop('joalheria', 4, 4, 1, 8, { rob: 900, col: 0x37415c, awn: 0x14213d }); shop('loterica', 5, 3, 1, 9, { rob: 450, awn: 0x2f62d9 });
  shop('conveniencia', 6, 4, 1, 10, { rob: 300 }); shop('eletro', 3, 5, 1, 11, { rob: 520, awn: 0x0c7f8c });
  shop('farmacia', 1, 6, 1, 12, { rob: 340, awn: 0x1b8a4b }); shop('sorveteria', 5, 6, 1, 13, { rob: 220, awn: 0xff8fa8 });
  shop('mercearia', 0, 1, 1, 14, { rob: 240 }); shop('peixaria', 7, 5, 1, 15, { rob: 280, awn: 0x0c5f9c });
  { const p = places.banco, g = plain(p.x, p.zf); for (const q of [-9, -4.5, 4.5, 9]) g.cyl(p.x + q, .1, p.zf + 1, .6, .5, 7.2, 10, 0xf6f2e6); g.box(p.x, 7.2, p.zf + .8, 24, 1, 2.6, 0xf0ebdd); g.box(p.x, .15, p.zf - 16.9, 5, 5, .5, 0x5b6066); g.cyl(p.x, 2.6, p.zf - 16.6, 1.6, 1.6, .1, 14, 0x9aa1a8); }

  // --- chão
  const base = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), null);
  for (let x = -450; x < 450; x += CH) for (let z = -450; z < 450; z += CH) { // asfalto em ladrilhos
    const x1 = Math.min(x + CH, 407), z1 = Math.min(z + CH, 299); if (x1 > x && z1 > z) plain(x + 1, z + 1).flat(Math.max(x, -424), x1, Math.max(z, -424), z1, 0, 0x54575c);
  }
  for (let x = -424; x < 407; x += 60) { const x1 = Math.min(x + 60, 407), g = plain(x, 320); g.box((x + x1) / 2, 0, 302, x1 - x, CURB, 6, 0xe9dfc6); g.quad([x, .05, 352], [x1, -1.2, 356], [x1, .05, 305], [x, .05, 305], 0xecd5a0); g.quad([x, -1.4, 358], [x1, -1.4, 358], [x1, .05, 346], [x, .05, 346], 0xd9bd84); }
  slabs.push({ x0: -424, x1: 407, z0: 299, z1: 305 });
  { const m = (x) => G('mark', x, 302); for (let x = -420; x < 402; x += 4) { m(x).tri([x, .17, 304.8], [x + 2, .17, 299.4], [x + 1.1, .17, 299.4], 0x1c5fa8); m(x).tri([x + 2, .17, 299.4], [x + 4, .17, 304.8], [x + 3.1, .17, 304.8], 0x1c5fa8); } }
  for (let z = -424; z < 372; z += 60) { const z1 = Math.min(z + 60, 372), g = plain(440, z + 5); g.box(445, -3, (z + z1) / 2, 76, 3.0, z1 - z, 0x8f8f89, 0x9c9b94); }
  { const g = plain(0, 380); g.box(0, -.35, (SEA_Z + PIER.z1) / 2 - 3, 14, .5, PIER.z1 - SEA_Z + 6, 0x9a7448, 0xb08a5a); for (let z = 350; z < 412; z += 10) for (const s of [-1, 1]) { g.cyl(s * 6.6, -3, z, .3, .3, 4, 6, 0x6c4f30); g.box(s * 6.7, .9, z + 5, .1, .1, 10, 0xf6ecd4); } }
  // faixas
  for (const e of edges) {
    if (e.dx < 0 || e.dz < 0) continue; const h = e.dx > 0, g0 = 11, len = e.L - g0 * 2, av = e.w > 14;
    const strip = (t0, t1, off, w, col) => { const ax = e.a.x + (h ? t0 : off), az = e.a.z + (h ? off : t0), g = G('mark', ax, az); h ? g.flat(ax, ax + t1 - t0, az - w / 2, az + w / 2, .015, col) : g.flat(ax - w / 2, ax + w / 2, az, az + t1 - t0, .015, col); };
    if (av) { strip(g0, g0 + len, -.2, .14, 0xf0b92e); strip(g0, g0 + len, .2, .14, 0xf0b92e); for (let t = g0; t < g0 + len; t += 8) { strip(t, t + 3, 4.5, .14, 0xe8e6de); strip(t, t + 3, -4.5, .14, 0xe8e6de); } }
    else for (let t = g0; t < g0 + len; t += 7) strip(t, t + 3.4, 0, .15, 0xf0b92e);
    for (const t of [9, e.L - 11.5]) for (let o = -e.w / 2 + .9; o < e.w / 2 - .4; o += 1.3) strip(t, t + 2.5, o, .65, 0xe8e6de);
  }
  // --- preencher quarteirões
  const free = (b, x0, x1, z0, z1) => !b.res.some(q => x0 < q[1] && x1 > q[0] && z0 < q[3] && z1 > q[2]);
  const PAL = { bairro: [0xf3d9a4, 0xe8b28a, 0xcfe0d2, 0xf6efe0, 0xe9c1b0, 0xbfd5e6], morro: [0xe86a3a, 0xf2b632, 0x2f9e8f, 0x3f7fd0, 0xe9d8b8, 0xd4574a, 0x7cb850, 0xf08aa0, 0xc98a5a], orla: [0xfff4de, 0xf6cfa8, 0xbfe0dc, 0xf2e3b0, 0xf4b8a4, 0xe6eef2], centro: [0xe9eef0, 0xc9d8e0, 0xe8dcc6, 0xb8c8d0, 0xd8c4a8] };
  for (const b of blocks) {
    const w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, k = b.kind, gr = { parque: 0x7fb356, bairro: 0x8fae62, campo: 0xb98a58, ind: 0x9a978c, porto: 0x94938b, praca: 0xd9cdb4 }[k] ?? 0xbdb6a8;
    const nx = Math.ceil(w / 75), nz = Math.ceil(d / 75);
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) plain(b.x0 + (a + .5) * w / nx, b.z0 + (c + .5) * d / nz).box(b.x0 + (a + .5) * w / nx, 0, b.z0 + (c + .5) * d / nz, w / nx, CURB, d / nz, 0xcfc9bb, 0xc8c1b2);
    const ix0 = b.x0 + SW, ix1 = b.x1 - SW, iz0 = b.z0 + SW, iz1 = b.z1 - SW; G('mark', cx, cz).flat(ix0, ix1, iz0, iz1, CURB + .015, gr);
    // postes e árvores na calçada
    for (let x = b.x0 + 14; x < b.x1 - 8; x += 26) { lamp(x, b.z1 - .8, 0, 1); lamp(x + 10, b.z0 + .8, 0, -1); if (k !== 'porto' && k !== 'ind') { const f = k === 'orla' ? palm : tree; if (free(b, x + 11, x + 15, b.z1 - 8, b.z1)) f(x + 13, b.z1 - 1.3, .8); if (r() < .7) f(x + 1, b.z0 + 1.3, .8); } }
    for (let z = b.z0 + 18; z < b.z1 - 10; z += 28) { lamp(b.x1 - .8, z, 1, 0); if (r() < .6 && k !== 'porto') bin(b.x0 + 1, z + 5); }
    // vagas: carros parados junto ao meio-fio
    for (let x = b.x0 + 12; x < b.x1 - 12; x += 9) { if (r() < .26) parked.push({ x, z: b.z1 + 1.2, h: Math.PI / 2, k }); if (r() < .2) parked.push({ x, z: b.z0 - 1.2, h: -Math.PI / 2, k }); }

    if (k === 'parque') {
      const g = G('mark', cx, cz); g.flat(ix0, ix1, cz - 2, cz + 2, CURB + .03, 0xe3d2a8);
      const lag = []; for (let a = 0; a < 24; a++) { const t = a / 24 * 6.2832, q = 1 + .12 * Math.sin(t * 3); lag.push([cx - 34 + Math.cos(t) * 40 * q, cz - 20 + Math.sin(t) * 13 * q]); }
      for (let a = 0; a < 24; a++) { const p = lag[a], q = lag[(a + 1) % 24]; g.tri([cx - 34, CURB + .05, cz - 20], [q[0], CURB + .05, q[1]], [p[0], CURB + .05, p[1]], 0x2c86a8); }
      addCol(cx - 66, cx - 2, cz - 29, cz - 11, .3);
      for (let a = 0; a < 46; a++) { const x = r.r(ix0, ix1), z = r.r(iz0, iz1); if (Math.abs(z - cz) > 4 && !(x < cx + 12 && x > cx - 78 && z < cz - 2)) (r() < .3 ? palm : tree)(x, z, r.r(.9, 1.35)); }
      for (let a = 0; a < 6; a++) bench(ix0 + 16 + a * 28, cz + 3, 0);
      const gx = cx + 50, gz = cz + 20, gg = plain(gx, gz); gg.cyl(gx, 0, gz, 5, 5, .5, 8, 0xe8dcc0); for (let a = 0; a < 8; a++) gg.cyl(gx + Math.sin(a * .785) * 4.4, .5, gz + Math.cos(a * .785) * 4.4, .14, .14, 3.2, 5, 0xffffff); gg.cyl(gx, 3.7, gz, 5.6, .3, 2.4, 8, 0x1f8f86);
    } else if (k === 'praca') {
      const g = plain(cx, cz), mk = G('mark', cx, cz); for (let a = 0; a < 9; a++) for (let c = 0; c < 9; c++) if ((a + c) % 2) mk.flat(ix0 + a * (ix1 - ix0) / 9, ix0 + (a + 1) * (ix1 - ix0) / 9, iz0 + c * (iz1 - iz0) / 9, iz0 + (c + 1) * (iz1 - iz0) / 9, CURB + .03, 0xc7a982);
      // Torre do Relógio
      g.box(cx, 0, cz, 9, 26, 9, 0xf0e2c2); for (const y of [8, 16]) g.box(cx, y, cz, 9.6, .7, 9.6, 0xc8603a); g.box(cx, 26, cz, 10.6, 1, 10.6, 0xc8603a); g.box(cx, 27, cz, 6.4, 5, 6.4, 0xf0e2c2); g.cyl(cx, 32, cz, 5.4, .1, 7, 4, 0x1f7f86);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) G('glow', cx, cz).box(cx + dx * 4.6, 20, cz + dz * 4.6, dx ? .2 : 4, 4, dz ? .2 : 4, 0xfff0c0);
      addCol(cx - 4.5, cx + 4.5, cz - 4.5, cz + 4.5, 32);
      for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { tree(cx + a * 26, cz + c * 28, 1.5); bench(cx + a * 18, cz + c * 22, 0); palm(cx + a * 12, cz + c * 34); }
    } else if (k === 'campo') {
      const g = G('mark', cx, cz), W = 28, D = 20, L = (a, c, e, f) => g.flat(cx + a, cx + c, cz + e, cz + f, CURB + .03, 0xf4ecd8);
      L(-W, W, -D, -D + .2); L(-W, W, D - .2, D); L(-W, -W + .2, -D, D); L(W - .2, W, -D, D); L(-.1, .1, -D, D);
      const p = plain(cx, cz); for (const s of [-1, 1]) { for (const q of [-3, 3]) p.cyl(cx + s * W, 0, cz + q, .1, .1, 2.4, 5, 0xffffff); p.box(cx + s * W, 2.4, cz, .15, .15, 6.2, 0xffffff); }
      for (let x = ix0 + 5; x < ix1; x += 9.5) for (const z of [iz0 + 5, iz1 - 5]) house(b, x, z, 7.5, 8);
    } else if (k === 'morro') {
      for (let x = ix0 + 5; x < ix1 - 3; x += 9.8) for (let z = iz0 + 5; z < iz1 - 3; z += 9.6) if (free(b, x - 4, x + 4, z - 4, z + 4) && r() > .06) house(b, x, z, r.r(6.8, 8.2), r.r(6.6, 8));
    } else if (k === 'porto' || k === 'ind') {
      if (b.i === 5 && b.j === 1 || b.i === 7 && b.j === 5) { }
      const split = Math.max(1, Math.round(w / 48)), zs = Math.max(1, Math.round(d / 48));
      for (let a = 0; a < split; a++) for (let c = 0; c < zs; c++) {
        const lw = (ix1 - ix0) / split, ld = (iz1 - iz0) / zs, x = ix0 + (a + .5) * lw, z = iz0 + (c + .5) * ld;
        if ((k === 'porto' && (a + c + b.j) % 2) || r() < .15) { for (let q = 0; q < 7; q++) { const yx = x + r.r(-lw / 2 + 5, lw / 2 - 5), yz = z - ld / 2 + 3 + q * (ld - 5) / 7; if (free(b, yx - 4, yx + 4, yz - 2, yz + 2)) cont(yx, yz, r.i(3) + 1); } }
        else { const bw = lw - 8, bd = ld - 9; if (free(b, x - bw / 2, x + bw / 2, z - bd / 2, z + bd / 2)) { const h = r.r(8, 13); building('ware', x, z, bw, bd, h, r.pick([0xc6d0d2, 0xd8b08a, 0xa8c0b0, 0xe0d0a8, 0xb0b8c8]), { roof: 0x8c9296 }); if (r() < .6) sign(r() < .5 ? 23 : 22, x, h - 2.6, z + bd / 2 + .1, 11, 1); plain(x, z).box(x, .1, z + bd / 2 + .02, 6, 4.4, .2, 0x59636b); } }
      }
    } else { // centro, orla, bairro
      const T = k === 'centro' ? [30, 26] : k === 'orla' ? [25, 24] : [17, 17], nx2 = Math.max(1, Math.round((ix1 - ix0) / T[0])), nz2 = Math.max(1, Math.round((iz1 - iz0) / T[1]));
      for (let a = 0; a < nx2; a++) for (let c = 0; c < nz2; c++) {
        const lw = (ix1 - ix0) / nx2, ld = (iz1 - iz0) / nz2, x = ix0 + (a + .5) * lw, z = iz0 + (c + .5) * ld, edge = a === 0 || c === 0 || a === nx2 - 1 || c === nz2 - 1;
        if (!free(b, x - lw / 2 + 2, x + lw / 2 - 2, z - ld / 2 + 2, z + ld / 2 - 2)) continue;
        if (!edge && r() < .5) { G('mark', x, z).flat(x - lw / 2, x + lw / 2, z - ld / 2, z + ld / 2, CURB + .03, k === 'centro' ? 0x6b6e72 : 0x7fa85a); tree(x, z, 1.3); continue; }
        if (k === 'centro') { const near = 1 - Math.min(1, Math.hypot(x - 60, z + 40) / 230), h = r.r(16, 30) + near * r.r(8, 48); r() < .62 ? building('tower', x, z, lw - 5, ld - 5, h, r.pick(PAL.centro)) : building('apt', x, z, lw - 4, ld - 4, h * .7, r.pick(PAL.orla)); }
        else if (k === 'orla') { const h = b.j === 6 ? r.r(18, 34) : r.r(9, 20); building('apt', x, z, lw - 5, ld - 5, h, r.pick(PAL.orla), { para: r.pick([0x1f8f86, 0xd8643a, 0xf4ead2, 0x2f62b0]) }); }
        else { if (r() < .08) { tree(x, z, 1.5); continue; } const two = r() < .4; building('house', x, z, lw - 6.5, ld - 7, two ? 6.2 : 3.4, r.pick(PAL.bairro), { gable: r.pick([0xb5532f, 0xc8683c, 0x9c4a30]) }); if (r() < .5) tree(x + lw / 2 - 1.6, z + ld / 2 - 2, .7); if (r() < .4) { const g = plain(x, z); g.box(x, .1, z + ld / 2 - .6, lw - 2, .9, .2, 0xf4efe2); } }
      }
    }
  }
  function house(b, x, z, w, d) {
    const lvl = clamp(1 + Math.floor((-150 - z) / 90 + (-150 - x) / 130 + r.r(-.4, 1.1)), 1, 4), c = r.pick(PAL.morro), h = 3.2 * lvl;
    building('house', x, z, w, d, h, c, { roof: 0xa8a49a, para: 0xb98d6c });
    if (r() < .55) { const w2 = w * .6, d2 = d * .62, ox = r.r(-1, 1) * w * .15, oz = r.r(-1, 1) * d * .15; building('house', x + ox, z + oz, w2, d2, 2.9, r.pick(PAL.morro), { y: h, nocol: true, roof: 0x9c7a5e, para: 0xc9835a }); tank(x - w * .28, h, z + d * .28, .7); }
    if (r() < .3) { const g = plain(x, z); for (let k = 0; k < 5; k++) g.box(x - w * .3 + k * w * .15, h + 1.3, z + d / 2 - .5, .5, .7, .04, r.pick([0xffffff, 0xe8432f, 0x3f7fd0, 0xf2c12e])); }
  }
  function cont(x, z, n) { const g = plain(x, z); for (let k = 0; k < n; k++) { const c = r.pick([0xc8452e, 0x2f62a8, 0x2f8a68, 0xe0a030, 0x9a9fa4, 0x7a3f8a]); g.box(x + (k ? r.r(-.5, .5) : 0), k * 2.6, z, 9, 2.55, 2.5, c); for (let q = -4; q <= 4; q += 1) g.box(x + q, k * 2.6 + .2, z + 1.27, .12, 2.1, .06, 0x2a2f36); } addCol(x - 4.6, x + 4.6, z - 1.3, z + 1.3, n * 2.6); }

  // --- cais, guindastes, navio, farol
  for (let z = -390; z < 250; z += 34) { if (Math.abs(z + 50) < 36 || Math.abs(z - 160) < 30) continue; for (let q = 0; q < 3; q++) if (r() < .8) cont(426 + q * 11, z + r.r(-4, 4), 1 + r.i(3)); }
  for (const z of [-260, -120, 60, 200]) { const g = plain(468, z), y = 0xf0a81c; for (const [a, c] of [[-6, -7], [6, -7], [-6, 7], [6, 7]]) { g.box(468 + a, 0, z + c, 1, 24, 1, y); addCol(467.4 + a, 468.6 + a, z + c - .6, z + c + .6, 20); } g.box(468, 23, z, 14, 1.6, 15, y); g.box(484, 25, z, 62, 1.4, 1.8, 0xe08a18); g.box(468, 24.6, z, 5, 8, 4, 0xd8d8d0); g.box(498, 12, z, .15, 13, .15, 0x333333); g.box(498, 9.5, z, 8, 2.5, 2.5, 0xc8452e); }
  { const g = plain(449, -350); const s = (x, z, w, d, h, c, y = -2) => g.box(x, y, z, w, h, d, c); s(504, -60, 24, 150, 9, 0x8f2f26); s(504, -60, 22, 146, .6, 0x5a6068, 7); s(504, 0, 18, 18, 16, 0xf2efe6, 7); s(504, 0, 20, 8, 2, 0xf2efe6, 20); for (let a = 0; a < 9; a++) for (let c = 0; c < 2; c++) s(499 + c * 10, -125 + a * 13, 9, 11, 2.6 * (1 + (a + c) % 3), [0xc8452e, 0x2f62a8, 0x2f8a68, 0xe0a030][(a * 3 + c) % 4], 7.6); }
  { const g = plain(445, 340); for (let k = 0; k < 6; k++) g.cyl(446, k * 4, 352, 3.6 - k * .35, 3.25 - k * .35, 4, 12, k % 2 ? 0xf6f2e6 : 0x1c5fa8, false); g.cyl(446, 24, 352, 2.6, 2.6, .5, 12, 0x333a44); g.cyl(446, 27.4, 352, 2.2, .1, 2, 12, 0x1c5fa8); G('glow', 446, 352).cyl(446, 24.5, 352, 1.3, 1.3, 2.8, 8, 0xfff0b0); addCol(442.4, 449.6, 348.4, 355.6, 24); places.farol = { x: 446, z: 340 }; }
  // --- praia
  for (let x = -410; x < 396; x += 17) { if (Math.abs(x) < 16) continue; const z = r.r(318, 338), g = plain(x, 320); if (r() < .62) { const c = r.pick([0xe8432f, 0xf2b632, 0x1c5fa8, 0x1f8f86, 0xffffff]); g.cyl(x, 0, z, .05, .05, 2.2, 4, 0xffffff, false); for (let k = 0; k < 8; k++) { const a = k * .785, b = a + .785; g.tri([x + Math.sin(a) * 1.7, 1.9, z + Math.cos(a) * 1.7], [x + Math.sin(b) * 1.7, 1.9, z + Math.cos(b) * 1.7], [x, 2.5, z], k % 2 ? 0xfff6e0 : c); } g.box(x + 1.4, 0, z, .8, .3, 1.8, c, 0xfff6e0); } if (r() < .5) palm(x + 6, 307.5, 1.1); if (r() < .13) { g.box(x - 4, 0, 309, 6, 2.8, 4, 0xf2b632, 0xc8683c); g.box(x - 4, 1, 306.95, 5, 1.2, .1, 0x3a2a1c); addCol(x - 7, x - 1, 307, 311, 3); } }
  places.pier = { x: 0, z: 398 }; places.praia = { x: -180, z: 320 };
  // --- rampas
  const ramp = (x, z, dx, dz, l, w, h) => { ramps.push({ x, z, dx, dz, l, w, h }); const g = plain(x, z), px = -dz * w / 2, pz = dx * w / 2, A = [x + px, 0, z + pz], Bq = [x - px, 0, z - pz], c = [A[0] + dx * l, h, A[2] + dz * l], d = [Bq[0] + dx * l, h, Bq[2] + dz * l], c0 = [c[0], 0, c[2]], d0 = [d[0], 0, d[2]]; g.quad(A, Bq, d, c, 0xf0a81c); g.quad(Bq, A, c, d, 0xf0a81c); for (const f of [[c0, c, d, d0], [d0, d, c, c0]]) g.quad(...f, 0x8a5a34); for (const t of [[A, c, c0], [A, c0, c], [Bq, d, d0], [Bq, d0, d]]) g.tri(...t, 0xb87a3c); for (let k = 1; k < 4; k++) { const u = k / 4, y = h * u + .04; G('mark', x, z).quad([A[0] + dx * l * u, y, A[2] + dz * l * u], [Bq[0] + dx * l * u, y, Bq[2] + dz * l * u], [Bq[0] + dx * l * (u + .08), h * (u + .08) + .04, Bq[2] + dz * l * (u + .08)], [A[0] + dx * l * (u + .08), h * (u + .08) + .04, A[2] + dz * l * (u + .08)], 0xfff6e0); } };
  ramp(-300, 326, 1, 0, 14, 7, 3.2); ramp(220, 326, -1, 0, 14, 7, 3.2); ramp(415, -20, 0, -1, 13, 7, 3.4); ramp(415, 130, 0, 1, 13, 7, 3.4); ramp(-415, -180, 0, 1, 12, 6, 2.8);
  // --- pipas escondidas
  for (const [x, z] of [[-255, -255], [-412, -412], [-50, -78], [-190, 26], [-90, 70], [0, 405], [446, 342], [470, -400], [455, 300], [-400, 335], [330, 335], [-280, 330], [240, -300], [-20, -230], [412, -150]]) kites.push({ x, z });

  // --- malhas
  const list = [];
  for (const [key, c] of chunks) {
    const [i, j] = key.split(',').map(Number), cx = i * CH - 450 + CH / 2, cz = j * CH - 450 + CH / 2, ms = [];
    for (const m in c) { const g = c[m].build(), o = new THREE.Mesh(g, mats[m]); o.matrixAutoUpdate = false; o.castShadow = m !== 'mark' && m !== 'glow'; o.receiveShadow = m !== 'glow'; scene.add(o); ms.push(o); }
    list.push({ cx, cz, ms });
  }
  // semáforos
  const sg = plain, tl = [];
  for (const n of nodes) { if (n.i === 0 || n.i === NX - 1 || n.j === 0 || n.out.length < 4) continue; n.light = true; tl.push(n); }
  const pole = new Geo(); pole.cyl(0, 0, 0, .08, .07, 4.6, 5, 0x3a4148, false); pole.box(0, 3.5, 0, .42, 1.1, .42, 0x20252b);
  const poles = new THREE.InstancedMesh(pole.build(), mats.plain, tl.length * 2), bulbs = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .3, .5), new THREE.MeshBasicMaterial(), tl.length * 2);
  const M = new THREE.Matrix4(); tl.forEach((n, k) => { const ox = WX[n.i] / 2 + .8, oz = WZ[n.j] / 2 + .8; [[-1, 1], [1, -1]].forEach(([a, c], q) => { M.makeTranslation(n.x + a * ox, .1, n.z + c * oz); poles.setMatrixAt(k * 2 + q, M); }); });
  poles.computeBoundingSphere(); bulbs.frustumCulled = false; scene.add(poles, bulbs);
  // poças de luz dos postes
  const pg = new THREE.PlaneGeometry(11, 11); pg.rotateX(-Math.PI / 2); const pt = tex(canvas(64, 64, g => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,205,130,.75)'); q.addColorStop(.5, 'rgba(255,180,100,.25)'); q.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }), false);
  const pools = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ map: pt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 90); pools.frustumCulled = false; scene.add(pools);

  let lastPhase = -1, poolT = 0;
  const cR = new THREE.Color(0xff3020), cG = new THREE.Color(0x2cf07a), cY = new THREE.Color(0xffc020);
  return {
    mats, list, pools,
    update(px, pz, far, night, time, dt) {
      for (const c of list) { const d = Math.max(Math.abs(c.cx - px), Math.abs(c.cz - pz)) - CH / 2, v = d < far; for (const m of c.ms) m.visible = v; }
      const e = night * 1.05; for (const m of ['tower', 'apt', 'house', 'ware']) mats[m].emissiveIntensity = e; mats.sign.emissiveIntensity = night * .8; mats.glow.color.setScalar(.75 + night * .6);
      const ph = Math.floor(time % 20 * 2); if (ph !== lastPhase) { lastPhase = ph; tl.forEach((n, k) => { const s = lightFor(n, true, time), o = lightFor(n, false, time), ox = WX[n.i] / 2 + .8, oz = WZ[n.j] / 2 + .8; [[-1, 1, s], [1, -1, o]].forEach(([a, c, st], q) => { M.makeTranslation(n.x + a * ox, .1 + (st === 2 ? 3.7 : st === 1 ? 4.05 : 4.4), n.z + c * oz); bulbs.setMatrixAt(k * 2 + q, M); bulbs.setColorAt(k * 2 + q, st === 2 ? cG : st === 1 ? cY : cR); }); }); bulbs.instanceMatrix.needsUpdate = true; bulbs.instanceColor.needsUpdate = true; }
      pools.visible = night > .05; pools.material.opacity = night * .8; poolT -= dt;
      if (pools.visible && poolT < 0) { poolT = .5; let k = 0; for (const [x, z] of lamps) if (k < 90 && (x - px) ** 2 + (z - pz) ** 2 < 12000) { M.makeTranslation(x, .2, z); pools.setMatrixAt(k++, M); } pools.count = k; pools.instanceMatrix.needsUpdate = true; }
    }
  };
}
// 2 verde, 1 amarelo, 0 vermelho. ns = quem anda no eixo z
export function lightFor(n, ns, time) { if (!n.light) return 2; const t = (time + (n.i * 3 + n.j * 5)) % 20, a = ns ? t : (t + 10) % 20; return a < 7.5 ? 2 : a < 9 ? 1 : 0; }

// ---------- céu, mar e montanhas ----------
export function buildSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(850, 24, 14), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Vector3(0, 1, 0) }, sc: { value: new THREE.Color() }, night: { value: 0 }, t: { value: 0 } },
    vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun,sc;uniform float night,t;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(y,.55));float s=max(dot(v,sun),0.);
c+=sc*(pow(s,900.)*4.+pow(s,24.)*.28+pow(s,4.)*.1);
if(v.y>.03){vec2 p=v.xz/(v.y+.18)*1.6+t*.004;float k=n(p*1.3)*.6+n(p*3.1)*.28+n(p*7.)*.12;k=smoothstep(.52,.78,k)*smoothstep(.03,.2,v.y);c=mix(c,mix(hor,sc,.35)*1.08+.04,k*.75*(1.-night*.7));
float st=step(.9975,h(floor(v.xz/(v.y+.3)*170.)));c+=st*night*.7*(1.-k);}
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); sky.frustumCulled = false; sky.renderOrder = -2; scene.add(sky);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { deep: { value: new THREE.Color(0x0f5fae) }, hor: sky.material.uniforms.hor, sun: sky.material.uniforms.sun, sc: sky.material.uniforms.sc, t: sky.material.uniforms.t, light: { value: 1 }, cam: { value: new THREE.Vector3() } },
    vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader: `varying vec3 w;uniform vec3 deep,hor,sun,sc,cam;uniform float t,light;
void main(){vec2 p=w.xz;float D=length(cam-w);float f=1./(1.+D*.012);
vec2 g=vec2(cos(p.x*.23+t*1.1+p.y*.1)+cos(p.x*.71-t*1.7+p.y*.4)*.6+cos(p.y*1.7+p.x*1.3+t*2.3)*.4,cos(p.y*.31+t*1.3)+cos(p.y*.83+p.x*.5+t*1.9)*.6+cos(p.x*1.9-p.y*1.1+t*2.1)*.4)*.09*f;
vec3 n=normalize(vec3(-g.x,1.,-g.y)),v=normalize(cam-w);float fr=pow(1.-max(dot(n,v),0.),4.);
float shore=1.-smoothstep(0.,46.,w.z-346.);if(w.x>407.)shore=0.;vec3 c=mix(deep,vec3(.06,.55,.6),shore*.75)*light;
c=mix(c,hor,fr*.75);vec3 r=reflect(-v,n);c+=sc*pow(max(dot(r,sun),0.),140.)*2.2;
float wv=sin(w.x*.09+sin(w.x*.031)*2.+t*.2)*1.6+350.5+sin(t*.8)*1.5;float fo=smoothstep(1.3,.0,abs(w.z-wv))+smoothstep(.7,.0,abs(w.z-wv-7.-sin(w.x*.05+t*.5)*2.))*.6;if(w.x<407.)c+=fo*light*.75;
c=mix(c,hor,smoothstep(150.,900.,D));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); sea.position.y = -.55; sea.frustumCulled = false; scene.add(sea);
  // serra ao norte e oeste
  const g = new Geo(), r = rng(9), row = (R0, h0, col, n, y0) => { let prev = null; for (let i = 0; i <= n; i++) { const a = Math.PI * (.0 + 1.62 * i / n) + Math.PI * .0, dx = Math.cos(a - .05), dz = -Math.sin(a - .05), h = h0 * (.55 + .45 * Math.sin(i * .9) * Math.sin(i * .37 + 1)) + r.r(0, h0 * .35), q = { b: [dx * R0, y0, dz * R0], m: [dx * (R0 + 60), h, dz * (R0 + 60)] }; if (prev) { const k = r.r(.85, 1.1), c = new THREE.Color(col).multiplyScalar(k); g.quad(prev.b, q.b, q.m, prev.m, [c.r, c.g, c.b]); g.quad(q.b, prev.b, prev.m, q.m, [c.r, c.g, c.b]); } prev = q; } };
  row(690, 190, 0x5f8f9a, 46, -5); row(620, 95, 0x3f7f52, 60, -5);
  const mt = new THREE.Mesh(g.build(), new THREE.ShaderMaterial({ vertexColors: true, uniforms: { hor: sky.material.uniforms.hor, l: sea.material.uniforms.light }, vertexShader: 'varying vec3 c;varying float y;void main(){c=color;y=position.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 c;varying float y;uniform vec3 hor;uniform float l;void main(){gl_FragColor=vec4(mix(c*l,hor,.42+.5*smoothstep(60.,-5.,y)),1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); mt.frustumCulled = false; mt.renderOrder = -1; scene.add(mt);
  // chão verde fora do mapa
  const gr = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x6f9a54 })); gr.position.set(-393, -.06, -498); scene.add(gr);
  return { sky, sea, mt };
}
