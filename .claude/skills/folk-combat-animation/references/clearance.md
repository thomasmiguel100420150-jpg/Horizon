# Clearance: keeping the weapon out of the body and the floor

The single biggest source of visual bugs. A cut authored as a clean arc will pass through the chest, the head, the free arm or
the floor on some frames; the passes below fix that per frame, and every per-frame fix can itself cause a pop. Read the whole page
before changing any of them.

## What is checked (`M.joints(o, info)`)

Half-size boxes (studs) the weapon points must stay out of, each grown by 0.1:

| Box | Half size |
|---|---|
| Torso | 1, 1, 0.5 |
| Head | 0.6, 0.6, 0.6 |
| Free (left) arm | 0.5, 1, 0.5 (only while two < 0.5) |
| Each leg | 0.5, 1, 0.5 (solved leg CFrame) |
| Own sword arm | 0.5, 1, 0.5, only for blade points past y 1.2 (`info.pen` includes it, `info.penBody` does not) |

Weapon points: blade from y 1 to the tip every 0.15, plus `M.HILT[blade]` (pommel, grip top, guard ends; sword
`hiltPoints(-0.85, 0.55, 0.65, 0.6, 0.2)`, greatsword (-1.82, 0.65, 0.9, 1.72, 0.25), dagger (-0.62, 0.4, 0.46, 0.36, 0.15)) and
`M.HEAD[blade]` (axe head points that stick out sideways). Floor: tip Y ≥ -2.95 (`M.blocked` uses -2.97 with the wrist solve).

`info` returns pen, penBody, tip, dir, sword (centre of mass of the blade), gap (leg reach), tw (grip weight), low.

## Passes, in bake order

### `M.clear(frames, n)` - gentle per-frame fixes, 12 passes
For every frame with pen > 0, try candidate fixes and pick the cheapest that clears:
`{shoulder shift sx, wrist bend, free-arm roll lr, arm tilt ap}` from a fixed list ({0,0,-12} .. {0.9,-40} .. {0,0,0,40}).
Cost = `sx*60 + |bend| + |lr|*0.35 + |ap|*1.2 + pen*400` **+ stickiness** `|bend - last frame's bend fix|*0.4 + |sx - last|*15 + |ap - last|*0.4`
(+999 for moving a free arm that holds the grip).
- The stickiness term stops neighbours landing on opposite sides of the body (that flip is a one-frame blade snap).
  It took Slash2's peak tip speed 479 → 313 studs/s, and the free-arm step-out list took it 313 → 236 (that dip was inflating it).
- Caps: `M.CLEAR_SHIFT` 0.3 added shoulder shift total over all passes (stacking passes once pushed sockets 2.7 studs:
  "arm crazy far back"), `M.CLEAR_TILT` 35° arm tilt, `M.SHOULDER` 0.9 total socket shift.
- Ease in / out after each pass: no fix changes faster than 0.04 studs / 3° / 2.5° / 3° per frame.

