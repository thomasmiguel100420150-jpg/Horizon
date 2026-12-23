# Two hands on one long shaft (spear, staff, glaive, halberd)

Built for the spear (moves 92-100, 2026-12-19). Engine `tools/posekit/polearm.py`, moves `spear.py`, model `spearmodel.py`, spec `set_spear.py`.
`weighted-swings.md` 3 says "let the off arm go". That holds for wide one-handed swings. With a long shaft both hands CAN stay on, if the rules below are kept.

## The idea
R6 arms are straight 2-stud sticks: the fist is 1.4 from the shoulder pivot, always. Two fixed lengths can't hold two fixed grips, so **one grip has to slide**.
1. Right arm and shaft are keyed as directions. The weapon hangs in the right fist (SwordMotor). Its translation is free, so the shaft may slide through that fist: channel `g` = studs along the shaft where the fist is.
2. The left fist is never keyed while it holds. It sits where the shaft line cuts the sphere of 1.4 round the left shoulder. That gives 0, 1 or 2 points: `t = m +- sqrt(1.4^2 - d^2)` (m = nearest point on the line, d = its distance from the shoulder). Take the one nearest to the last frame, otherwise the hand jumps from one to the other.
3. When d > 1.4 the line is out of reach by d - 1.4. The solver pays for that (22 per stud + 40 per stud squared), the shoulder may give up to .38 studs, the rest shows as a gap. Gate: hand within .25 of the shaft, arm within .4 of its socket.
4. `hl` (0..1) releases the hand on purpose, over 4 frames or more. While it is off, the arm follows its own keyed direction `L`.

## Stand side-on, or it can't work
Facing the target, the two shoulders are 3 studs apart ACROSS the shaft: no shaft line passes within 1.4 of both. Turned 64-80 degrees (right shoulder back, head looking at the target) they line up ALONG it. In the stance here: torso yaw -74, right arm (-70, -66), shaft (6, 6), fist at g -2.0, the hands end up 3.0 apart.
In a side-on body "leaning at the enemy" is ROLL, not lean, and "coming through" is yaw rising (butt strike: -74 to +46).

## A thrust
| | wind-up | 2 frames before | hit | out |
|---|---|---|---|---|
| yaw | -82 | -76 | -70 | -67 |
| roll | +10 (away) | -4 | -16 | -20 |
| hips z | +.48 | -.1 | -.75 | -.95 |
| right arm (az, el) | (-162, -40) | (-130, -64) | (30, -56) | (24, -40) |
| grip g | -1.5 | -1.9 | -2.4 | -2.6 |
- Four things add up: rear arm from behind to the front, shaft sliding through the fist, hips, back leg. Any one alone looks like poking.
- **Stay side-on through the hit.** The first version opened the hips to -46 like a sword lunge: the front shoulder left the line, the solver dragged both hands after it, the point drifted 3 studs left and the front hand missed by .5. At -67 the drift is under 1, the hand misses by .1 and he reaches a stud further.
- The shaft stays on the target line the whole time (`aim` = frames where the solver may hardly touch the shaft). A thrust whose point wanders is a bad slash.
- Arm and shaft at least 35 degrees apart, or the butt runs up inside the forearm. If the arm must line up with the shaft (one-handed full reach), slide the fist to the butt: g -2.9 of -3.2.
- No cutting edge: thrusts and butt strikes go in `NOEDGE`.

## Wheels
- **In front (propeller)**: plane upright, hand well forward (arm el 24-30), legs NOT in front: feet within .65 of the hips. Grip near the middle (g .5-.7) so neither end reaches the floor. 180 degrees every 7 frames.
- **Overhead**: a raised fist is at 1.9 studs, the top of the head at 2.0. A level wheel therefore goes through the head, always. Carry the hand OUT (az -80, el 48-55) and tilt the plane so the far side rises (about 27 degrees), lean the body away 11-13.
- A raised arm's pivot is not at 1.5 but slides in to 1.0 from the centre. A solver that ignores that thinks the hand is .5 further out than it is and misses the head collision.

## Solver (polearm.hold)
Every frame has about 1,000 candidates: right arm turned up to 48 degrees, shaft up to 24. Cost = how far from the key + depth in the torso, head, legs, both arms (with .06 clearance) + floor + reach of the left hand. A shortest-path pass (Viterbi) picks the calmest run through all frames, then two finer passes (16 and 8 degrees) with smoothing in between. One clip takes about a second. The old way (fix every frame on its own) twitches.

