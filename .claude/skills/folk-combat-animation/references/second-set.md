# A second, truly distinct moveset ("TOTAL SET 2", ninja)

User, about the first attempt: "set 2 needs completely diff animations from set 1". Then, about the first own-move version:
"set 2 is incredibly buggy and poorly constructed, polish". Both lessons are here.

## What failed first: a transform over set 1

`SlashAuthor.ninja(name, src)` made every N move from its set 1 twin: speed {wind x0.6, cut x0.85, follow x0.62}, warp x0.8, cancel
3 frames earlier, yaw x0.88, roll x0.79, free arm x0.8, legs 0.12 lower. Measurably different, visibly the same set: same arcs, same
silhouettes, just quicker. A player reads a moveset by its SHAPES (which way the blade travels, where the body ends up), not its tempo.
`ninja()` is still used for the parts that SHOULD match set 1 (draws, idle tricks, bow clip time-scaling via `M.scaled`).

## Structure (kept from the transform version, it was right)

- Names "N" .. base (`NSlash1`, `NSwordReady`, `Draw_NSword`), move number = base + 30 (`SwordSets.N_OFF`, `SlashAuthor.M.N_OFF`).
  `M.NAMES` has a hole at 30, so generated path tables emit keyed rows `[n] = {`.
- Every per-move gameplay table (DAMAGE / PUSH / BOXES server-side; HIT_PAUSE / SHAKE / FRAME client-side; every SwordFX table) is
  indexed by `Sets.base(n)`. Nothing is duplicated, set 1 can't drift. Any table NOT routed through `base` and not defaulted crashes
  on n > 30 (the SwordFX ColorSequence bug).
- `SwordSets` builds `N<Set>` rows from the base rows: first / last + 30, walk / run x1.15, attack x1.2, own ready / idles where baked
  (`OWN_N`), `package = 2`, `base = <Set>`. `Sets.clipName(set, name)` returns the N clip when it exists, else the base clip, so the
  package can share carries, bow aim, hit reactions.
- Runtime: finisher / heavy rest x0.5 for package 2; the picker keeps the base buttons plus a package toggle (G / D-pad down) and
  sends "N" .. name; the server validates the name against `Sets.sets`.
- Damage parity when hit counts differ: the server spreads the base move's damage over the twin's hits
  (`share = baseHits / #times`), so a 4-hit N move does the same total as its 1-hit set 1 twin.

## The own sword moves (NINJA-SWORD block)

Authored fresh with `nin(t)`: `speed = { 1.45, 1, 1.15 }`, free arm lp / lw / lr x0.6, own guard `NSwordReady`, `from` chains inside
the package. Different cut PLANES from set 1 is what makes it read as a different style.

| Move | Shape | Plane / key facts | Hits (src frames) | Cancel / len |
|---|---|---|---|---|
| NSlash1 | rising cut up the centre line | front plane `e2 = (0.25, 1, 0)`; a -60 → -84 low, 0 at the hit, 72 high | 9 | 16 / 36 |
| NSlash2 | reverse spin cut | `e2 = (-0.98, -0.15, 0)`; spin is its own wind-up: speed 1.1 / 1 / 1.1 | 16 (`at` by hand) | 26 / 44 |
| NSlash3 | drop chop | `e2 = (0.1, 1, 0)` vertical | 10.5 | 19 / 40 |
| NSlash4 | forehand-backhand pair | `e2 = (-0.95, -0.3, 0)` | 9, 16 | 24 / 44 |
| NSlash5 | iai flash | `e2 = (-0.99, 0.05, 0)`; return across the FRONT (a 100 → 60 → -20 → -60) | 21.5 | 44 / 62 |
| NHeavy1 | rising dragon | front plane `e2 = (0.2, 1, 0)`: rip up the centre, hang overhead, chop down | 14, 34 | 46 / 60 |
| NHeavy2 | whirlwind | `e2 = (-0.98, -0.18, 0)` | 22, 37 | 48 / 66 |
| NHeavy3 | somersault chop | clone of NSlash5's keys + flip + warp (`M.FLIPS`) | 1 | - |
| NHeavy4 | thousand cuts | `e2 = (-0.75, -0.65, 0)` | 9, 15, 21, 27 | 38 / 58 |

Final clip times (s, after build): hit / cancel / length NSlash1 0.20 / 0.32 / 0.72, NSlash2 0.28 / 0.47, NSlash3 0.23 / 0.38 / 0.80,
NSlash4 0.20 / 0.45 / 0.85, NSlash5 0.52 / 0.93 / 1.28, NHeavy1 0.32 & 0.65 / 0.88 / 1.15.

