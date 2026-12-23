# Blade-driven authoring (SlashAuthor)

Source: `tools/src/SlashAuthor.lua` (ServerStorage ModuleScript, ~100k chars; keep under the 200k Source cap).
Idea: you key **where the blade goes** (an arc in a tilted plane) and **what the body does under it**; the module solves
the joints, runs a physics pass so the body answers the blade's pull, clears the weapon out of the body, and writes
KeyframeSequences at 60 fps into `ReplicatedStorage.SwordAnims`.

## Coordinates

- Root space, R6 rig scaled normally: x right, y up, z back. Root height 3, floor at y = -3.
- Torso T = `CF(x, y, z) * eul(pitch, yaw, roll)` with `eul(p,y,r) = Ry(y) * Rx(p) * Rz(r)` in degrees.
  yaw + = turn left, pitch + = lean back, roll + = lean left.
- Weapon: Motor6D `SwordMotor` in the Right Arm, C0 = (0, -0.9, 0) to the weapon's `Handle`. Handle Transform = identity
  puts the blade along the arm toward the shoulder, so the solver writes a Handle Transform from `bend`.
- Collidable on the rig: Torso and Head only. Clearance boxes are wider (see clearance.md).

## The move table `S.<Move>`

Frames are source frames (any rate; `secs` maps them to time). A key list is `{{frame, value}, ...}`; a key with no value
means "the previous pose / the guard" (the first key takes the start pose, a trailing `{44}` returns to the guard).
Curves are monotone cubic (harmonic-mean tangents): no overshoot, it rests only where a value turns round.

| Field | Meaning |
|---|---|
| `len` | source frames in the clip |
| `hit` | frame of the hit (refined by `M.contacts`) ; `hits = {f1, f2..}` for bursts; `at = {f..}` hand-placed hits (spins) |
| `cancel` | frame the next cut may start (KS `CancelTime`) |
| `lunge`, `trail` | `{start, end, speed}` / `{on, off}`: the fast part of the cut. `secs` uses lunge[1]..trail[2] as the cut window |
| `speed` | `{wind-up, cut, follow}` time scales (default COIL 1.3, 1, HANG 1.4): wind-up and follow drawn out, the cut stays fast |
| `warp` | `{{source frame, seconds}, ...}` hand timing, linear between (flips, tosses) |
| `e1`, `e2` | the cut plane: e1 = where the arm points at a = 0, e2 = the sweep direction. `e2b` + `turn = {f0, f1}` = a plane that stands up during the cut |
| `a`, `b` | arm angle and blade angle in that plane (degrees). `bend = a - b + 90` is the wrist. b trailing a = the blade lags, b overtaking a = the snap. `a = b = const` with a horizontal plane = a straight line (thrust) |
| `blend` | `{in0, in1, out0, out1}`: arm blends from the start pose to the arc over in0..in1 and back to the guard over out0..out1 |
| `from` | the previous cut in the combo: this one starts from that one's cancel state (pose + spring velocities) |
| `guard` | the set's ready stance (`"SwordReady"`, `"HeavyReady"`, `"SwiftReady"`, `"AxeReady"`): start and end pose |
| `two` | 0..1 left hand on the grip (two-handed). Lets go when the grip is > 0.5 out of reach, weight smoothed ~0.12 s |
| `blade` | studs grip → tip (sword 4.7, greatsword 6.3, dagger 2.45, axe 3.2) |
| `flip`, `spin` | somersault about the torso centre / body turn about the root (degrees) |
| `twirl`, `fly`, `bspin` | blade turning over in the hand / blade thrown up (studs) / blade spinning in the air |
| `tense` | `{f0, f1}` straining tremor |

Body channels (all keyable): `yaw pitch roll x y z` (torso), feet `rx rz ry rt` / `lx lz ly lt` (x, z, lift, yaw; legs solved to reach),
free arm `lp lw lr` (pitch forward/up, yaw, roll; lr negative = out to the left), `sx sy sz` sword-shoulder offset, `hs` head turn.
Default guard `M.GUARD`; sets with their own stance read it from `M.readyState(guard)`.

## Bake pipeline (`M.bake(name)`)

1. `raw(s, f, P)`: authored curves at the source frame; channels without keys ease from start pose P to the guard.
2. Springs `M.SOFT` (Hz, damping, look-ahead s) on yaw / pitch / roll / x / z / free arm / head: loose parts chase their curve and
   carry speed into the next cut. `M.LEAD[name]` (from `M.tune`) starts hips and chest before the arm (chest peaks 2 frames before).