## What went wrong, so you can skip it
| seen | cause | fix |
|---|---|---|
| left hand 1.9 studs off the shaft in the very first pose | body only 64 degrees side-on, reach too cheap | yaw -74, cost 6 -> 22 per stud |
| arm jumps 43 degrees on frame 1 | corrections forced to 0 on the end frames only | fade them over 5 frames |
| idle: spear tilts 30 degrees half way for no reason | `hl` crept from 0 up to .05 between two far keys, and the solver began reaching | key `hl=0` at both ends of every free stretch |
| lunge slides sideways, looks like a push | hips opened too far (see A thrust) | yaw -67 at the hit; check with `tip.py` |
| ready loop "ends off the stance" by .95 | loop solved on its own chose another roll about the shaft | `onto()`: turn the whole loop by one constant amount, then close the seam |
| 360 degree whip at the start of move 6 | the last move ended on spin 368, the next key said 70 | wrap spin / flip / side to +-180 at every join |
| plunge: 2.3 studs of spear under the floor | hands at the butt | slide the grip forward (g -.35) as it goes in, flatter shaft (-37) |
| shaft through the head when the spear goes from behind him to his left | no path that way at shoulder height | lift the hand first, go round over the head |
`py where.py spear Spear3:0-12` says which body part, how deep, and where on the shaft. Use it before touching a key.

## Carrying it
Walk: upright like a staff, arm out to the side (-62, -38), g -.85, butt clear of the floor. Run: level, low on the right, point BEHIND him (-164, 9). Both swing only 12-22% of the empty-hand arm, or the long end lashes about.
In flips the point passes under the feet: list those clips in `AIR`.

# Two hands on a SHORT grip (katana, greatsword hilt)

Katana, moves 101-109: `katana.py`, `katanamodel.py`, `set_katana.py`. Same engine; the model sets `HILT=True` (left fist stays at `gs` = -1.15), `ONE=True` (one cutting edge) and `slip` (shoulders roll in).

## First the guard, judged by eye, before any move
The first version passed every number and the user said "why is it held backwards, why is it not held like an actual katana". He stood side-on with the blade over his right shoulder, and ran with it pointing behind him. **The gate can't see a wrong guard.** Render the ready pose from behind, front and side, hold it next to how the weapon is really held, and only then key moves:
- chest square to the enemy (yaw 15-20), right foot a step ahead
- both fists in the middle, in front of the belly: right under the guard, left on the pommel end
- point at his throat, edge down
- overhead (jodan): hilt above the forehead, blade 60-70 degrees up and back. Shoulder guard (hasso): hilt by the right side of the chest, blade upright
- flips in hasso, both hands. Walk, run and jump: see "On guard, off guard" below

## Why two stiff arms can do it: the shoulders move
Arms 1.4 from shoulders 3 apart can't meet in front of the chest. **Don't turn the body to make them fit: let the shoulders roll.** `slip(d, s)`: the more an arm reaches across the chest, the further its shoulder goes in (.5), forward (.55) and, when raised, up (.4). Nothing detaches: the shoulder moves over the chest, not away from it. Pivots without the twist term (`not HILT`), or solver and final pose disagree and the fist floats .3-.5 off the grip.

## Where the blade can point, seen from the chest
-100 (right) to about +5 (left), any height. So cutting to the left the chest turns WITH the blade (blade az 60 = yaw 60), to the right it can stay. `K(f, blade, yaw, (az, el))` keys the right arm in the chest's frame: (22, 0) the guard, (34, 52) overhead, (12, 26) hasso, (26, -20) end of a cut, (-40, -44) one-handed at the side.

## What went wrong
| seen | cause | fix |
|---|---|---|
| "held backwards" | shoulders nailed down, body turned 72 degrees to fit | shoulders roll, chest square |
| pommel in the belly or chin around every cut | blade ends at -34 degrees, so the pommel comes up and back | end a cut at -14 to -22; blade 30 up on the way back to the guard |
| guard in the forehead overhead | arms keyed too steep, head leaning back | arms (34, 52) = in front of the forehead, head down a little, blade steeper |
| hilt at his face in the sheath pose | both hands on it | at the hip only the right hand holds (`hl=0`), the left would hold the scabbard |
| left arm 47-82 degrees a frame | `hl` let go inside the strike | let go before the wind-up is over |
| loop seam | left hand solved fresh at both ends | `onto(Q, Q[0])` after `follow` |
| feels soft though it passes | a key half way through the strike | the key 2-4 frames before the hit stays near the chamber |

