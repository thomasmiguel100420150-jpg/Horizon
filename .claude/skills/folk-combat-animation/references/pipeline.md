# The moveset pipeline (user: "this process seems to be pretty long ... establish some pipelines")

A new weapon set = one spec file + its key poses. No combat script is edited.

```
work folder: copy tools/posekit there (the skill copy rebuilds the colossal axe bit for bit)
py setpipe.py <set> build      run the generators, merge the clips
py setpipe.py <set> check      one PASS / FAIL (gate.py). Fix the poses until it passes
py setpipe.py <set> film       <set>_film.mp4 + <set>_sheet.png (3 Blenders side by side; run it in the background)
py setpipe.py <set> pack sh19  Keys, set module, weapon parts, manifest -> Downloads/model2/_swordpush (new tag every time)
_swordpush/copy.ps1            in the user's terminal tab: copies into the running Studio
TAG = "sh19" return loadstring(game:GetObjects("rbxasset://_swordtmp/SetInstallsh19.rbxm")[1].Source)()     Studio, Edit
```
`SetInstall` refuses in Play, checks every file's checksum, puts in the modules and the weapon, runs the whole rebuild chain (about 6 s) and
verifies every clip, HitTime and slash path. Result: ServerStorage attribute `SetInstall` = `ok ...` or `FAILED ...`. Set TAG with `setfenv` when the call runs inside `execute_luau`.
`py setpipe.py <set> all` = build + check + film and stops at the first failure.

## A new set, step by step
0. Read `making-a-set.md` (the thinking, worked through once) and `move-vocabulary.md` (what already exists).
1. Copy `set_spear.py` (one weapon) or `set_akimbo.py` (two) to `set_<name>.py`. Change NAME (= clip prefix), KEYS, the LUA module (row + moves), TOUR. `first` = next free move number.
2. Weapon: a module with `parts` and `CLOUD` (`titan.py`, `axe.py`, `gladius.py`). Model it blade up (+Y) around the point the hand holds = the origin. The part named `Handle` is the visible grip, any shape: SetInstall renames it `Grip` and makes its own invisible upright `Handle` at the origin (clips drive that frame). Cutting edges on +-Z; grip at the bottom of the shaft.
3. Poses: a generator. Newest engines, use these first: `spear.py` on `polearm.py` (long shaft, two hands), `katana.py` on `polearm.py` (two hands on a short grip), `akimbo_moves.py` on `akimbo.py` (two blades). Older: `titanaxe.py` / `greataxe.py` / `shortsword.py`. Clips needed: `<Name>1..n`, `<Name>H1..`, `<Name>Ready` (loop), idles, `Draw_<Name>` (SwapTime), `<Name>Carry`, `<Name>RunCarry` (arm + Handle only). Optional: `Walk`, `Run`, `Jump`, `LeapR/L`, `Fall`, `Land`, `LandRunR/L`, `Stop` (`titanmove.py` = `heavymove.py` with other numbers).
4. build, check, **`py twitch.py <set>_all.json` and `py wob.py ...` (does anything shake? idles and walk too)**, look at the poses, film, look at the sheet, pack, install, **run `tools/src/AttachCheck.lua` in Edit (is it held right in the game?)**, then `FreeTest` with `SET = "<Name>"` when the row has `air`.

Taken so far: moves 61-66 greataxe, 67-76 shortsword, 77-82 colossal axe, 83-91 akimbo, 92-100 spear, 101-110 katana (7 cuts + 3 heavies), **next 111**. Keys1-18 (katana spans Keys14-18), **next Keys19**. Push tag **next sh64**. (A set that grows past one Keys module takes the next number by itself.)

## Where a set lives in the game
One child ModuleScript `SwordSets.Set_<Name>`: `row` (speeds, carries, gait, air) and `moves` (one row per move: clip, damage, push, box {size, centre}, pause, shake, frame,
fx = base move whose effects it borrows, lands, zoom, smash = heavy hit sound, react = victim reaction, dir = fixed hit direction). `SwordSets` collects them in `S.moves[number]`;
SlashAuthor, HitAuthor, SwordServer, SwordCombat and SwordFX each have one line that reads it. To tune damage or feel, edit that module only (react / dir need HitAuthor.build()).
To remove a set: delete the module, its weapon and its Keys, rebuild.

