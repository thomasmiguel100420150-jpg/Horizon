// Carros: modelos, física arcade, colisão e motorista automático do trânsito.
import * as THREE from 'three';
import { Geo, groundH, isWater, query, nearestEdge, lightFor, edges } from './world.js';
import { clamp, damp, R, wrap } from './util.js';

// L=meio comprimento, W=meia largura
export const TYPES = {
  pingo: { name: 'Pingo', L: 1.85, W: .82, H: 1.5, max: 32, acc: 9, grip: 9, mass: 1, hp: 100, price: 700, wr: .32, wb: 1.2 },
  bravo: { name: 'Bravo SD', L: 2.25, W: .9, H: 1.42, max: 38, acc: 10.5, grip: 9.5, mass: 1.2, hp: 120, price: 1100, wr: .34, wb: 1.42 },
  raio: { name: 'Raio GT', L: 2.2, W: .96, H: 1.18, max: 52, acc: 17, grip: 12, mass: 1.15, hp: 110, price: 3800, wr: .36, wb: 1.35 },
  tita: { name: 'Titã 4x4', L: 2.6, W: 1.02, H: 1.85, max: 36, acc: 10, grip: 8.5, mass: 1.7, hp: 180, price: 1700, wr: .44, wb: 1.6 },
  furgao: { name: 'Furgão', L: 2.55, W: 1, H: 2.2, max: 30, acc: 7.5, grip: 8, mass: 1.7, hp: 150, price: 900, wr: .35, wb: 1.6 },
  taxi: { name: 'Táxi', L: 2.25, W: .9, H: 1.42, max: 38, acc: 10.5, grip: 9.5, mass: 1.2, hp: 120, price: 1000, wr: .34, wb: 1.42 },
  viatura: { name: 'Viatura', L: 2.3, W: .94, H: 1.5, max: 43, acc: 13.5, grip: 11, mass: 1.4, hp: 170, price: 1500, wr: .36, wb: 1.45 },
  blindado: { name: 'Carro-forte', L: 3, W: 1.2, H: 2.7, max: 25, acc: 6.5, grip: 8, mass: 3.4, hp: 420, price: 2600, wr: .5, wb: 1.8 },
  moto: { name: 'Vespeira', L: 1.05, W: .34, H: 1.1, max: 46, acc: 16, grip: 11, mass: .45, hp: 60, price: 800, wr: .32, wb: .72, bike: true }
};
export const PAINTS = [0xe9e6de, 0x23262c, 0xb8bcc2, 0xc8321f, 0x1c4fb0, 0x1f7f6a, 0xe8a51c, 0x7c8088, 0x6a2436, 0x8fb7c9, 0xe06a28];

