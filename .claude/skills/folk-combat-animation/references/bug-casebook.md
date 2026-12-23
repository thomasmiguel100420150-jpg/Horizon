# Bug casebook: what the user saw, why it happened, the exact fix

Each entry was a real complaint. Read the symptom column first: the user describes effects ("goofy", "buggy", "twitch"), never causes.
Before touching anything, reproduce the symptom with a number (QAMeasure / QARaw / `M.series` dumps). A fix that does not move the
number did not fix the bug.

## Animation

### Weapon held wrong, floating in front of him (new sets only)
- **Seen:** "almost every new weapon is held wrong, like its floating in front of the character when i play in studio". Every Blender film had looked right.
- **Number:** far end of the weapon along the Handle's +Y: 0 instead of 1 (spear, akimbo, katana). Grip to fist was fine, so a distance check alone misses it.
- **Cause:** clips drive a frame at the weapon's origin, blade up +Y. The motor drives the part called `Handle`, and that was the visible grip: a Cylinder, whose axis is X, so it lay on its side.
- **Fix:** invisible upright `Handle` (and `Handle2`) at the origin, visible part renamed `Grip` / `L_Grip`, welded. SetInstall does it by itself now.
- **Lesson:** a film shows the clip, never the attachment. Run `AttachCheck.lua` after every install.

### Blade shaky and twitchy although the clip is smooth in the world
- **Seen:** "blades still pretty shakey and twitchy, could it come from the arm?" (asked twice: one smoothing pass over the joints was not enough)
- **Number:** right shoulder sliding .28-.37 studs in one frame, wrist countering up to 36 degrees a frame against the arm.
- **Cause, three at once:** the arm solver steps on a 12 degree grid and the blade hangs from that arm; a made-up shiver after each hit; the in-game hit pause dropping to 6% speed in one frame.
- **Fix:** blade smoothed in world space, arm in the chest's frame, the fist only carries the blade (`silk.py`); no shiver; a drag instead of a freeze (`DragFix.lua`). Details: polearm-two-hands.md, katana v9.
- **Lesson:** look at each joint relative to its parent, and check the game code's speed changes too. Smoothing a child of a shaking parent does nothing. After smoothing, re-measure the peak speed at the hit: it fell from about 180 to 119 studs/s on the finisher and had to be put back by running time faster there.

### One-frame arm snaps ("set 2 is incredibly buggy")
- **Seen:** the sword arm jumps to the other side of the body for one frame mid-swing. In stills every frame looks fine.
- **Measured:** QAMeasure `maxstep` 80-140°/frame on Right Arm, QARaw tip-speed spike (> 200 studs/s and > 2.2x both neighbours).
- **Cause:** the AUTHORED path put the blade in the body. `M.clear` / `M.rescue` fix each frame independently, each picks the cheapest
  arm offset for that frame, and neighbouring frames picked opposite sides (ap +65 on frame 12, -65 on frame 13). Per-frame repair of
  a continuous collision always risks a side flip.
- **Fix, in order of preference:**
  1. Re-author the pose so the raw path is clear (QARaw pen 0). Cut planes in FRONT of the chest (vertical rising cut, vertical chop,
     front-plane rising dragon `e2 = (0.2..0.25, 1, 0)`) never collide. NSlash1 and NHeavy1 were rebuilt this way: raw pen 0, no pops.
  2. `M.ease` (N moves; `M.DETOUR = 7`): per collision REGION, search one (ap, ay, bend) offset on a 15° grid (-75..75), ramp it in
     and out over 7 frames, accept only if the whole region clears and the ramp frames get no worse. One smooth offset per region
     cannot flip sides. Regions it cannot solve fall through to `M.clear`.
  3. Making `M.rescue` prefer candidates within 40° of the previous frame's pick did NOT remove the pops (it only delays the flip).
     Don't spend time there.
- **Name clash:** `M.detour` already existed (the wrist-flip carrier). The new pass is `M.ease`; a duplicate name silently replaced
  the old one and crashed bake at line ~1369 with nil arithmetic.

### Idle twitch at the floor limit
- **Seen:** in the idle, the blade freezes, then flips over in one frame.
- **Cause:** the floor lift held the wrist ON the -2.95 limit for several frames while the trick kept turning; when the target crossed
  over, the lift let go on the other side: 116° / 125° in one frame (IdleTwirl / IdleFlip).
- **Fix:** idle tricks bake with lift 0 and route the wrist with `M.guide` (shortest-path wrist route, `M.idleSeries`). Twirls only
  with the arm raised 130°: the one pose where a 4.7-stud blade turns over without touching body or floor.
- **Related twitch:** ready loops jerked the free arm 55-60° because the dagger lying along its own forearm counted as "in the body".
  Ready loops check the body only (`M.BODY_ONLY`); the own forearm is not a collision for a reverse grip.