3. `M.physics`: differentiates the blade's real path. Centripetal load tips the body away and slides the hips, blade thrown up sinks
   the body, the free arm flies out with turning speed, hips shift so the mass stays over the planted foot.
   `M.BODY = {blade 0.16, lean 13, sink 0.22, slide 0.3, balance 0.5, arm 30, lead 2}`.
4. Plant: x / z offsets scaled so the peak is ≤ `M.PLANT` 0.25 (was up to 1.17 when moves lunged).
5. `M.clear` + `M.rescue` (clearance.md). First-frame changes faded out over 10 frames so the cut starts on the last pose.
6. Left-hand grip weight smoothed (zero-phase, ~0.12 s), carried over from the previous cut.
7. Floor lift on the wrist: one direction per clip (the one needing less turning), ≤ 5°/frame either way, start lift faded in over 8.
8. `M.rescue(.., keepLift)` again, `M.smooth` (wrist snaps > `M.SNAP` 42°/frame spread out), last 14 frames settled onto the stance.
9. `M.series(name)` = what is written: de-pop (`M.depop`, POP 6 frames either side), `M.round` (joint speed corners: arms / torso / head 13,
   legs 16, wrist 13 where clear), `M.guide` / `M.detour` / `M.tip` for blade routes, chained start on the exact cancel frame (eased over 8).

`M.build()`: `M.tune()`, then per move: series → `M.clip` → attributes → `RS.SwordAnims`. Also builds ready loops, idle tricks,
carries, draws. Returns a text report (one line per move: cancel, peak tip speed + frame, hit, tip low, leg gap, left reach;
`!!` marks a problem).

## Clip format (`M.clip`)

KeyframeSequence, Linear poses, 60 fps, `HumanoidRootPart` pose Weight 0 → Torso → limbs → `Handle` under Right Arm.
A part with no value gets Weight 0 (not animated, so a carry clip underneath keeps holding the weapon).
Priorities: attacks Action, draws Action, idle tricks Action2, ready loops Idle, parkour Action4, hit reactions Action3.

Attributes read by the game:

| Attribute | Use |
|---|---|
| `HitTime` | seconds; server deals the hit then (SwordServer), client FX |
| `HitTimes` | "0.183,0.400" bursts: one hit per time; a newer swing no longer cancels pending hits, a weapon switch does |
| `CancelTime` | earliest next cut; combo input buffered until then |
| `TrailOn` / `TrailOff` | FX ribbon window |
| `SwapTime` | draws: when the server swaps the model (0.23 s) |
| `ReleaseTime` | bow shots and the axe throw (BowAxeAuthor) |
| `Lunge*` | still written, unused (swings are planted) |

## Sets from one table

`great(src, o)`, `swift(src, o)`, `axe(src, o)` deep-copy a sword move **at definition time** and rescale it:
`amp` (body/arm swing size), `sink` (lower), `lunge` 0, `speed {wind, cut, follow}`, `from`, grip (`M.SWIFT_GRIP` 180 = reverse),
blade length. So a later edit to `S.Slash2` changes `Axe2` only if the edit sits before `S.Axe2 = axe("Slash2", ...)`; `Great2` /
`Swift2` defined earlier keep the old keys. `M.AGILE` scales Slash1-5 (yaw 0.85, pitch 0.55, roll 0.5, lp 0.55, lw / lr 0.6).
`M.FLIPS` = the only moves allowed off the floor (Swift5, SwiftH2). `M.NAMES` = move order = move numbers used by the server.

## Adding a set

1. Model in `RS.SwordWeapons.<Name>` (Parts welded to `Handle`; attribute BladeLength). Add hilt / head points (`M.HILT`, `M.HEAD`)
   so clearance sees guards and axe heads.
2. Moves via a helper or fresh tables, appended to `M.NAMES`.
3. Ready stance in `M.READY`, idle tricks in `M.IDLE` (+ `M.IDLE_READY`), carries.
4. `SwordSets` row (first, cuts, last, weapon, walk/run/attack speeds, carry, runCarry, ready, idle; `own` / `ranged` for sets
   another client script plays).
5. `HitAuthor.MOVES` row per move; SwordServer damage / push / box rows per move number.
