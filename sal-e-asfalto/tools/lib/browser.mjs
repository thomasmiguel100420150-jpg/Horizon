// Shared browser access for screenshots and playtests. Only a few Chromium windows may run at once on
// this machine, so everything goes through withGame(), which waits for a free slot.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const tmp = path.join(root, '.tmp');
const PORT = 5173;
const SLOTS = Number(process.env.SAL_SLOTS ?? 3);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

const lock = async (name, waitMs = 15 * 60_000) => {
  const dir = path.join(tmp, 'locks');
  fs.mkdirSync(dir, { recursive: true });
  const names = Array.isArray(name) ? name : [name];
  const t0 = Date.now();
  for (;;) {
    for (const n of names) {
      const file = path.join(dir, n);
      try {
        fs.writeFileSync(file, String(process.pid), { flag: 'wx' });
        const release = () => { try { if (fs.readFileSync(file, 'utf8') === String(process.pid)) fs.unlinkSync(file); } catch { /* gone */ } };
        process.once('exit', release);
        return release;
      } catch {
        try { const pid = Number(fs.readFileSync(file, 'utf8')); if (pid && !alive(pid)) fs.unlinkSync(file); } catch { /* raced */ }
      }
    }
    if (Date.now() - t0 > waitMs) throw new Error(`Timed out waiting for ${names[0]}`);
    await sleep(400 + Math.random() * 400);
  }
};
const up = async () => { try { return (await fetch(`http://127.0.0.1:${PORT}/index.html`, { signal: AbortSignal.timeout(4000) })).ok; } catch { return false; } };

/** Starts the shared dev server if nobody did. */
export const ensureServer = async () => {
  if (await up()) return;
  const release = await lock('server');
  try {
    if (await up()) return;
    const log = fs.openSync(path.join(tmp, 'vite.log'), 'a');
    spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
      { cwd: root, detached: true, stdio: ['ignore', log, log] }).unref();
    for (let i = 0; i < 60; i++) { await sleep(500); if (await up()) return; }
    throw new Error('Dev server did not start, see .tmp/vite.log');
  } finally { release(); }
};

/**
 * Opens the game and runs fn. Example:
 *   await withGame({ params: { sandbox: 'cars' }, size: [960, 540] }, async (g) => {
 *     await g.advance(2); await g.view([10, 4, 10, 0, 1, 0]); await g.shot('/abs/out.png');
 *   });
 * params: URL parameters. test=1 is added unless live is true (live = real time loop and real input).
 */
export const withGame = async (opts, fn) => {
  const { params = {}, size = [960, 540], live = false, touch = false, url, timeout = 240_000, dpr = 1 } = opts;
  if (!url) await ensureServer();
  const release = await lock(Array.from({ length: SLOTS }, (_, i) => `chromium-${i}`));
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const problems = [];
  try {
    const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: dpr, hasTouch: touch, isMobile: touch, reducedMotion: opts.reducedMotion ?? 'no-preference' });
    const page = await context.newPage();
    page.setDefaultTimeout(timeout);
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 600)}`); });
    const q = new URLSearchParams({ ...(live ? {} : { test: '1' }), ...params });
    await page.goto(url ? `${url}${url.includes('?') ? '&' : '?'}${q}` : `http://127.0.0.1:${PORT}/?${q}`);
    await page.waitForFunction(() => window.__ready || window.__failed, null, { timeout });
    const failed = await page.evaluate(() => window.__failed);
    if (failed) throw new Error(`Game failed to start: ${failed}\n${problems.join('\n')}`);
    const g = {
      page, problems,
      /** Run code in the page: (arg) => ... with window.__api and window.__game. */
      run: (f, arg) => page.evaluate(f, arg),
      advance: (s) => page.evaluate((x) => window.__api.advance(x), s),
      view: (v) => page.evaluate((x) => window.__api.view(x), v),
      draw: () => page.evaluate(() => window.__api.draw()),
      shot: async (file) => {
        fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
        if (!live) await page.evaluate(() => { window.__api.draw(); });
        await page.screenshot({ path: file, timeout });
        return file;
      },
      stats: () => page.evaluate(() => window.__api.stats()),
      timings: () => page.evaluate(() => window.__api.timings()),
      errors: async () => [...(await page.evaluate(() => window.__api.errors().map((e) => `${e.where}: ${e.message} (×${e.count})`))), ...problems.filter((p) => !p.startsWith('console: ['))],
    };
    return await fn(g);
  } finally {
    await browser.close().catch(() => {});
    release();
  }
};
