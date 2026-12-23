# QA checklist

Run these on every clip you touched (and on the clips that clone it). Measure from `M.series(name)` / `M.tips(name)`.

## Numbers (Edit)

| Check | How | Pass |
|---|---|---|
| Blade in body | `M.blocked(js[i], L)` every frame (pen incl. hilt / head points) | 0.00 |
| Between frames | `M.half(js, i, L)` | 0.00 |
| Own sword arm | `info.pen - info.penBody > 0` frames | ≤ 3 consecutive frames, never a held pose |
| Floor | tip Y | ≥ -2.95 (floor -3) |
| Build report | `SlashAuthor.build()` text | no `!!`; tip low, leg gap 0, left reach sensible |
| Seams | max joint angle difference, first frame vs previous cut's cancel frame | ≤ 12° |
| End on stance | last frame vs ready stance | 0-1° |
| Joint steps | max per-frame angle per joint | ≤ ~45° (spins up to ~83° by design); idles ≤ 2°/frame; loops ≤ 2.2° per 2 frames |
| Free-arm flare | max \|lr\| / lp swing vs Slash1 | ≤ ~45-50° |
| Swing arm behind | `limitArm` angle | ≤ 45°, never past 65° |
| Hip lead | frame of peak chest turn speed vs arm (velocity peaks) | chest ≤ arm (0-2 frames earlier) |
| Plant | max \|x\|, \|z\| body offset | ≤ 0.25 |
| Hit frame | `M.contacts` vs the authored hit | blade at target, before cancel - 3 |
| Thrust | tip dir at hit, tip travel | dir y ≈ 0 (level), straight line, reach ≥ 7.5 for the sword |
| Hit reactions | lowest limb | ≥ -3.11 |
| Parkour | weapon-in-body / lowest weapon per set carry | ≤ 0.04 / ≥ -3.07 |
| Held right in the game | `tools/src/AttachCheck.lua` after every install or weapon swap | `ok, all held right` |
| Twitch | `py twitch.py <set>_all.json`, loops included | loops: no stut, no flip. Attacks: no stut between frame 2 and the last 3; roll only what `rolls.py` shows the edges need |
| Shake | `py wob.py <set>_all.json`: CHANGE of turn per frame | blade ≤ ~10, arm in chest ≤ ~7 (heavies / spins up to 12), shoulder slide ≤ .15 |
| Scripts | `loadstring(src)` compiles; live Source == your last copy before assigning | yes |
| Harness | ParkourTest / BowAxeLoopTest / BowAxeServerTest | all scenarios pass, cheats rejected |

## Polish checklist before calling a set done

1. `get_console_output` from the user's last playtest: zero errors from any combat script. Errors there are the #1 cause of "buggy".
2. QARaw on every move: raw pen (clearance off). Anything > 0 is an authored collision: rebuild the pose or let `M.ease` solve it.
3. QAMeasure on every move: pen 0, low ≥ -2.95, spikes 0, maxstep ≤ 45 (spins excepted), hits pk ±2, endsnap 0, armstep ≤ 35, root ≤ 0.25.
4. Twins re-cut from a changed source: re-measure them too (a fix to NSlash5 changes NSwiftH3, NAxeH2).
5. Every clip exists for every set row (carry, runCarry, ready, idles, every move 1..last and +30) and `SlashPaths` has every row.
6. Runtime paths by reading the code: set switch resets combo / idle / speeds; spam queues one click; heavy cycles; dash mid-cut
   cancels clip AND server hits; walking during a cut's settle releases it; perch / cling / slide / ledge run refuse while `Attacking`.
6b. Scan every non-attack KeyframeSequence (idles, carries, ready loops, parkour, bow, hit reactions): per-keyframe joint step / dt
   (idles / carries / ready ≤ 6°/frame, the rest ≤ 40 except designed snaps: bow string release, hit jolt at 0.03 s, roll) and looped
   seam ≤ 3°. Run ParkourTest after any parkour change.
7. Tell the VFX owner every move whose shape or hit count changed.
8. Report what still needs Play: trails, jump mid-combo, feel.

## Visual (posed rig strip, 3-4 key frames: chamber, hit, hold, recover)

Silhouette readable; blade line clean; feet planted (no scissor); free arm counterbalances, not flailing; weapon not through any limb.

## Playtest list (hand to the user; nothing above proves feel)

- Each cut's weight and speed; combo rhythm at cancel; hit frame lines up with the visual contact and the hit reaction.
- Seams between cuts and into the stance (no pops); idle tricks firing and fading back.
- Draw on weapon switch and the swap moment.
- Bow: draw, loose, fan; axe throw, stick, recall, catch; switching while the axe is out.
- Parkour on each weapon: vault, mantle, hang / climb / drop, wall run + jump, slide + jump, roll / three-point; no weapon in the legs.
- Clips published (RegisterKeyframeSequence is Studio only). Remind the user to save the place.