// lofting: seções [z, yBaixo, yOmbro, yTopo, meiaLarguraBase, meiaLarguraOmbro, meiaLarguraTopo]
function loft(g, S, col, caps = true) {
  const P = s => [[-s[4], s[1], s[0]], [-s[5], s[2], s[0]], [-s[6], s[3], s[0]], [s[6], s[3], s[0]], [s[5], s[2], s[0]], [s[4], s[1], s[0]]];
  for (let i = 0; i < S.length - 1; i++) { const a = P(S[i]), b = P(S[i + 1]); for (let k = 0; k < 5; k++) g.quad(a[k], b[k], b[k + 1], a[k + 1], col); g.quad(a[5], b[5], b[0], a[0], 0x15171b); }
  if (caps) for (const [s, f] of [[S[0], 1], [S[S.length - 1], 0]]) { const p = P(s); f ? (g.quad(p[0], p[1], p[4], p[5], col), g.quad(p[1], p[2], p[3], p[4], col)) : (g.quad(p[5], p[4], p[1], p[0], col), g.quad(p[4], p[3], p[2], p[1], col)); }
}
function model(t, id) {
  const p = new Geo(), d = new Geo(), l = new Geo(), { L, W, H, wr, wb } = t, w = W, GL = 0x1b2a38, K = 0x17191d;
  if (t.bike) {
    p.box(0, .62, .12, .3, .24, .62, 0xffffff); p.box(0, .72, -.62, .26, .16, .5, 0xffffff); p.box(0, .62, .82, .16, .08, .5, 0xffffff); p.box(0, .82, .52, .34, .3, .16, 0xffffff);
    d.box(0, .78, -.35, .28, .1, .66, K); d.box(0, .32, 0, .3, .32, .56, 0x7b8088); d.box(0, .3, .62, .07, .72, .08, 0x9aa0a8); d.box(0, 1.02, .5, .74, .05, .06, K); d.box(.2, .28, -.5, .1, .1, .8, 0xb0b5bb); d.box(0, .3, -.5, .08, .1, .6, 0x30343a);
    l.box(0, .86, .6, .18, .16, .04, 0xfff3cf); l.box(0, .78, -.88, .16, .08, .04, 0xff2a18); return [p, d, l];
  }
  const y0 = wr * .75, sh = H * .5, cab = (z0, z1, z2, z3, h0, w1 = .8) => { // cabine de vidro + teto pintado
    loft(d, [[z0, sh, sh + .01, sh + .02, w * .9, w * .9, w * .88], [z1, sh, (sh + h0) / 2, h0 - .05, w * .93, w * .88, w * w1], [z2, sh, (sh + h0) / 2, h0 - .05, w * .93, w * .88, w * w1], [z3, sh, sh + .01, sh + .02, w * .9, w * .9, w * .86]], GL);
    p.box(0, h0 - .07, (z1 + z2) / 2, w * w1 * 2 + .04, .08, z2 - z1 + .1, 0xffffff);
    for (const s of [-1, 1]) { const zm = (z1 + z2) / 2 - .05; p.quad([s * w * .935, sh, zm + s * .06], [s * w * .935, sh, zm - s * .06], [s * w * (w1 + .02), h0 - .04, zm - s * .06], [s * w * (w1 + .02), h0 - .04, zm + s * .06], 0xffffff); }
  };
  const body = S => loft(p, S, 0xffffff);
  if (id === 'pingo') { body([[-L, y0 + .08, sh - .1, sh - .02, w * .86, w * .92, w * .8], [-L * .9, y0, sh - .05, sh + .03, w * .97, w, w * .9], [L * .45, y0, sh - .08, sh + .02, w * .97, w, w * .88], [L * .88, y0, sh - .16, sh - .1, w * .95, w * .97, w * .82], [L, y0 + .1, sh - .25, sh - .2, w * .8, w * .86, w * .7]]); cab(-L * .97, -L * .72, L * .12, L * .52, H); }
  else if (id === 'raio') { body([[-L, y0 + .12, sh, sh + .08, w * .84, w * .94, w * .84], [-L * .8, y0 - .04, sh, sh + .1, w, w * 1.02, w * .86], [-L * .1, y0 - .06, sh - .08, sh, w * .97, w * .98, w * .86], [L * .55, y0 - .06, sh - .1, sh - .02, w, w * 1.01, w * .8], [L * .9, y0 - .04, sh - .24, sh - .18, w * .92, w * .94, w * .75], [L, y0, sh - .32, sh - .28, w * .8, w * .84, w * .66]]); cab(-L * .72, -L * .25, L * .08, L * .52, H, .7); p.box(0, sh + .3, -L * .9, w * 1.9, .05, .34, 0xffffff); for (const s of [-1, 1]) d.box(s * w * .7, sh + .06, -L * .9, .06, .26, .2, K); d.box(0, sh - .02, L * .5, .5, .03, .5, K); }
  else if (id === 'tita') { body([[-L, y0 + .1, sh + .05, sh + .12, w * .95, w, w * .96], [L * .5, y0, sh + .05, sh + .12, w * .98, w, w * .94], [L * .92, y0, sh, sh + .06, w * .97, w * .99, w * .9], [L, y0 + .1, sh - .1, sh - .05, w * .9, w * .92, w * .84]]); cab(-L * .2, -L * .12, L * .3, L * .54, H, .82); d.box(0, sh + .125, -L * .62, w * 1.7, .02, L * .68, 0x2b2e33); for (const s of [-1, 1]) p.box(s * w * .92, sh + .1, -L * .62, .12, .16, L * .72, 0xffffff); p.box(0, sh + .1, -L * .97, w * 1.9, .16, .1, 0xffffff); d.box(0, H, 0.2, w * 1.3, .1, .12, K); }
  else if (id === 'furgao') { body([[-L, y0, H * .8, H - .04, w * .97, w, w * .92], [L * .3, y0, H * .8, H, w * .97, w, w * .92], [L * .62, y0, sh + .25, H * .82, w * .97, w, w * .86], [L * .93, y0, sh, sh + .12, w * .95, w * .97, w * .84], [L, y0 + .1, sh - .2, sh - .1, w * .88, w * .9, w * .8]]); for (const s of [-1, 1]) d.quad([s * (w + .012), sh + .15, L * .3 + s * .38], [s * (w + .012), sh + .15, L * .3 - s * .38], [s * (w * .97), H * .82, L * .22 - s * .3], [s * (w * .97), H * .82, L * .22 + s * .24], GL); d.quad([-w * .82, sh + .2, L * .925], [w * .82, sh + .2, L * .925], [w * .78, H * .84, L * .61], [-w * .78, H * .84, L * .61], GL); d.box(0, H * .55, -L - .01, w * 1.5, H * .25, .03, GL); }
  else if (id === 'blindado') { p.box(0, y0, -.6, w * 2, H - y0, L * 1.55, 0xffffff); p.box(0, y0, L * .72, w * 1.9, H * .55, L * .55, 0xffffff); d.box(0, H * .56, L * .62, w * 1.84, H * .24, L * .3, GL); p.box(0, H * .78, L * .58, w * 1.88, .1, L * .36, 0xffffff); for (const s of [-1, 1]) d.box(s * w, H * .5, -.6, .03, .3, L * 1.4, 0xd8a51c); d.box(0, y0 + .2, -L * .98, w * 1.5, H * .65, .06, 0x3b4248); d.box(0, y0 - .02, L, w * 2, .36, .16, K); }
  else { body([[-L, y0 + .1, sh - .06, sh + .02, w * .88, w * .93, w * .84], [-L * .9, y0, sh - .02, sh + .06, w * .97, w, w * .9], [L * .45, y0, sh - .05, sh + .02, w * .97, w, w * .88], [L * .9, y0, sh - .14, sh - .08, w * .95, w * .97, w * .82], [L, y0 + .1, sh - .24, sh - .2, w * .82, w * .87, w * .72]]); cab(-L * .7, -L * .42, L * .14, L * .48, H); }
  if (id === 'taxi') { l.box(0, H, -.1, .7, .2, .24, 0xffd23f); for (const s of [-1, 1]) for (let k = 0; k < 9; k++) d.box(s * (w + .005), sh - .22 + (k % 2) * .09, -1.2 + k * .28, .02, .09, .28, K); }
  if (id === 'viatura') { for (const s of [-1, 1]) { d.box(s * (w + .005), y0 + .12, -.1, .02, .3, 2.6, 0x1c3f8f); d.box(s * (w + .008), y0 + .2, -.1, .02, .1, 2.6, 0xf2b632); } d.box(0, H - .01, -.1, 1.2, .06, .3, K); d.box(0, y0, L + .04, w * 1.2, .4, .1, K); }
  if (id !== 'blindado') { d.box(0, y0 - .02, L - .04, w * 1.75, .16, .14, K); d.box(0, y0 + .02, -L + .02, w * 1.75, .16, .14, K); }
  const lz = L * .955, ly = id === 'blindado' ? .9 : sh - .22; for (const s of [-1, 1]) { l.box(s * w * .66, ly, lz, w * .34, .14, .12, 0xfff3cf); l.box(s * w * .72, id === 'furgao' || id === 'blindado' ? 1 : sh - .14, -L + .02, w * .3, .13, .08, 0xff2a18); d.box(s * (w + .1), sh + .08, L * .36, .16, .12, .1, K); }
  d.box(0, y0 + .2, -L - .01, .46, .15, .03, 0xe8e8e4); d.box(0, sh - .24, L * .99, w * .7, .1, .06, K);
  for (const s of [-1, 1]) for (const z of [wb, -wb]) { d.cyl(0, 0, 0, 0, 0, 0, 3, K, false); for (let k = 0; k < 10; k++) { const a = k * .628, b = a + .628, r = wr * 1.18, x = s * (w + .015); const A = [x, wr + Math.sin(a) * r, z + Math.cos(a) * r], B = [x, wr + Math.sin(b) * r, z + Math.cos(b) * r]; s > 0 ? d.tri([x, wr, z], B, A, 0x0c0d0f) : d.tri([x, wr, z], A, B, 0x0c0d0f); } }
  return [p, d, l];
}