## What the gate checks
| check | limit |
|---|---|
| cutting edge against the head's travel, hit -8..+4, while faster than 60 studs/s | 12 deg (`EDGE = False` in the spec for blunt weapons, `ONE_EDGE = 1` for one cutting side) |
| weapon in the body / frames with it in an arm | .125 studs / 2 |
| `SMOOTH = 1` in the spec (katana): weapon deep in an arm; nothing may jump from one frame to the next | .2 studs; see gate.py |
| weapon under the floor | -3.35; a slam may bury to -4.3 from the hit on, and the next cut may start buried |
| feet | -3.6 (knee bends push the soles in) |
| combo joins at CancelTime | .1 studs, 4 deg |
| loops, end on the stance | .03, .05 |
| two hands on one shaft (clips with an `hl` list): left fist off it / arm out of its socket | .25 / .4 studs (.45 with `SMOOTH`) |
Helpers: `where.py <set> <Clip>:a-b` = which body part the weapon is in, how deep, where on the shaft. `tip.py file.json <height> <Clip>:a-b` = path and speed of the point: a thrust may drift under about 1 stud sideways between launch and hit. `jk.py` = turn per frame. `movetable.py all.json <blade>` = the move-vocabulary row of every attack BEFORE installing; read its last column (top tip speed) as the snap check.
The gate does not see a thrust that slides sideways (the first spear lunge drifted 3 studs and passed): run `tip.py` on every thrust.
It has been seen to fail: a 40 degree roll on one clip gives three lines. It does not judge looks: always look at the sheet or the film.

## Edge first (user: "ensure axe hits always have the axe head pointing the right way")
- `edgefix.py in.json <head height>` adds a smooth roll about the haft (least squares: follows the travel where the head is fast, 0 at the start and from the cancel on). Contact alone is not enough: the approach was 25-85 degrees off while the hit frame was fine. Order for the greataxe: greataxe.py -> rf.py -> edgefix.py hset.json -> ex_hset.py.
- The one-sided axe (Axe / NAxe) gets the same solver inside `SlashAuthor.M.edge`. Its clips come from Keys, and `M.series` returned those before the edge step: the old fix had never run. It softens itself until no frame rolls over 16 degrees and the body clearance is no worse.
- Result in the place: Axe 0-3 deg through the live cut, greataxe and colossal axe <= 7 above 60 studs/s. Ninja axe NAxe2 / NAxe3 still 20-24 at one edge of the window (very fast, very short cuts).

## Struggling with a weapon (user: "more of a struggle to lift the axe")
- Stance: the head lies on the floor behind him, body upright, arm hanging. He never carries it, he drags it.
- The fight stays in the wind-up (a pull that does nothing, a lift that drops back, two pumps), but the blow itself must be new each time: see the next section.
- `shake()` = small tremble in the haft and arm while it hangs; the body moves first, the head answers late, then falls faster than he pushes.
- Hits at .73-1.78 s, full length 2.1-3.2 s. Low jump (4 studs), no flips (`ahead = {}`, `still = {}`), walk 5, run 10.
- Long heads swing under the floor between keys: `floorfix()` lifts the haft per frame, better than pushing the whole pose up.

## No two moves the same (user: "needs a completely new attack move set tho, can't be the same thing every time")
The first colossal axe set had six different wind-ups and only two blows: a right-to-left sweep and an overhead chop. From the camera that is one move. **Before posing, fill this table for the set AND put it next to the other sets with the same weapon type. No row may repeat a direction + height, or a body shape at the hit.**
| move | path of the weapon | height | body at the hit | comes from |
|---|---|---|---|---|
| Titan1 scoop | scrapes forward, rips straight up | floor to overhead | up on the toes | behind right |
| Titan2 scythe | left to right, backhand | shin | on one knee | topples down his left |
| Titan3 ram | straight ahead along the haft | hip | long lunge | two pumps at the hip, both hands |
| Titan4 vault | axe planted, does not move | chest | both boots forward, hanging off the haft | head stuck in the floor |
| TitanH1 tornado | clockwise, two turns, rising | low to high | leaning off it, then thrown open | walks round the axe first |
| TitanH2 turncoat | high left to low right | overhead to floor | knee down, after a leap | back turned on the target |
Other things to use: pommel or haft strikes, hooks and drags toward him, flat of the blade, throws, shoulder charges, counter-rotation, kicks off the weapon, hits from behind the back.
- A thrust or a kick has no cutting edge: list it in `NOEDGE` (generator and spec). In the spec also give `dir` (which way it knocks him), and `kick = height` for a boot (no blade arc, a ring of air).
- A thrust must not go through `whip()`: torso and arm get different timings and the point wanders off the line. Key the acceleration instead: 85% out at the hit, all the way out 3 frames later.
- `vault()`: weapon planted at a point, the top of the haft follows an arc, the arm reaches for it, the whole body makes up what the arm cannot, and the haft takes the last remainder.
- `hop()` = air.py's leap on a finished clip (crouch, parabola at G 80, landing).
- Tucked legs: never key a foot close to its own hip, the leg flips (73 degrees in one frame). Check turn per frame with `jk.py`: under about 35 for legs, 50 for a spinning blow.

