# Weighted swings: the full recipe (hammer -> greataxe, 2026-12-19)

Seven rounds of user feedback went into one set. The order below gets there in one. Source of the result: `tools/posekit/greataxe.py`.

| The user says | What was actually wrong | Section |
|---|---|---|
| "horrid idle stance" | feet on a diagonal, weapon hiding the head from the game camera | posing.md |
| "keeps twisting around" | roll about the haft, up to 300 deg a swing | 1 |
| "doesn't feel like an attack" | head already at half speed at contact, torso never travelled | 2 |
| "left arm glitching" | off hand pinned to a grip it can't reach | 3 |
| "more impact and weight" | no near-stop before the strike, no jolt after it, shake too small to see | 2, 6 |
| "smooth, silky" | one blur for the whole clip, spare keys in the recovery, arm hop at combo joins | 4 |
| "weighted slash, accelerate near the hit" | full speed on the first frame of the swing | 5 |
| "wind-ups hang longer, more impressive" | a frozen pose, the same silhouette on every swing | 5 |

## 1. Path first: one plane, no roll
- Arm and weapon are angles past contact on the same plane (`plane`, `pl`), so nothing rolls by itself. Each hit of a chain has its own line and starts where the last one's momentum stopped.
- Throw the solver's roll away and solve it alone (`reroll`): least change per frame, a striking edge leading while the head is fast, the stance's roll at the end. Good = 50-120 deg total a swing, 3 a frame. Double-edged weapons may lead with either edge.

## 2. Body: commit
- Back leg loaded in the wind-up (torso z +.4 to +.6), front knee up, then a stomp and the torso .9-1.1 forward through the hit. The foot lands WITH the blow: the stomp is half the weight.
- Follow-through low and held. Right after contact a `jolt=[(frame, degrees)]`: 2-2.6 lights, 4.5-5 slams.
- The slam ends with half the blade in the floor, not all of it. A heavy weapon may rest on the floor: stance lowest point about -3.1.

## 3. Off arm: let it go
R6 arms can't share a grip through a wide swing. Aim the off arm at the target in the wind-up, throw it back as the chest comes round, one move each way, its roll carried with the chest (`armroll`). Shoulder offset 0, at most about 15 deg a frame outside spins.

## 4. Silk
- Blur by distance from the hit (`silk`): .55 frames of gaussian at the blow, up to 3.6 away from it, 0 at both ends. One blur everywhere leaves robot steps or melts the impact.
- `polish`: the same blur once more over the solved arms and weapon in their parents' space. Removes the bumps that body-clearance fixes leave and keeps the hand on the haft.
- One key per recovery. A dip in the speed curve after the follow-through is a spare key: delete it.
- Joins: `join.py` must say 0.00 studs. The shoulder reach (sf / su / si) is already inside sR; carrying both made the arm hop .3 studs at every combo link.

## 5. Speed: hang, then build into the hit
- **Hang** (`HG`): (last key of the load, frames). Never hold a still pose: the next key is the deepest part of the coil, so the body keeps sinking the whole time. 7-9 frames for a heavy weapon, 0-3 for a light one.
- A different silhouette at the top of every swing: knee up on the back leg, deep twist with the blade dragged behind, one-leg cock before a spin, arched tall with the blade down the back, full turn away, deep crouch.
- **Whip** (`WH`): re-time the finished poses, don't re-key. Distance ~ x^p from the top of the wind-up to the hit, then a decay from that same speed. p 2.5-3.2 for arms + weapon, about .5 less for the body: hips lead, blade drags.
- Time the body by its own joint movement and the arms by theirs. Timing both by the weapon head's path makes the body jump through the hold, and extra smoothing only flattens the build-up.
- A spin cut travels far, so it needs less (1.9 / 1.7); p 2.6 gave 490 studs/s, a blur.
- Right: `24 45 93 144 196 231 [237] 214 126 24`. Wrong: `28 14 137 181 206 [207] 185` (flat from the start) or a peak that has faded by contact.

