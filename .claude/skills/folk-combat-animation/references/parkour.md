# Parkour that works with every weapon

Sources: `ParkourAuthor` (clips), `ParkourConfig` (RS, numbers shared by client and server), `ParkourServer` (SSS),
`ParkourClient` (SPS LocalScript), RemoteEvent `RS.Parkour`, harness `ParkourTest`. User ask: "make more overall movement, jumps
over ledges, fall down from land hard, wall run, etc".

## Clips (ParkourAuthor → RS.SwordAnims, Action4, 60 fps)

PkVault 0.5 s, PkMantle 0.7, PkClimb 0.6, PkHang (loop 1.6), PkWallRunR / PkWallRunL (loop 0.5), PkWallJump 0.4, PkRoll 0.57,
PkLand 0.6, PkSlide 0.7.

**Body only.** The Right Arm and the Handle are left unkeyed (pose Weight 0), so whatever carry the current set plays keeps holding
the weapon: one clip set serves sword, greatsword, dagger, axe and bow. Exceptions key the weapon arm out of the way (`arm`), because
the carry pose would put the weapon into the legs or floor:
- vault / mantle / climb: rp -40, rr 65 (arm out and back over the obstacle)
- land (three-point): rp 30, rr 95; slide: rp 0, rr 95
- roll: rp 60, rr 20 **and** the Handle keyed `CFrame.Angles(0, 0, rad(-90))` (weapon sideways), torso y raised to -0.7..-0.8
`M.check(name, J, set, carry)` composes each set's carry first keyframe with every weapon model's part corners and returns
penetration and lowest point. Pass: weapon-in-body ≤ 0.04 (the carries' own baseline), lowest weapon ≥ -3.07 (land -2.97, roll -3.07,
slide -2.94), body ≥ -3.04 on ground moves. Before the arm overrides: sword / heavy carries 0.15-0.29 in the body, up to 4 under the floor.

## Detection (client raycasts, `ParkourConfig`)

`probe(dir, reach)`: forward rays at feet + 1.2 / 2.6 / 4.2 / 5.8, then down from feet + 11 at the hit for the top; headroom 5.2 above
the top; depth and landing sampled past it. Heights are studs above the feet; root height `C.ROOT` 3.

| Move | Trigger | Numbers |
|---|---|---|
| Vault | run into (auto) or jump at an obstacle | top 1.4-3.6, depth ≤ 6, reach 2.6, 0.5 s, root clears the top by 2.1 |
| Mantle | jump at a ledge (ground) or reach one in the air | top 3.6-7.2 from ground; in air top - root in -1.4..3.2; reach 3.2; 0.7 s |
| Hang | in the air, ledge just out of reach | top - root 3.2..4.8; root 3.3 under the top, 1.15 off the face |
| Climb / drop | Space on a hang / C, S or L3 | 0.6 s, lands 1.6 past the lip |
| Wall run | jump alongside a wall while running | speed along ≥ 12, ≤ 1.3 s, fixed rise 9 then 30% gravity, root 1.6 off the wall, side probe 2.6, cooldown 0.35 |
| Wall jump | Space on a wall run | out 30, up 44, keeps 0.5 of the along speed; gives back dash + double jump |
| Hard landing | fall speed ≥ 70 | roll if moving faster than 0.8 × walk (0.57 s), else three-point (0.6 s, slow WalkSpeed meanwhile) |
| Slide | C / Left Ctrl / L3 while running | 0.7 s, 1.15 × speed → 10, cooldown 0.8; Space jumps out with the speed |

Moves set the humanoid to Physics, play the clip, move the root with root motion (CFrame lerps with arcs) and fire the server.
After a push (wall jump, slide jump) the client holds the flat velocity for 0.3-0.35 s easing to half, because the humanoid's air
control otherwise eats a kick in a few frames (found in the harness: wall jump moved 1 stud instead of ~7).

## Cling, perch, ledge run (and package speed)

- Wall cling: C in the AIR with a vertical face in front at chest and head height (probe 2.4) -> Physics, root held at the wall point
  + normal x 1.25, facing the wall, `PkCling` loop (crouched on the face, knees up and wide, free hand flat above). Space = kick off
  toward the stick (never back into the wall: `md:Dot(n) > -0.2`, else straight off the normal), shared `kickOff` with the wall jump;
  C = drop; tired after 2.5 s. Max 3 clings and never the same wall twice before the feet touch the ground (no climbing one wall).
