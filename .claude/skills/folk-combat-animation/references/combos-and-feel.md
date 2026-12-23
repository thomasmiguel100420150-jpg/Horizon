# Combos, swing mechanics and per-weapon feel

## Combo rules

- **Seams.** A chained cut (`from`) bakes from the previous cut's cancel state (pose + spring velocities) and `M.series` starts it on
  that exact cancel frame, eased over 8 frames. Anything the clearance changed on frame 0 is faded out over 10 frames, the floor lift
  in over 8, the left-hand grip weight carries over. Before this, Swift4 → Swift5 jumped 82°; after, every link ≤ 12° on every joint.
- **Start and end on the stance.** Every set starts from and settles into its own ready stance (`s.guard`); the last 14 frames are
  eased onto it where the blade stays clear. Before: 22-93° arm and 26-105° blade pops at every ready ↔ attack switch.
- **Hit frame = blade at the target.** `M.contacts` picks, within -8..+10 frames of the authored hit (and ≥ 3 before cancel), the frame
  the steel passes closest to a body 4.2 ahead (3 for the dagger) while still cutting (scored distance + 2.5 × (1 - speed / half peak)).
  Spins keep written `hits` times; when the blade is only in front for some of the burst, place them by hand (`s.at`).
- **Cancel.** Input is buffered until `CancelTime`; flourishes (twirls) live inside wind-ups before cancel so they don't slow the chain.
  Agile sword combo cancels: 0.37 / 0.37 / 0.40 / 0.52 / 0.83 s.