Find a plane's direction by TESTING: bake, dump the tip every 3 frames, flip the e2 signs. Body yaw, springs and blends make
the maths unreliable. Positive `a` turns toward e2.

## The other weapons, re-cut from the N sword moves (NINJA-SETS block)

`mk(kind, name, src, o, guard)` runs the same `great` / `swift` / `axe` re-cutters set 1 uses, on N sources, mapped in a DIFFERENT
order from set 1 so the combos don't line up move for move. `carry()` maps hand-placed `at` frames through
`frameAt(S[src], a / 60)`; `swift()` drops any warp not passed as `o.warp` (pass it for flips, `o.warpK` scales it).

| Set | 1 | 2 | 3 | 4 | 5 | H1 | H2 | H3 |
|---|---|---|---|---|---|---|---|---|
| Greatsword `G` | NSlash1 rising cleave | NSlash3 drop chop | NSlash2 spin | NHeavy1 rising dragon | - | NHeavy2 whirlwind | NSlash4 heavy pair | - |
| Dagger `D` (amp 0.8-0.9, sink 0.3) | NSlash4 tap-tap | NSlash1 rising rip | NHeavy4 four cuts | NSlash2 spin | NHeavy1 rising dragon | NHeavy2 whirlwind | NSlash3 drop stab | NSlash5 iai |
| Axe `X` | NSlash1 rising hack | NSlash3 overhead split | NSlash2 spin hack | - | - | NHeavy2 whirlwind | NSlash5 iai | - |

NAxeThrow is the transform version of the throw (it should match the recall clips). Swaps made during QA and why:
NGreatH2 iai → pair (long blade 0.6 through the back); NSwift5 somersault → rising dragon (dagger -3.41 under the floor and it was set
1's move again); NAxeH2 rising dragon → iai (head chopped 0.3 into the floor). `M.FLIPS.NSwiftH2 = nil`, `NSwift5` no longer a flip.

## Making it distinct: checklist

1. List set 1's moves by SHAPE (plane + direction + where the body ends). Set 2 must not reuse any shape in the same slot.
2. Change the vocabulary, not the tempo: set 1 is horizontal and diagonal sweeps with twirls; set 2 is vertical rising / chopping
   cuts, spins and multi-hit bursts, lower stance, quick light bounce in the ready loop.
3. Stances: lower (y -0.18), pitched forward 6°, feet x1.08 apart, breath = quicker bounce (3-3.6 s loop, 6 bounces).
4. Still enforce every set 1 rule (planted, pen 0, floor, seams, free arm). Ninja ≠ flailing.
5. Run the full QA (QAMeasure + QARaw) before reporting. The first own-move version shipped without it and was called buggy.

## QA results at hand-off (2026-12-17)

All 29 N clips: pen 0 (dagger reverse grip reads 0.4-0.58 against the forearm, same as set 1's 0.18-0.51, by design), no tip pops,
tip ≥ -2.95 (NSlash5 -2.82, NSwift5 -0.64), root 0.25, end snap 0, hits within ±2 frames of the tip-speed peak except first hits of
spin bursts (+5..+8). Not play-tested.

## Don't fold it (2026-12-17, user: "the second set is pretty bad ... dont fold the character in so much")
A "lower, bouncier" second set drifted to twice set 1's crouch: ready y -0.43..-0.56 (set 1 -0.25..-0.38), attacks averaging
y -0.46..-0.92 with pitch to -22. Read as hunched / folded, not agile. Now: `M.NINJA.sink` 0, the per-frame floor `min(v, -0.12)`
(was -0.3), ready offsets -0.06 / -2 deg (was -0.18 / -6), and a final STAND-TALLER pass on every N clip except flips
(`M.N_STAND` y x0.6, forward lean x0.65). Result: attacks -0.27..-0.56, stances -0.31..-0.44, 29/29 clips pass QA.
Rule: a second set may be at most ~0.15 lower and ~5 deg further forward than set 1 on average; get "agile" from timing,
twist and footwork, not from crouch depth.

Set 2 walk / run: GaitAnims.NNewWalk / NNewRun (roblox-gait synth, feet locked at 9.2 / 27.6 = set 1 speeds x1.15);
GaitPlayer `tk(name)` picks `"N" .. name` when `set.package == 2`; a set switch while moving stops the old track.
Walk: lean -7, drop -0.28, twist 26 with the head held (-24), arms tucked back. Run: lean -40, drop -0.52, free arm swept
back (arm_fwd -55), little arm swing, roll 10.