### Free arm flaring / flailing
- **Seen:** "goofy", "left arm flails". The off hand flung out to the side on every cut.
- **Measured:** free-arm flare (max |lr| and lp swing): Slash2 72°, Axe2 109°. Slash1 (fine) was 43°.
- **Cause:** free-arm channels were authored as big counter-swings and then scaled UP by `amp` with the body turn.
- **Fix:** the free arm counterbalances on a path, it does not swing out: across the body in the wind-up (lp 50, lw -40), back and low
  in the follow-through (lp -30, lr -28..-34). Scale it down separately from the body: `M.AGILE` free arm x0.55-0.6 on Slash1-5; Set 2
  `nin()` multiplies lp / lw / lr by 0.6. Pass line flare ≤ 45-50°. Result: 72 → 29°, axe 109 → 51°.

### Swing 2: hip and feet swap ("the hips move weird")
- **Seen:** on the 2nd cut the feet scissor (swap front and back), the torso rolls side to side.
- **Measured:** feet z crossed during the cut; roll ±24°; chest turn speed peaked AFTER the arm (hip lead 0 or negative).
- **Cause:** both feet were keyed to follow the body yaw, so a 140° unwind swung them past each other; weight did not shift before the turn.
- **Fix (SWING2 block):** right foot forward and stays (rx 0.6-0.75, rz 0.15 → -0.35), left back, only a heel lift (ry 0.25);
  weight x -0.3 → +0.25 ahead of the yaw unwind (yaw 72 → -10 → -54 → -66); roll halved to ±14. Judge "hips lead" by the frame of
  peak TURN SPEED (chest vs arm, `M.chain`), never by position extremes (those read -17 on a correct swing).
- **Trap:** sibling sets cloned the old Slash2 at definition time (Great2, Swift2 came from pre-fix keys). Rebuild twins from the fixed
  source.

### The Piercer pose ("pierce looks bad")
- **Seen:** a thrust whose blade stood vertical behind the shoulder, then rose like an uppercut.
- **Cause 1:** chamber behind the shoulder was in the body; the clearance pass tilted it up out of the way = vertical blade.
- **Cause 2:** a low hip scoop made the tip rise 19° at the hit.
- **Fix (3rd build):** fencer's thrust. Arm and blade on ONE straight line on the target for the whole move: horizontal cut plane
  `e1 = (0, 0.05, -1)`, `e2 = (-1, 0, 0)`, `a = b = 3` constant, arm angle in ROOT space so the line holds while the torso turns.
  Chamber yaw -24 (more and the arm crosses the chest), shoulder back sz +0.6, weight back z +0.9; drive = front foot steps rz -1.35,
  yaw +20, sz -0.65, off hand pulls back; tip -4.6 → -7.5 dead level (dir y 0.05), hold ~10 frames, draw back on the same line.
- **Lesson:** a pose that needs the clearance pass to be valid will look wrong. Choose a path that is clear by construction.

### Wind-ups faster than the strike
- **Seen:** swings feel "floaty" or "weak" even though they are quick; the whoosh comes early.
- **Measured:** QAMeasure `hits(pk±n)`: the tip-speed peak was in the gather, 5-10 frames before the hit.
- **Cause:** at speed {1,1,1} the wind-up covers a big angle in few frames; the cut covers a similar angle in the same time, so the
  wind-up is as fast as the strike.
- **Fix:** `speed = { 1.45, 1, 1.15 }` (wind 1.45x longer, cut untouched, follow 1.15x). The fastest frames are now the cut.
  Exception: a spin that is its own wind-up (NSlash2 reverse spin) used 1.1 / 1 / 1.1, else it hit at 0.35 s, slower than set 1's cut.

### Hits landing off the strike
- **Seen:** the dummy reacts before or after the blade visibly passes.
- **Cause:** a guard that already points the tip forward-low was picked by `M.contacts` during the blend-in (the closest steel pass
  was the starting pose, not the cut). On re-cut weapons, hand-placed frames copied as numbers pointed at the wrong frame after the
  timing changed.