## On guard, off guard, and more than one guard (think Ghost of Tsushima)
A two-handed guard is for fighting only. The user on a run in hasso: "he doesn't hold it like that while running". So a sword set has two lives:
- **off guard** (`calm`): stands upright, sword low in ONE hand, point ahead and down, looks round now and then; strolls the same way
- **run and jump**: always one hand, blade low and out beside him, trailing a little, left arm pumping
- **on guard** for `alert` seconds after a cut, a hit taken or the stance key: the two-handed guard he last chose

Set row: `calm = { ready, gait }, alert = 8, stances = { ready, ... }`; GaitPlayer does the rest (`tools/src/StancePatch.lua` = the patch to GaitPlayer and SwordFX). First stance = the one every cut starts from and ends on. Build them with `guard(name, body, arm, blade)` in `katana.py`:

| stance | body | arm (chest) | blade (world) |
|---|---|---|---|
| seigan, home | yaw 26, low, right foot far ahead | (20, -18) | (3, 24) |
| Water, hasso | yaw -14, left foot ahead | (12, 16) | (-128, 66) |
| Wind, kasumi | yaw 58, head to the enemy | (6, 58) | (4, -16), point drops at his eyes |
| Moon, jodan | yaw 6, leaning back a little | (34, 52) | (172, 58) |

For kasumi the hilt only comes up to the temple when the chest turns far (58) and the blade points slightly DOWN; level, it sinks to the chest and reads as a thrust.
**Edge:** a blade tipped back over him needs `follow(..., edge=(0,0,-1))`. Without it the "edge down" default turns the spine to the enemy.

## Ferocious and precise
Longer blade (5.2), keys within 4 frames of the hit pulled 20-25% closer to it, lean x1.25, step x1.08: tips 190-350 studs a second, then he stands still in the end pose. Speed comes from the short cut and the dead stop, not from a shorter wind-up.

## Subtle VFX
`subtle = true` in the set module: thin see-through trail with a bright edge line, hit = one thin line + 5 sparks + a little blood along the cut, no crescents, rings, cracks or impact frames on lights (heavies keep one). `FX.glint` runs a light up the blade when a guard is taken.

## Fast, slow, fast, slow: solve the path, then time it (`retime()` in `katana.py`)
The user on cuts keyed straight at 60 fps: "more velocity near strike", "more fluidity in between each attack, like fast to slow to fast to slow". Key spacing is a bad tool for speed: pulled-in keys give a jerk, then a dead stop (tip 0-10 studs/s for 10+ frames), and the edge solver cannot keep up.
1. Solve the whole move in slow motion (`SS = 2`: twice the frames). The blade roll has time to follow.
2. Play the path back with a speed curve over its arc length:
   - **wind-up**: quick off the mark, sinking into the hang. Never zero: 9 studs/s in the hang
   - **strike**: exponential rise over the last 6-7 frames (45 > 120 > 235), peak ON the hit frame
   - **after it**: dies away over ~10 frames to 20 studs/s at CancelTime, and the next clip starts at that same 20. That is the flow between cuts
3. `tremble()`: strain in the hang (.28 deg), a shiver after the hit (.9 deg), whole upper body about the waist so no grip opens.
Flying moves keep their own time (gravity). See the curve with `py flow.py <set>`: hits in [], and frames where a fast blade does not lead with its edge.

## Stop nudging keys by hand: tune.py / chain.py
When gate.py fails on small things (hilt in the forearm, edge off by a few degrees), hand fixes move the fail to another frame. `py chain.py Katana4 Katana5 Katana6` jitters the in-between keys (never the hit or cancel keys), 14 seeds side by side, and keeps the fastest pass: ~2 min a move. IN COMBO ORDER, since each move starts in the pose the last one ended in. Result = `katana_tuned.json`, read by `katana.py`; delete a row to go back to the hand keys.

