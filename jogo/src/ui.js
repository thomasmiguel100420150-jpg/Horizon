import { blocks, colliders, places, route, RX, RZ, PIER, SEA_Z } from './world.js';
import { LOOKS } from './people.js';
import { money, clamp } from './util.js';
export const $ = (s, r = document) => r.querySelector(s);
const X0 = -440, Z0 = -440, WW = 940, HH = 900, S = 1.3; let base;
const hex = n => '#' + n.toString(16).padStart(6, '0');
const KC = { parque: '#8cc665', praca: '#e2cfa2', campo: '#d9a066', porto: '#a7b2b8', ind: '#b4b7ae', morro: '#f0b98a', centro: '#d3dbe4', orla: '#f6e3bb', bairro: '#cfe0a8' };
export function initMap() {
  base = document.createElement('canvas'); base.width = WW * S; base.height = HH * S; const g = base.getContext('2d'); g.scale(S, S); g.translate(-X0, -Z0);
  g.fillStyle = '#1d6fc4'; g.fillRect(X0, Z0, WW, HH); g.fillStyle = '#5f9a56'; g.fillRect(X0, Z0, 847, 740); g.fillStyle = '#f2dca4'; g.fillRect(X0, 299, 847, SEA_Z - 299); g.fillStyle = '#b3b1a8'; g.fillRect(405, -424, 77, 796);
  g.fillStyle = '#4b5568'; g.fillRect(-407, -407, 814, 706); g.fillStyle = '#b08a5a'; g.fillRect(PIER.x0, SEA_Z, 14, PIER.z1 - SEA_Z);
  for (const b of blocks) { g.fillStyle = KC[b.kind]; g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); if (b.kind === 'parque') { g.fillStyle = '#2f8fc4'; g.beginPath(); g.ellipse((b.x0 + b.x1) / 2 - 34, (b.z0 + b.z1) / 2 - 20, 40, 13, 0, 0, 7); g.fill(); } }
  g.fillStyle = 'rgba(40,50,80,.24)'; for (const c of colliders) if (c.x1 - c.x0 > 1.5 && c.z1 - c.z0 > 1.5) g.fillRect(c.x0, c.z0, c.x1 - c.x0, c.z1 - c.z0);
}
const LBL = { garagem: ['F', '#ffc52e', '#0d1a38'], banco: ['B', '#1450b8', '#fff'], armas: ['N', '#e8432f', '#fff'], desmanche: ['D', '#3a3f45', '#ffc52e'], hospital: ['H', '#fff', '#e8432f'], delegacia: ['P', '#26324d', '#fff'] };
function icons(g, G, z, dot) {
  for (const id in LBL) { const p = places[id], [t, a, b] = LBL[id]; dot(p.x, p.zf, 8, a, t, b); }
  for (const p of Object.values(places)) if (p.rob) dot(p.x, p.zf, 5.5, p.cd > 0 ? '#8d95a5' : '#4fcf7c', '$', '#0d1a38');
  for (const c of G.cops()) dot(c.x, c.z, 4.5, Math.floor(G.time * 5) % 2 ? '#e8432f' : '#3b8bff');
  if (G.way) dot(G.way.x, G.way.z, 7, '#c03fd0', '', '');
  if (G.next) dot(G.next.x, G.next.z, 9, '#ffc52e', '!', '#0d1a38');
  for (const m of G.marks()) dot(m.x, m.z, 7, m.c ? (typeof m.c === 'number' ? hex(m.c) : m.c) : '#ffc52e', '', '');
}
export function drawMini(cv, G) {
  const g = cv.getContext('2d'), W = cv.width, p = G.pos(), k = G.p.car ? .72 : 1.05; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1d6fc4'; g.fillRect(0, 0, W, W);
  const a = G.cam.yaw + Math.PI, co = Math.cos(a), si = Math.sin(a), T = (x, z) => { const dx = (x - p.x) * k, dz = (z - p.z) * k; return [W / 2 + dx * co - dz * si, W / 2 + dx * si + dz * co]; };
  g.setTransform(co * k, si * k, -si * k, co * k, W / 2, W / 2); g.translate(-p.x, -p.z); g.fillStyle = '#5f9a56'; g.fillRect(-1200, -1200, 1607, 1500); g.drawImage(base, X0, Z0, WW, HH);
  if (G.gps?.length > 1) { g.lineWidth = 8; g.lineJoin = g.lineCap = 'round'; g.strokeStyle = G.gpsC; g.beginPath(); G.gps.forEach((q, i) => i ? g.lineTo(q.x, q.z) : g.moveTo(q.x, q.z)); g.stroke(); }
  if (G.stars() && !G.seen) { g.fillStyle = 'rgba(232,67,47,.24)'; g.beginPath(); g.arc(G.last.x, G.last.z, 80, 0, 7); g.fill(); }
  g.setTransform(1, 0, 0, 1, 0, 0); const R0 = W / 2 - 17; g.textAlign = 'center'; g.textBaseline = 'middle';
  icons(g, G, 1, (x, z, r, c, t, tc) => { let [u, v] = T(x, z), d = Math.hypot(u - W / 2, v - W / 2); const imp = r >= 7 && (c === '#ffc52e' || c === '#c03fd0' || !t); if (d > R0) { if (!imp && t !== '!') return; u = W / 2 + (u - W / 2) * R0 / d; v = W / 2 + (v - W / 2) * R0 / d; } r *= 1.75; g.fillStyle = c; g.strokeStyle = '#0d1a38'; g.lineWidth = 2.5; g.beginPath(); g.arc(u, v, r, 0, 7); g.fill(); g.stroke(); if (t) { g.fillStyle = tc; g.font = `900 ${r * 1.4}px Arial`; g.fillText(t, u, v + 1); } });
  const h = G.p.car ? G.p.car.h : G.p.h; g.translate(W / 2, W / 2); g.rotate(-(h - G.cam.yaw)); g.fillStyle = '#fff6e0'; g.strokeStyle = '#0d1a38'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -17); g.lineTo(12, 13); g.lineTo(0, 6); g.lineTo(-12, 13); g.closePath(); g.stroke(); g.fill();
}
const V = { x: 0, z: 0, k: 1 };
export function bigMap(w, G, onWay) {
  w.innerHTML = '<canvas></canvas><p>Toque no mapa pra marcar um destino</p>'; const cv = $('canvas', w), dpr = Math.min(devicePixelRatio, 2); let W, H; const p = G.pos(); V.x = p.x; V.z = p.z;
  const draw = () => {
    if (!cv.isConnected) return; W = w.clientWidth; H = w.clientHeight; if (cv.width !== Math.round(W * dpr)) { cv.width = W * dpr; cv.height = H * dpr; } const g = cv.getContext('2d'), k = V.k; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#1d6fc4'; g.fillRect(0, 0, W, H); const T = (x, z) => [W / 2 + (x - V.x) * k, H / 2 + (z - V.z) * k]; g.fillStyle = '#5f9a56'; g.fillRect(0, 0, ...T(407, 300).map(v => Math.max(0, v)));
    const [a, b] = T(X0, Z0); g.drawImage(base, a, b, WW * k, HH * k); if (G.gps?.length > 1) { g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = G.gpsC; g.beginPath(); G.gps.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...T(q.x, q.z))); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 15px "Barlow Semi Condensed",Arial'; g.lineWidth = 4; g.strokeStyle = 'rgba(255,246,224,.9)'; g.fillStyle = '#0d1a38'; for (const [t, x, z] of [['Morro do Girassol', -300, -260], ['Centro', 45, -60], ['Orla da Maré', 0, 240], ['Galpões', 295, -320], ['Porto Velho', 350, -120], ['Vila Ferreira', -50, -300], ['Parque da Lagoa', -200, 70], ['Praia Brava', -200, 325], ['Cais Leste', 444, 60]]) { const q = T(x, z); g.strokeText(t, ...q); g.fillText(t, ...q); }
    icons(g, G, 1, (x, z, r, c, t, tc) => { const [u, v] = T(x, z); r *= 1.25; g.fillStyle = c; g.strokeStyle = '#0d1a38'; g.lineWidth = 2; g.beginPath(); g.arc(u, v, r, 0, 7); g.fill(); g.stroke(); if (t) { g.fillStyle = tc; g.font = `900 ${r * 1.4}px Arial`; g.fillText(t, u, v + 1); } });
    const [u, v] = T(p.x, p.z), h = G.p.car ? G.p.car.h : G.p.h; g.save(); g.translate(u, v); g.rotate(Math.PI - h); g.fillStyle = '#fff6e0'; g.strokeStyle = '#0d1a38'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.stroke(); g.fill(); g.restore();
  };
  const P = new Map(); let mv = 0, pd = 0; V.k = clamp(Math.max(w.clientWidth / 900, w.clientHeight / 620), .5, 1.6);
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) mv = 0; else mv = 99; pd = 0; };
  cv.onpointermove = e => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) { mv += Math.abs(dx) + Math.abs(dy); V.x = clamp(V.x - dx / V.k, -430, 500); V.z = clamp(V.z - dy / V.k, -430, 430); } else { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pd) V.k = clamp(V.k * d / pd, .4, 3); pd = d; } draw(); };
  cv.onpointerup = cv.onpointercancel = e => { P.delete(e.pointerId); pd = 0; if (e.type === 'pointerup' && mv < 9 && !P.size) { const r = cv.getBoundingClientRect(); onWay(V.x + (e.clientX - r.left - W / 2) / V.k, V.z + (e.clientY - r.top - H / 2) / V.k); draw(); } };
  cv.onwheel = e => { V.k = clamp(V.k * (e.deltaY < 0 ? 1.15 : .87), .4, 3); draw(); }; draw(); new ResizeObserver(draw).observe(w); return draw;
}
const FACE = { Nina: ['nina', '#1f8f86'], Zulmira: ['zulmira', '#e8a51c'], Biel: ['biel', '#e8432f'], Nestor: ['nestor', '#6f9a54'], Brandt: [{ skin: 0xf0c8a0, hair: 0xc9c5bd, hs: 0, shirt: 0x1c2230, vest: 0xffffff }, '#5a6072'] };
export function face(n) { const [k, bg] = FACE[n], L = typeof k === 'string' ? LOOKS[k] : k, s = hex(L.skin), h = hex(L.hair), t = hex(L.shirt); return `<svg viewBox="0 0 62 62"><rect width="62" height="62" fill="${bg}"/>${L.hs === 1 ? `<path d="M13 28q0-20 18-20t18 20v22H13z" fill="${h}"/>` : ''}<path d="M8 62q2-15 23-15t23 15z" fill="${t}"/>${L.vest ? `<path d="M22 48l9 9 9-9 4 1-7 13H25l-7-13z" fill="${hex(L.vest)}"/>` : ''}<path d="M26 40h10v9l-5 4-5-4z" fill="${s}"/><path d="M18 25q0-12 13-12t13 12-4 14-9 6-9-6-4-14z" fill="${s}"/><path d="M23 28h4M35 28h4" stroke="#140c0a" stroke-width="3.2" stroke-linecap="round"/><path d="M21 23l7 .5M41 23l-7 .5" stroke="${h}" stroke-width="2"/><path d="M27 38q4 2.500 8 0" stroke="#8a4038" stroke-width="2" fill="none"/>${L.hs === 2 ? `<path d="M16 20q1-12 15-12t15 12z" fill="${h}"/><path d="M30 17h22v4H30z" fill="${h}"/>` : `<path d="M16 25q-1-16 15-16t15 16q-4-8-13-8-10 0-17 8z" fill="${h}"/>`}</svg>`; }
const I = { car: '<path d="M3 16v-4l3-6h12l3 6v4zM6 16v3M18 16v3M3 12h18"/>', hit: '<path d="M7 11V7a2 2 0 014 0V6a2 2 0 014 0v2a2 2 0 013 1v5a6 6 0 01-6 6 6 6 0 01-6-5z"/>', gun: '<path d="M3 7h17v4h-8l-1 3H8l-1 6H4l1-9H3z"/>', jump: '<path d="M12 20V5M6 11l6-6 6 6"/>', gas: '<path d="M12 20V6M6 12l6-7 6 7M6 19l6-7 6 7"/>', brk: '<path d="M12 4v14M6 12l6 7 6-7"/>', hand: '<circle cx="12" cy="12" r="8"/><path d="M12 8v5M12 16v.1"/>', act: '<path d="M12 3v11M12 19v.2"/>', wpn: '<path d="M4 9a8 8 0 0114-3l2 2M20 15a8 8 0 01-14 3l-2-2M20 4v4h-4M4 20v-4h4"/>', rad: '<rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l9-5M8 14h.1M13 12h5M13 16h5"/>', horn: '<path d="M4 10v4h4l7 5V5L8 10zM19 9q2 3 0 6"/>' };
export const icon = k => `<svg viewBox="0 0 24 24">${I[k]}</svg>`;
export { route, money };