- **Fix:** `s.at = { math.round(secs(s, f) * 60) }` from the SOURCE frame of the cut; re-cutters map `at` through
  `frameAt(S[src], a / 60)` (never copy output frames). Pass line: hit within ±2 frames of the tip-speed peak (multi-hit first hits
  up to +8 are acceptable when the spin's peak is the last hit).

### Flip chop digging into the floor
- **Seen:** the dagger's 5th hit (somersault chop) went 0.4 under the floor (tip low -3.41).
- **Cause:** NSwift5 was re-cut from the sword somersault (NHeavy3) with the dagger's lower crouch; base Swift5 already sat at -2.94.
  Copying set 1's flip heights only moved it back to -3.41 because the re-cut keeps the source's flip pitch.
- **Fix:** don't patch a flip; pick a different source: NSwift5 = the rising dragon (NHeavy1) re-cut `{ amp 0.9, sink 0.15 }`.
  Tip low -0.64, pops 0, hits on the peaks. It also stopped being the same move as set 1 (a second reason to swap).

### Blade through the back / legs on iai cuts
- **Seen:** the quick-draw ends with the blade passing through the thighs on the way back to guard.
- **Cause:** the cut finished held out to the far LEFT (a 100 / b 150) until the last frame; the blend back to the right-low guard
  took the shortest arm route, which sweeps through the legs. Final pen 0.23 and a pop at frame 70.
- **Fix:** key the return across the FRONT before the guard: `a = {...,{38,100},{46,60},{56,-20},{62,-60}}`,
  `b = {...,{38,150},{46,90},{56,-20},{62,-60}}`. Pen 0, no pops. A flourish (`{44,110},{52,40}`) also passes.
- Greatsword heavy 2 cut from the iai (NGreatH2 ← NSlash5) was 0.6 deep with the longer blade: re-sourced from the forehand-backhand
  pair (NSlash4). A long blade can't follow a short blade's tight return.

### Wall-cling loop popping every cycle
- **Seen:** the cling breathes, then the head snaps a little every 2 s.
- **Measured:** looped clip seam (first vs last keyframe) 5.1° on the head; every other loop 0.
- **Cause:** a looped channel at half frequency, `hs = 12 * sin(w * 0.5 + 0.3)`, ends half a cycle off.
- **Fix:** every channel of a `loop()` clip must use whole multiples of w (`sin(w)`, `sin(2 * w)`). Check: seam ≤ 3° on every looped
  KeyframeSequence in the folder (generic scan over keyframes, see qa-checklist.md).

### "Three wrist snaps" that were already gone
Old notes listed Heavy4@13, Swift1@11, Swift4@5 as unsolvable wrist snaps. Measured on the written clip (Handle step per frame):
4°, 30°, 38°: `M.guide` had already solved them. Always re-measure an old open item before working on it; QAMeasure now prints
`spen` (pen of the WRITTEN clip, `M.blocked` on `M.series`) and `wrist N@f` (largest Handle step). The bake-frame `pen` it also prints
is before the wrist solve and can read 0.4-0.55 on clips that are clean as written (dagger reverse grip, Heavy2).
A large but SMOOTH wrist ramp (Swift5 frames 72-83: 8, 20, 32, 42, 49, 55, 55, 50, 43 ...) is a designed twirl, not a snap: a snap is one
frame far above both neighbours.

### Axe throw crashed after a sword rebuild
- **Seen:** "axe throw broken"; console `BowAxeClient:268: attempt to perform arithmetic (add) on nil and number`.
- **Cause:** `SlashAuthor.build()` rewrites every clip in SwordAnims, AxeThrow included, without the `ReleaseTime` attribute that
  only `BowAxeAuthor.build()` writes. Three rebuilds in a row skipped the follow-up builds.
- **Fix:** after any SlashAuthor build, always run `BowAxeAuthor.build()`, `HitAuthor.build()` and `ParkourAuthor.build()` in that
  order, then write `ReplicatedStorage.SlashPaths.Source = M.paths()` (build does NOT write it; air arcs, hit direction and slam
  points read it), then check `AxeThrow:GetAttribute("ReleaseTime")`. The client now falls back to `HitTime or 0.35` instead of crashing.

## Runtime

### SwordFX crashes from missing set rows
- **Seen:** "buggy" combat; nothing in the clip measured wrong. The playtest console had hundreds of lines:
  `ColorSequence.new(): table expected` (SwordFX point / sample / hit), `SwordFX:90 arithmetic on nil` (endTime),
  `SwordFX:256 arithmetic on nil` (sound).
- **Cause:** FX tables (colour, life, fade, pitch) were indexed by move number and had rows only up to 30; Set 2 moves are 31-59.
  The light-cut pitch table was indexed by `n` instead of the base move. Every swing errored before its trail or sound.
- **Fix (VFX session):** every per-move FX table falls back to a default row; tables indexed by `Sets.base(n)`; Set 2 hit times read
  from the clip (`HitTimes` / `HitTime`), cached per n.
- **Lesson:** after any playtest complaint, read `get_console_output` FIRST. Runtime errors in the FX layer read as broken animation.

### Dash mid-combo
- **Seen:** dash out of a cut and the cut keeps playing under the dash pose and still damages the target behind you; the first click
  after the dash sometimes does nothing.
- **Cause:** SwordDash didn't touch the swing; the server's gap check (`CancelTime x 0.75` after the last swing) rejected a click that
  came early after a cancel.
- **Fix:** SwordCombat watches the character's `Dashing` attribute: while `Attacking`, bump `swingId`, clear `queued`, stop the track
  (0.08), clear `Attacking`, `readyAt = now + 0.2`, `FireServer(0)`. Server: `combo == 0` sets `cancelAt` on the last swing record;
  pending hits check `rec.cancelAt` and drop; the next swing needs only `now - cancelAt ≥ 0.2`.

### Frozen pose sliding on walk
- **Seen:** stand, cut, start walking during the settle: the legs stay in the cut pose and slide.
- **Cause:** `done()` only stopped the clip if moving AT that instant; otherwise it let it play to the stance at Action2 over the walk.
- **Fix:** standing at `done()`, connect `MoveDirection` changes; the first move stops the tail (0.2) and disconnects.
