# Posing attacks by key pose (posekit) - the way every melee clip is made since 2026-12-19

The user called the solver's clips "pretty bad, little too much body collision and improper sword positioning and arm swings", with
"unnecessary hip swaying". Every number check had passed. Two causes: QA never measured limb against body, and a "wrist <= 45" rule
welded the blade in line with the arm (broomstick swings). Look at rendered frames before trusting any score.

## Rules
- Hips drive, they don't wiggle: roll 0, sideways shift 0, torso yaw about +-30-38, weight goes back ~0.1 on the coil and ~0.18 forward on the cut.
  The user wants "a combat experienced warrior": grounded, weighted, not frozen.
- Cock the wrist. Blade 80-100 deg from the arm at the top of the wind-up, unrolling to ~5-15 deg at contact, then breaking the other way.
- The edge faces the travel at contact. Aim the blade through the target in front (-Z).
- Free arm: close guard in front on the wind-up, pulled low behind the hip after the cut. Never straight out to the side (T-pose).
- Two-handed: arms in front of the chest; the off hand lets go when the blade is over the head. Use a one-handed grip rather than an arm through the chest.
- Feet planted, hip height comes from the planted feet. In turns, pivot on one foot and swing the other round close.
- Thrust: hand really goes behind the hip with the blade level, then full extension (hand travels ~4 studs).
- Directions more than 100 deg apart need a slerp midpoint, or the arm snaps in one frame (85 deg/frame found that way).
- An opener with under ~6 frames of wind-up from the stance looks like a pop: add 2-5 frames (`delay` in moves.py).

## tools/posekit
`moves.py` (keys per move, from archetypes in `arch.py`) -> `py run.py [names]` (engine `eng.py`, writes new.json, prints overlap / wrist / tip speed)
-> `bash sheets.sh 34 d` and `sheets.sh cam e` (contact sheets, LOOK at them) -> `py snap.py` (joint snaps) -> `py export.py <out>` (Keys1-3.lua).
Install Keys1-3 as children of SS.SlashAuthor, then the usual rebuild chain. SlashAuthor plays keyed moves as they are; its old solver and
QACraft / tune / warp tables only run for a move with no keys. Attributes (hits, trail, cancel) live in the keys. clips.json = stances + the old clips.
Directions: az + = left, el + = up, over 90 = over the top. Overlap target <= 0.15 studs (arms against chest), legs <= 0.23.

## A whole new set from keys
`tools/posekit/hset.py` builds a full weapon set (4 cuts, 2 heavies, stance, carries, idles, draw) and `ex_hset.py` writes it as one Keys module.
- Slide the off hand along the haft (`gy`) between wind-up and contact; a fixed two-hand grip drives the far arm through the chest on wide swings.
- Let the off hand go (`two` = 0) whenever the weapon is behind the head, then take it back on the way down. Holding on cuts the arm through the head.
- A bulky head needs a point cloud for clearance, not just the haft line.
- Search the shoulder carry against the walk, the run AND every parkour clip: those move the arm but keep the carry's grip angle.
- New move numbers must miss every offset scheme already in the tables; check all per-move arrays, not just the clip list.

## Check the stance from BOTH behind-cameras first (hammer v3, user: "horrid idle stance")
`tools/posekit/greataxe.py game gameR front` draws each clip from behind-left, behind-right and the front, on the dark rig (h2eng.py `shot`). Run it from a folder that also has hammer.py, hset.py, eng.py, arch.py, lint.py, rend.py, clips.json.
- Feet set on a diagonal (one right-back, one left-forward) line up with one of the two behind-cameras and read as a single block. Spread them sideways (about 2.4 apart) with only a small front-back offset (about .5).
- On a black rig only the outline reads: gaps between arm and body, and between the legs, matter more than any detail in the pose.
- A big weapon held up hides the head from behind. Head of the weapon low, behind and out to the side reads as heavy and hides nothing.
- A heavy weapon may touch the floor, not sink in it: check the lowest corner of the model against the floor in the stance and in every follow-through.
- Give each hit of a chain its own line: high-right to low-left, rising backhand, flat and wide, overhead. Each starts where the last one's momentum stopped.
- `gr` slides the main hand up the haft. Not on the greataxe: the user wants the hand at the bottom of the shaft at all times (`GRIP` in h2eng.py overrides gr).

## Weight, speed, smoothness, wind-ups
Everything learned on the hammer and greataxe (twisting, no punch, arm glitches, silk, acceleration into the hit, hanging wind-ups, swapping the weapon model) is in [weighted-swings.md](weighted-swings.md), in the order to do it.
