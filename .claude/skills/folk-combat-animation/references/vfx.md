# Combat VFX: SwordFX, CombatCamera, SwordDash (the VFX side of the moveset)

How the effects are built, how they stay in sync with clips that keep being re-cut, the numbers the user approved, and the bugs
that shipped (cause + fix). Read [runtime-and-vfx.md](runtime-and-vfx.md) first for the attribute contract and cancel rules.

## Files and ownership

| Piece | Where | Job |
|---|---|---|
| `SwordFX` | ReplicatedStorage ModuleScript | blade trails, air arcs, whooshes, hit sparks, slams / ground cracks, wind-up glints, thrust spear, idle trick trails |
| `SlashPaths` | ReplicatedStorage ModuleScript | baked blade-tip path per move (`P[n]` rows `{t, tip, dir}` in root space), trick paths `P.T[n]`, idle trick paths `P.I[name]`; rebuilt by the animation side after every clip change |
| `SwordCombat` | StarterPlayerScripts | calls `FX.swing / hit / hitFrame / trail / tricks`, owns the impact frame, speed lines, FOV punch, `FX.onSlam` |
| `CombatCamera` | StarterPlayerScripts | follow cam, lock-on, wall spherecast, shake via a `Kick` BindableEvent |
| `SwordDash` | StarterPlayerScripts | V / B dash, double-jump cork flip, jump / landing poses, parkour dust |
| `GaitPlayer`, `BowAxeClient` | StarterPlayerScripts | call `FX.tricks` for idles; the axe draws its own trail through `FX.trail(c, 1, life)` |

All of it is client-side. The server never draws; it validates and relays (see runtime-and-vfx.md).

## Move numbers, sets and the base twin

- `FX.NAMES` = the 23 base cuts (Slash1..5, Heavy1..4, Great1..4, GreatH1..2, Swift1..5, SwiftH1..3). Keep it at 23; SwordCombat
  no longer relies on its length. Axe 24-29 and bow 30 are drawn by BowAxeClient.
- TOTAL SET 2 (ninja package) = base + 30 (31..59). `FX.clip(n)` = `"N" .. NAMES[n - 30]` for n > 30.
- Split every per-move lookup into two keys:
  - **real n**: TIMING (knots / `SlashPaths` / tricks cache / `endTime` / `hitFrame`) and COLOUR (`BODY[n]`, `EDGE[n]`).
  - **behaviour twin `b = base(n)`**: size, sound family, arc / slam / dust / thrust branches inside `hit`, `slam`, `swing`, `tricks`,
    `windUp`. `FX.base` is exported.
- Set 2 got completely new motions ("set 2 needs completely diff animations from set 1"), so `base(n)` is NOT `n - 30`. It is a hand
  map `TWIN[n]` to the base move whose effects match the NEW motion, inside the same weapon family so size and sounds stay right:
  - sword: 31 rising cut -> 1, 32 spin -> 2, 33 drop chop -> 3, 34 pair -> 4, 35 iai flash -> 4 (arc, never a slam), 36 rising
    dragon -> 8 (RISE floor burst), 37 whirlwind -> 7 (REAP ground shock), 38 somersault chop -> 6, 39 thousand cuts -> 4
  - greatsword: 40-42 -> 10-12, 43 -> 12, 44 whirlwind -> 14 (ground shock), 45 heavy pair -> 12
  - dagger: 46-49 -> 16-19, 50 rising dragon -> 17 (no flip sounds), 51 / 52 -> 21, 53 iai -> 19
  - axe 54-59: `n - 30` (unused by SwordFX).
  When the animation side changes what a move IS, update TWIN. A changed timing never needs a TWIN edit.
- Default rows: `BODY`, `EDGE` and `LIFE` have `__index` fallbacks (`HUE` / `HOT` / 0.3 s). A move with no row draws in the default
  colour and fade instead of erroring. Keep the fallbacks: every new move number used to crash a frame-loop (see the bugs below).

## Sync to the clips (never hard-code times)

- The blade path comes from `SlashPaths`. `knots(n)` resamples `P[n]` to evenly spaced knots (one per ~2.6 studs, 5-20), so the
  shortest knot gap in TIME = the blade at full speed. Base moves use that fastest-knot midpoint as `hit`.
- Set 2 reads the clip's own attributes instead: `hitsOf(n)` reads `SwordAnims.<clip>.HitTimes` ("0.317,0.650") or `HitTime`,
  cached per n. `hit = hits[1]`; each extra hit gets its own whoosh (HISS + BODY_AIR, pitch climbing 0.05 per hit).
