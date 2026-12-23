# Tools: the real sources

Copies of the installed scripts of the R6 combat system (2026-12-16). Install path in brackets. SS = ServerStorage,
RS = ReplicatedStorage, SSS = ServerScriptService, SPS = StarterPlayer.StarterPlayerScripts.

## Edit-only authors (write clips; the game never runs them)
- `SlashAuthor.lua` [SS ModuleScript] - every melee clip, ready loops, idle tricks, carries, draws; `build()`, `paths()`.
- `HitAuthor.lua` [SS ModuleScript] - hit reactions → RS.HitAnims.
- `BowAxeAuthor.lua` [SS ModuleScript] - bow clips, axe throw / call / catch; needs SlashAuthor.
- `BowAxeModels.lua` [run once in Edit] - builds RS.SwordWeapons.Axe / Bow / Arrow from Parts.
- `ParkourAuthor.lua` [SS ModuleScript] - Pk* clips; `check()` against every set's carry and weapon.

Rebuild order (in a task.spawn, poll a status attribute):
`SlashAuthor.build()` → `RS.SlashPaths.Source = SlashAuthor.paths()` → `BowAxeAuthor.build()` → `HitAuthor.build()`; `ParkourAuthor.build()` any time.

## Runtime
- `SwordSets.lua` [RS ModuleScript] - the set list (moves, weapon, speeds, carry / ready / idle clips).
- `SwordServer.lua` [SSS Script] - swing validation, hit boxes, damage / push per move, set pick, weapon model swap. Remotes SwordSwing, SwordSetPick.
- `SwordCombat.lua` [SPS LocalScript] - input, combo buffering, clip playback, hit reactions on victims, hit pause, Juice event.
- `GaitPlayer.lua` [SPS LocalScript] - walk / run / ready loop / carries / idle tricks, WalkSpeed per set.
- `SwordSetPicker.lua` [SPS LocalScript] - set picker UI (Q / D-pad up), draw clip, swap flash.
- `BowAxeConfig.lua` [RS], `BowAxeServer.lua` [SSS], `BowAxeClient.lua` [SPS] - bow and axe; remote RS.BowAxe.
- `ParkourConfig.lua` [RS], `ParkourServer.lua` [SSS], `ParkourClient.lua` [SPS] - parkour; remote RS.Parkour.
- `SwordDash.lua` [SPS] - dash, double-jump flip, landing pose, parkour dust FX.
- `FreeMove.lua` [SPS LocalScript] - jumps, air flips, landings and their quiet VFX for sets with `free = true` (Unarmed).
- `AttachCheck.lua` [run in Edit, read only] - is every weapon held right in the game? Run after every install.
- `SoftFix.lua`, `FlowFix.lua`, `DragFix.lua`, `WorldSlash.lua` [run ONCE in Edit, already in Place1] - softer camera and longer ribbons, flow fixes, drag instead of hit pause for smooth sets.
- `MoveTable.lua` [run in Edit] - measures every attack clip, one line per move (references/move-vocabulary.md).
- `Keys10-11`, `Set_Akimbo`, `AkimboParts` = akimbo; `Keys12-13`, `Set_Spear`, `SpearParts` = spear; `Keys14-15`, `Set_Katana`, `KatanaParts` = katana.
- `Keys1-6.lua` [children of SS.SlashAuthor] - the posekit clips, packed by `posekit/ex_hset.py` (5 = shortsword, 6 = unarmed, the rest = re-posed moves of the other sets). The children must be named `Keys<n>`.
- `SwordFX.lua` [RS ModuleScript], `CombatCamera.lua` [SPS], `MotionBlur.lua` [SPS] - VFX / camera (owned by the VFX work; included because the
  combat scripts require SwordFX and fire CombatCamera.Kick). See the roblox-vfx skill.

Assets these expect in the place: `StarterPlayer.StarterCharacter` (R6, with Motor6D `SwordMotor` in the Right Arm, C0 (0,-0.9,0)),
`RS.SwordWeapons.<Weapon>` models (Parts welded to `Handle`; `None` = only an invisible Handle, for Unarmed), folders `RS.SwordAnims` / `RS.HitAnims`, ModuleScript `RS.SlashPaths`,
`workspace.SwordDummy` (R6, Humanoid attr Dummy = true) for tests.

