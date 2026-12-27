# Working agreement (read first, it is short)

You are one of many people building **Sal & Asfalto** at the same time in this same folder:
`/home/user/Horizon/sal-e-asfalto`. TypeScript, three.js r187, Rapier 0.21 (SIMD build), Vite, vitest. Read `docs/BIBLE.md` for the world and the look.

## Spend carefully
The account has a tight usage limit and you may be cut off at any moment. Read only what you need (search before opening big files, never print whole logs or large outputs), write whole files to disk early and often, keep the game loadable after every save, and take screenshots only when they will change a decision.

## Hard rules
1. **Original work only.** No names, characters, places, logos, interface looks, lettering, maps, missions, dialogue, lyrics or melodies from any existing game, film, song, brand or real person, and no lightly altered versions. Invent. Draw all art and synthesise all sound in code. No downloaded assets.
2. **Edit only the files you own** (listed in your task). Everything else is read-only. If a contract in `src/contracts` or something in `src/core` blocks you, work around it and write one file `docs/requests/<your-task-id>.md` saying what you need and why.
3. **Never** run git commands that change anything, `npm install`, `vite build`, or kill processes you did not start. Do not start your own dev server or browser: use the tools below. Do not start other agents.
4. Leave the tree working: your files must type-check and your tests pass when you finish. Half-written files hurt everyone, so save files whole.

## How the game is put together
- `src/contracts/*` are the shared interfaces. **Import types and registries from `../../contracts`.** Read the parts you use: comments there are binding (units, axes, signs).
- `src/systems/<name>/index.ts` or `src/content/<name>/index.ts` with `export default` a `GameSystem` (or an array) is loaded automatically. No list to edit. Content adds itself to a registry at import time: `vehicleSpecs.add({...})`.
- Get services in `init` or later with `ctx.get('vehicles')`; declare them in `requires`. Use `uses` + `ctx.tryGet` for optional ones, and keep working when they are missing: they may not be written yet.
- `src/core`: `math` (damp, headings, noise), `rng`, `coroutines`, `i18n` (`tr`, `LText`), `canvas` (`canvasTexture`), `registry`, `roadgraph`, `testing`.
- Axes: metres, y up, **models face +Z, their left is +X**, north is -Z, heading 0 = +Z. Cars drive on the right.
- The simulation runs at a fixed 60 Hz in `fixedUpdate`; draw-only work goes in `update`. Gameplay must not depend on `update`.

## Quality bar
- Must run **headless** (`ctx.headless`): no DOM, WebGL or audio there, but the same simulation. Skip visuals, never logic.
- Deterministic gameplay: `ctx.rng` (fork it: `ctx.rng.fork('myname')`) and `ctx.clock`. No `Math.random` or `Date` in simulation.
- Target 60 fps on a laptop and 30 on a mid-range phone: no allocation in per-step loops (reuse vectors), merge or instance geometry, share materials, use the LOD and quality settings. Whole-game budget at 'high': about 250 draw calls and 700k triangles; at 'low' 90 and 180k.
- Dispose what you create. Unsubscribe what you subscribe. Nothing may throw during updates.
- Player text always `{ pt, en }`, natural Brazilian Portuguese with accents. Names stay the same in both.
- Small clear functions, comments only for the why. No dead code, no TODOs left behind, no placeholder content.
- Make it feel finished: this is judged as a game, on look, feel and fun.

## Tools
- `node tools/check.mjs src/systems/yours` type-checks the project and shows only errors in your paths.
- `npx vitest run src/systems/yours` runs your tests. Put them beside your code as `*.test.ts`. Use `createTestGame({ only: ['yourSystem'] })` from `src/core/testing`: a headless game on a flat test city; `game.advance(seconds)` simulates. Omit `only` for the full real city. Test behaviour that matters (does the car stop, does the enemy lose you), a handful of strong tests, under 30 s in total.
- `node tools/shot.mjs --help` takes screenshots of the game or of a sandbox. **Look at the PNG with the Read tool**, judge it honestly and improve it. `--strip 9 --every 0.1` makes a contact sheet to judge motion. Write images to `.tmp/<your-task-id>/`. Browser windows are shared (3 for everyone) so you may wait a little; make each shot count and do not loop.
- A sandbox is `src/sandbox/<name>.ts` (see `types.ts`, `skeleton.ts`): a small scene to look at your own work without the whole city. Name it after your task.
- Skills with solid advice live in `/home/user/Horizon/.claude/skills/<name>/SKILL.md`; read the ones named in your task.
- For longer browser scripts import `withGame` from `tools/lib/browser.mjs`; keep the script in `.tmp/<your-task-id>/`.
- Errors in files you do not own are normal while others work. Ignore them unless they come from your code.

## When you finish
Reply in at most 150 words: what works, how you verified it (tests, which screenshots you looked at), known gaps, and anything others must know. No file lists, no praise.
