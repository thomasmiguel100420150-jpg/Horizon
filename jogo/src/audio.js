// Som 100% sintetizado: motor, sirene, batidas e três rádios com música gerada na hora.
import { clamp, rng } from './util.js';
let A, master, sfx, mus, eng, sir, skid, noiseBuf, amb;
export const RADIOS = ['Rádio Maresia', 'Grave 90', 'Sertão Digital', 'Desligado'];
export const audio = { station: 0, on: false, vol: 1, mvol: 1 };
const N = (type, f, g, dest) => { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.value = f; v.gain.value = g; o.connect(v).connect(dest); o.start(); return { o, v }; };
export function initAudio() {
  if (A) { A.resume(); return; } const X = window.AudioContext || window.webkitAudioContext; if (!X) return; A = new X(); A.resume();
  master = A.createDynamicsCompressor(); const out = A.createGain(); out.gain.value = .8; master.connect(out).connect(A.destination); audio.out = out; sfx = A.createGain(); sfx.connect(master); mus = A.createGain(); mus.gain.value = 0; mus.connect(master);
  noiseBuf = A.createBuffer(1, A.sampleRate, A.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const lp = A.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; const ev = A.createGain(); ev.gain.value = 0; lp.connect(ev).connect(sfx); eng = { a: N('sawtooth', 50, .5, lp), b: N('square', 25, .35, lp), lp, v: ev };
  const sv = A.createGain(); sv.gain.value = 0; sv.connect(sfx); const so = N('triangle', 700, .5, sv), lfo = N('sine', .55, 260, so.o.frequency); sir = { v: sv, lfo };
  const loop = (f, q, type) => { const s = A.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = A.createGain(); v.gain.value = 0; s.connect(b).connect(v).connect(sfx); s.start(); return { v, b }; }; skid = loop(1500, 3, 'bandpass'); amb = loop(420, .4, 'lowpass');
  audio.on = true;
}
const set = (p, v, t = .06) => p.setTargetAtTime(v, A.currentTime, t);
export function audioFrame(s) { // {car,speed,max,thr,slip,siren,seaDist,paused}
  if (!A) return; const q = s.paused ? 0 : 1; audio.out.gain.value = .8 * audio.vol;
  if (s.car) { const r = clamp(Math.abs(s.speed) / s.max, 0, 1.1), g = r * 4.2 % 1, f = 42 + r * 62 + g * 34 + s.thr * 9; set(eng.a.o.frequency, f * s.pitch); set(eng.b.o.frequency, f * s.pitch / 2); set(eng.lp.frequency, 320 + s.thr * 700 + r * 900); set(eng.v.gain, (.09 + .07 * Math.abs(s.thr)) * q); } else set(eng.v.gain, 0);
  set(skid.v.gain, s.car && s.slip > 3.5 ? clamp((s.slip - 3) * .03, 0, .16) * q : 0); set(sir.v.gain, clamp(s.siren, 0, 1) * .13 * q, .2); set(amb.v.gain, clamp(1 - s.sea / 130, .05, 1) * .1 * q, .5);
  set(mus.gain, s.car && audio.station < 3 && !s.paused ? .34 * audio.mvol : 0, .15); if (s.car) sched();
}
function nz(t, dur, f, g, type = 'lowpass', dest = sfx, q = 1) { const s = A.createBufferSource(); s.buffer = noiseBuf; const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const v = A.createGain(); v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b).connect(v).connect(dest); s.start(t, Math.random() * .5, dur + .05); }
function tone(t, f, dur, g, type = 'triangle', dest = sfx, f1) { const o = A.createOscillator(), v = A.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); v.gain.setValueAtTime(.0001, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(v).connect(dest); o.start(t); o.stop(t + dur + .03); }
export function play(id, g = 1) {
  if (!A || g < .02) return; const t = A.currentTime;
  ({
    crash: () => { nz(t, .35, 900, .5 * g); nz(t, .12, 3500, .22 * g, 'highpass'); tone(t, 110, .2, .4 * g, 'sine', sfx, 45); }, bump: () => tone(t, 90, .13, .3 * g, 'sine', sfx, 50),
    shot: () => { nz(t, .16, 2600, .4 * g); tone(t, 220, .09, .35 * g, 'square', sfx, 60); }, punch: () => { nz(t, .09, 700, .5 * g); tone(t, 150, .1, .35 * g, 'sine', sfx, 60); }, swing: () => nz(t, .12, 1200, .1 * g, 'bandpass'),
    boom: () => { nz(t, 1.3, 420, 1 * g); tone(t, 90, .8, .8 * g, 'sine', sfx, 28); }, cash: () => { tone(t, 1050, .09, .16 * g); tone(t + .07, 1570, .2, .16 * g); }, tick: () => tone(t, 880, .05, .1 * g, 'square'),
    ok: () => [523, 659, 784, 1047].forEach((f, i) => tone(t + i * .1, f, .32, .17 * g)), fail: () => [392, 330, 247].forEach((f, i) => tone(t + i * .17, f, .4, .18 * g, 'sawtooth')), star: () => { tone(t, 620, .12, .14 * g, 'square'); tone(t + .13, 830, .16, .14 * g, 'square'); },
    door: () => { nz(t, .1, 500, .4 * g); tone(t + .05, 130, .08, .25 * g, 'sine'); }, horn: () => { tone(t, 392, .4, .14 * g, 'sawtooth'); tone(t, 494, .4, .14 * g, 'sawtooth'); }, alarm: () => { for (let i = 0; i < 6; i++) tone(t + i * .24, i % 2 ? 900 : 1200, .2, .08 * g, 'square'); }, jump: () => nz(t, .08, 900, .1 * g), ui: () => tone(t, 700, .05, .09 * g)
  })[id]?.();
}
let next = 0, step = 0; const mr = rng(5);
export const nextStation = () => { audio.station = (audio.station + 1) % 4; step = 0; return RADIOS[audio.station]; };
const hz = n => 440 * 2 ** ((n - 69) / 12);
function sched() {
  if (audio.station > 2) return; const S = audio.station, bpm = [104, 126, 142][S], q = 60 / bpm / 4; if (next < A.currentTime) next = A.currentTime + .05;
  while (next < A.currentTime + .18) {
    const t = next, s = step % 16, bar = Math.floor(step / 16) % 8, m = mus;
    if (S === 0) { const ch = [[57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65], [60, 64, 67, 71]][bar % 4]; if ([0, 3, 6, 10, 13].includes(s)) ch.forEach(n => tone(t, hz(n), .2, .08, 'triangle', m)); if ([0, 6, 8, 14].includes(s)) tone(t, hz(ch[s % 8 ? 2 : 0] - 24), .3, .32, 'sine', m); nz(t, .03, 7000, s % 4 === 2 ? .1 : .045, 'highpass', m); if ([3, 6, 12].includes(s)) tone(t, 780, .04, .1, 'square', m); if (bar > 3 && s % 2 === 0 && mr() < .5) tone(t, hz(mr.pick([69, 72, 74, 76, 79, 81])), .28, .12, 'sine', m); }
    if (S === 1) { if (s % 4 === 0) tone(t, 130, .22, .6, 'sine', m, 40); if (s === 4 || s === 12) nz(t, .14, 1800, .28, 'bandpass', m, .6); if (s % 2) nz(t, .03, 8000, .09, 'highpass', m); const b = [33, 33, 36, 31][bar % 4]; if ([0, 3, 6, 8, 11, 14].includes(s)) tone(t, hz(b + (s === 11 ? 12 : 0)), .15, .24, 'sawtooth', m); if (bar % 4 > 1 && [0, 2, 5, 7, 10, 13].includes(s)) tone(t, hz(b + 36 + [0, 3, 7, 10, 12, 7][s % 6]), .1, .07, 'square', m); }
    if (S === 2) { if ([0, 6, 8].includes(s)) tone(t, 95, .2, .5, 'sine', m, 48); if (s === 4 || s === 12 || s === 14) nz(t, .06, 3200, .16, 'bandpass', m, 2); if (s % 2 === 0) tone(t, s % 4 ? 3100 : 4100, .05, .05, 'triangle', m); const r = [50, 50, 48, 45][bar % 4], sc = [0, 2, 4, 6, 7, 9, 10, 12]; if (s % 8 === 0) tone(t, hz(r - 12), .32, .25, 'triangle', m); if (mr() < (s % 2 ? .3 : .75)) { const f = hz(r + 12 + sc[(step * 3 + bar * 2 + (mr() < .3 ? 1 : 0)) % 8]); tone(t, f, .16, .09, 'sawtooth', m); tone(t, f * 1.006, .16, .06, 'square', m); } }
    next += q; step++;
  }
}