### `M.rescue(frames, n, keepLift)` - last resort
Whole arm swings out at the shoulder (ap ±80, ay ±70 in 10° steps) plus wrist ±40, smallest total first (sorted list of 1,445
candidates), eased ±5°/frame. Runs again after the wrist floor-lift easing (that easing pushed Great1's hilt back into the chest).
With `keepLift` it also keeps the tip above the floor. Arcs of the cut are untouched. Result: all 23 attacks + ready + idle pen 0.00.

### `M.smooth(frames, n)` - spread snaps
Where the wrist turns more than `M.SNAP` 42°/frame (or ap / ay > 9°), move the frame toward the mean of its neighbours, trying
{1,1} {1,0} {0.5,0.5} ... and keeping the first that is not bad (penBody > 0 or tip under the floor). 60 iterations.
A quick pass of the blade by its **own forearm** for 1-3 frames is allowed (reads as a blur); a held pose never sits in the arm.

### `M.depop(js, n)` - in the written series
The clearance can still switch sides between two frames with calm motion around it. Spread each pop over `M.POP` 6 frames
either side (half early, half late). Before: wrist pops up to 124°, arms up to 60° in one frame.

### `M.guide(js, n, L, free)` - wrist route by shortest path
Dynamic programming over frames × wrist angles (6° steps, ±60 steps = a full turn either way) choosing the smoothest wrist
motion that keeps the blade out of body boxes and the floor. `free[i]` marks frames where a whole new route is allowed (snaps:
`M.REROUTE` 8 frames either side). Limit tightened 0.02 → 0.01 stud.

### `M.detour` and `M.tip` - blade tunnelling between frames
A fast turn can be clear on frame i and i+1 but pass through the torso in between. `M.half(js, i, L)` checks the midpoint pose.
`M.tip` tilts those turns out of the body; `M.detour` carries the wrist round tipped out of the arm's plane. Heavy2, Swift1-3,
SwiftH1 were 0.3-0.46 deep between frames; now 0.00.

### `M.ease(frames, n)` - one smooth offset per collision region (N moves)
Runs in bake before `M.clear` for names starting "N" (gate `M.DETOUR = 7`). For each run of colliding frames it tries (ap, ay, bend)
offsets on a 15° grid (-75..75), cheapest first, ramped in and out over 7 frames; accepted only if the region clears and the ramp
frames are no worse. Unsolved regions fall through to `M.clear`. This removed the per-frame side flips (+65 / -65) that read as
one-frame arm snaps. If a region stays unsolved, rebuild the pose (see bug-casebook.md). Named `ease` because `M.detour` exists.

### Floor lift (in bake)
One direction per clip (cost of both, pick the smaller, never mixed): the reverse grip had been rolling the wrist 105-115° the long
way round; a wrist easing up one way then flipping is a snap. ≤ 5°/frame. Lift at frame 0 faded in over 8 frames.

## Lessons (each was a user-visible bug)

- **Clearance makes twitches.** Idle ready loops: the dagger lying along its own forearm brushed the arm box, `M.clear` jerked the
  free arm 55-60° to "fix" it. Ready loops check the body only (`M.BODY_ONLY`).
- **Stuck at the floor, then flip.** IdleTwirl / IdleFlip froze the wrist on the floor limit then flipped 116 / 125° in a frame.
  Fix: tricks use lift 0 + `M.guide`, twirls happen with the arm raised 130° (the only pose where 4.7 studs can turn clear).
- **A wide chamber gets tilted.** The old Piercer chambered the blade behind the shoulder; the clear pass tilted it up so it stood
  vertical (screenshot "pierce looks bad"), then a hip scoop read as an uppercut. Fix: choose a chamber path that is clear by
  construction (straight line along the target, body turn ≤ 24° so the arm never crosses the chest) instead of relying on the pass.
- **Long blades make the free arm jerk.** The greatsword's draw spin made `M.clear` throw the free arm; greatsword draws don't spin.
- **Smoothing can clip.** Some wrist snaps can't be smoothed without the blade entering the body (Heavy4@13, Swift1@11,
  Swift4@5 were left, then solved by `M.guide` routes). Always re-check pen after smoothing.
- **Arm tilt stacks.** Repeated passes add up; every pass budget must be capped across passes, not per pass.
- **Grip handover flips the forearm.** Two-hand blend with `CFrame:Lerp` and a fixed twist rolled the left arm 140-180° in a frame;
  bend the arm line from free to grip along the shortest arc and keep the free arm's twist (Great1 pop 83 → 4°/frame).

## Numbers to hold (pass lines)

- pen (body) 0.00 every frame; between frames 0.00 (`M.half`); own-arm pass ≤ 3 frames.
- tip ≥ -2.95 (floor at -3); hilt never in the torso (earlier versions dipped 0.14-0.65 in wind-ups).
- No joint step > ~45°/frame except designed spins (body ≤ 62°, blade ≤ 63° after polish; spins up to 83° allowed); idles ≤ ~2°/frame.
- Seams: start within 12° (all joints) of the previous cancel pose; end 0° off the stance.