## Per-strike shake, and both hits of a two-hit move
`tools/src/FlowPatch.lua`: SlashPaths windows for moves > 100 reach from the first hit to the last (two-hit moves had no trail and a wrong spark direction on one hit); subtle sets kick the camera on every strike, hit or miss (trauma .38 light / .5 heavy + a .13 / .22 stud nudge the way the blade travels: `Kick:Fire(trauma, punch, worldDir)`).

## Stance changes are animations, never cross-fades (`flow()` in `katana.py`, `tools/src/DragonPatch.lua`)
The user: "when the blade gets raised above the shoulder it just teleports ... needs to be animation for every part of the movement". A .35 s cross-fade between two guards turns each joint the short way: 4-6 studs of blade jump and cut through the body. A faster or slower fade does not fix it.
- **One clip for every change that can happen**, named `<From>_<To>`: each guard to the next, home to all, all to home, off guard to all, all to off guard (16 for 5 stances). First and last frame = the exact first frames of the two stance loops. Put a circle in each: wheel beside the arm, halo round the head, moulinet past the hip. 42-67 frames
- **Time them by how far the blade TURNS, roll included**, not by tip travel: max 24-29 degrees a frame, or a fast roll reads as a snap. `py stancesnap.py <set>_all.json <Name>` checks both ends and the fastest frame
- **A first cut out of every guard** (`opener()`, clip `<Guard>H1`): same HitTime, CancelTime and cut as move 1, and it runs into move 1's poses after the hit, so move numbers and the server do not change. Needs `pri = "Action2"`, else SlashAuthor skips it (it has no move number)
- **In the game** (`row.flow = "<prefix>"`): standing = whole clip at Action. Moving = the same clip with hips, head and legs at Pose.Weight 0 over the walk. Change the loop beneath only after the clip has faded in (.16 s), else it shows through. Cuts, jumps and landings all end in the first guard, then flow back to the chosen one. GaitPlayer publishes the guard as the character attribute `Stance`; SwordCombat picks the opener by it
- Skipped on purpose: run <-> stand still fades (.4 s), heavies out of a raised guard blend in over .26 s

## Dragon style: making a set less boring
The user on correct but plain cuts: "overall this is just boring ... super liquid dragon style ... spins". The blade never stops: the follow-through of one cut is the first half of the next circle.
- Every move gets one signature: moulinet, full turn under the blade, back-turned coil, one-hand figure of eight, leap with a turn, two halos before the overhead, double spin. No signature twice
- Turns use `spin` with the pivot on the planted foot (`px`,`pz`); the free hand goes out (`L=OFFH, hl=0`) and returns before the two-hand cut
- The edge has to lead in the circles too: `rollfix2` gets anchor frames every 8 frames, not only the hits
- Keys near the body fail the gate by .1-.4: do not hand-fix. `py chain.py Katana1 ... Katana6`, rebuild, then `py chain.py openers flows`. tune.py now loads `katana_state.pkl`, 3 s a try instead of a full build
- Trails for flow: edge line lives 1.7x longer and the sheet .6 of that, so one circle is still there when the next starts; `FX.wake(char, n, clock)` draws the tip line on any clip

## "Needs to really slash, slower in the beginning, more speed near impact, blade glitches" (katana v6)
- **Wind-up speed shape**: `x*(1-x)^1.3`, never quick off the mark. Tip 15-55 studs/s on the way back, ~2-10 in the hang, then 6 frames: 26, 74, 145, 247. A wind-up that peaks at 120+ steals the cut's contrast
- **The cut goes on past the hit**: key the cancel pose a long way round (blade at 108 degrees left of the target, not 58). The follow-through is also the next cut's chamber
- **Hold, then go home**: after CancelTime the blade has moved ~10 % at .1 s and under 30 % at .2 s (`x^2.2`), so a slightly late click still starts near the cancel pose
- **Roll is solved last** (`reroll`): after retime, carry the blade's frame along without roll, then least squares over the whole clip: edge leads only where the blade is fast (h-5..h+3), as little and as smooth a roll as possible elsewhere. Solving roll before the retime squeezed 150 degrees of it into one frame: THE blade glitch
- **Path length has to count chest and arm rotation** too, or a spin under a still blade whips round in 3 frames
- `SMOOTH=1` in the set file: gate.py limits degrees a frame for blade (63 at the hit, 42 elsewhere), chest 40, arms 50, blade in the fist 72, and sudden changes of turn (25). v5 broke 34 of these while passing every older check. `py glitch.py <set>_all.json <Name>` prints them
- **In game** (`FlowFix.lua`): SwordCombat gave every follow-up cut a .05 s blend, also when the click came .4 s late and the blade was nearly home: a snap. Now the blend grows with how late the click is (.05-.24 s), and the combo window of flow sets is .3 s