export const cars = [];
const MAXI = 34, _m = new THREE.Matrix4(), _w = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
export const IM = {}; let wheels, beams, blobs, sirens, lightMat;
export function initCars(scene, env) {
  const paint = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x555555, envMap: env, reflectivity: .22, combine: THREE.AddOperation }), trim = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 120, specular: 0x667788, envMap: env, reflectivity: .16, combine: THREE.AddOperation });
  lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  for (const id in TYPES) IM[id] = model(TYPES[id], id).map((g, k) => { const m = new THREE.InstancedMesh(g.build(), [paint, trim, lightMat][k], MAXI); m.frustumCulled = false; m.castShadow = k < 2; m.receiveShadow = k === 0; m.count = 0; if (k === 0) m.setColorAt(0, _c.set(0xffffff)); scene.add(m); return m; });
  const wg = new Geo(), T = 0x16171a; for (let k = 0; k < 14; k++) { const a = k * .4488, b = a + .4488, P = (r, x, t) => [x, Math.sin(t) * r, Math.cos(t) * r]; wg.quad(P(1, -.5, a), P(1, -.5, b), P(1, .5, b), P(1, .5, a), T); for (const s of [-1, 1]) { const tri = (A, B, C, D, c) => s > 0 ? wg.quad(A, D, C, B, c) : wg.quad(A, B, C, D, c); tri(P(1, s * .5, a), P(1, s * .5, b), P(.66, s * .52, b), P(.66, s * .52, a), T); tri(P(.66, s * .52, a), P(.66, s * .52, b), P(.12, s * .46, b), P(.12, s * .46, a), k % 2 ? 0xb9bec4 : 0x3a3f46); } }
  wheels = new THREE.InstancedMesh(wg.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 200); wheels.frustumCulled = false; wheels.castShadow = true; scene.add(wheels);
  const bg = new THREE.PlaneGeometry(7, 15); bg.rotateX(-Math.PI / 2); bg.translate(0, 0, 9.5);
  const bc = document.createElement('canvas'); bc.width = 64; bc.height = 128; const x = bc.getContext('2d'), im = x.createImageData(64, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const v = j / 128, u = Math.abs(i - 31.5) / 32, w = .25 + v * .75, a = Math.max(0, 1 - (u / w) ** 2) * (1 - v) ** 1.2 * Math.min(1, v * 9); im.data.set([255, 238, 200, a * 190], (j * 64 + i) * 4); } x.putImageData(im, 0, 0);
  const bt = new THREE.CanvasTexture(bc); bt.flipY = true; bt.colorSpace = THREE.SRGBColorSpace;
  beams = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), 50); beams.frustumCulled = false; scene.add(beams);
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; const y = sc.getContext('2d'), gr = y.createRadialGradient(32, 32, 6, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.55, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = gr; y.fillRect(0, 0, 64, 64);
  blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 130); blobs.frustumCulled = false; blobs.renderOrder = 1; scene.add(blobs);
  sirens = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .16, .24), new THREE.MeshBasicMaterial(), 24); sirens.frustumCulled = false; sirens.setColorAt(0, _c.set(0xffffff)); scene.add(sirens);
}
let uid = 1;
export function makeCar(type, x, z, h, o = {}) {
  const t = TYPES[type], color = o.color ?? (type === 'taxi' ? 0xf2b41c : type === 'viatura' ? 0xeceff2 : type === 'blindado' ? 0x4d5f58 : R.pick(PAINTS));
  const c = { id: uid++, type, t, x, z, y: groundH(x, z), h, vx: 0, vz: 0, vy: 0, w: 0, thr: 0, steer: 0, hand: false, pitch: 0, roll: 0, spin: 0, sv: 0, hp: t.hp * (o.hpk || 1), mhp: t.hp * (o.hpk || 1), color, driver: null, ai: null, air: 0, slip: 0, dead: 0, fire: 0, stuck: 0, ghost: 0, boost: o.boost || 1, hit: 0, siren: false, crew: 0, near: 1, ...o };
  cars.push(c); return c;
}
export const removeCar = c => { const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1); c.gone = true; };
export const speed = c => Math.hypot(c.vx, c.vz);
export const fwdSpeed = c => c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h);

