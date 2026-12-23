// Gente: corpo articulado em malhas instanciadas (um desenho por parte, não por pessoa).
import * as THREE from 'three';
import { Geo, groundH, query, blocks, isWater } from './world.js';
import { clamp, damp, dampAng, R } from './util.js';

const MAX = 60, SKIN = [0xf0c8a0, 0xd9a273, 0xb87a4c, 0x8a5532, 0x5f3a22], HAIR = [0x1d1512, 0x3a2416, 0x6a4422, 0xc79a4a, 0x8a8a88], SH = [0xe8542f, 0x1d57b8, 0xf2f0e6, 0x1b8a6b, 0xf0b62c, 0x33363d, 0xa04a9a, 0x6fb4d8, 0xe58aa0], PT = [0x2a3a58, 0x3c3f46, 0x8a7a5c, 0x54708a, 0xd8d0be, 0x5a3a2a];
export const LOOKS = {
  nina: { skin: 0xb87a4c, hair: 0x2a1712, hs: 1, shirt: 0xf2b41c, pants: 0x2b4a7a, shoe: 0xf6f2e6, vest: 0xd8432f },
  zulmira: { skin: 0x8a5532, hair: 0xb9b4ac, hs: 1, shirt: 0x1f8f86, pants: 0x5b2a5a, shoe: 0x3a2416 },
  biel: { skin: 0x5f3a22, hair: 0x1d57b8, hs: 2, shirt: 0xe9e6de, pants: 0x33363d, shoe: 0xe8542f },
  nestor: { skin: 0xf0c8a0, hair: 0x8a8a88, hs: 0, shirt: 0x7a4a2a, pants: 0x3c3f46, shoe: 0x222222 },
  cop: { skin: 0xd9a273, hair: 0x1c2c50, hs: 2, shirt: 0x5f7ea8, pants: 0x1c2c50, shoe: 0x111111, vest: 0x1a2030 },
  guard: { skin: 0xd9a273, hair: 0x2a2a2a, hs: 0, shirt: 0x2a2f38, pants: 0x2a2f38, shoe: 0x111111, vest: 0x6a2436 }
};
export const randLook = () => ({ skin: R.pick(SKIN), hair: R.pick(HAIR), hs: R.i(3), shirt: R.pick(SH), pants: R.pick(PT), shoe: R.pick([0x222222, 0xf0ede4, 0x6a4422]), vest: R() < .2 ? R.pick(SH) : 0 });
export const people = [];
let uid = 1;
export function makePerson(kind, x, z, o = {}) { const p = { id: uid++, kind, x, z, y: groundH(x, z), h: R.r(-3, 3), vx: 0, vz: 0, vy: 0, hp: 60, look: randLook(), ph: R() * 6, spd: 0, st: 'walk', t: 0, down: 0, aim: 0, punch: 0, car: null, tilt: 0, sc: R.r(.95, 1.05), ...o }; people.push(p); return p; }
export const removePerson = p => { const i = people.indexOf(p); if (i >= 0) people.splice(i, 1); p.gone = true; };

