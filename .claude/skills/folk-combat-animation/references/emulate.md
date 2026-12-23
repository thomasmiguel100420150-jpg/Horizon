# Copying the movement of a move (library or the user's reference)

`assets/moves/<group>/<move>`: `.gif` (back view | side view), `_sheet.jpg` (numbered frames, HIT in red: **read this first**),
`.json` (attrs, per-frame tip speed, chest yaw, hip height, torso z). All groups and numbers: [catalog.md](catalog.md).
The GIFs are pose renders: trail, hit pause and forward steps happen in game and are not in them.

**User's reference (GIF / mp4):** `py tools/posekit/gif_frames.py their.gif refout [step]` → read `refout/sheet.png`, then single frames around the contact.

## Method
1. Split the reference into the five phases ([making-moves.md](making-moves.md)) and note for each: chest direction, which foot is forward,
   where the hands are (height, side), blade direction, how low the hips are, frame number.
2. A real-life or R15 video does not map 1:1 to R6 (no elbows, no knees): keep chest direction, hand height, foot placement and timing;
   drop elbow detail; show a bend with torso lean and height.
3. Turn each phase into one key, using a shape from making-moves.md if one fits.
4. Render, then put your sheet beside theirs. Same silhouette at coil and finish? Fastest frame on the contact? Same foot?
5. Say what you could not reproduce.

## Choosing a library move to copy
straight cut → sword `Slash1`/`Slash2`, katana `Katana1`/`Katana2` · flurry → sword `Slash3`, katana `Katana6` ·
spin → sword `Slash4`, `Heavy3` · flip → sword `Slash5` · slam → sword `Heavy1` · stabs → sword `Heavy4`, spear `Spear*` ·
very heavy → `titan`, `hammer` · fast and light → `dagger` · two blades → `akimbo` · no weapon / movement → `unarmed`.

Re-render after changing clips: `py tools/posekit/render_moves.py <group> assets/moves/<group> [clips]`, then `py tools/posekit/catalog.py`.
Run long batches in the background (about 12-20 s per clip).