## 6. In the game
- Hit pause: hold, then ease back to speed over .07 s, starting .045 s early so the total time is the same (`thaw` in SwordCombat). A jump from .06 to 1 reads as a stutter.
- Camera shake is trauma squared: .34 is invisible, .5-.6 a light thump, .7+ a heavy. The view may close in during a long hang (`zoom` before HitTime).
- Cutting weapons use the cut sounds on lights and the smash on slams (SwordFX, `heavy`).
- Damage, effects and camera read HitTime from the clip: moving the hit needs no other edit.

## 7. Swapping the weapon model on finished swings
Both edges on the Handle's -Z / +Z: no re-keying. Keep the set key, clip names and move numbers; change the model, the picker label and the sounds. Copy the old model's attributes (BladeLength, FxSpan), all parts welded to Handle, Massless, no collide / query / touch. Re-tilt the stance and slam poses for the new head. `axlint.py` gives edge error, body depth and lowest point.

## 8. A whole new weapon set (shortsword, 2026-12-19: one round, first try)
Write `<weapon>.py` (model: `parts`, `CLOUD`, `TIP`; see gladius.py) and `<set>.py` on top of greataxe.py's helpers (see shortsword.py), then `bash check.sh shortsword.py 3 gladius`. Light weapon: shorter hangs (4-7 frames), pauses .06-.16, kicks .45-1, bodies only .3-.6 studs down; sinking a full stud reads as folded.
Every clip different: falling cut, rising backhand, thrust (no edge lead), full spin; heavies = low draw cut with a long hang, corkscrew chop.
Wiring, all of it (next free moves 73+, next free keys module Keys6):
- `SwordWeapons.<Weapon>`: an UPRIGHT block named Handle as PrimaryPart (a cylinder grip is a second part), BladeLength attribute, all welded, Massless, no collide / query / touch.
- `SlashAuthor`: KeysN child + the M.NAMES line. `SwordSets`: order + row (`shared = true`). `SwordServer`: DAMAGE, PUSH, BOXES, NAMES.
- `SwordCombat`: HIT_PAUSE / SHAKE / FRAME rows and the clip loading loop. `SwordFX`: TWIN, LANDS, the clip-name list, BODY / EDGE, LIFE, the `heavy` sound line. `HitAuthor`: M.MOVES. The picker builds its button from the order.
- Rebuild chain: SlashAuthor, SlashPaths, BowAxeAuthor, HitAuthor, ParkourAuthor.
Traps: Studio's Edit `require` keeps the OLD SwordSets, so ParkourAuthor.check skips a new set: point a clone at a cloned SwordSets. Check carries against NewWalk / NewRun with every joint interpolated (their keys are sparse): the run leans 40 degrees, so a forward blade that looks level standing goes 1.7 studs under the floor. A trailing blade (az -160, el -30) clears it.

## The loop
`bash check.sh [set.py] [head distance] [weapon module]` in `tools/posekit` builds the clips into `h4.json` and prints every check; then look at the contact sheets it draws.
Pass lines: peak within 1 frame of the hit, edge error under 10 deg at -3..+1, body depth under .15 (arm against chest), feet not under -3.25, joins 0.0x studs.
Preview film with the game's own hit pause and shake: `py mkprev.py [weapon module] [pauses,] [kicks,]` then `blender -b -P hammer_preview.py -- prev3.json <absolute outdir>` and ffmpeg at 60 fps. Show it at full speed and slowed 2.5x.
Export: copy `h4.json` to `hset.json`, `py ex_hset.py <outdir>`, check the file really changed (the script needs its folder argument), push, then the usual rebuild chain.

## 9. A moveset nobody else has (shortsword v2)

First version was six good cuts that other sets already had; the user wanted "completely unique". List every move the other sets use first, then pick a *premise* the set is built on, not six new angles. Here: one sword, two hands and the feet.

| move | idea |
|---|---|
| Short1 | passed behind the back, the left hand rips it up across |
| Short2 | handed back over the head, right hand chops down on the outside |
| Short3 | boot with the front foot, sword cocked behind the head |
| Short4 | side wheel: the body turns about the view axis, blade chops on landing |
| ShortH1 | rolls over the shoulders into the left hand, long coil, flat cut |
| ShortH2 | tossed up, spin, pommel kicked: the sword spears out, tumbles back, is caught |