## "Too snappy, needs to be more elegant and artful" (katana v7)
v6 went from 26 to 247 studs/s in 3 frames: strong, but robotic. Elegance is NOT the same clip played slower. What changed, in order of effect:
- **The cut swells**: `v = lo + (V - lo) x^p` over 11-12 frames (`curve()`), not an exponential. With a given path and peak an exponential always squeezes itself into 2-3 frames, however long the window. Now 10, 27, 59, 104, 169, 186, peak still ON the hit. Contrast stays: 6 in the hang
- **Keyed time and played time are separate** (`PACE`): the path is solved as keyed, then each stretch lasts longer: wind-up x1.3-1.5, between hits x1.25, hit to cancel x1.35, way home x1.3. Combo 5.6 > 7.3 s. Flying moves: ground parts x1.4, flight x1.14 (`soft`)
- **The chest goes first** (`LEADF`): yaw and head keys 1.5 frames before the arm and blade keys
- **The free hand dances**: `WING` (104,-14), opened out behind him during one-handed cuts, back to the hip between them
- **Each wind-up is a circle**, each end a gesture: the finisher sweeps the blade clean (chiburi) and brings it home
- Stance changes about 1 s long, at most ~14 degrees a frame; shiver after the hit .4 degrees (was .9); camera nudge halved, ribbons live longer (`SoftFix.lua`)
- tune.py keeps the SMOOTHEST passing version now (`rough()`: third difference of chest, arms and blade), not the fastest

## "Twitchy, struggles with spins": the silk pass (katana v8, `silk.py`)
Cause, seen in `wob.py` (max turn / max CHANGE of turn per frame for chest, arms, blade): a spin began at 40 degrees a frame and crawled out at 2, the chest whipped backwards one frame before it. Peak speed looked fine; the change per frame is what reads as a twitch.
Do NOT re-key or retune for it. One last pass over every finished clip, keys untouched:
1. smooth each joint in its PARENT's frame (sigma 2.2 frames, less at hits, none at first / cancel / last frame, so joins and sockets hold)
2. redistribute time: evens out speed away from hits, caps chest 17, arms 30, blade 36 degrees a frame and the change of each. Poses do not change; hits stay on whole frames, attributes follow
3. where rounding cuts through the body: back towards the keyed path there, try other tempos, then move arms + weapon together up to .12 stud outwards
Result: change per frame down 50-75%, combo 7.3 > 7.0 s. Targets: chest change under 10, blade under 14 (18 on heavies).

## "Still shaky, could it come from the arm?" Yes (katana v9, `silk.py` rewritten)
Look at the LOCAL joints in `wob.py`, not only at the world ones: the right shoulder slid .28 studs in one frame, the wrist turned 36 degrees a frame against the arm. The solver (`viterbi`, 12 degree grid) and `slip` wobble the arm; a blade hung from a smoothed arm still inherits it.
- **Blade calmed in the WORLD, arm in the chest's frame, the fist only carries it.** One linear solve per signal (`calm`: follow the keyed path, least change of acceleration, pinned at first / cancel / last frame). Closer to the keys at hits (weight 1+14)
- Shoulder offsets get the most smoothing; the left hand is aimed at the grip again afterwards
- Pommel or blade in the forearm: `turn` the blade about the fist, away from whichever END touches (sign = arm . blade)
- `grade()` lets gate.py itself pick the version. A cut whose peak falls under 25 degrees a frame gets quicker time through the hit
- No synthetic shiver after hits (`tremble` is off): users read it as a glitch
- Game side: 1 > .06 playback speed in one frame is a twitch too. `DragFix.lua`: a sin^2 dip costing the same time
Left over in gate.py: three grazes .005-.015 over the limits (Katana1 arm, Katana3 and Ready_Moon body).

## "Held wrong, floating in front of him" (spear, akimbo, katana; found 2026-12-20)
Clips drive a frame at the weapon's ORIGIN, blade up +Y. The motor drives the part called Handle. SetInstall used the visible grip for that: a cylinder on its side, so in the game every such weapon sat 90 degrees off while the Blender film looked right. Handle is now an invisible upright part at the origin (Handle2 at -3,0,0), the visible one is Grip / L_Grip.
A film never tests the attachment: after every install run `tools/src/AttachCheck.lua` (StarterCharacter joints x ready pose x weapon model). The far end must lie along Handle +Y; grip to fist under .2 studs is not enough, the sideways weapons passed that.