- Slams: `LANDS = {36, 38, 50}`, and the slam fires on the clip's LAST hit time. The closure stays alive until
  `max(path end, slamAt)`. The hard-coded `SLAM_AT[50] = 0.62` broke twice (the move was re-cut, and its path ended at 0.40 s,
  before the landing), which is why the rule is "last clip hit", not a number.
- `CancelTime` is not read by SwordFX. Cancels reach it through the `clock` closure: SwordCombat passes
  `function() return swingId == id and track.IsPlaying and track.TimePosition or nil end`. Nil = cancelled: queued sounds that had
  not started are destroyed, the trail stops sampling and fades from where it was. A dash bumps `swingId`, so a dash-cancelled cut
  stops drawing at once, and the server drops its pending hits, so no `hit` event follows.
- Only the real clip time drives anything. Never add your own timers for hit FX; SwordCombat calls `FX.hit` when the server
  confirms the hit.

## SwordFX layers per swing (anime, one colour)

Every bright layer has a black INK twin under it (same shape, 1.3-1.45x wider, Brightness 0), then the colour body, then a thin
white-hot core.
- **Trail** (`FX.trail`): beam ribbon off the blade span (guard -> tip along the Handle's Y), sampled every frame while the clip runs,
  then hangs in the world and fades over `LIFE[n] * 0.8`.
- **Air arc** (`stroke` / `airArc`): a 3-layer FaceCamera beam stroke of cut air thrown past the tip at the fastest knot. Ink 1.45x,
  body LE 1 / Br 3, core 0.35x / Br 8. Only on big moves (base 4-9, greatsword 13-15, dagger 20-23; not the thrust).
- **Hit** (`FX.hit`, budget 3 full hits per 0.06 s): crescent slash mark (a crossing second mark 0.045 s later when big >= 1.5),
  camera-facing shock ring with a longer-lived black twin, zip streaks (Speed 260-480, Drag 25, life 0.07-0.13), sparks with gravity,
  ink sparks, a hot frame light (Br 4 + 3*big, Range 9 + 5*big, 0.22 s).
- **Slam** (`FX.slam`): 7 jagged cracks (10 on a split), each 3-4 tapering, flush ink SmoothPlastic segments. Only the first
  segment gets a thin hot seam that cools in 0.35 s. A split adds one 8-segment crack along the facing with the seam racing along it.
  Rocks 0.7x and 25% darker, flash light Br 5 / 3.5. The user rejected "neon sticks": no glowing radial bars, light pillars or black
  ground rings.
- **Wind-up glint** (`windUp`): particles pulled onto the blade, then a star glint at the tip before a heavy lands.
- **Thrust** (`pierce`): neon needle + see-through shell along the point; the thrust draws no trail.

## Screen and camera

- **Impact frame** (SwordCombat `impactFrame`): NOIR ONLY (user: "impact frames should only be noir"). Saturation -1, one white
  burn-out beat, then an ink beat. Victims get a Highlight (max 6): white fill with a black outline, then flipped to black fill with a
  white outline. A `frameBusy` guard stops overlaps. Fired from `FX.onSlam(who, n)` and on heavy hits.
- **Speed lines**: 30 pooled Frames in a ScreenGui, on slams and on hits with shake >= 0.55.
- **FOV punch** on each landed hit, skipped while a heavy's zoom runs (`heavyZoomUntil`). Heavies zoom -7 over 0.8 x HitTime,
  snap +9 at HitTime - 0.05, back over 0.45 s.
- **CombatCamera**: soft follow (FOLLOW 13, LAG_MAX 1.6); lock-on T / MMB / R3 (yaw rate 3.2, pitch 1.8, aims at the body, backs off
  up to 3.5 studs, shoulder offset (1.6, 0.45, 0)); spherecast r 0.45 from the head for walls. Shake = trauma² noise (rot
  (1.3, 1.7, 1.1) deg, pos 0.18, freq 19, decay 1.9), driven by `Kick:Fire(trauma, punch)`; punch > 0 pushes in, < 0 pulls back,
  the bigger absolute value wins. A clean frame is restored at RenderPriority.First, so the shake never drifts the look. Player attrs
  `CombatCam = false` (all off) and `CamShake = false` (shake off).
- **MotionBlur**: StarterPlayerScripts.MotionBlur is DISABLED by the user. Leave it off.

## SwordDash (movement VFX)

- Dash V / ButtonB: 105 -> 32 studs/s over 0.2 s, carry 0.45, cooldown 0.6, one air dash. 24 deg lean (RootJoint C0; the base C0 is
  kept in attr `DashC0`), runtime R6 pose (the sword arm is never posed, so the blade stays in hand). Effects were toned down after "the
  dash effect less visually annoying": 3 ghosts at T 0.62, leg trails only, one ring, 5 streaks, FOV +5, Blur 2,
  `Kick(0.1, -0.35)`, whoosh 9120742716 from 0.07 s.
- Double jump: a cork flip (eased full front flip + a full twist about the body axis, 0.56 s), lift 56 up, a 26 steer minimum, 50%
  hang for 0.32 s, air rings, limb spiral trails. A dash cuts a flip short.
- Jump: knee-drive pose 0.32 s + puff. Landing: squat pose, weight 0.55-1 by drop size, + puff. Skipped on `HardFall` (parkour rolls).
- Parkour dust watches `Parkour` AND `Balance` (perch / ledgerun live on Balance) with one counter per attribute, so clearing one
  never stops the other's loop:
  - land / roll: radial dust, 30 / 20 puffs at size 6.5 / 5, + a slow billow, + a colour floor ring, + a camera kick
  - slide: scuff + sparks every 0.05 s
  - wallrun: wall-dust streak every 0.05 s
  - cling: a wall puff
  - perch: a foot puff
  - ledgerun: a light foot trail every 0.08 s
  - walljump: `ParkourReset` -> a wall ring + puff
  The parkour client must keep setting `ParkourReset` on every wall jump.

## The user's style rules (keep these)

- Anime, ONE colour per weapon set: ink twin + colour body + white-hot core. Set 1: blue sword, heavy hue for greatsword (10-15),
  swift hue for dagger (16-23). Set 2: one teal ninja tint (0, 215, 185) / white-hot (225, 255, 248) for every weapon.
- Impact frames: noir only.
- Ground breaks: dark jagged cracks, not glowing sticks.
- Dash: dramatic, but not "visually annoying".
- Sounds: leave SwordFX's sound lists and `sound(` / `play(` calls alone unless asked. The bass sub-boom was removed on request; the
  dash whoosh was added on request.
- Built-in textures only (`rbxasset://textures/particles/` sparkles_main, forcefield_glow_main, explosion01_shockwave_main, smoke_main).
  No invented asset ids, no generated meshes.

## Sounds: the user's own takes (2026-12-16)

- The user uploaded their own and wants them as the MAIN layer: "where are those bloody slash sounds i gave you".
  - "bloody slashes" = the hit on every light cut, set 1 and 2: 106025163621068, 131370398099954, 132229200249172, 94789457989144
  - "heavy sword smash" = the hit on every heavy, no blood (base 6-9, 14-15, 21-23 and their set-2 twins): 101266427032050,
    84894992438545, 84636875169658
  - "wind" = the whole swing air layer, one take per cut: 88378825612843, 134772373377739
- They had been lost to an earlier "revert any sound change". Their first "the sounds are really bad" was the MIX, not the ids: they
  were buried under the generic layers. Now each hit is the user's take + one quiet body thump (THUD 0.06 / BIG_THUD 0.08), and
  each swing is one wind take, pitched by weapon: dagger 1.18, greatsword 0.82, heavy 0.9, sword 1.02. The generic layers are gone
  from swings and hits: HISS, BODY_AIR, LOW, BIG, HUGE, ZING, SUB, CUT, CRUNCH, RING / CLANG. Kept: the RISER wind-up, DRAG and POP
  on heavies, and the slam ground sounds.
- Levelling: `PlaybackLoudness` reads 0 in Edit. Measure with the audio API instead: `AudioPlayer` -> `Wire` -> `AudioAnalyzer`,
  `p:Play()`, sample `RmsLevel` / `PeakLevel` each Heartbeat (about 21 ms resolution). The row format is
  `{id, peak s, onset s, active RMS}` (onset = first sample over 10% of peak; RMS over the samples above that). Active RMS
  matches the old table's loudness column (CLANG 0.305 vs 0.35, CUT 0.033 vs 0.04). `sound()` sets volume = level / RMS, starts
  at the onset (silence trimmed) and puts the peak on the hit frame. All 9 ids load (`IsReady` / AssetFetchStatus.Success).
- Then: "bring back the weapon wind sounds tho". Removing the per-weapon swing layers went too far. The swings now play the ORIGINAL
  per-weapon block (swish / whoosh / zing / riser / drag / pop, same pitches) AND the user's wind take, each layer at -3 dB
  (`playA` = level x 0.71), so the pair is no louder than one was. Hits stay the user's takes. Lesson: "make mine the main layer"
  means put it on top and level it, not delete everything else.
- `sound()` returns nil for an empty list, so `X = {}` turns a layer off without touching its calls.
- Round-robin: `sound()` never plays the same take of a list twice in a row.

## Bugs that shipped (cause -> fix)

| Symptom (playtest log) | Cause | Fix |
|---|---|---|
| `ColorSequence.new(): table expected` every frame of every set-2 swing (trail `point()`, `hit()`) | `BODY[n]` / `EDGE[n]` were only filled for 1-23; set-2 n 31+ read nil | colour rows for 31-60 + `__index` fallbacks on BODY / EDGE |
| `SwordFX:90 arithmetic (mul) on nil` in `endTime` | `LIFE[n]` missing for new move numbers (and the axe 24-29 / 54-59) | `LIFE[n + 30] = LIFE[n]` + `__index` default 0.3 |
| `sound: mul on nil` from `swing` | the light-cut pitch was looked up as `({1, 1.07, 1.12})[n]`, nil for 31-33 | index by the behaviour twin `b`, not n |
| a slam fired 0.2 s before the landing | `SLAM_AT[50] = 0.62` hard-coded while the path ended at 0.40, then the move was re-cut | slam on the clip's last `HitTimes` entry; the closure lives until `max(path end, slamAt)` |
| set-2 iai flashes cracked the floor | behaviour copied from `n - 30` (base 5 = leap + slam) | the hand `TWIN` map by the new motion |

Lesson: any table indexed by move number needs a default, and any per-move branch inside `hit / swing / slam` must use `b`, never `n`.

## Install and test (Edit only)

- Edit the src file, `bash push.sh <tag> <File>` (wraps it into `content/_swordtmp/<File><tag>.rbxm`). In Edit, compare the live
  `#Source` with your base first (other sessions edit these files), `loadstring` the new source, then assign.
  Delete only your own `_swordtmp` files afterwards.
- Test SwordFX on a clone: a Folder in ReplicatedStorage holding the new SwordFX + clones of SlashPaths and SwordSets; require it.
  Then pcall `clip / endTime / tint / hitFrame / hit` for every move, and `swing(rig, n, function() return nil end, 0)` for the
  synchronous setup (knots, sounds, endTime).
- `loadstring` is not available in the Play server datamodel, and edits fail while Studio is in Play: wait for Edit.

## Verified in Edit (2026-12-16 polish pass)

- **Trails on the real weapons** (`RS.SwordWeapons`): a rig + a weapon clone named `Sword` (bladeOf looks for `char.Sword.Handle`, and
  a Tool or a loose Part is NOT found, which is why the first test rig returned no trail). Measured blade spans (guard -> tip along
  Handle Y): Sword 0.75 -> 4.75, Greatsword 1.20 -> 6.35, Dagger 0.62 -> 2.45, Axe 1.83 -> 3.38. The Bow has no `Guard*` part
  (0 -> 2.56: the trail would cover the whole bow, but the bow never trails). The span is cached in the model attribute `FxSpan`:
  clear it if a weapon model is rebuilt. Set 1 and set 2 both draw 20 beams over an 11-sample sweep.
- **Full swings in real time**: RenderStepped DOES fire in Edit (about 60 fps), so `FX.swing` runs end to end with a clock of
  `os.clock() - t0` (return nil after the clip length). Every set-2 move 31-53 + base 1/5/6/9/13/20 ran on anchored rigs (Sword /
  Greatsword / Dagger by weapon): 0 SwordFX errors in LogService, slams fired exactly on 36, 38, 50 + base 5, 6, 13, 20, and 0
  `SlashFX` parts were left after 4 s. Errors inside RenderStepped closures can't be caught with pcall: watch
  `LogService.MessageOut` for `MessageError` lines containing "SwordFX".
- Axe throw / recall trails go through `FX.trail(c, 1, life)` from BowAxeClient, so the same span path covers them.

## Not yet verified

- The look in motion on a live character with animations (the Edit test sweeps a static weapon), and sounds.
- Nothing in this file has been play-tested by the VFX side. The user playtests.
