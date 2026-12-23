# Walk, run, idle, jump, parkour
Rendered in `assets/moves/{unarmed,katana_move,locomotion,parkour}`; numbers in [catalog.md](catalog.md).
`locomotion` and `parkour` are 12 evenly spaced samples of the in-game clips (enough for shape and timing, not for copying frame by frame).

## Walk / run (look at `locomotion/Gait_*` and `unarmed/Free*`)
- A cycle is two steps: contact → down → passing → up, then mirrored. Arms swing opposite to legs.
- Walk ≈ 0.85-0.95 s a cycle, run ≈ 0.65-0.8 s (catalog). Run leans forward and bobs more.
- Match foot speed to WalkSpeed or it skates: scale playback by `speed / clipSpeed` with `AnimationTrack:AdjustSpeed`.
- Priority `Movement`, looped. Attacks use `Action` so they override the arms.
- If you have the `roblox-gait` skill use it for new cycles; otherwise author rows like the jump below, first key = last key.

## Idle
Breathing only: `y` ±0.03-0.05 over 2-4 s, a degree or two of chest and arm, weight a little to one side. Looped, `Idle` priority.

## Jump / flip / landing
knee bend (`y` −0.5, lean) 8-10 f → launch, legs long → tuck at the top (`ry`,`ly` ≈ 0.9) → legs down before landing →
absorb (`y` −0.6) 6 f → rise 16 f. Anything airborne follows one parabola; in game let the Humanoid move the root and keep the clip's `y`
near 0, or keep `y` in the clip and do not move the root. Never both. Template: the jump lines in `newmove.py`.

## Parkour (`parkour/Pk*`: vault, mantle, climb, cling, hang, shimmy, wall run, wall jump, slide, roll, ledge run, land, perch)
Poses are only half: detection rays, limits and server checks are in [parkour.md](parkour.md), source in `tools/src/Parkour*.lua`.
Clips loop or hold while the client moves the root to the ledge / wall.