How (posekit `mk2.py`, loaded by `shortsword.py`):
- `passes=[(from, to, 0 right | 1 left, (x,y,z) bulge)]`: which hand holds it; the bulge carries it round the back, neck or head. `snap_hold` runs after the smoothing so it never slips out of the hand. The sword is still a child of the right arm in the rig: the joint just carries the offset.
- The hand it starts in is the hand the previous move's cancel pose left it in (`st['Hold']`); every clip's tail gives it back to the right.
- `wheel` channel = sideways roll. `free=fly(...)` = the sword alone, keyed by its **balance point** (1.4 up the blade), else a spin looks like it swings from the hilt.
- Swing hand going round: stop the arm about 45 degrees past the target and let the blade finish the turn, or the arm goes into the chest/head.
- A kick must **stop**: end the re-timing (`wh`) while the leg is still out, and key the leg out for ~8 frames. With the usual follow-through the leg swung through the target and dropped in 2 frames.
- Kick or flying weapon: check the sole / the sword in `dense.py` (18 frames per move), not `curve.py`'s blade speed; it says LOOK for those and that is fine.
- Game side: the kick hides the blade arc and draws pushed-air rings (`KICK` in SwordFX), hit box short and narrow; the kicked sword uses the pierce effect, a long narrow box, and a straight-back reaction (`FIXED` in HitAuthor).

## 10. Real air: throws, flips, jumps (`air.py`, shortsword v3)

User: "sword throws need to make sense as well as flips, physics should be somewhat realistic, jumps and flips need a knee bend". Section 9's Short4 (side wheel) and ShortH2 table rows are the v2 versions; v3 is `moves3.py`: Short4 drop-catch stab, Short5 low leg sweep, Short6 side aerial, ShortH3 murder stroke, ShortH4 vault kick on the planted sword (moves 67-76).

- One gravity for everything keyed, body and blade: `G = 80` studs/s2 (196 looks like popcorn, true scale 28 like the moon). Height follows from air time: `G T^2 / 8`. If a toss needs more height, give it more frames.
- `leap(fr, a, b, down, sink)`: hips sink .6-.9 over planted feet for ~9 frames, drive up to exactly the take-off speed, the **balance point** (not the hips) flies one parabola, then the hips give .5-.9 in ~5 frames and recover in ~15.
- `turn(a, b, total, lead, tail, tuck)`: no torque in the air, so the turn rate only changes with the tuck: slow open, fast tucked, slow open. Never ease a flip in and out on a sine.
- `throw(fr, a, b, turns)`: balance point on a parabola, one steady spin; the hand dips first and is already moving when it lets go, and the catch gives with the sword.
- `offfloor` after a low landing (skip the frames that are upside down), `reach` for a hand on the blade or floor. Check with `phys.py`; `refly.py` re-flew the older sets' flips the same way.

## 11. Unarmed movement set (`unarmed.py`, game side `FreeMove.lua`)

SwordSets row `Free` (free = true, cuts 0, weapon "None" = an invisible Handle). Clips in Keys6: FreeReady / Loosen / Hop, FreeWalk 10 and FreeRun 30 studs/s (roblox-gait template, feet locked), FreeJump, FreeLeapR/L, FreeFall, FreeLand, FreeLandRunR/L, FreeFront / Back / SideR / SideL / Cork.

