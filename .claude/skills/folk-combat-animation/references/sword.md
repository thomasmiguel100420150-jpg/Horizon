# Normal sword (one hand) — Slash1-5 chain + Heavy1-4

User approved this version ("Good", 2026-12-21). Set `Sword` (`SwordSets`, moves 1-9, ready `SwordReady`), clips in `SlashAuthor.Keys1`.

## Edit loop (seconds)
1. `tools/posekit/swordpolish.py` overrides only those 9 moves of `moves.py`, solves with `run.chainrun` → `sword_new.json` (~3 s; prints clearance warnings, hit / cancel, tip speed, hip min).
2. Stills: `py swstills.py out Slash1:12:0 ...` or `py moves_strip.py Slash1 8 16 24`; speed per frame: `py spd.py` (should climb into the hit).
3. Install: `export.py` on `sword_new.json` (swap the input name), `vfxstudy.py wrap`, `_swordpush/copy.ps1`, in Studio Edit replace only those 9 lines of `Keys1.Source` (under 200k), then SlashAuthor.build → SlashPaths.Source = paths() → BowAxeAuthor → HitAuthor → ParkourAuthor.

## The nine moves
| n | move | made with | hit s |
|---|---|---|---|
| 1 | diagonal cleave, step right | `cut` tau 40 | 0.27 |
| 2 | rising backhand, step left | `cut` tau -45 | 0.25 |
| 3 | twin-cut flurry (2 hits) | two `cut`s merged | 0.22 / 0.47 |
| 4 | spin slash + blade twirl | `spin_lr`, `twirl` | 0.30 |
| 5 | front-flip slam + twirl | `flipchop` y 3.6 | 0.57 |
| H1 | heave-overhead stomp slam | `slam` | 0.67 |
| H2 | double whirlwind (2 hits) | `whirl` | 0.53 / 0.80 |
| H3 | rising spin launcher | `rise_rl` + spin | 0.60 |
| H4 | triple stab rush (3 hits) | `stab` x3 | 0.30 / 0.50 / 0.77 |
Multi-hit moves damage once per `HitTimes` entry (not rebalanced).

## `cut(s, tau, lift, w, o, h, f, c, n, frm, feet, big, deep)`
`s` -1 forehand, +1 backhand; `tau` + down, - up; blade stays on ONE tilted plane (el = lift + atan(tan(tau) sin th)) and is keyed frame by frame from `o` to `h` so it never jumps out of the coil. `big` widens the coil. Coil: hand above head, chest ~60 deg, weight back. Hit: chest through, wide stance, lean. Finish far past the body and freeze until cancel.

## What the user rejected on the way (keep these)
| said | fix |
|---|---|
| "super weak" (flat arm-height sweeps) | overhead coil, high to low, held finish |
| "hits feel soft" | `SwordCombat` moves 1-9: HIT_PAUSE .09-.2, SHAKE .4-1, camKick at contact even on a miss; `SwordFX` BOLD trail layers + LOW+BIG under each swing |
| "body barely moves" / "steps taken" | alternate RLb / LLb per hit AND carry the root forward in code |
| "pushes me far to the right" | a LinearVelocity lunge did that; never use it. Step with CFrame along the flat LookVector |
| "looks pretty bad, much more variated, special moves" | every slot its own archetype |

## Forward step (SwordCombat, moves 1-9)
Per `FX.hitsOf(n)`, start at t - 0.13: over .16 s smoothstep, `root.CFrame += look.Unit * d` (look = LookVector without y), stride 2.4 / finisher 3.5 / heavy 3; skip if a 3-stud ray ahead hits; stop when the swing id changes.

## Effects follow the move
`SwordFX` picks slam / ring / drag sound / crescent by move number (4 spin, 5 slam, 6 slam, 7 reap ring, 8 rise burst, 9 thrust). If a slot's move changes type, change its effect too.

`tools/src/Keys1.lua` = installed rows. `tools/src/SwordCombat.lua` and `SwordFX.lua` are older than the place: read the live scripts before editing them.