- **Planted.** User: "the character should not physically move." Lunges removed (`LinearVelocity` never enabled), body offset ≤ 0.25.
  Weight shifts and steps are allowed; the root never travels. Only designed flips leave the floor (user: "remove any elevation ...
  other than the flips").
- **Hit pause** belongs to the clip that hit, only on the last hit of a burst; added to the ready time, not a global freeze.
- **Weapon switch** stops the swing and holds clicks 0.28 s; it also cancels pending burst hits (a newer cut does not).

## Body mechanics of a cut

Order of the kinetic chain: feet → hips → chest → shoulder → arm → blade. Measured as the frame of peak turning speed of chest vs
arm (`M.chain`); `M.tune` shifts the chest to peak `M.BODY.lead` = 2 frames before the arm (clamped ±0.05 s).
Use **velocity peaks**, not position extremes, to judge "hips lead": position-based metrics read noise (Slash2 read -17).

### Swing 2 "goofy hips and left arm" (fixed)
Symptoms: feet scissored (swapped front/back during the cut), the torso rolled 24° side to side, the free arm flung out 72°
(axe 109°). Fix (SWING2 block):
- Feet planted: right foot forward and stays (rx 0.6-0.75, rz 0.15 → -0.35), left back; only a small heel lift (ry 0.25) on the drive.
- Weight before turn: x shifts -0.3 → +0.25 ahead of the yaw unwind (yaw 72 → -10 → -54 → -66).
- Half the side tilt: roll ±14 (was ±24).
- Free arm counterbalances: across the body in the wind-up (lp 50, lw -40), then back low (lp -30, lr -28 .. -34) - not out to the side.
- Results: free-arm flare 72 → 29° (Slash1 is 43°), axe 109 → 51°; roll 14 → 11; hip lead 0 frames (chest peaks with or before the arm).
- Axe2 later made two-handed: off hand takes the haft under the fist for the backhand, amp 0.8 (body turns 20% less).

### A real thrust (the Piercer, 3rd build)
What failed: (1) blade chambered standing up behind the shoulder; (2) low hip scoop read as an uppercut (tip rose 19° at the hit).
What worked - fencer's thrust, the arm and blade on **one straight line on the target the whole move**:
- Cut plane horizontal: `e1 = (0, 0.05, -1)`, `e2 = (-1, 0, 0)`, `a = b = 3` (constant). The arm angle is in **root space**, so the
  line holds while the torso turns. Probe the sign before authoring: yaw -20 / a 20 → heading +20 (left).
- Chamber: torso yaw -24 (more and the sword arm crosses the chest, then the clearance pass throws it up), shoulder drawn back
  sz +0.6, weight on the back foot z +0.9, pitch +8, off hand forward on the line (lp 80).
- Drive: front foot steps (rz -1.35 with a 0.3 lift mid-step), hips and shoulder snap round (yaw +20, sz -0.65), off hand pulls back
  (lp -35); tip travels -4.6 → -7.5 dead level, dir y 0.05. Hold ~10 frames at full reach, draw back along the same line.
- Pen 0.00, between 0.00.

### Agile main swings
User: "make the main swings a lil less goofy, more agile". `M.AGILE` on Slash1-5: yaw ×0.85, pitch ×0.55, roll ×0.5, free arm ×0.55-0.6,
speed {0.85, 0.9, 0.95}, no in-hand twirls or blade toss on those.

## Arm limits

- Swing arm: ≤ 45° behind the body's side plane, soft cap to 65° (`limitArm`, `M.BACK {KNEE 45, SOFT 20}`). Leap finishers had
  swung it 82-87° behind.
- Free arm: flare ≤ ~45-50° (Slash1 43°, fixed Slash2 29°); it counterbalances (across, then back low), never flings out sideways.
- Shoulder socket shift ≤ 0.9 (`M.SHOULDER`).
- Run cycles: arm pose translations capped 0.35 (NewRun slid arms 1.2 studs along the body).

## Per-weapon feel (SwordSets rows; GaitPlayer reads walk / run / attack WalkSpeed)

| Set | Weapon (blade) | walk / run / attack | Grip and weight | Head nod per hit (authored deg over frames) |
|---|---|---|---|---|
| Sword | sword 4.7 | 8 / 24 / 3 | one hand, agile, figure-8 twirls in wind-ups | 6 over 18 |
| Heavy | greatsword 6.3 | 6 / 16 / 1.5 | two hands, shoulder carry, amp up, sink, slow gather / fast cut, no spin on draw | 9 over 26 |
| Swift (Set 2) | dagger 2.45 | 10 / 30 / 7 | reverse (ice-pick) grip, low crouch sink 0.3-0.4, cuts driven by body spins, amp 0.6-0.85, bursts of 2-3 | 3.5 over 11 |
| Axe | axe 3.2 | 7 / 21 / 2.5 | edge rolled to face the head's travel (`M.edge`), head points in clearance, throw + recall | - |
| Bow | bow (in the RIGHT hand, the weapon motor) | 9 / 26 / 3 | left hand draws the string; aim states in root space so the bow holds still while the body turns | - |

Greatsword carry (found by search): arm {76, 48, 57}, bend -60, left hand free; flat rests 1.8 up the blade on the right shoulder,
grip in front at chest height, blade 37° up-back, tip behind the head (≥ 0.2 head clearance).
Multi-hit (dagger) damage was re-spread when hit counts changed (3 → 2 hits: 8 → 12 each).

## A second package of every moveset

See [second-set.md](second-set.md): why a re-timed copy failed, the own-move set, the re-cut map, and its QA.

## Flourishes

Twirl channel = blade turning over in the hand (degrees). Put them where the blade has a clear path (found by search): Slash2 -360,
Slash4 during the spin, never on the Slash5 / Heavy4 wind-ups (sweeps through the body). Toss = `fly` + `bspin` (flick up, 360-1080
spin, catch). Trick trails: frames where the blade turns > 400°/s become separate ribbon segments (`SlashPaths` P.T).
Skipped on purpose: behind-the-back pass (no free hand to hold it), reverse grip on a long blade (buries it in the floor).

The 2026-12-17 Set 2 and QA lessons now live in [second-set.md](second-set.md) and [bug-casebook.md](bug-casebook.md).
