# Runtime (client + server) and the animation → VFX hand-off

The clips are only half the feel. Most "buggy" reports after a clean clip QA came from here.

## Who owns what

| Script | Where | Job |
|---|---|---|
| `SwordSets` | RS module | set rows, packages, `Sets.of`, `Sets.base`, `Sets.clipName` |
| `SwordSetPicker` | SPS | buttons + Q / G (D-pad up / down), fires `SwordSetPick`, plays `Draw_<Set>` |
| `GaitPlayer` | SPS | walk / run / idle, per-set WalkSpeed, carries, ready loop, idle tricks, cover of a cut's last frames |
| `SwordCombat` | SPS | click / heavy input, combo counter, plays the cut, cancel queue, hit pause, camera punches, dash cancel |
| `SwordServer` | SSS | validates swings, schedules hits from clip attributes, damage, weapon model swap on set change |
| `SwordFX` | RS module | trails, whooshes, sparks, slams, impact frame (VFX session) |
| `CombatCamera`, `SwordDash` | SPS | camera, dash (VFX session) |
| `BowAxeClient` / `BowAxeServer` | SPS / SSS | sets with `own = true` run themselves (see ranged-and-throw.md) |

## Client combo rules (SwordCombat)

- One click is buffered (`queued`) and fires at `readyAt`. `readyAt = now + CancelTime + rest`, rest = HEAVY_REST 0.25 / FINISHER_REST
  0.2 / 0, x0.5 for package 2.
- Click combo wraps after `set.cuts`, resets if the click is later than `readyAt + COMBO_RESET 0.45`. Heavies cycle `heavy % count`.
- Blend in: 0.05 between cuts of a chain (they start on the last pose), 0.14 over an active clip, 0.11 out of a walk, 0.07 from still.
- `done()` at `readyAt`: queued → next cut; else clear `Attacking`; moving → stop 0.25; standing → let the clip settle to the stance
  but stop it (0.2) on the first `MoveDirection` change (else the frozen cut pose slides along the walk).
- Dash cancel: on `Dashing` while `Attacking` → `swingId += 1`, drop the queue, stop 0.08, clear `Attacking`, `readyAt = now + 0.2`,
  `FireServer(0)`. FX closures check `swingId` and stop drawing.
- Weapon switch: stop the swing, hold clicks 0.28 s, reset combo and heavy.
- Hit pause, smooth sets (`subtle = true`, `DragFix.lua`): no freeze. Speed dips `1 - .78 sin^2` over 2.4 x HIT_PAUSE, which costs the same .94 x HIT_PAUSE, so `readyAt` and the server still agree.
- Hit pause, other sets: only the LAST hit of a burst (`HitTimes` count) slows the track (`AdjustSpeed(0.06)` for HIT_PAUSE[base]); a pause
  mid-burst puts the client out of step with the server's later hits.
- Clips: every move 1..#NAMES and its +30 twin are loaded at spawn (Action2, not looped). A missing N clip = `RegisterKeyframeSequence(nil)`
  error that kills setup: check `SwordAnims` has every N clip after a build.

## Server rules (SwordServer)

- `combo` must be a number; `0` = cancel of the last swing (sets `cancelAt`, returns).
- Gap: a swing is dropped if it comes sooner than `CancelTime(prev) x GAP_SLACK 0.75` after the last one, or 0.2 s after a cancel.
- No skipping: a click cut above `set.first` must be `prev.combo + 1` within CHAIN 2.5 s, else it is forced to the first cut.
- Hit times come from the clip: `HitTimes` ("0.2,0.45") or `HitTime`. Each is a `task.delay` that re-checks alive, same set and
  `not rec.cancelAt`, then a box (`BOXES[base]`, default 3.5 ahead) and `DAMAGE[base] x share`.
- Other clients get `FireClient("swing", player, n)` to draw that player's FX.

## Contract between the clips and everything else

A clip is a KeyframeSequence in `RS.SwordAnims` with attributes. Everything downstream reads ONLY these, never hard-coded times:

| Attribute | Written by | Read by |
|---|---|---|
| `HitTime` (s) | SlashAuthor (contacts / `at`) | SwordServer, SwordCombat camera zoom, SwordFX whoosh / slam |
| `HitTimes` ("a,b,c") | SlashAuthor for multi-hit | SwordServer (one hit each), SwordCombat hit pause, SwordFX (whoosh per hit, slam on the LAST) |
| `CancelTime` | SlashAuthor | SwordCombat `readyAt`, SwordServer gap check (SwordFX does not read it: cancels reach it through the swing clock closure) |
| `Lunge*` | SlashAuthor | unused now (planted rule) |
| `RS.SlashPaths` (module, `[n] = {...}`) | `A.paths()` after every build | SwordFX trail shape |

Rules learned the hard way:
- When the animation changes timing (the x1.45 wind-ups moved every hit), the VFX must not need an edit. Hard-coded `SLAM_AT` values
  broke; the VFX session replaced them with "slam on the clip's last hit time".
- Every FX table keyed by move must route through `Sets.base(n)` AND fall back to a default row. A new set or package must never be
  able to crash a swing.
- After a rebuild, rebuild `SlashPaths` in the same step. Tell the VFX owner which moves changed SHAPE (a rising cut needs a different
  trail feel than a sweep), even if the timing is read automatically.
- Message format that worked: move number + new shape in a few words + hit times + "slam / no slam".

## VFX (owned by the VFX session)

The full VFX side lives in [vfx.md](vfx.md): SwordFX structure, the real-n / behaviour-twin split and the set-2 `TWIN` map,
sync to `SlashPaths` and the clip `HitTime` / `HitTimes` (slam on the last hit), cancel via the `clock` closure, the noir
impact frame, CombatCamera, SwordDash and parkour dust, the user's style rules, the bugs that shipped, and what is still untested.
