#!/usr/bin/env node
// Screenshot of the game or a sandbox. See usage below.
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmp, withGame } from './lib/browser.mjs';

const usage = `node tools/shot.mjs --out FILE.png [options]
  --sandbox NAME        src/sandbox/NAME.ts in place of the full game
  --only a,b            load only these systems (and what they require); add --flat for the flat world
  --view x,y,z,lx,ly,lz[,fov]   fixed camera; omit to use the game camera
  --at x,z[,heading]    teleport the player first (full game)
  --advance S           simulate S seconds before drawing (default 0.5)
  --hours H --weather K clear|cloudy|overcast|rain|storm|fog|haze
  --q low|medium|high|ultra     default high
  --size WxH            default 960x540
  --strip N --every S   contact sheet of N frames, S seconds apart (default 0.1): use it to judge motion
  --p key=value         extra URL parameter (repeatable)
  --eval "JS"           run in the page before drawing; __game and __api are available
  --live S              real-time loop for S seconds in place of stepping`;
const args = process.argv.slice(2);
const opt = {}; const extra = {};
for (let i = 0; i < args.length; i++) {
  const k = args[i].replace(/^--/, '');
  if (k === 'help') { console.log(usage); process.exit(0); }
  if (k === 'flat') { extra.flat = '1'; continue; }
  const v = args[++i];
  if (k === 'p') { const [a, ...b] = v.split('='); extra[a] = b.join('='); } else opt[k] = v;
}
if (!opt.out) { console.error(usage); process.exit(2); }
const nums = (s) => s.split(',').map(Number);
const params = { ...extra, q: opt.q ?? 'high' };
if (opt.sandbox) params.sandbox = opt.sandbox;
if (opt.only) params.only = opt.only;
const size = opt.size ? opt.size.split('x').map(Number) : [960, 540];
const t0 = Date.now();
await withGame({ params, size, live: !!opt.live }, async (g) => {
  await g.run(({ hours, weather, at }) => {
    const c = window.__game;
    if (hours) { c.tryGet('time')?.set(+hours); c.tryGet('time')?.freeze(true); }
    if (weather) c.tryGet('weather')?.set(weather, 0);
    if (at) c.tryGet('player')?.teleport({ x: at[0], y: c.get('world').surfaceHeight(at[0], 500, at[1]), z: at[1] }, at[2] ?? 0);
  }, { hours: opt.hours, weather: opt.weather, at: opt.at ? nums(opt.at) : null });
  if (opt.view) await g.view(nums(opt.view));
  if (opt.eval) console.log('eval:', JSON.stringify(await g.page.evaluate(opt.eval)));
  if (opt.live) await g.page.waitForTimeout(Number(opt.live) * 1000);
  else await g.advance(Number(opt.advance ?? 0.5));
  const n = Number(opt.strip ?? 0);
  if (n > 1) {
    const dir = fs.mkdtempSync(path.join(tmp, 'strip-'));
    for (let i = 0; i < n; i++) { await g.shot(path.join(dir, `${String(i).padStart(3, '0')}.png`)); await g.advance(Number(opt.every ?? 0.1)); }
    const cols = Math.ceil(Math.sqrt(n)); const rows = Math.ceil(n / cols);
    fs.mkdirSync(path.dirname(path.resolve(opt.out)), { recursive: true });
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(dir, '%03d.png'), '-vf', `scale=${Math.min(size[0], Math.floor(1600 / cols))}:-2,tile=${cols}x${rows}:padding=4`, '-frames:v', '1', opt.out]);
    fs.rmSync(dir, { recursive: true, force: true });
  } else await g.shot(opt.out);
  console.log('stats:', JSON.stringify(await g.stats()));
  const errors = await g.errors();
  console.log(errors.length ? `ERRORS (${errors.length}):\n  ${errors.slice(0, 20).join('\n  ')}` : 'no errors');
});
console.log(`${opt.out}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(0);
