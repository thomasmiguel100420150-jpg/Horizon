# Making a move

## 1. Five phases (write these down first, frames at 60 per second)
| phase | what the body does | light cut | heavy |
|---|---|---|---|
| coil | wound the WRONG way, weight back, blade far behind or high; held still a moment | 8-12 f | 18-35 f |
| release | chest first, arm next, blade last | 3-5 f | 4-6 f |
| hit | fastest tip speed, wide on the new front foot, body dropped and leaning in | frame 15-20 | 35-48 |
| follow | blade carries far past the body | 3 f | 3-5 f |
| finish | frozen, then back to ready | 8-14 f | 16-25 f |
`CancelTime` (next move may start) ≈ hit + 0.2-0.3 s. Length: light 0.9-1.0 s, heavy 1.3-1.6 s.

## 2. Frames of reference
- One key = `(frame, {channel: value})`. Only give what changes; the solver interpolates and solves the joints.
- Directions `arm`, `left`, `blade` = `(azimuth, elevation)` in degrees: azimuth + = character's LEFT, 0 = forward, ±180 = behind;
  elevation + = up, over 90 = over the head and behind.

| channel | meaning |
|---|---|
| `yaw` `pitch` `roll` | chest twist (+ left), lean (− forward), tilt |
| `x` `y` `z` | torso offset in studs (y − = crouch, z − = forward) |
| `spin` `flip` | whole body turn / somersault, degrees (360 = full) |
| `rx rz rt` / `lx lz lt` | right / left foot: sideways, forward (− = forward), toe turn |
| `ry` `ly` | foot lift (tuck in a jump) |
| `hy` `hp` | head turn, nod |
| `arm` `blade` `left` | sword arm, blade, free arm directions |
| `two` | 0..1 second hand on the grip |
| `sf` | shoulder pushed forward (thrust reach) |
| `bspin` | weapon spinning in the hand, degrees |

Stances: `RL` / `LL` (right / left foot forward), `RLw` wide, `SQ` square, `RLb` / `LLb` biggest stride.

## 3. Ready-made shapes (start from one)
| call | move |
|---|---|
| `put(SLOT, cut(s, tau, lift, w,o,h,f,c, n, feet=, big=, deep=))` | a straight cut in any plane. `s` −1 forehand / +1 backhand; `tau` + down, − rising, 0 flat; `lift` raises it; `w` coil, `o` release start, `h` hit, `f` finish reached, `c` cancel, `n` length; `big` bigger coil, `deep` lower finish |
| `raw(SLOT, spin_lr(w,o,h,f,c), n, [hit], cancel)` / `spin_rl` | spin, cut at the end |
| `raw(SLOT, whirl(w,o,h1,h2,f,c), n, [h1,h2], cancel)` | two turns, two hits |
| `iai(w,o,h,f,c)` | draw cut from the hip |
| `thrust(w,o,h,f,c)` | stab / lunge |
| `chop(w,o,h,f,c,two=1)` `slam(w,t,o,h,f,c)` | overhead, stomp slam |
| `flipchop(w,t0,t1,o,h,f,c,y=)` | somersault into a chop (`t0` leave floor, `t1` flip done, `y` height) |
| `down_rl` `back_lr` `rise_rl` `rise_up` | diagonals and rises with hand-set arm keys |
| `rows_a + rows_b` via `merge(a,b)` | flurries / hybrids |
| `twirl(rows, t0, t1, turns)` | weapon flourish on top |

`newmove.py` has each one as a commented line, plus a knee-bend jump written as raw keys (set `UNARMED=True`).

## 4. Check
`newmove.py` prints clearance warnings `{part: (depth in studs, frame)}`: under ~0.3 is normal for legs, anything on `torso` / `head`
or over 0.5 → look at that frame and move the hand or blade out. In `out/<name>.json`: `tipSpeed` should peak on the hit frame.
In the sheet: is the coil readable? does the hit frame look like the strongest pose? does the finish hold? is it unlike its neighbours?

## 5. Chaining
- Alternate sides and heights: forehand → backhand → rising → spin → slam. Never two of the same silhouette in a row.
- Alternate the leading foot, one step per hit, never two quick steps in one move.
- A move normally starts from the ready pose. To start exactly where the last one was cancelled, give `frm=('PrevSlot', cancel_seconds)`
  (see how `run.chainrun` handles `from` in `swordpolish.py`).

## In game (half of the weight lives here, not in the clip)
| what | light | heavy / finisher |
|---|---|---|
| hit pause (freeze the track) | 0.09-0.1 s | 0.16-0.2 s |
| camera shake (0..1) | 0.4-0.5 | 0.85-1 |
| step forward before the hit, over 0.16 s, raycast first | 2.4 studs | 3-3.5 studs |
| swing sound | one whoosh at the hit | two layered |
| trail | on at `TrailOn`, off at `TrailOff` | same |
Working code: `tools/runtime/CombatPlayback.client.lua`. Move the character with CFrame steps along its flat look direction; a
LinearVelocity lunge threw the player sideways in this project.
