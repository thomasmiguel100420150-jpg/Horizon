# Katana (two-handed, saya) — deep reference

The set the user settled on: "katana 1 set 1 is best" (2026-12). Set `Katana`, moves 101-110 (7-cut chain + 3 heavies), Keys14-18, weapon `katanasaya`.

## Files (`tools/posekit`)
| file | job |
|---|---|
| `katana.py` | every pose: guards, the cut chain (`moves()`), heavies, stance openers, mk wrapper |
| `polearm.py` | engine (execs `akimbo.py`): `k()`, follow-solver for two hands, `mk()` |
| `katana_tuned.json` | keys a tuner found; a row REPLACES hand keys (popped in code for the rows we hand-key) |
| `katana_v4.json` | base clips merged under the new ones (input of `rb.sh`) |
| `post.py` + `silk.py` | path/roll smoothing under joint speed caps (can stretch a too-fast whirl to 2x length) |
| `strike.py` | retiming only: wind-up, hang, speed into the hit, follow-through hold, trail times |
| `gate.py` | pass/fail; `saya.py` adds the sheath as part 9 (after the gate) |
| `sheath.py` | iai guard, draw opener, re-sheathe changes |
| `set_katana.py` | the in-game module: damage, hitbox, pause, shake, react per move |
| `rb.sh` | full build ~9 min; `rb.sh post` = from `katana_raw.json` (retime only, keys unchanged) |

## Coordinates
- `D(az, el)`: az + = left, el + = up, 0 = forward. Blade direction is in the WORLD; the right arm (`a`) is in the chest's frame (`yaw + a0`).
- Blade model: +Y along the blade, cutting edge -Z. 5.2 studs.
- Root: `y` hip height (guard -0.4), `z` forward negative (lunge), `lean`, `yaw` chest, `hy` head yaw, `spin` whole body.

## A key
`K(frame, blade(az,el), yaw, arm(az,el), [OFFH|WING], hl=0..1, lean=, y=, z=, hy=, spin=, **feet)`
- `hl` = left hand on the hilt (1 two-hand, 0 free). `OFFH` = loose free-arm pose; `WING` = arm out.
- Feet: `rx,rz,rt` / `lx,lz,lt`. Presets: `RS1` right foot steps in, `LS1` left foot steps through, `RF RL BK LF SQ` older.
- A key without foot fields does not force any: feet slide between the keys that have them. Never put a foot preset on a wind-up key "just in case" (it makes a second step).

## Anatomy of a cut that passes the user
1. **Coil** 3-6 frames: blade to the OUTSIDE of the side it starts from (az about +-110..140), el 20-40, arm azimuth goes with it, chest turned that way.
2. **Hit** 4-8 frames later: az ~0, chest square, `lean` 12-15, one foot steps (`RS1`), `z` about -1.1.
3. **Follow** 3-4 frames: blade to the far side (az +-100), same step, chest turned through.
4. **Hold** 6-15 frames, then **guard** `K(f,(14,34),10,(20,-8),hl=1,lean=3,y=-.3,z=-.3)`.
- The arm azimuth must travel ~60-90 deg with the blade. A still arm = a wrist flick, "doesn't look like a slash".
- Hips `y` -0.55..-0.85 at the hit, never held deep through the clip.
- Cuts go outside-in and ACROSS: flat or diagonal. No straight-down chops, no inside slashes.

## Openers of a chain (v21: "first 2 attacks kinda ass")
- Cut 1 and 2 are one pair: down across, then straight back up across. ONE cut each; two slashes with a dwell inside one attack read as mush.
- Stride `RS2` / `LS2` (rz -1.35), `z` -.75..-1.05, `y` -.35..-.55. The long `RS1` stride drags the hips to -1.3.
- End cut 2 high on the side cut 3 winds from, so 3 needs no travel.

## `mk()`
`mk(name, keys, n_frames, [hit_frames], cancel_frame, from_move, lunge=, lungeon=, l2=)`
- `from_move` = the clip it chains from: the first frame is that move's pose at its cancel. **Start the coil on the side the previous cut finished.**
- `adjust()` applies `ADJ` rows, then `SPEEDUP` scales keys (over-compressing makes hits LATER: strike re-stretches).
- Openers `Katana<Stance>H1` = `ks(stance) + SWIPE_OPEN`, built by `opener()`; they ignore the chain.

## Timing (`strike.py`, args `light heavy wind` = 650 720 0.72)
- tip speed cap: H list (Katana6, Katana7, heavies) 720, others 650.
- `wind` < 1 = quicker wind-up. `HANG` = the held beat before the cut (1 = long; Katana1/3 .25).
- Per clip overrides live in `one()`: Katana1 `wind .95, HANG .1`; openers `.62, .05`.
- Hard caps tried fastest first (1.6 → 1.0); the first version that passes `grade()` wins.
- Trail on/off: h-9/h+12; Katana1 h-5/h+6. A late `off` draws the pull-back as a hook.
- If a change in `strike.py` gives byte-identical output, your edit did not apply (inline statements + `^` anchored sed): grep it.

## Flow ("each attack should flow into the next")
- Cancel = last hit + ~0.1 s (during the follow-through), never after the hold.
- `strike.py` `FLOW` clips (Katana1-6): follow-through hold factor .4 (not 1.7), `HANG` .3.
- The follow-through of one cut is the wind-up of the next: alternate sides, or travel overhead; never come back to guard between hits.

