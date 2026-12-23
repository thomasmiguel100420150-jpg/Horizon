# Engine and pipeline gotchas

## Studio via MCP

- **Edit only.** If `list_roblox_studios` shows Play, every edit fails or is lost: draft on disk, tell the user, wait. Never call
  start/stop play, never Studio undo (shared with the user and other sessions), never publish.
- The studio id changes on every relaunch: list first.
- Each `execute_luau` call should finish in < ~28 s. Long builds: `task.spawn` the build, write progress / the report into an
  attribute (e.g. ServerStorage `Srch`), poll it with short calls (`while os.clock()-t < 27 and attr == "running" do task.wait(0.5) end`).
  Clear the attribute afterwards.
- `require()` from execute_luau caches: require a fresh `:Clone()` (parented, so `WaitForChild` on children works), destroy it after.
- `loadstring` works in Edit; it does not on the Play server (and module code that needs `script` must be clone-required, not
  loadstring'd).
- Sources over ~100k chars: don't paste them. `tools/push.sh <tag> <File...>` wraps `src/<File>.lua` into
  `<Studio version>/content/_swordtmp/<File><tag>.rbxm`; in Studio read `game:GetObjects("rbxasset://_swordtmp/<File><tag>.rbxm")[1].Source`,
  `assert(loadstring(src))`, compare the live Source to your last-installed copy (someone else may have edited it), then assign.
  The folder must be inside the RUNNING Studio's version folder (push.sh finds it). Delete only your own files there afterwards
  (other sessions use the folder); use literal paths in `rm`, never a bare `$VAR/*`.
- Keep every installed source on disk plus a `before/` copy: when Studio closes unsaved, the disk copy is the recovery.
- Script Source cap 200,000 chars. `ServerStorage` authors are Edit tools; the game reads only the clips they write.

## Clips and playback

- `KeyframeSequenceProvider:RegisterKeyframeSequence(ks)` returns a temp id that works **in Studio only**. Live games need published
  animation ids. Say so every time new clips are made; the clips themselves are the deliverable.
- Clips must be loaded on the Animator (`humanoid:WaitForChild("Animator")`), and every client plays reactions on other rigs it sees.
- A Pose with Weight 0 does not animate its part: a carry clip underneath keeps holding the weapon. Use this for body-only clips.
- Priorities used: Idle (ready loops, light carries), Movement (walk / run), Action (attacks, draws, two-hand carries), Action2 (idle
  tricks), Action3 (hit reactions), Action4 (parkour, dash pose). A higher priority with full weight hides lower ones per joint.
- `Pose.CFrame` = the Motor6D Transform. From a world-space goal: `Transform = (parentCF * C0):Inverse() * partCF * C1`.
  R6: RootJoint (HumanoidRootPart → Torso) C0 is rotated (-90° about X, 180° about Y), so a body rotation R applied through it is
  `C0rot⁻¹ * R * C0rot`; shoulders / hips have their own rotated C0s too. Always build poses in world / torso space and convert
  with the motors' real C0 / C1 read from the rig (`for _, d in rig:GetDescendants() do if d:IsA("Motor6D") then mot[d.Part1.Name] = d end end`).
- Weapon motor: `SwordMotor` in the Right Arm, C0 (0, -0.9, 0), Part1 = the weapon's Handle. The weapon is a Model of Parts welded to
  Handle (no Tool), swapped by the server on set change.
- Edit-mode `CreateHumanoidModelFromDescription` gives AnimationConstraints, not Motor6Ds: use `StarterPlayer.StarterCharacter`.
- Root motion: clips never move the HumanoidRootPart (its pose Weight 0). Parkour moves the root in script, in Physics state.
- WalkSpeed per set (GaitPlayer); while attacking WalkSpeed drops to the set's `attack` value.
- Custom character attributes set by a LocalScript do not replicate: anything the server must know goes through a remote.

## Measuring

- Measure the clip **as written** (`M.series`), not intermediate bakes. Build a posed rig: clone StarterCharacter, multiply each
  Motor6D `C0 * pose` with the joints from `series`, anchor only the root, weld the weapon model to the Handle; place several side by
  side for a strip of key frames; capture with `screen_capture` (camera_position + look_at) and destroy the folder.
- Screen capture needs Studio in front; set the camera explicitly.
- Edit has no physics: test controllers with a harness that steps its own gravity / walking (see ParkourTest).

## While Studio is in Play

`execute_luau` in the Play Server / Client has no `loadstring`. To compile-check while the user plays, parse the sources in ANY
other open Studio's Edit datamodel (GetObjects + loadstring, nothing parented, the object destroyed after); install only in Edit.

## Own jumps on a Humanoid (FreeMove)
- `JumpPower = 1`, not 0: the Jumping state still fires and the touch jump button stays; launch by setting the velocity after the crouch. Restore JumpPower when the set changes.
- Lighter gravity for one character: a VectorForce of `mass * (Gravity - 110)` up while in the air, zero on landing and whenever parkour takes over.
- `bash push.sh` folder copies: name a new tag each push, then check the live Source against disk (`h = h*31 + byte mod 2^32`, strip CRs) before calling the skill copy current.