## Harnesses (run with `TAG = "<tag>"; return loadstring(<source>)()` in Edit)
- `ParkourTest.lua` - real ParkourClient + ParkourServer, fake services and humanoid, test course; reads `_swordtmp/Parkour*<TAG>.rbxm`.
- `FreeTest.lua` - real FreeMove on a fake humanoid, 8 scenarios (jump, run, walk, leaps, flips, ledge, parkour takeover): clip log, top height, dust and wind counts. `SRC` = a source to test before installing, nil = live.
- `BowAxeLoopTest.lua`, `BowAxeServerTest.lua` - bow / axe client + server.

## Transfer
- `push.sh <tag> <File...>` (run from the folder that has `src/`) → `<Studio version>/content/_swordtmp/<File><tag>.rbxm` via `vfxstudy.py wrap`
  (copied from the roblox-vfx skill). Read in Studio with `game:GetObjects("rbxasset://_swordtmp/<File><tag>.rbxm")[1].Source`.

All copies match the live Place1 scripts of 2026-12-19 (byte checked). `QAMeasure.lua` / `QARaw.lua`
take globals `SRC` (rbxasset path of a pushed SlashAuthor, nil = live) and `LIST` (move names).

- `QACraft.lua`: craft scorer (references/craft.md). Globals `LIST` (nil = all moves), `SRC`. Prints per-move 9-check score and fails; ~60 s for all.
- `CraftSearch.lua`: greedy speed-triple search for re-cut moves (globals BASE source, MOVES {{name, variants}}, OUT status attr); returns picks. No tune: re-score with QACraft + QAMeasure before installing.
- `PunchSearch.lua`: picks M.PUNCH timings (hit on the speed peak + follow-through) on tuned clips. See craft.md, Fix round 2.
- Pushing files: this app can see a private copy of AppData\Local\Roblox. If GetObjects says "Unable to load", copy the .rbxm files into the running Studio's content/_swordtmp from the user's terminal, not from the sandboxed shell.
- `ShortParts.lua`: the shortsword, same format (plus an upright Handle block, see weighted-swings.md section 8).
- `AxeParts.lua`: the greataxe as a part list `{name, shape, {size}, {12 CFrame numbers}, {r,g,b}, material}`; build each as a Part / WedgePart welded to `Handle` (references/weighted-swings.md, 7).
- Reading big sources back out of Studio: base64 the Source with EncodingService, return it in slices of about 96,000 characters (results are cut near 100k), join, compare length and a checksum.

## Pipeline (references/pipeline.md)
- `posekit/setpipe.py` + `set_<name>.py` (spec; `set_spear.py` is the example), `gate.py` (pass / fail), `where.py` / `tip.py` / `jk.py` (find the frame), `wob.py` (shake per joint), `silk.py` (smoothing pass), `post.py` (silk + loops on finished poses), `strike.py` (last pass: cut speed, hang, body clock), `twitch.py` / `rolls.py` / `sp.py` / `breath.py` (find the twitch), `armchk.py` (weapon in the right forearm), `tour.py` (film order), `edgefix.py` / `edge.py` (edge leads), `SetInstall.lua` (Studio side).
- `Set_Titan.lua` [child of RS.SwordSets], `Keys8-9.lua` [children of SS.SlashAuthor], `TitanParts.lua`: the packed colossal axe. `Keys4.lua` = greataxe with the edge fix.
- In step with the place (checksums matched): SwordSets, SwordServer, SwordCombat, SwordFX, HitAuthor, FreeMove, SlashAuthor.

## Newest work (2026-12)
- `posekit/katana.py` + `strike.py` + `set_katana.py`, `rb.sh` (~9 min): katana, see references/katana.md.
- `posekit/swordpolish.py`, `swstills.py` (~3 s): normal sword, see references/sword.md.
- Checks: `em.py` (edge angle per frame), `bodyscan.py`, `steps2.py` (foot lifts), `az.py`, `meas.py`, `path.py`, `stills.py`.

## Portable tools (start here on another machine)
`posekit/doctor.py` setup check · `posekit/newmove.py` new-move template · `posekit/to_roblox.py` clips JSON → paste-in Luau ·
`posekit/render_moves.py` GIF + sheet · `posekit/catalog.py` rebuild references/catalog.md · `posekit/gif_frames.py` split a reference ·
`runtime/` test motor and playback scripts.