## "Needs high speed when slashing, like the other weapons: fast, aggressive, world slashing, powerful" (katana v10, `strike.py`)
Smoothing had cost the speed: peaks 160-220 studs/s, first hit at .7 s. Other weapons peak at 200-400 with the first hit at .2-.5 s. **Compare with the sibling sets after every smoothing pass.**
- **Smooth first, then change only WHEN.** `strike.py` runs after `silk.py` and moves no pose, so it cannot bring back shake. Time runs faster in a bell around each hit (rises over about 6 frames, falls over 4) until the tip reaches 330 (cuts) / 370 (heavies) studs/s or a joint reaches its cap: blade 60, arms 47, chest 37, arm in chest 27 degrees a frame, shoulder slide .34 studs
- Wind-up x .78 only where the blade travels; where it hangs it keeps hanging. The contrast makes the hit
- Faster sampling shows the edge a little off: `edge()` adds a smooth roll about the blade, then `clear()`
- Result: peaks 230-280 at 60 fps, combo 7.2 > 5.4 s
- Game side: shorter drag on hit (pause .05 light, .08-.09 heavy), a long one eats the follow-through. `WorldSlash.lua` + `world = true` in the set: one crescent of cut air per hit, 5 studs out (9 on moves with `frame = "hard"`); thicker trail, camera kick x 1.35
- `wob.py` change numbers rise inside the strike (about 20). Judge shake only away from the hits; gate.py does that

## "Fix blade logic, still twitching a bit much, more realism" (katana v11: `silk.py`, `post.py`, `strike.py`)
Run `py twitch.py <set>_all.json` FIRST. It counts what the eye calls a twitch: stutters (speeds up again for under 10 frames), flips (swing turns over 60 deg in 3 frames), roll about the blade's own length, roll reversals, and whether chest, arm and blade peak together. `wob.py` (max values) had missed all of these.
- **The idles twitched, not only the attacks.** Solver grid steps: blade still for 10 frames, then 1.8 deg in 3 frames, over and over; the walk 6 times a stride. Every loop goes through `loop()`: three rounds in a row, smoothed as one, the middle kept, frame 0 pinned (the stance joins need it)
- **Blade roll.** Solved frame by frame, the edge made the blade spin up to 580 deg about itself per attack. `unroll()` = a frame that never twists along the blade's path + the least roll that puts the edge first at each hit, shortest way round. `rolls.py` shows where the rest is needed
- **Speed between cuts follows the BLADE, not the busiest joint**: one swell, ONE hang right before the cut, the strike. The finisher used to stop twice in its wind-up (`sp.py` prints degrees a frame)
- **Realism = the body is on its own clock.** Chest, head and legs run on a softened copy of the blade's time, 1.6 frames ahead near a hit: the body starts, the arm follows, the blade snaps last, the body settles. The left hand is solved again afterwards. Because the chest no longer has to keep up, the blade may be faster
- Rounding hits to whole frames piece by piece makes a speed step AT the hit (left arm 55 deg jump). Spread the correction (PCHIP)
- In the game: the drag on hit dips to .55 speed over 4.2 x pause (was .22 over 2.4 x pause): same time lost, no visible stop
- Build: `bash rb.sh` = poses + polish + gate (3 min), `bash rb.sh post` = only the polish (35 s)
Left: KatanaReady_Moon grazes the body .16 (limit .125) for a frame or two; Katana5 chest 40.3 (limit 40).
- **v12 "too smooth, make it snappier, anime"** (`strike.py`): the speed burst got much narrower (3.2 frames before / 2.2 after the hit, was 6 / 4), a deeper hang before each cut (x2.7 time on the first, x1.9 on later ones), a held follow-through pose about 6 frames after each hit (x2.1 time), cut speed asked 520 / 560, and the body clock softness cut to .3. In the game, the hit-stop is sharp again: .8 dip over 2.6 x pause. Smooth = the speed spread out. Snappy = the same distance packed into 3-5 frames between two held poses.