## Gate: what each line means, and the false ones
| line | real? |
|---|---|
| weapon in the body / deep in an arm | real. Raise the wind-up `el`, or put the coil on the side the last cut ended |
| joint jump / turn jump `A>B` | real: B does not start on A's cancel pose |
| blade snap (63), chest snap (40), arm snap (50) | +10% reads as snappy; +30% reads as a glitch |
| blade jerk / snap "away from the hit" | usually keys too close together in a recovery |
| edge off the swing | often the cock-back (edge trails while drawing back). Measure per frame: 0 deg from hit-2 = fine |
| left hand off the shaft (.25) | cosmetic under .35 |

## Saya (sheath) — `saya.py`
Runs after the gate; adds part 9 (saya), part 8 is an empty Handle2. It only sheathes clips named `KatanaSheath*`, `*_Sheath`, and `Katana7` (mid-clip).
To sheathe mid-move: key the exact sheath-guard pose `blade (136,-18), yaw 24, arm (65,-46), hl=0, y -.65, lean 7`, hold it, then draw.
`saya.py` finds the frame where the blade (torso frame) is within 25 deg of `(-.9,-.31,.31)`, seats the saya on the blade there, yanks it back when the hand pulls, eases it home.

## Add one attack to the chain (worked: Katana7)
1. `katana.py`: `mk('KatanaN', keys, n, [hit], cancel, 'Katana<N-1>', lunge=, l2=6)` at the end of `moves()`.
2. `strike.py`: add to the H list if it is a finisher.
3. `set_katana.py`: insert the move row BEFORE `KatanaH1`; `cuts += 1`, `last += 1`, `attack` = cuts. Numbers must stay free (101 + rows).
4. `bash rb.sh` (~9 min), read the gate, render `py stills.py katana_all.json out KatanaN:<frame>:35 ...`.
5. `py setpipe.py katana pack shNN` → `_swordpush/copy.ps1` → Studio Edit:
```lua
game.ServerStorage:SetAttribute("SetInstall",nil)
local f=loadstring(game:GetObjects("rbxasset://_swordtmp/SetInstallshNN.rbxm")[1].Source) setfenv(f,setmetatable({TAG="shNN"},{__index=getfenv()})) f()
-- poll ServerStorage:GetAttribute("SetInstall") until "ok Katana, <n> clips" (~40 s)
```
Heavies are moves above `cuts`; right click cycles them. Left click chains 1..cuts.

## Remove a second set
Delete `RS.SwordSets.Set_<X>`, `RS.SwordWeapons.<X>`, its `SlashAuthor.Keys<n>` (check it holds only that set), its clips in `RS.SwordAnims`, then run the four authors and `SlashPaths.Source = SlashAuthor.paths()`.

## Complaint → fix (all from the user, this set)
| they said | do |
|---|---|
| "slow", "not snappy" | hit at 0.15-0.25 s: shorter coil (less azimuth), `wind` ~.95, `HANG` ~.1 |
| "slow to fast" | coil readable, then speed builds into the hit; no hold mid-cut |
| "doesn't feel like a slash" | arm travels with blade, chest turns through, flat/diagonal across, trail tight round the cut |
| "inside slashes" | start outside the body, finish on the other side |
| "super low to the ground" | `y` -.55..-.85 only at the hit |
| "quick back to back steps look goofy" | one foot, one step per cut |
| "spins look bad / cut at the start" | prefer no spin. If asked: coil, whole turn in ~10 frames, blade trailing flat at arm's length, cut as the chest comes round, no hang mid-turn |
| "vfx too in your face" | no `world` air crescent, no `zoom`, shake ≤ .6, short trail |
| "set X is worse" | do not regenerate a whole set from a loop; hand-key one cut, get approval, grow |

## The chain (measured)
| clip | what | hits s | cancel s | length s |
|---|---|---|---|---|
| Katana1 | forehand diagonal down across, ends at the left waist | 0.22 | 0.33 | 0.58 |
| Katana2 | one rising backhand back up the line, ends high right = wind-up of 3 | 0.13 | 0.25 | 0.48 |
| Katana3 | diagonal kesa, two-hand, big lunge | 0.20 | 0.28 | 0.67 |
| Katana4 | two-hand flat sweep | 0.22 | 0.28 | 0.55 |
| Katana5 | dragon rise (turning, in the air) | 0.25, 0.50 | 0.55 | 1.07 |
| Katana6 | triple crescent | 0.13, 0.30, 0.45 | 0.52 | 0.72 |
| Katana7 | sheathe, held beat, long lunging draw cut up to the right | 0.47 | 0.73 | 1.00 |
| KatanaH1 | heavy 1 | 0.43, 0.93 | 1.18 | 1.53 |
| KatanaH2 | heavy 2 | 0.25, 0.75 | 1.02 | 1.30 |
| KatanaH3 | heavy 3 | 0.37, 0.75, 1.12 | 1.33 | 2.02 |

State: sh63 installed 2026-12-21; next tag sh64, next move 111, next Keys19. Not play-tested.

## v22-23: straight and powerful (cuts 1 and 2)
`PL(f, th, tau, lift, yaw, arm)` in `katana.py` keys the blade on ONE tilted plane: az = th, el = lift + atan(tan(tau)*sin(-th)). Long coil (frames 4-8), th -122 → 122 in 7 frames, arm and chest on the same sweep, stop dead. `strike.py`: tip cap 820 for Katana1/2. Edge errors on these are the cock-back / pull-back only (`em.py`).
Cuts 3-7 are kept upright by a block in `mk()` (y *.55, z *.7, lean capped, stride ≤ 1.35).
