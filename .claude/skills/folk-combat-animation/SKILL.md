---
name: folk-combat-animation
description: 'Make and fix Roblox character movement as code (R6): weapon attacks and combos (sword, katana, greatsword, dagger, axe, hammer, spear, akimbo, unarmed), heavies, spins, flips, jumps, walk / run / idle, parkour, hit reactions. Ships a rendered GIF + numbered frame-sheet library to copy the movement from, a Blender posekit, a Studio exporter and playback scripts. Use whenever a move, moveset, swing, combo, stance, jump, walk, run or animation is made, fixed or copied from a reference GIF / video, or the user says it looks weak, soft, stiff, goofy, floaty, slow, repetitive, clips through the body, "make it feel heavier / snappier / cooler", "more body", "take steps", even without the word "animation".'
---

# Folk Combat Animation

> Public copy: the original game's source is not included, only its animation data (`tools/src/Keys*.lua`).
> Ignore references to other `tools/src` files; use `tools/posekit` and `tools/runtime`.

Movement is written as key poses in Python, solved to R6 joints, rendered in Blender to a GIF and a numbered frame sheet, checked by eye
and by numbers, then turned into a KeyframeSequence in Studio. No Animation Editor, no hand-posing.

## Read in this order (only what the task needs)
| you want to | read |
|---|---|
| set up on a new machine, get a first move moving in Studio | [start-here.md](references/start-here.md) |
| make a new move (any weapon, jump, flourish) | [making-moves.md](references/making-moves.md) |
| fix a complaint ("weak", "goofy", "clips") | [feedback.md](references/feedback.md) |
| see what exists / copy the movement of one | [catalog.md](references/catalog.md) → its `_sheet.jpg`; method in [emulate.md](references/emulate.md) |
| work on one weapon | [weapons.md](references/weapons.md) |
| walk, run, idle, jump, parkour | [movement.md](references/movement.md) |
| make it feel right in game (hit pause, steps, shake, sound, VFX) | [making-moves.md](references/making-moves.md) "In game", [runtime-and-vfx.md](references/runtime-and-vfx.md) |

## The loop (always)
1. **Look before making.** Open the sheet of the closest existing move. With a user's GIF / video: `py tools/posekit/gif_frames.py ref.gif refout`.
2. **Write the five phases** in frames: coil → release → hit → follow → finish (table in making-moves.md).
3. Copy `tools/posekit/newmove.py`, edit the marked block, run it.
4. **Read `out/<name>_sheet.jpg` yourself** next to the reference sheet. Never report a move you have not looked at.
5. Fix, re-run. Then export (`<name>.lua` is written for you) and tell the user it is not play-tested until they play it.

## Rules that hold for everyone
- Ask which move looks bad and in what way if the user only says "it's bad" and you cannot see it; do not rebuild everything on a guess.
- A move must read from **behind** (the game camera): silhouette of coil, hit and finish differ.
- Speed climbs into the hit and peaks on the hit frame; the finish is held, not eased straight back.
- Chest leads, then arm, then blade. Feet move when the hit needs weight.
- Nothing passes through the body or under the floor.
- In Studio: Edit mode only unless the user says to play; never publish; keep a copy of any script before changing it.
- Never invent asset ids. Clips registered at runtime work in Studio only; the live game needs published animation ids.

## House style (the original author's taste — confirm with YOUR user before applying)
Upright, experienced warrior. Snappy anime timing with a readable coil. Attacks sweep from outside in, across the body. Every move in a
chain is a different move. Spins cut at the END of the spin. VFX quiet. No goofy hops, no quick back-to-back steps. Big overhead coils,
held finishes, real steps on alternating feet. The sword and katana set 1 are the only sets signed off; the rest are working references.

## Deep references (the original project's full notes)
Some mention the author's own paths and transfer scripts (`_swordpush`, `copy.ps1`). On another machine use `to_roblox.py` instead.

| File | What's in it |
|---|---|
| [sword.md](references/sword.md) / [katana.md](references/katana.md) | the two signed-off sets, edit loop, what was rejected |
| [making-a-set.md](references/making-a-set.md), [pipeline.md](references/pipeline.md) | a whole weapon set: spec file, gates, install |
| [move-vocabulary.md](references/move-vocabulary.md) | every attack measured; how different is "different enough" |
| [posing.md](references/posing.md), [authoring.md](references/authoring.md), [weighted-swings.md](references/weighted-swings.md) | key posing, channels, weight, acceleration, throws and flips with real physics |
| [polearm-two-hands.md](references/polearm-two-hands.md) | two hands on one weapon (spear, staff, katana, greatsword) |
| [clearance.md](references/clearance.md), [qa-checklist.md](references/qa-checklist.md), [craft.md](references/craft.md), [bug-casebook.md](references/bug-casebook.md) | keeping the blade out of the body, pass lines, what reads as good, every bug seen and its fix |
| [combos-and-feel.md](references/combos-and-feel.md), [second-set.md](references/second-set.md), [numbers.md](references/numbers.md) | chaining, alternate sets, shipped values |
| [stances-idles.md](references/stances-idles.md), [hit-reactions.md](references/hit-reactions.md), [ranged-and-throw.md](references/ranged-and-throw.md), [parkour.md](references/parkour.md) | idles and draws, getting hit, bow / throw, parkour detection |
| [vfx.md](references/vfx.md), [engine-gotchas.md](references/engine-gotchas.md) | slash effects and camera, Studio traps |

`tools/README.md` lists the original game's full source (`tools/src/`, Edit-only author modules that rebuild all of it).