## Saya (scabbard) + sheathed stance (katana v13, sh40)
- The saya is a 10th keyed part: frames carry 10 parts, 8 = Handle2 (all zeros = none; ex_hset writes zeros, SlashAuthor skips a zero quaternion), 9 = "Saya". SlashAuthor: KPARTS += "Saya", mot.Saya.C0 = RS.SwordWeapons.Katana SayaC0 attr, J.Saya = tr("Saya", P.Torso, P.Saya), TREE.Torso += "Saya". Game: SwordServer.arm builds Motor6D "SayaMotor" Torso -> weapon.Saya with C0 = SayaC0 (removed on swap). SetInstall welds S_* parts to a "Saya" origin and writes SayaC0 from Parts.lua `saya = {...}` (setpipe reads WEAPON.SAYA).
- Pose maths in Python, after strike + gate (`saya.py all0 -> all`): the saya's own frame = the blade's frame when fully in. Rest = REST_AT in the torso frame (saya_fit.py: searched so it never touches him in any katana clip). Clips named KatanaSheath* (start in) / *_Sheath (end in): saya on the blade's line; once the hand pulls (.06 along the line) it is yanked back OUT 4.55 along it over EXIT 5 frames, then slerps home over EASE 12 (reverse for sheathing). Left hand IK onto the koiguchi while it holds it.
- Why the snap: an R6 arm reaches ~1.5, the blade is 4.6 long, so a real slide-out can't happen. At 60 fps a 5-frame saya-biki reads as the draw.
- Moves: KatanaSheath loop (iai crouch, saya across the belly, right hand on the hilt), KatanaSheathH1 = rising draw (nukitsuke) into the shared kesa `cut` (CUT global) so it IS Katana1 from the hit on (opener() needs the same length: same PACES wind 1.5). Flows Sheath_Ready (draw path), Ready/Moon/Calm_Sheath (chiburi + the draw path reversed; Calm skips the flick, it clipped the leg). A horizontal draw to the right fought the K1 blend (blade through the floor).
- Renders: free_preview/still_preview draw S_ parts in the Handle2 slot (10-part frames remapped). stills.py all.json out clip:frame[:yaw] ... = quick still sheet.

## Gravity cuts (katana v14, sh41)
- A cut from above has to read as a fall: the blade goes UP over the head (apex el 66-86, arched back, y~-.1), crosses the zenith (keys at az 180 / 0 with el 86: az snaps there but it's a 4 deg cone), then falls in the vertical plane to el ~0 at the hit with the hips dropping (y -.85, lean 9, z -.95). Before, apex was el 42 and the hit a diagonal sweep.
- strike.py: vz = how much the tip moves down at each hit; down (>.45): longer hang at the top (x2.8), speed-burst left tail ramps over 13 frames, hard stop, heavier held follow-through (x1.9, sigma 3.4). Up (<-.45): leaves the coil at full speed (left 2.4), slows as it climbs (right 4.2). Retiming alone can't add a ramp: the pose path decides how far the tip travels per frame, so change the keys first.

## Grounded katana, faster cuts (v15, sh42)
- No jumps or kicked legs: Katana5 and KatanaH2 lost their AIR_/rl/rk/ll/lk/hk keys, FLY and the back-flip `turn()`; H2 now rises over the head and chops (apex keys az 176 el 86). Feet never leave the floor (highest foot y -1.5 vs root).
- **katana_tuned.json overrides the hand keys** of any move listed in it (tuned() replaces ks): to change a tuned move's poses, delete its row first (K5 and H2 rows removed; the rest still tuned, so v14's gravity keys only reach the untuned openers + Katana6... check with a number, not by assumption).
- strike.py defaults want 650 light / 720 heavy (was 520/560): peak tip speed 310-360 studs/s, 2-4 frames above 60% of peak.

## New Katana4 (v16, sh43): sweep, spring, chop
- Low flat sweep out of a crouch (hit 1, y -1.0, wind-up one-handed with the left hand free: OFFH,hl=0 and the blade angled UP-back, because a blade held across the hip clips the torso), spring tall, over-the-head zenith keys, gravity chop (hit 2). Peak tip speed 327 / 225. Old figure-of-eight row removed from katana_tuned.json (rows there override the hand keys). Known: one frame (~9) the blade base touches the chest box by .45 (gate .125).
- Crouch deeper than y ~ -1.0 reads as sitting on the floor, not athletic.