- Perch / ledge run: no move of their own and no Physics. Every 0.1 s on the ground, 8 rays round the feet at r 1.7: 5+ with no floor
  within 2.5 under the feet = narrow (a rail has floor only along it, a post top none, a cliff edge only half). Standing = `PkPerch`
  (deep balanced squat), moving = `PkLedgeRun` (feet on one line, free arm out, weapon tucked back, speed-matched). Played at
  Action3 over the walk and stopped the moment a swing / dash / jump starts (a swing at Action2 would lose its body). Space on a perch
  = pounce (fwd 20, up 58, applied once the humanoid's own jump is off the floor).
- Server: "cling" needs a wall along from -> to and may not rise > 1 stud while it holds; "release" / "walljump" end that watch
  (a cling dropped near the ground followed by a normal jump was pulled back before "release" existed).
- Narrow check needs floor right under the feet and two reads in a row (one read flickered the ledge run on when running off an
  edge or just after a jump). Any wall run / cling end sends "release": the server's rise watch outlived a wall run that landed and
  pulled back the next normal jump.
- Package 2 runs every timed move in x0.78 of its time and loops x1/0.78 (`C.NINJA`), slide x0.85.
- Bug found while adding loops: `loop(n, f)` spread its keys over 60 frames whatever the clip's `len`, so the 30-frame wall runs
  played half a stride and snapped. Keys must span the clip's own length.

## Server sanity checks (`ParkourServer`)

Client fires `(kind, from, to)`. The server:
- validates types (finite Vector3s, bounded), rate (`SERVER.rate` 0.1 s);
- rejects `from` more than `SERVER.slack` 9 studs from the server's root;
- rejects flat distance / rise past `C.LIMIT[kind]` (vault 14 / 4.2, mantle 6 / 9.5, hang 6 / 5.5, climb 4 / 7.5, wall run 4.5 / 3,
  others 1 / 1);
- vault / mantle / climb: needs a floor under `to` and no part within 0.6 of it; hang: no part at `to`; wall run: a raycast must hit
  a wall toward `to`, then the server watches the rise during the run (`lift² / (2 g × grav) + 2`); a wall jump ends that watch;
- on failure pulls the root back to `from` / its last position and warns. Clients are never trusted for damage here (no damage).
Two limits were too tight on first run (climb rise 6 → 7.5; the wall-run watch continuing through the wall jump): the harness caught both.

## Input gating (one-line guards tagged PARKOUR)

Character attribute `Parkour` = current move (client-only). While set: SwordCombat and BowAxeClient ignore attacks, SwordDash ignores
dash and the double-jump flip (also for 0.25 s after `ParkourJumpAt`), GaitPlayer slows to the attack speed during "land".
`HardFall` = true while falling ≥ 70: SwordDash skips its soft landing pose. `ParkourReset` (set on a wall jump) gives air moves back;
SwordDash's heartbeat clears it. VFX hook on these attributes (dust on land / roll, scuff on slide, wall streak, wall-jump ring).
Jump input: `JumpRequest` debounced 0.15 s → climb, wall jump, slide jump, or a grounded vault / mantle. CAS action "ParkourCrouch".

## Harness (`ParkourTest`)

Runs the real client and server sources in Edit with stand-in services (signals, fake humanoid with gravity / walking / floor
contact, fake animation tracks, a remote that calls the server directly) on a test course: 2.5 wall, 5.5 block, 11 wall, 14-tall
side wall, 40 tower. Scenarios: run into the low wall (vault), jump at the block (mantle), jump at the 11 wall (air mantle), fall under
its lip (hang → climb, hang → drop), wall run → wall jump, run off the tower (roll), step off and stop (three-point), slide, slide
jump, and four cheats (start far away, 40-stud vault, wall run with no wall, unknown kind). All pass; all cheats pulled back.
Edit has no physics, so the harness steps its own; it proves detection, state flow and server rules, not feel.

## Not done (say so when reporting)

Shimmy along a hang; crouch height during a slide (can't slide under things); publish the Pk clips (RegisterKeyframeSequence is
Studio only).

## Ledge shimmy (added 2026-12-17)
While hanging, the stick / A-D sideways (`MoveDirection · hangCF.RightVector`, |s| > 0.3) moves the hang point along the ledge at
`C.SHIMMY.speed` 5 studs/s. Each frame, `C.SHIMMY.probe` 1.4 ahead: a wall in front (normal within ~37° of the hang facing), a top
within 0.6 of the hung top, no wall to the side. Any check fails = stop (the ledge ended). `ledge` is updated so climb / drop use the
new spot. Clip `PkShimmy` (36-frame loop: hips and legs swing side to side, hanging hand fixed) plays over `PkHang` only while moving;
`moveEnd` stops it. Harness: shimmy right stops at x 83.56 on a wall ending at 85; left goes back; drop works.

## Slide under gaps (added 2026-12-17)
The slide's low pose already puts the body ~2.3 tall; what blocked gaps was the full-height collision. Under a ceiling
(`cast` up from floor + 0.3, length `C.SLIDE.stand` 5.2) every character part switches to collision group `ParkourLow`
(registered in the place, not collidable with Default); the root is placed on the floor every frame and the knee ray still stops it
at walls, so it can't pass through solid walls. Gaps lower than `C.SLIDE.under` 2.9 stop the slide. Still under the ceiling at
u > 0.6: hold the low pose (track speed 0, `moveT0 += dt`) and keep sliding at the end speed, up to `C.SLIDE.hold` 2.5 s. Groups are
restored on clearing the ceiling and in `finish()`. GOTCHA: `groundY` casts from above the root; under a slab that starts over the
slab and lands the player ON it. The slide casts from knee height instead. Harness: slides under a 3.2 gap, out past it, group back.