const P = {}, _r = new THREE.Matrix4(), _a = new THREE.Matrix4(), _b = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
function lathe(rings, seg, sx, sz) { const g = new Geo(); for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < seg; k++) { const a = k / seg * 6.2832, b = (k + 1) / seg * 6.2832, Q = (r, y, t) => [Math.sin(t) * r * sx, y, Math.cos(t) * r * sz]; const [y0, r0] = rings[i], [y1, r1] = rings[i + 1]; g.quad(Q(r0, y0, a), Q(r0, y0, b), Q(r1, y1, b), Q(r1, y1, a), 0xffffff); } return g; }
const smooth = g => { const b = g.build(), p = b.attributes.position, n = b.attributes.normal, m = new Map(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 500)).join(); const q = m.get(k) || [0, 0, 0]; q[0] += n.getX(i); q[1] += n.getY(i); q[2] += n.getZ(i); m.set(k, q); } for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 500)).join(), q = m.get(k), l = Math.hypot(...q) || 1; n.setXYZ(i, q[0] / l, q[1] / l, q[2] / l); } return b; };
export function initPeople(scene) {
  const head = lathe([[-.15, .001], [-.13, .075], [-.05, .125], [.05, .14], [.12, .11], [.16, .001]], 9, 1, 1.08); head.box(0, -.03, .145, .035, .05, .04, 0xe8d0c0); for (const s of [-1, 1]) { head.box(s * .055, .01, .132, .036, .034, .02, 0x140c0a); head.box(s * .055, .055, .13, .055, .012, .025, 0x4a3020); head.box(s * .142, -.03, 0, .03, .06, .05, 0xf0e0d8); } head.box(0, -.085, .118, .06, .012, .02, 0x8a4038);
  const cap = lathe([[-.02, .152], [.06, .158], [.13, .125], [.175, .001]], 9, 1.02, 1.1), long = lathe([[-.02, .155], [.07, .162], [.14, .125], [.185, .001]], 9, 1.02, 1.12); long.box(0, -.24, -.12, .22, .3, .1, 0xffffff); long.box(0, -.34, -.14, .13, .16, .08, 0xe0e0e0);
  const hat = lathe([[.02, .155], [.09, .158], [.15, .12], [.175, .001]], 9, 1.04, 1.12); hat.box(0, .03, .2, .22, .02, .17, 0xe0e0e0);
  const G = {
    torso: lathe([[0, .15], [.12, .15], [.32, .185], [.44, .18], [.5, .09], [.54, .06]], 9, 1.12, .74), vest: lathe([[.06, .166], [.32, .2], [.45, .19]], 9, 1.12, .8), hip: lathe([[-.1, .11], [-.04, .16], [.06, .155]], 9, 1.1, .8),
    head, h0: cap, h1: long, h2: hat, ua: lathe([[.03, .001], [0, .062], [-.15, .056], [-.28, .046]].reverse(), 6, 1, 1), fa: lathe([[.02, .046], [-.18, .038], [-.24, .045], [-.33, .03], [-.34, .001]].reverse(), 6, 1, 1),
    th: lathe([[.02, .09], [-.2, .078], [-.43, .062]].reverse(), 7, 1, 1), sn: lathe([[.02, .062], [-.15, .064], [-.4, .044]].reverse(), 6, 1, 1), shoe: (() => { const g = new Geo(); g.box(0, -.48, .045, .1, .09, .27, 0xffffff, 0xf0f0f0); return g; })(),
    gun: (() => { const g = new Geo(); g.box(0, -.4, .04, .035, .22, .05, 0x24272c); g.box(0, -.34, .1, .035, .06, .1, 0x3a3f46); return g; })()
  };
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  for (const k in G) { const n = ['ua', 'fa', 'th', 'sn', 'shoe'].includes(k) ? MAX * 2 : MAX, m = new THREE.InstancedMesh(k === 'shoe' || k === 'gun' ? G[k].build() : smooth(G[k]), mat, n); m.frustumCulled = false; m.castShadow = true; m.count = 0; m.setColorAt(0, _c.set(0xffffff)); scene.add(m); P[k] = m; }
}
const put = (k, m, col) => { const M = P[k]; if (M.count >= M.instanceMatrix.count) return; M.setMatrixAt(M.count, m); M.setColorAt(M.count++, _c.set(col)); };
const jnt = (out, par, x, y, z, rx, rz = 0, ry = 0) => { _e.set(rx, ry, rz); _q.setFromEuler(_e); out.compose(_v.set(x, y, z), _q, _s.set(1, 1, 1)); return out.premultiply(par); };
export function drawPeople(px, pz) {
  for (const k in P) P[k].count = 0;
  for (const p of people) {
    if ((p.x - px) ** 2 + (p.z - pz) ** 2 > 16000) continue; const bike = p.car && p.car.t.bike; if (p.car && !bike) continue;
    const L = p.look, run = clamp((p.spd - 1.5) / 4, 0, 1), amp = clamp(p.spd / 1.6, 0, 1) * (.45 + run * .5), s = Math.sin(p.ph), c = Math.cos(p.ph), air = p.air ? 1 : 0;
    let X = p.x, Y = p.y, Z = p.z, H = p.h; if (bike) { const b = p.car, a = Math.sin(b.h), k = Math.cos(b.h); X = b.x - a * .32; Z = b.z - k * .32; Y = b.y - .02; H = b.h; }
    _e.set(bike ? p.car.pitch : -p.tilt * 1.5, H, bike ? p.car.roll : 0); _q.setFromEuler(_e); _r.compose(_v.set(X, Y + (p.tilt > .1 ? .14 * p.tilt : 0), Z), _q, _s.setScalar(p.sc));
    const bob = bike ? 0 : Math.abs(c) * .05 * amp - (p.st === 'cower' ? .42 : 0), lean = bike ? .5 : run * .22 + (p.st === 'cower' ? .7 : 0);
    const hip = jnt(_a, _r, 0, .92 + bob, 0, lean * .3, 0, 0).clone(); put('hip', hip, L.pants);
    const tor = jnt(_b, hip, 0, .04, 0, lean * .7, 0, s * amp * .16).clone(); put('torso', tor, L.shirt); if (L.vest) put('vest', tor, L.vest);
    put('head', jnt(_a, tor, 0, .67, .02, -lean * .8), L.skin); put('h' + L.hs, _a, L.hair);
    const aim = p.aim > 0, pn = p.punch > 0 ? Math.sin((1 - p.punch) * Math.PI) : 0;
    for (const q of [-1, 1]) {
      const sw = q * s * amp; let ax = sw * 1.05, el = -(.18 + run * 1.15), az = q * .1;
      if (aim) { ax = q < 0 ? -1.5 - lean : -1.35 - lean; el = q < 0 ? 0 : -.35; az = q < 0 ? .05 : -.45; } else if (p.st === 'hands') { ax = -2.7; el = -.4; az = q * .35; } else if (bike) { ax = -1.05; el = -.25; az = q * .22; } else if (p.st === 'cower') { ax = -2.4; el = -1.9; } else if (air) { ax = -.5; az = q * .8; } else if (pn && q < 0) { ax = -1.5 * pn; el = -(1 - pn) * 1.6; } else if (pn) { ax = -.9; el = -1.9; } else if (p.st === 'talk' && q < 0) { ax = -.7 + Math.sin(p.ph * 2) * .2; el = -1; }
      jnt(_a, tor, q * .215, .43, 0, ax, az); const ua = _a.clone(); put('ua', ua, L.shirt); jnt(_b, ua, 0, -.27, 0, el); put('fa', _b, L.skin); if ((aim || p.gun) && q < 0) put('gun', _b, 0xffffff);
      let tx = -q * s * amp * 1.05, kn = clamp(-q * -c, 0, 1) * amp * (1 + run * .7) + .06; if (bike) { tx = -1.25; kn = 1.45; } else if (air) { tx = q > 0 ? -.9 : -.1; kn = .9; } else if (p.st === 'cower') { tx = -1.5; kn = 2.2; }
      jnt(_a, hip, q * .1, -.02, 0, tx, bike ? q * .2 : 0); const th = _a.clone(); put('th', th, L.pants); jnt(_b, th, 0, -.43, 0, kn); put('sn', _b, L.pants); put('shoe', _b, L.shoe || 0x222222);
    }
  }
  for (const k in P) { const m = P[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
}
export function movePerson(p, dt) {
  p.x += p.vx * dt; p.z += p.vz * dt; const r = .34;
  for (const b of query(p.x - r, p.x + r, p.z - r, p.z + r)) { if (p.y > b.h - .05) continue; const cx = clamp(p.x, b.x0, b.x1), cz = clamp(p.z, b.z0, b.z1); let dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d > r) continue; if (d < 1e-4) { const a = [p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z], m = Math.min(...a), i = a.indexOf(m); if (i === 0) p.x = b.x0 - r; else if (i === 1) p.x = b.x1 + r; else if (i === 2) p.z = b.z0 - r; else p.z = b.z1 + r; } else { p.x = cx + dx / d * r; p.z = cz + dz / d * r; } p.bump = .3; }
  p.x = clamp(p.x, -421, 481); p.z = clamp(p.z, -421, 411); if (isWater(p.x, p.z) && p.z > 352) { if (Math.abs(p.x) < 9) p.x = clamp(p.x, -6.6, 6.6); else p.z = 352; }
  let g = groundH(p.x, p.z); if (g > p.y + .9 && g > .3) { p.x -= p.vx * dt * 1.5; p.z -= p.vz * dt * 1.5; g = groundH(p.x, p.z); }
  if (p.y > g + .02 || p.vy > 0) { p.vy -= 17 * dt; p.y += p.vy * dt; p.air = p.y > g + .12; if (p.y <= g) { p.y = g; p.vy = 0; p.air = false; } } else { p.y = damp(p.y, g, 25, dt); p.air = false; }
  p.spd = Math.hypot(p.vx, p.vz); p.ph += (p.spd > .1 ? p.spd * (p.spd > 3 ? 1.75 : 2.7) : 1) * dt; if (p.bump > 0) p.bump -= dt;
  p.punch = Math.max(0, p.punch - dt * 3.2); p.aim = Math.max(0, p.aim - dt);
}
export function steerPerson(p, tx, tz, v, dt) { const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1, a = Math.atan2(dx, dz); p.vx = damp(p.vx, dx / d * v, 9, dt); p.vz = damp(p.vz, dz / d * v, 9, dt); p.h = dampAng(p.h, a, 9, dt); return d; }
// pedestres dão a volta no quarteirão pela calçada
export function spawnPed(px, pz, cam) {
  for (let q = 0; q < 10; q++) {
    const beach = R() < .15, b = R.pick(blocks), e = 1.9, side = R.i(4), u = R(); let x = side === 0 ? b.x0 + e : side === 1 ? b.x1 - e : b.x0 + e + u * (b.x1 - b.x0 - 2 * e), z = side === 2 ? b.z0 + e : side === 3 ? b.z1 - e : b.z0 + e + u * (b.z1 - b.z0 - 2 * e); if (beach) { x = px + R.r(-90, 90); z = R.r(300.5, 330); if (x > 400 || x < -415) continue; }
    const d = Math.hypot(x - px, z - pz); if (d < 28 || d > 95) continue; const f = (x - px) * cam.x + (z - pz) * cam.z; if (f > d * .4 && d < 62) continue;
    return makePerson('ped', x, z, { b: beach ? null : b, side: 0, dir: R() < .5 ? 1 : -1, v: R.r(1.1, 1.8), cash: R.i(60) + 5, tx: x, tz: z });
  }
}
export function walkPed(p, dt) {
  if (p.st === 'idle') { p.vx = p.vz = 0; return; }
  const d = Math.hypot(p.tx - p.x, p.tz - p.z); p.t -= dt;
  if (d < 1 || p.t < 0 || p.bump > 0 && R() < .1) {
    p.t = 30; const b = p.b; if (!b) { p.tx = clamp(p.x + R.r(-30, 30), -412, 400); p.tz = R.r(300.5, 336); }
    else { const e = 1.9 + (p.id % 3) * .5, c = [[b.x0 + e, b.z0 + e], [b.x1 - e, b.z0 + e], [b.x1 - e, b.z1 - e], [b.x0 + e, b.z1 - e]]; let bi = 0, bd = 1e9; if (p.ci === undefined) { const dl = p.x - b.x0, dr = b.x1 - p.x, dt2 = p.z - b.z0, db = b.z1 - p.z, m = Math.min(dl, dr, dt2, db); bi = m === dt2 ? 0 : m === dr ? 1 : m === db ? 2 : 3; p.ci = p.dir > 0 ? (bi + 1) % 4 : bi; } else p.ci = (p.ci + p.dir + 4) % 4; [p.tx, p.tz] = c[p.ci]; }
  }
  steerPerson(p, p.tx, p.tz, p.v, dt);
}
