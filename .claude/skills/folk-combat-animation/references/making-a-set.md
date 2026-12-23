# Making a set from nothing: a worked example (the spear, one session)

From "new moveset" to 29 checked clips. Read `pipeline.md` for the commands; this is the thinking in between, with what went wrong.

## 1. Choose the weapon by what the body hasn't done yet
List the sets that exist and what the BODY does in them. All had either one hand working (sword, axe, dagger), one hand plus a thrown-back arm (greataxe, colossal axe) or two mirrored hands (akimbo). Nobody had both hands on one object. That, not "a new model", makes a set feel new.

## 2. Fill the move table before posing
For every blow: path, height, body at the hit, how he gets there. Compare with `move-vocabulary.md`. Strike out any row that shares path + height, or body shape, with a row above it. The spear's table:

| move | path | height | body at the hit | what makes it his |
|---|---|---|---|---|
| 1 lunge | straight ahead | hip | long and low, side-on | four things add up: arm, slide, hips, leg |
| 2 butt | up | shin to face | right side through, arched | the wrong end of the weapon |
| 3 backhand | left to right | neck | leaning off it | passes behind him first |
| 4 jabs | straight x3 | high, low, middle | short feet, then long | rhythm, not size |
| 5 sweep | full circle | ankles | squat | body turns, weapon follows |
| 6 returning horse | straight ahead | chest | one hand, fully open | turns his back first |
| H1 propeller | upright circle, then thrust | all | walking in | both ends hit |
| H2 dive | down the diagonal | floor | flying | roll, then an arrow |
| H3 wheel | level circles, then one diagonal | head, then floor | planted, then split | longest build-up |

Order them so neighbours differ in height AND speed: long, short up, wide, quick triple, low, long hang.

## 3. Key a move: about six keys
(frame, right arm, shaft, then only the body channels that change.) Move 1 complete:
```python
mk('Spear1', [
  k( 7, (-150,-58), (3,2), yaw=-74, roll=6,   y=-.35, z=.3,   g=-1.7, gs=2.5, **BK),          # load the back leg
  k(15, (-162,-40), (2,1), yaw=-82, roll=10,  y=-.5,  z=.48,  g=-1.5, gs=2.7, **BK),          # deepest: hangs here, still sinking
  k(18, (-130,-64), (0,0), yaw=-76, roll=-4,  z=-.1,          g=-1.9, **LG),                  # foot goes first
  k(20, (30,-56),   (0,0), yaw=-70, roll=-16, y=-.72, z=-.75, g=-2.4, gs=1.7, **LG),          # HIT: fastest here
  k(23, (24,-40),   (0,0), yaw=-67, roll=-20, y=-.8,  z=-.95, g=-2.6, gs=1.5, ry=.25, **LG),  # all the way out, 3 frames after
  k(31, (24,-40),   (0,0), yaw=-68, roll=-19, y=-.8,  z=-.92, g=-2.6, gs=1.5, ry=.25, **LG),  # held; the next cut may start here
  k(44, (-100,-62), (2,4), yaw=-62, roll=-4,  y=-.4,  z=-.1,  g=-2.1, ry=0)],                 # one key home
  58, [20], 31, lunge=26, edge=False, aim=(20,27))     # length, hits, cancel
```
BK, LG, RF, SQ = foot placements (back-loaded, lunge, right foot forward, squat). Naming the stances keeps the feet consistent and stops accidental skating.
Key distances: wind-up 7 + 8 frames, strike 5, out 3, hold 8, home 27. The strike is a tenth of the clip.

## 4. Round trips, in the order they happened
1. **Generate, read the printed numbers** ("corrected by", "left hand misses by"). Hand missing by 1.9 in the stance: fix the stance, nothing else matters until it holds.
2. **Stills** (`sheet9.py file.json out.png Clip:view:f,f`), views game + side or front. Seven frames a move. Ask the questions below.
3. **Gate.** First run: 25 lines. Sort them: one cause can give nine lines ("ends off the stance" = the ready loop). Fix shared causes in the engine, single ones in the keys.
4. `where.py` for every remaining body hit: which part, how deep, which spot on the shaft.
5. `jk.py`: turn per frame. Over about 35 for a leg or 45 for an arm means two keys are too close together: move the HIT later, not the key closer.
6. `tip.py` on every thrust. This one was found only AFTER install, by measuring all moves for the table: the lunge passed the gate and looked fine from behind, but its point slid 3 studs sideways.
7. Gate again, film, look at the sheet, then install.

## 5. Questions for every still
- Covered up, from the silhouette alone, can I say which move this is? Does it look like any other?
- Would he fall over? The head is above or behind the front foot, unless he is flying.
- Is the weapon visible from behind-left AND behind-right at the wind-up and at the hit?
- Does the head look at the target (except when his back is turned on purpose)?
- Are both arms doing something? A free arm hanging straight or stuck out level reads as a mannequin.
- Is he folded? Hips more than 1.2 down or lean over 20: only for a squat or a landing.
- Hit frame: is the weapon still travelling? It should be about 85% of the way out.

## 6. Which knob for which complaint
| looks | turn this |
|---|---|
| weak, poking | hips z further back in the wind-up, hit frame later, bigger yaw travel |
| floaty | fewer frames between deepest and hit; a foot that lands with the blow |
| robotic | a key at the same frame in all channels: let the foot start 2 frames earlier, the head 2 later |
| "that's not how you hold it" | Check the GUARD against the real weapon first (front, side, back stills), before keying a single move. No check measures this |
| soft although it passes | `movetable.py`, last column: a medium blade under about 150 studs/s. The key 2-4 frames before the hit must still be near the chamber, not half way |
| mushy at contact | a key right after the hit that already slows down: move it to +3 |
| folded | y up by .25, lean down by 8, widen the feet instead |
| flailing | free arm: one move each way, at most 30 degrees a frame |
| same as the last move | change body height first, direction second; wind-ups alone never fix it |

## 7. Install and prove it
Pack, copy, `SetInstall`, wait for `ok`. Then in Edit: compare three frames of three clips with the file (under .01 studs), compile every script, look for `_tmp`, check an old set still matches. Say what was NOT proven: feel, hit timing against a moving target, live clips (unpublished).