## Two weapons (user: "akimbo short katanas, two blades both hands held backwards like the knife")
Example: `set_akimbo.py`, `akimbo.py` (engine), `akimbo_moves.py` (moves as key tables), `twinkatana.py`. Moves 83-91, Keys10-11, tag sh20.
- **Data.** Frames get a 9th part, `Handle2`. The weapon module lists the left blade as `Handle2` + parts named `L_*`. export, gate, tour, film and SetInstall handle it without a flag; `only` in a carry is then `'Handle,Handle2'`.
- **In the game.** SetInstall welds `L_*` to Handle2. `SwordServer.arm` clones the sword motor as `SwordMotor2` on the Left Arm and removes it on the next swap. `SlashAuthor` reads 8 parts per frame. `FX.trail` draws a second trail. Wind-up glint and the impact point still follow the right blade only.
- **Keys.** Per key: body channels + four directions, A / L = arms, B / K = blades (az, el in body space). `k(f, A, L)` without blades = lying back along the forearm. A cut is a `plane()` and angles in it: blade trails 110 behind the arm in the wind-up, 30-50 behind at the hit, passes it after. Reverse grip cutting outward or down: the blade leads by 25-55 instead.
- `mk()` then does, in this order: hips from the planted feet, shoulder slides out of the chest, flight on one parabola about the balance point, `clearb` (smallest turn of blade or arm out of the body, other arm and floor), `rollfix` (edge on the swing, least squares over the whole clip), exact join with the last cut's cancel pose.
- `hh=([right hits],[left hits])` when the hands alternate. The edge is only solved and checked around each hand's own hits. `l2` lower = the blade may roll faster between cuts in a flurry. `ga` = gravity of that flight (42 for the long drill, 110 normal).
- **Moves that only two blades can do**: scissor in, wings out, paddle wheel (alternate hands), both points out behind the back, parallel double line, double plunge, drill through the air, flurry + X, saw roll. Mirror symmetry reads best at the hit; between hits keep the hands on different jobs.
- A set can bring the unarmed jumps and flips along: `travel()` takes unarmed.py's clips, hangs a blade on each forearm and clears it. Cartwheels pass the blades under the feet: list them in `AIR` in the spec.
- Testing SwordFX in Edit: `require` may return an old SwordSets. Load the source with a `require` that clones first.

## Katana: the cut the user kept (2026-12-21, "katana 1 set 1 is best", sh59)
Set 1's first attack = `SWIPE` in `posekit/katana.py`: one forehand diagonal, one step, no spin. Copy its shape for new cuts.
- Keys (frame): 3 short cock-back to the right shoulder (blade az -96 el 22, arm -32), 6 coil (az -108 el 28), 10 hit (az 0 el 6, lean 15, one foot steps `RS1`), 13 follow on the left (az 100 el -14), 19 hold, 30 guard. Hips y -.55 to -.75, never deeper. Arm azimuth travels about 80 deg with the blade (a still arm = a wrist flick).
- `strike.py` for it: wind .95, hang .1. Hit 0.2 s, cancel 0.38 s. The stance openers use `SWIPE_OPEN` (13-frame hit, wind .62): they cannot take the short coil.
- The gate's "edge off the swing" on this clip is the cock-back (edge trails while drawing back). Measure the angle per frame: 0 deg from 2 frames before the hit = fine.
- Trail: on 5 frames before the hit, off 6 after. A later off draws the pull-back as a hook.
- `rb.sh` = full rebuild (9 min); `rb.sh post` = retiming only (strike.py), keys unchanged. `katana_v4.json` is an input of the build.

## What the user rejected (katana, same work)
- Spins: any spin that cuts at the start; slow spins; spins in general lost to the straight cut.
- Deep crouches held through a whole attack; quick back-to-back foot steps; straight-down chops and inside slashes.
- Big camera effects (air crescent, zoom, hard impact frame, strong shake).
- A whole second set of alternating sweeps and spins built from one generator: read as repetitive and weak. Hand-key one cut, get it approved, then grow.

## Normal sword (Slash1-5, Heavy1-4): `posekit/swordpolish.py` (2026-12-21)
Overrides those 9 rows of `moves.py` and solves only them in ~3 s: `py swordpolish.py` → `sword_new.json`. `cut(s, tau, lift, w,o,h,f,c,n)`: s -1 forehand / +1 backhand, tau + down - up, alternating so each cut feeds the next. Then export the rows (`export.py` on sword_new.json) and replace only those lines in `SlashAuthor.Keys1`, run the four authors. Stills: `py swstills.py out Slash1:12:20`.