// ---- física
export function stepCar(c, dt, ev) {
  const s = Math.sin(c.h), k = Math.cos(c.h), rx = -k, rz = s, t = c.t; let vf = c.vx * s + c.vz * k, vr = c.vx * rx + c.vz * rz;
  const gh = groundH(c.x, c.z), ground = c.y <= gh + .06, dead = c.dead > 0; let thr = dead ? 0 : c.thr;
  if (ground) {
    const max = t.max * c.boost, sand = c.z > 305.2 && c.x < 407 ? .72 : 1, v0 = vf;
    if (thr > 0) vf += (vf < 0 ? 24 : t.acc * c.boost * Math.max(0, 1 - vf / (max * sand))) * thr * dt;
    else if (thr < 0) { if (vf > .8) vf += 25 * thr * dt; else vf += 9 * thr * Math.max(0, 1 + vf / 10) * dt; }
    else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (1.4 + Math.abs(vf) * .13) * dt);
    if (c.hand) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 9 * dt); if (dead) vf *= Math.exp(-2 * dt);
    const g = c.hand ? 1.5 : t.grip * sand, lat = vr * (1 - Math.exp(-g * dt)), lim = (c.hand ? 9 : 30) * dt; vr -= clamp(lat, -lim, lim); c.slip = Math.abs(vr);
    c.sv += (c.steer - c.sv) * (1 - Math.exp(-9 * dt)); const av = Math.abs(vf), tw = c.sv * Math.sign(vf) * Math.min(av / 5, 1) * 2.35 / (1 + av / 24) * (c.hand ? 1.45 : 1);
    c.w = damp(c.w, tw, 9, dt);
    c.pitch = damp(c.pitch, clamp(-(vf - v0) / dt * .0045, -.07, .07), 7, dt); c.roll = damp(c.roll, t.bike ? -c.w * clamp(av / 14, 0, 1) * .34 : c.w * av * .0045, 7, dt);
    c.vx = s * vf + rx * vr; c.vz = k * vf + rz * vr;
  } else { c.slip = 0; c.air += dt; }
  c.w = clamp(c.w, -4, 4); c.h = wrap(c.h - c.w * dt); c.spin += vf * dt / t.wr;
  const ox = c.x, oz = c.z; c.x += c.vx * dt; c.z += c.vz * dt;
  let nh = groundH(c.x, c.z);
  if (nh - c.y > .75) { c.x = ox; c.z = oz; c.vx *= -.3; c.vz *= -.3; nh = groundH(ox, oz); }
  if (ground && nh > c.y - .22) { const old = c.y; c.y = nh > old + .16 || nh < old ? damp(old, nh, 24, dt) : nh; if (Math.abs(c.y - nh) < .01) c.y = nh; c.vy = clamp((c.y - old) / dt, -2, 14); if (nh > .3) c.pitch = damp(c.pitch, -Math.atan2(groundH(c.x + s * .8, c.z + k * .8) - groundH(c.x - s * .8, c.z - k * .8), 1.6), 14, dt); if (c.air) { if (c.air > .45) ev.land?.(c, c.air); c.air = 0; } }
  else { c.vy -= 21 * dt; c.y += c.vy * dt; c.pitch = damp(c.pitch, clamp(-c.vy * .025, -.3, .3), 3, dt); if (c.y < nh) { if (c.vy < -6) ev.land?.(c, c.air); c.y = nh; c.vy = 0; c.air = 0; } }
  // limites
  const lim = (a, v, lo, hi) => { if (c[a] < lo) { c[a] = lo; if (c[v] < 0) c[v] *= -.3; } if (c[a] > hi) { c[a] = hi; if (c[v] > 0) c[v] *= -.3; } }; lim('x', 'vx', -421, 560); lim('z', 'vz', -421, 430);
  // prédios
  const r = t.L + .3, hs = Math.sin(c.h), hk = Math.cos(c.h), ex = Math.abs(hs) * t.L + Math.abs(hk) * t.W, ez = Math.abs(hk) * t.L + Math.abs(hs) * t.W;
  for (const b of query(c.x - r, c.x + r, c.z - r, c.z + r)) {
    if (c.y > b.h) continue; const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2, dx = c.x - cx, dz = c.z - cz;
    let bd = ex + hx - Math.abs(dx), nx = Math.sign(dx) || 1, nz = 0; if (bd <= 0) continue; let q = ez + hz - Math.abs(dz); if (q <= 0) continue; if (q < bd) { bd = q; nx = 0; nz = Math.sign(dz) || 1; }
    let p = dx * hs + dz * hk; q = t.L + hx * Math.abs(hs) + hz * Math.abs(hk) - Math.abs(p); if (q <= 0) continue; if (q < bd) { bd = q; nx = hs * Math.sign(p); nz = hk * Math.sign(p); }
    p = dx * hk - dz * hs; q = t.W + hx * Math.abs(hk) + hz * Math.abs(hs) - Math.abs(p); if (q <= 0) continue; if (q < bd) { bd = q; nx = hk * Math.sign(p); nz = -hs * Math.sign(p); }
    if (hx < .5 && hz < .5) { // poste/árvore: o carro resvala de lado em vez de enganchar
      const lat = dx * hk - dz * hs, sg = Math.sign(lat) || 1, o = Math.min(t.W + .3 - Math.abs(lat), 7 * dt), v = speed(c); if (o <= 0) continue; c.x += hk * sg * o; c.z -= hs * sg * o; if (!(c.graze > 0)) { c.graze = .6; const f = v * (1 - Math.abs(lat) / (t.W + .3)); if (f > 3) { c.vx *= .72; c.vz *= .72; hurt(c, f * .35, ev, null, b.x0, b.z0, f * .7); } } continue;
    }
    c.x += nx * bd; c.z += nz * bd; const vn = c.vx * nx + c.vz * nz;
    if (vn < 0) { const f = -vn; c.vx -= nx * vn * 1.28; c.vz -= nz * vn * 1.28; c.vx *= .985; c.vz *= .985; const side = hs * nz - hk * nx, front = hs * nx + hk * nz; c.w += clamp(side * f * .06 * (front < 0 ? 1 : -1), -1.5, 1.5) * Math.min(1, Math.abs(front) * 2); if (f > 4) hurt(c, (f - 3) * 1.5, ev, null, c.x - nx * t.W, c.z - nz * t.W, f); }
  }
  if (!c.dead && isWater(c.x, c.z)) { c.sink = (c.sink || 0) + dt; c.y -= dt * 1.2; c.vx *= Math.exp(-2.5 * dt); c.vz *= Math.exp(-2.5 * dt); if (c.sink > .9) ev.sunk?.(c); }
  if (c.hp <= 0 && !c.dead) { c.fire += dt; ev.burn?.(c); if (c.fire > 4.5) { c.dead = 1e-3; ev.boom?.(c); } }
  if (c.dead) c.dead += dt; c.ghost = Math.max(0, c.ghost - dt); c.hit = Math.max(0, c.hit - dt); c.hitP = Math.max(0, (c.hitP || 0) - dt); c.graze -= dt;
}
export function hurt(c, d, ev, by, x, z, f) { if (c.dead) return; if (by && by.driver === 'player') c.hitP = 1; if (c.driver === 'player') d *= .6; if (c.armor) d *= c.armor; c.hp = Math.max(0, c.hp - d); ev.crash?.(c, d, by, x ?? c.x, z ?? c.z, f || d); }
export function carPairs(ev) {
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i], b = cars[j], dx = a.x - b.x, dz = a.z - b.z, rr = a.t.L + b.t.L + .3; if (dx * dx + dz * dz > rr * rr || Math.abs(a.y - b.y) > 1.6) continue; if (!a.near && !b.near) continue;
    let bd = 1e9, nx = 0, nz = 0, hit = true; const as = Math.sin(a.h), ak = Math.cos(a.h), bs = Math.sin(b.h), bk = Math.cos(b.h);
    for (const [ux, uz] of [[as, ak], [ak, -as], [bs, bk], [bk, -bs]]) { const p = dx * ux + dz * uz, ra = Math.abs(as * ux + ak * uz) * a.t.L + Math.abs(ak * ux - as * uz) * a.t.W, rb = Math.abs(bs * ux + bk * uz) * b.t.L + Math.abs(bk * ux - bs * uz) * b.t.W, q = ra + rb - Math.abs(p); if (q <= 0) { hit = false; break; } if (q < bd) { bd = q; const s = Math.sign(p) || 1; nx = ux * s; nz = uz * s; } }
    if (!hit) continue; const ma = a.t.mass, mb = b.t.mass, T = ma + mb; a.x += nx * bd * mb / T; a.z += nz * bd * mb / T; b.x -= nx * bd * ma / T; b.z -= nz * bd * ma / T;
    const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (vn >= 0) continue; const J = -vn * 1.25 * ma * mb / T; a.vx += nx * J / ma; a.vz += nz * J / ma; b.vx -= nx * J / mb; b.vz -= nz * J / mb;
    const f = -vn, sp = (o, sx, sk, m, sg) => { o.w += clamp((sx * nz - sk * nx) * sg * f * .05 / m, -1.4, 1.4); }; sp(a, as, ak, ma, 1); sp(b, bs, bk, mb, -1);
    if (f > 3.5) { a.hit = b.hit = 1; const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; hurt(a, (f - 2.5) * 1.35 * mb / T * (b.ram || 1), ev, b, x, z, f); hurt(b, (f - 2.5) * 1.35 * ma / T * (a.ram || 1), ev, a, x, z, 0); }
  }
}

