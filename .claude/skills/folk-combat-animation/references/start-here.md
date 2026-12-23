# Start here (new machine, new game)

## You need
- Python 3.9+ with `numpy`, `pillow` (`scipy` only for a few old generators)
- Blender (renders the preview; set `BLENDER=/path/to/blender` if not found)
- Roblox Studio, an **R6** character. ffmpeg only to split mp4 references.
- Check: `py tools/posekit/doctor.py` (`python3` outside Windows; use that in every command below).

Work in a **copy** of `tools/posekit` if you don't want outputs inside the skill folder; `newmove.py` reads `../src` for some things,
so copy the whole `tools` folder.

## First move, end to end
1. `py newmove.py` → `out/MyMove.gif`, `out/MyMove_sheet.jpg`, `out/MyMove.json`, `MyMove.lua`. About a minute.
2. Read `out/MyMove_sheet.jpg` (left = from behind, right = side, red = hit frame).
3. Studio, Edit mode: run `MyMove.lua` in the command bar (or with `execute_luau`). It creates
   `ReplicatedStorage.CombatClips.MyMove`, a 60 fps KeyframeSequence with `HitTime`, `CancelTime`, `TrailOn`, `TrailOff` attributes.
4. Test rig: put `tools/runtime/SwordMotor.server.lua` in ServerScriptService and `tools/runtime/CombatPlayback.client.lua` in
   StarterPlayerScripts, set the game to R6, press Play (the user presses it), left click.
5. For the live game: right-click each KeyframeSequence → Save to Roblox, put the ids in `IDS` in the playback script.

A long `.lua` can exceed what a command bar paste handles well: save it into a ModuleScript and `require` it once in Edit instead.

## The weapon
`Motor6D` named `SwordMotor`, `Part0` = Right Arm, `Part1` = a part named `Handle`,
`C0 = CFrame.new(0,-0.9,0) * CFrame.Angles(-math.pi/2,0,0)`, `C1` identity. Blade runs along the Handle's **+Y**, sharp edge toward **−Z**.
Weld every other weapon part to the Handle. Akimbo adds `Handle2` on the Left Arm the same way.
Remove the default `Animate` tool hold if the arm sticks out (`toolnone` animation).

## Using an existing move from the library
The clips in `tools/posekit/*.json` export the same way: `py to_roblox.py sword_new.json Slash1 Slash2` → paste.
Library groups outside `sword_new.json` / `katana_all.json` live in `tools/src/Keys*.lua`; decode with the `keys()` function in
`render_moves.py`.