- The root flies in the game, so an air clip holds only rotation and pose: `pose(o, COM)` turns the body about its balance point and keeps that point where the standing one is. Rise keyed into the clip as well would double it.
- Jump = 5 frames of knee bend on the floor, then launch: 42 studs/s up under the set's own 110 gravity (VectorForce), about 8 studs and .76 s. `JumpPower = 1`, not 0: the humanoid still announces the jump and the touch button stays.
- Flip speed is set from the height above the floor, so it is round when the feet arrive, whatever the drop.
- A standing clip ends on `rdch(0)`, the idle loop's first frame. Running leaps alternate sides and land on the leg they reach with.
- Film with `mkfree.py` (plays the clips with the game's fades and flight) and `free_preview.py`. Test FreeMove without Play: `tools/src/FreeTest.lua`.
- Run order from the skill copy: copy `tools/posekit` to a work folder, `py unarmed.py` (prints the checks, writes hset.json), `py ex_hset.py <existing outdir> 6`. It rebuilds Keys6 byte for byte, `shortsword.py` + `ex_hset.py <outdir> 5` rebuilds Keys5.
- Hooking a set without attacks in: SwordSets `free = true`; GaitPlayer takes `gait = {NewWalk=, NewRun=}` (clips need attr `Foot` = studs/s); SwordDash keeps its dust but skips its own jump, landing and cork; BowAxeClient refuses a chop.

Pass lines that held: feet not under -3.36 on the floor, arm in body <= .26, loop seams 0, limb sweep under ~35 degrees a frame (FreeJump arms were 52: spread the keys). Run loop .55 s; .467 looked frantic.

Subtle VFX (user: "then add subtle vfx", then "add the subtle dirt and ground vfx"), all in FreeMove, three emitters for the body and for each foot and four trails per character, nothing created while playing:
| moment | effect |
|---|---|
| running step (> 18 studs/s) | 2 smoke puffs, 1.1 studs, .68 transparent, tinted with the floor's colour; fires when the sole drops under -2.8 from the root and re-arms above -2.55, so once per footfall; never at a walk |
| running step / push-off / landing | dirt: 3 / 4 / 7 grains a foot, .17 studs, floor colour mixed with brown, thrown back against the run on short arcs (gravity 62); scuff: one soft dark sprite flat on the floor (1 / 1.3 / 1.7 studs, .72 / .6 / .5 transparent, gone in 1.1-1.4 s). None on glass, metal, ice, marble, neon |
| flip starts | 4 faint puffs under the feet, so the push off nothing has a cause |
| flip turning (.06-.64 s of the clip) | trails on the last quarter stud of hands and feet, .16 s, .72 transparent, taper to 0 |
| take-off, landing | SwordDash's existing dust; don't double it |
No camera kick, glow, or sound was added: subtle means it reads only when you look for it. Switch the trails off wherever the flip can end (landing, fall, parkour takeover), FreeTest prints `STUCK ON` otherwise.

Filming: light body on a dark floor, camera rising with .88 of the jump (at .35 the flips left the frame), eye (15,-12.5,4.6). Render the frame range in 4 Blender processes (`FS` / `FE` env), 1168 frames in a few minutes.

Legs stay on the hips (user: "legs detach a lil too much"): `hips.py [hset.json]` prints, per clip, how far each leg is pulled out of the torso, off centre and pushed in. Pass: pulled out <= .07, off centre <= .11, pushed in <= .85. The studied walk / run templates slide the legs off the hips to fake a longer stride (run 1.09, walk .92), so `seat()` in unarmed.py puts the leg back on its hip aimed at the same foot, squeezes the airborne swing past 40 degrees towards 60 (or it becomes the splits), and the run's hip-to-foot line is averaged over 5 frames round the loop. Don't shrink the template's `leg` instead: the foot lock then speeds the cadence to .2-.3 s. Planted foot still moves at 27-30 of 30 studs/s.

Ground emitters: `Orientation = VelocityPerpendicular` with speed .02 makes a smoke sprite lie on the floor, no decal parts. Each foot needs its own attachment: Emit spawns at the attachment's place when the frame is drawn, so one shared attachment puts both feet's bursts in the last spot. Terrain has no useful Color: use `Terrain:GetMaterialColor(hit.Material)`.

The shared weapon-set walks / runs (GaitAnims NewWalk, NewRun, NNewWalk, NNewRun) got the same fix in place with `tools/src/SeatGait.lua` (run it in Edit; only leg poses change, attribute `Seated` stops a second pass): off centre .92 / .58 / .95 / 1.61 -> .01. Runs average the hip-to-foot line over 3 frames (5 lifts the contact foot .08 off the floor). Clips synthesised later with roblox-gait need it too.

### Runs (user: "runs a lil goofy, arms detaching a lil much as well", then "looks even goofier than before")
**Keep the studied motion, remove only the sliding.** `posekit/pinrun.py` does that; all three runs use it.
- What failed: `runs.py`, a run written from scratch. Its shoulders twisted about 0.2 of a loop off the arms, the body was highest at the wrong moment, steps were short and stiff. Do not use it. Compare any new run with the studied ones first: `refs.py` prints size and timing (twist peaks @0.47, body highest @0.31-0.34, opposite arm @0.52 after the right leg is furthest forward).
- `pin()`: rotations and timing as authored; arms turn about the shoulder, legs about the hip. The swinging leg shortens to 1.43 (pushed up into the hip = bent knee) and never goes through the floor.
- `TRIM`: body stood up 8-9 degrees, arm swing x0.66 (set 1) / x0.5 and 22 lower (set 2). Untrimmed, the arms reach head height from behind.
- Result: lean 25-34 / 29-35 / 24-30, arms -65..73 (set 1), -86..-56 trailing (set 2). A leg swing with equal front and back reads as the splits: keep the kick behind bigger than the reach.
- Foot speed in GaitPlayer 22.5 / 20, FreeRun Foot 25: a little under the real run speed, so the step stays quick.
- Install: RunKeys.lua added to a temporary SlashAuthor clone as `Keys9` (7 is the greataxe's movement now), baked, put in GaitAnims under the same names.
- A new run moves every weapon: rerun the carry check on all sets. In Edit, ParkourAuthor.check needs a clone whose source points at a cloned SwordSets.
- Always look at frames from behind as well as the side before showing a run.

## 12. A weapon's own movement set (`heavymove.py`, greataxe; user: "a movement set with the axe, heavy and weighted")
Clips in Keys7: HammerWalk (6 st/s), HammerRun (15), HammerJump, HammerLeapR/L, HammerFall, HammerLand, HammerLandRunR/L, HammerFront, HammerStop (the skid out of a run).
- What makes it heavy: the head trails the hand (`spring()`, stiffness 16-30 1/s, damping .7, so it arrives late and overshoots), long ground contact (28% per foot), slow loops (1.10 s walk, .93 s run), 8 frames of knee bend, gravity 150 against the unarmed 110, the legs land first and the axe 8 frames later, and a run that ends in a skid the axe swings past.
- The axe is keyed as a direction only (azimuth, elevation); the hand places it at `GR` up the haft. It starts from the stance's own roll and is carried without extra twist, so it never turns over between clips.
- Grip (user: "lots of collision between weapon and arm, weapon should be held at the bottom of the shaft"): `GRIP` / `GR` = -.65, the last wrap above the pommel, in every clip including attacks and idles. At .9 the spare 1.6 studs of shaft ran back through the forearm. `WRIST` -.5 stops the shaft folding back over the arm. Check with `armhit.py hset.json heavymove.json`: 0 bad frames (one of .12 in HammerH1).
- A lower grip makes the axe .8 studs longer: floor limit raised to -2.75, stance blade -21, and the HammerH2 flip flown at G 115 (`heavyflip.py`, same airtime, higher).
- `clear()` keeps the shaft out of the body, both arms and the floor. It searches the smallest turn of the haft that clears the body and eases it in. Key the head back-right (azimuth -125..-165), not sideways.
- Walk / run: roblox-gait template, run pinned with pinrun, then the right arm replaced by one that drags the axe.
- Results: axe in body 0 (flip .09 for one frame), lowest axe point -3.2, loop seams 0.
- Order: work copy of posekit, `py greataxe.py` (hset.json = stance + axe parts), `py heavyflip.py`, `py ex_hset.py <outdir> 4`, `py heavymove.py 1` (checks, hm1/hm2.png, heavymove.json), copy heavymove.json over hset.json, `py ex_hset.py <outdir> 7`. Film: `mkheavy.py` (needs the greataxe hset.json, so run it before the copy) then `free_preview.py -- prevh.json`.
- Game side: a SwordSets row with `gait` (clips that carry the weapon too, so GaitPlayer drops the carry) and `air` (prefix, take-off speed, gravity, lead, flips, stop, heft, thud). FreeMove runs any set with an `air` row and gives way to a swing (`Attacking`). SwordDash skips its own jump, landing and cork for those sets.
- Test: FreeTest with `SET = "Hammer"`.