// ---- motorista automático
export function drive(c, tx, tz, vmax, dt, block = false) {
  const dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz), vf = fwdSpeed(c); let a = wrap(Math.atan2(dx, dz) - c.h);
  if (c.rev > 0) { c.rev -= dt; c.thr = -1; c.steer = Math.sign(a) || 1; c.hand = false; return; }
  c.steer = clamp(-a * 2.4, -1, 1); const want = block ? 0 : vmax * clamp(1.25 - Math.abs(a) * 1.05, .22, 1); c.hand = Math.abs(a) > 1.1 && vf > 12;
  c.thr = vf < want - .3 ? clamp((want - vf) * .5, .25, 1) : vf > want + 1.2 ? -clamp((vf - want) * .22, .15, 1) : 0; if (block && vf < .4) c.thr = 0;
  if (!block && Math.abs(vf) < 1.2) { c.stuck += dt; if (c.stuck > 1.6) { c.stuck = 0; c.rev = 1.1 + R() * .8; } } else c.stuck = Math.max(0, c.stuck - dt * 2);
}
const laneOf = e => e.w > 14 ? (R() < .5 ? 2.4 : 5.6) : 2.6;
export function startTraffic(c, e, t, lane = laneOf(e)) { c.ai = { m: 'traffic', e, lane, t, path: [], wait: 0 }; }
function nextEdge(e) { const o = e.b.out.filter(q => q.b !== e.a); return o.length ? R.pick(o) : e.b.out[0]; }
const pt = (e, lane, t) => ({ x: e.a.x + e.dx * t - e.dz * lane, z: e.a.z + e.dz * t + e.dx * lane });
export function traffic(c, dt, time, peds, player) {
  const A = c.ai, e = A.e; let t = (c.x - e.a.x) * e.dx + (c.z - e.a.z) * e.dz, vmax = A.v || 11;
  if (!A.next) A.next = nextEdge(e);
  const stop = e.L - 12.5, turn = A.next.dx * e.dx + A.next.dz * e.dz < .5; let tgt, block = false;
  if (t > e.L - 8.5 && !A.v2) { A.v2 = true; A.l2 = laneOf(A.next); }
  if (A.v2) { const p = pt(A.next, A.l2, 10); tgt = p; vmax = turn ? 6 : 10; const u = (c.x - A.next.a.x) * A.next.dx + (c.z - A.next.a.z) * A.next.dz, off = Math.abs((c.x - p.x) * A.next.dz - (c.z - p.z) * A.next.dx); if (u > 5.5 && off < 2.5 || u > 9) { A.e = A.next; A.lane = A.l2; A.next = null; A.v2 = false; A.wait = 0; } if (Math.hypot(c.x - e.b.x, c.z - e.b.z) > 45) { const n = nearestEdge(c.x, c.z); A.e = n.e; A.next = null; A.v2 = false; } }
  else { tgt = pt(e, A.lane, Math.min(t + 8 + speed(c) * .4, e.L)); if (turn && t > e.L - 24) vmax = 7; if (!A.fast && t < stop + 1 && t > stop - 12 && lightFor(e.b, Math.abs(e.dz) > .5, time) !== 2) { const left = stop - t; vmax = Math.max(0, left * .9 - .5); if (left < 2.2) { block = true; A.wait = 0; } } const off = Math.abs((c.x - e.a.x) * e.dz - (c.z - e.a.z) * e.dx); if (off > 16 || t < -14) { const n = nearestEdge(c.x, c.z); A.e = n.e; A.next = null; A.lane = laneOf(n.e); } }
  if (!(A.ignore > 0)) {
    const s = Math.sin(c.h), k = Math.cos(c.h), look = 4 + speed(c) * 1.05, chk = (x, z, r, w) => { const dx = x - c.x, dz = z - c.z, f = dx * s + dz * k, l = Math.abs(dx * k - dz * s); return f > 0 && f < look + c.t.L + r && l < c.t.W + (w ?? r * .55 + .35) ? f - c.t.L - r : 1e9; };
    let m = 1e9; for (const o of cars) if (o !== c && Math.abs(o.x - c.x) < 25 && Math.abs(o.z - c.z) < 25) { const q = Math.abs(Math.sin(o.h - c.h)); m = Math.min(m, chk(o.x, o.z, o.t.L * (1 - q) + o.t.W * q, o.t.W * (1 - q) + o.t.L * q + .15)); } for (const p of peds) if (!p.car) m = Math.min(m, chk(p.x, p.z, .5)); if (!player.car) m = Math.min(m, chk(player.x, player.z, .5));
    if (m < 1e8) { vmax = Math.min(vmax, Math.max(0, (m - .8) * 1.4)); if (m < 1.8) block = true; }
    if (block && speed(c) < .5) { A.wait += dt; if (A.wait > 7 + (c.id % 5)) { A.ignore = 1.6; A.wait = 0; } } else A.wait = Math.max(0, A.wait - dt);
  } else A.ignore -= dt;
  drive(c, tgt.x, tgt.z, vmax, dt, block);
}
export function spawnTraffic(px, pz, cam, far) {
  for (let q = 0; q < 14; q++) {
    const e = R.pick(edges), t = R.r(14, e.L - 14), lane = laneOf(e), p = pt(e, lane, t), d = Math.hypot(p.x - px, p.z - pz); if (d < 55 || d > far) continue;
    const f = (p.x - px) * cam.x + (p.z - pz) * cam.z; if (f > d * .45 && d < Math.min(far * .72, 125)) continue; if (cars.some(c => (c.x - p.x) ** 2 + (c.z - p.z) ** 2 < 130)) continue;
    const u = R(), type = u < .28 ? 'pingo' : u < .53 ? 'bravo' : u < .64 ? 'taxi' : u < .76 ? 'tita' : u < .86 ? 'furgao' : u < .95 ? 'moto' : 'raio';
    const c = makeCar(type, p.x, p.z, Math.atan2(e.dx, e.dz)); c.vx = e.dx * 9; c.vz = e.dz * 9; c.driver = 'npc'; startTraffic(c, e, t, lane); return c;
  }
}
// ---- desenho
export function drawCars(px, pz, night, time, people, sh) {
  const n = {}; for (const id in IM) n[id] = 0; let nw = 0, nb = 0, ns = 0, nl = 0;
  const blob = (x, y, z, h, w, l) => { if (nl >= 130) return; _e.set(0, h, 0); _q.setFromEuler(_e); _m.compose(_v.set(x, y + .03, z), _q, _s.set(w, 1, l)); blobs.setMatrixAt(nl++, _m); };
  for (const c of cars) {
    const d2 = (c.x - px) ** 2 + (c.z - pz) ** 2; c.near = d2 < 26000; if (d2 > 70000) continue; const k = n[c.type]; if (k >= MAXI) continue; n[c.type]++;
    _e.set(c.pitch, c.h, c.roll); _q.setFromEuler(_e); _m.compose(_v.set(c.x, c.y, c.z), _q, _s.set(1, 1, 1));
    const im = IM[c.type]; for (const m of im) m.setMatrixAt(k, _m); _c.set(c.dead ? 0x1c1a19 : c.color); if (!c.dead && c.hp < c.mhp * .5) _c.multiplyScalar(.72); im[0].setColorAt(k, _c);
    if (d2 < 14000) { const t = c.t; for (const [sx, sz] of t.bike ? [[0, 1], [0, -1]] : [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { if (nw >= 200) break; _e.set(c.spin, sz > 0 ? -c.sv * .5 : 0, 0); _q.setFromEuler(_e); _w.compose(_v.set(sx * (t.W - .08), t.wr, sz * t.wb), _q, _s.set(t.bike ? .13 : .24, t.wr, t.wr)); _w.premultiply(_m); wheels.setMatrixAt(nw++, _w); } }
    if (night > .15 && (c.driver || c.crew) && nb < 50 && d2 < 14000 && !c.dead) { _w.makeTranslation(0, .1 - c.y * 0, c.t.L - 1.6); _w.premultiply(_m); beams.setMatrixAt(nb++, _w); }
    if (c.siren && ns < 23) for (const s of [-1, 1]) { _w.makeTranslation(s * .33, c.t.H + .12, -.1); _w.premultiply(_m); sirens.setMatrixAt(ns, _w); const on = Math.floor(time * 7 + (s > 0 ? 1 : 0)) % 2; sirens.setColorAt(ns++, _c.set(s > 0 ? (on ? 0xff3020 : 0x401010) : (on ? 0x3090ff : 0x102040))); }
    else if (c.type === 'viatura' && ns < 23) for (const s of [-1, 1]) { _w.makeTranslation(s * .33, c.t.H + .12, -.1); _w.premultiply(_m); sirens.setMatrixAt(ns, _w); sirens.setColorAt(ns++, _c.set(s > 0 ? 0x7a2018 : 0x1c3f7a)); }
    if (d2 < 14000) blob(c.x, groundH(c.x, c.z), c.z, c.h, c.t.W * 2.9, c.t.L * 2.5);
  }
  if (!sh) for (const p of people) if (!p.car && (p.x - px) ** 2 + (p.z - pz) ** 2 < 4000) blob(p.x, groundH(p.x, p.z), p.z, 0, 1, 1);
  for (const id in IM) IM[id].forEach((m, k) => { m.count = n[id]; m.visible = n[id] > 0; m.instanceMatrix.needsUpdate = true; if (!k && m.instanceColor) m.instanceColor.needsUpdate = true; });
  const fin = (m, c) => { m.count = c; m.visible = c > 0; m.instanceMatrix.needsUpdate = true; }; fin(wheels, nw); fin(beams, nb); beams.material.opacity = night; fin(blobs, nl); fin(sirens, ns); if (sirens.instanceColor) sirens.instanceColor.needsUpdate = true; lightMat.color.setScalar(.7 + night * .7);
}
