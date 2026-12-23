# The user's style rules (quoted) and what they meant in numbers

| User said | Meant | How it was met |
|---|---|---|
| "make the main swings a lil less goofy, more agile" | smaller torso tilts, quicker, tighter free arm | `M.AGILE` (yaw ×0.85, pitch ×0.55, roll ×0.5, free arm ×0.55-0.6), cut speeds 0.85-0.95, cancels 0.37-0.83 s |
| "the second swing of both the sword and axe are goofy, it moves the hips in a weird way along with the left arm" | feet swapping, big side roll, flung free arm | planted feet, weight before turn, roll ±14, free arm across then back low: flare 72 → 29°, axe 109 → 51° |
| "the right click heavy move ... where it pierces straight through ... looks bad"; "u messed up the heavy attack ani bad. completely rebuild that one" | a thrust must read as a straight line | fencer's thrust: arm + blade on one level line on the target, step, hip snap, full reach, hold, recover |
| "remove any elevation in the dummy and animations other than the flips" | grounded | body y ≤ -0.3 on all but `M.FLIPS`; no launches; hit reactions y ≤ 0 |
| "the character should not physically move" (lunges) | planted | lunge velocity off, body offset ≤ 0.25 |
| "the hit reactions look too stiff, make them more dramatic" | bigger, looser | body ×1.5, arms ×1.6, steps ×1.35, loose springs |
| "a lil more flow and movement on the idle stances" | alive but seamless | weight shift, late hips, head glances, hand drift, whole cycles per loop |
| "idle stance a lil messed up" (screenshot) | splayed arms, wide feet | hands near the body, feet 2.0 apart |
| "weapon twitch glitch in idle ani" | one-frame flips | tricks without floor lift, `M.guide`, twirls with the arm raised; peak jerk 3-4°/frame |
| "sword glitches on sword heavy" (screenshot), "blade through the sword arm" | arm clipping | own-arm box counted, ≤ 3 frames as a blur |
| "fix and visual bugs", "polish", "fix blade logic bugs" | pops, tunnelling, hit timing | depop, round, guide / detour / tip, contacts for hit frames |
| "make a weapon switch ani" + "add a flash when the weapon swaps" | draw clip + model swap mid-clip | Draw_* + SwapTime + grip flash |
| "make another animation set for a bow and another for a axe, include a weapon throw and retrieve for the axe" | full sets | BowAxeAuthor / Client / Server, server-validated |

General taste, from all of the above: loose, fluid, whole-body, anime-readable silhouettes; the body leads the blade; nothing flails;
grounded unless it is a designed flip; every pose readable at a glance; no clipping ever. When a fix stacks patches and still looks
wrong, rebuild the move from a clean idea.

Process rules (from the briefs): Edit only; never stop Play; no Studio undo; never publish; no backup folders in the place (keep backups
on disk); don't touch other sessions' systems (UI, VFX lines, camera) without coordinating; no generated or Toolbox meshes (weapon models
from Parts or Blender); never invent asset ids; remind the user to save; clips need publishing for live.

## Air and movement (2026-12-19)
- "sword throws need to be better and make sense as well as flips, physics should be somewhat realistic": one gravity, parabolas, steady spin, turn rate changed only by the tuck.
- "jumps and flips need a knee bend or some sort of lift off": crouch over planted feet first, always; absorb on landing.
- "make more moves": add moves with a new idea each, not re-angled cuts.
- "really agile and smooth movement set for no weapon in hand": short loops, light feet, landings that run on instead of stopping.
- "subtle vfx": dust and thin wind lines only, tinted to the floor, no glow, no shake.
- "idle stance kinda odd, should always be mostly upright w normal angling" (unarmed, 2026-12-19): idles stand up straight and face forward. Unarmed shipped at lean 8-11, yaw -18..-22, feet split .72 / -.62; now lean 1-3, yaw -3..-7, feet under the shoulders with one half a step back, arms hanging evenly, half the sway. Fidgets and draws start from that pose, so their crouch and turn shrink too. Aim for torso tilt <= 5 and yaw <= 10 on any new idle.
- "legs detach a lil too much": leg tops stay on the hips in every clip, walk and run included (`hips.py`).
- "looks even goofier than before" (a run invented from numbers): start from the studied run and change little. Arms below the shoulder, limbs on their joints (`pinrun.py`, `refs.py`).

- "lots of collision between weapon and arm, weapon should be held at the bottom of the shaft" (greataxe, 2026-12-19): long weapons are gripped at the bottom end. Run an arm check as well as the body check (`armhit.py`).

## 2026-12 combat session, the user's words
| they said | rule |
|---|---|
| "attacks should always come from outside ... more swiping across" | no inside slashes, no straight-down chops |
| "don't feel powerful / strong / straight of a slash enough" | blade on one plane, long coil, full arm extension, hard stop, a bit more hit-pause |
| "each attack should flow into the next" | cancel during the follow-through, no held pose, alternate sides |
| "super low to the ground" | hips dip only at the hit; stride <= 1.35 |
| "quick back to back steps looks goofy" | one step per attack |
| "spins look bad / slash occurs at the end" | turn first, cut as the chest comes round; default to no spin |
| "vfx way too in your face" | thin trails, small shake, no air crescent or zoom |
| "set 1 is better" (after a generated second set) | hand-key and get one cut approved before growing a set |
| "faster, slow to fast" | readable coil, then speed builds into the hit |

Process that worked: change one or two attacks, show, ask. Read the motion check per frame before trusting an edge-angle flag (it fires on the cock-back).
