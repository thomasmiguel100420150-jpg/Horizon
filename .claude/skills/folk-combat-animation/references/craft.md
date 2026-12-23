# Craft: what makes an attack look good, as numbers

> These scores passed clips the user called "pretty bad". They are a floor, not a verdict: render the frames and look (`posing.md`). The wrist limit below is dropped for keyed moves.

`qa-checklist.md` proves a clip is *correct* (no blade in the body, no pops, planted feet). This file is about whether it is
*good*. It covers the animation principles pro game animators use for melee, each turned into a measurement that
`tools/src/QACraft.lua` takes on the clip as written out. Use it after a move passes QA, before calling it done, and
whenever the user says a move looks weak, floaty, goofy, mushy, "pretty bad" or "not agile".

## The principles that matter for melee (sources at the end)

1. **Three phases: anticipation → strike → recovery.** Anticipation sets the speed and readability of the attack. The strike
   itself is only "a few frames". Recovery is the window of opportunity, ending on the ready stance so it can be cancelled cleanly.
2. **The strike is short and even.** The drive of a sampled pro swing is 4-6 frames at 60 fps. A clean blow moves at nearly
   constant speed in one clear plane, not a wavy diagonal that speeds up and slows down. Any blur or mush right at contact
   reads as "sloppy, frustrating".
3. **Anticipation pulls against the blow.** Raise the axe behind the body before a chop, and cock the blade the opposite way to
   the cut. The wind-up should hint which attack is coming. Make each one different, because similar wind-ups are a known
   mistake. Even one frame of anticipation helps. Player attacks keep it short for snappy control, while heavies earn a longer
   lift as their risk.
4. **Fast in, slow out.** An instant swing looks light. The weight lives in the follow-through: arrive fast, then decelerate
   over more frames than you accelerated over, and overshoot a little after contact, not at it.
5. **Hit at full speed, then hold.** Contact should land on the fastest frame, not after the blade has already slowed. After
   it, hold a strong pose for a few frames so the player reads the hit. Hold it with no wobble on the hit frame itself.
6. **Successive breaking (overlap).** The hips and chest lead, the arm drags, and the blade snaps through last. If every part
   starts and arrives together, the move looks robotic.
7. **Contrast.** Wind-ups are compact, and the swing apex is extended (squash and stretch, even on a rigid rig).
   Pair a curved line of action with a straight one.
8. **Silhouette and weapon readability.** Simple, clear poses. Turn the blade so its broad side faces the camera ("add English").
   It can look odd in isolation and still read far better in game.
9. **Arcs.** Limbs and the blade travel on arcs. Fix arc breaks, because the player sees them on every repetition.
10. **Exaggerate and test in game.** Hold poses longer than real life. Push hits so they read from the gameplay camera.
    Numbers don't prove it looks right, so always check it in Play.

## The checks (QACraft, 60 fps, around the move's first hit)

Tip speed comes from `M.tips(name)` (the clip as written out, after de-pop and the wrist solve), read through a 3-frame
median so a one-frame spike is never taken as the "peak".

| Check | Measures | Pass | Principle |
|---|---|---|---|
| `strike` | frames the tip moves faster than half its peak | 3-8 | 2 |
| `antic` | frames before the strike starts, and antic / strike | ≥ 4 and ≥ 0.8 | 1, 3 |
| `contra` | cosine between the wind-up's tip travel and the strike's | ≤ -0.2 | 3 |
| `ease` | decel frames / accel frames around the peak (15% speed bounds) | ≥ 1.2 | 4 |
| `onspeed` | tip speed on the hit frame / peak | ≥ 0.8 | 5 |
| `hold` | frames the tip rests (< 12% of peak) between the follow-through and the cancel point | ≥ 4 | 5 |
| `lead` | turn-speed peak frames of chest (T), sword arm (A), blade (H), all in character space | T ≤ A+1, A ≤ H+1 | 6 |
| `plane` | rms distance of the strike's tip path from its own plane / path length | ≤ 0.08 | 2, 9 |
| `pops` | frames faster than 1.7x both neighbours (and > 120 studs/s) | 0 | 9 |

Also printed, not scored: `jerk` = speed spread inside the strike (std / mean, ≤ 0.35 reads as one even blow).

Exemptions, read by eye:
- `SLAM` (tip below -2.3 on the hit): the blow ends in the floor and stops dead on purpose, so `ease` and `onspeed` pass.
- Spins and whirlwinds (several hits, the blade moving for 15-30 frames) fail `strike` / `antic` by design. Judge each turn of
  the spin instead.
- Combo cuts that start from the previous cut's cancel pose may begin already moving. Then `antic` is about the seam: the
  previous cut must leave the blade cocked against the next one.

## Measuring pitfalls found while building the scorer

- **Joint-local turn speeds are noise for overlap.** The Handle's motor transform peaks at the start of the window (the wrist
  cocking) on almost every clip, which flagged 44/59 as failing `lead`. Compose to character space (`info.T`, `info.arm`,
  `info.H` from `M.joints`) before comparing peaks. That left 9 real fails.
- **Read the written clip, not the bake.** The bake frames had 13 clips with one-frame tip pops, but the written clip has 1.
  `M.depop` and `M.guide` removed the rest. Every quality metric must read `M.tips` / `M.series`.
- **A speed peak can be a pop, not a blow.** GreatH1's raw peak was a single 415 studs/s frame between 136 and 135, so it scored
  `strike 1`. Use the median.

## Baseline (2026-12-17, all 59 attacks): 6.75 / 9 (now 8.17, see Fix rounds 1 and 2)

Fails by check: ease 25, onspeed 25, contra 24, strike 16, hold 13, antic 9, lead 9, plane 2, pops 1.
Full table: `references/craft-baseline.txt`. What it says:
- **Set 2 dagger (NSwift*) is the weakest set**: NSwift1 3/9, NSwift3 4/9, NSwiftH2 4/9. These have no anticipation at all
  (the blade is moving from frame 1), the blow is smeared over 15-20 frames instead of 3-8, the wind-up travels the same way as
  the cut (`contra` +0.7 to +0.8), and there is 0-2 frames of hold. That matches "set 2 is pretty bad".
- **Hits land after the peak** on 25 clips (`onspeed` 0.3-0.7). The blade is already slowing when the hit, the VFX and the
  hitstop fire, so the impact looks soft. Fix: put the contact on the speed peak. Move the hit by re-aiming the arc so the
  closest pass to the target is also the fastest frame, or by retiming the warp so the peak arrives at contact. Don't just
  shift the hit number, because `M.contacts` is geometric.
- **No follow-through** on 25 clips (`ease` < 1.2): they brake as fast as they accelerated. Lengthen the deceleration with the
  `follow` speed or the warp after the hit, and let the arm and body overshoot a little.
- **Wind-ups not pulled back** on 24 clips (`contra` > -0.2), mostly cuts that chain from the previous cut. Fix the previous
  cut's ending so it leaves the blade cocked against the next cut.
- Best: Great1, Great4/NGreat4, AxeH2, NAxeH2, SwiftH2, SwiftH3, NSlash4, NHeavy4, NAxe1 (9/9).

## Fix round 1 (2026-12-18): 6.75 → 7.19, no move worse

Cause of the dagger mush: the re-cut helper's speed triple `{wind, cut, follow}` was `D = {0.72, 0.82, 0.75}` for every Set 2
dagger cut. A 0.72 wind-up deleted the anticipation, and the springs (`M.SOFT`) couldn't follow the compressed keys, so the tip
crawled at 30-50 studs/s for the whole move with no peak. The sword source peaks at 250.
Fix: `tools/src/CraftSearch.lua`. For each re-cut move it tries 54 speed triples on its `speed =` (wind 0.55-1.8,
cut 0.6-0.9, follow 0.8-1.4) and keeps the best craft score that still passes QA (written pen ≤ 0.01, tip ≥ -2.95, end
snap ≤ 3, wrist step ≤ 45). It runs greedy in combo order, so each pick sees the previous cut's real ending. It skips `tune()`
(22 s per call), so **always re-score with tune before installing**: 3 picks scored lower with tune on, and one broke the next
cut's seam (wrist 48° on frame 1). Those were reverted. Result: Swift3 4→8, SwiftH1 4→7, Axe3 5→8, NGreat3 6→8,
NSwiftH2 4→8, NSwiftH1 6→8, NAxeH1 5→7, NSwift1 3→6, Swift2 5→6, NGreatH2 5→6, NSwift3 4→5.

Rules learned:
- Never compress the wind-up below the source's (`wind` < 1) for a cut whose source chains from a previous cut: its coil was
  in that previous cut, so the opener from the stance starts mid-blow (`antic` 1).
- Compress the cut, not the wind-up. A quick blade comes from a short strike, not from cutting the anticipation.
- Speed changes move the end pose: re-check the NEXT cut's seam (`wrist N@1` in QAMeasure) after any change.

Still open (hand-authored keys, not reachable by a speed search): hits landing after the peak (`onspeed`, 20 moves: Slash5,
Heavy1/2/4, Great3/4, GreatH1/H2, the throws) and missing follow-through (`ease`, 24). These need the keys re-aimed so the
closest pass is the fastest frame, and a longer deceleration after the hit. NSwift1/3 still have no wind-up as openers.
They need their own coil keys, or a source move that has one.

## Fix round 2: hit on the speed peak, slow out of it (2026-12-19): 7.19 -> 8.17, no move worse

`M.PUNCH[name] = { p, kin, d, kout, q }` + `M.punch` in SlashAuthor re-time a move around its first contact: the p source frames before
it play x kin (the blade accelerates into the hit), the d after it x kout (follow-through), and the recovery gives the time back so the
cancel point stays put. Poses don't change. `tools/src/PunchSearch.lua` picks the five numbers per move.

- **Search on tuned clips.** The first search scored untuned ones; with `M.tune()` on, its picks gained nothing (7.19 -> 7.20, some moves
  worse). Tune only sets `M.LEAD` per clip, so `M.retune(name)` re-tunes one candidate cheaply. `MOD` hands the scorers a live module.
- Score the cuts that start from the move (`S[n].from == name`) too, or a pick breaks the next cut's seam.
- Result: 38 moves up, cancel points and clip lengths unchanged, QA clean. `onspeed` fails 20 -> 7, `ease` 24 -> 8, `strike` 13 -> 2.
  Heavy2 and GreatH1 now hit 0.2 s earlier; server, camera and FX read HitTime from the clip, so they follow.
- Timing can't fix what is left: `contra` (11: the wind-up doesn't pull back against the cut) and `lead` (7) need new poses.
  Lowest: Heavy4 and Swift1 6/9. The axe throws stay out: BowAxeAuthor sets their ReleaseTime.
- `M.PUNCH` is applied at load. Delete a row to get a move's old timing back; after changing a move's keys, search its row again.

## Using it

```lua
SRC, LIST = nil, { "NSwift1", "NSwift3" }   -- nil LIST = every move in M.NAMES
print(loadstring(game:GetObjects("rbxasset://_swordtmp/QACraft<tag>.rbxm")[1].Source)())
```
Takes about 60 s for all 59 moves. Use it after a change to compare against the baseline, and never accept a fix that drops a
move's score. A 9/9 move can still look wrong: these checks are necessary, not sufficient. Always end with a playtest.

## Sources

- Jonathan Cooper, *Game Anim*: [the 12 principles in video games](https://www.gamedeveloper.com/production/the-12-principles-of-animation-in-video-games)
- [Anatomy of an attack (GDKeys)](https://gdkeys.com/keys-to-combat-design-1-anatomy-of-an-attack/): phases, reaction time 0.25 s, clean swipes
- [Weapon attack tips from a God of War animator (80.lv)](https://80.lv/articles/tips-on-weapon-attack-animation-from-god-of-war-animator): blade faces the camera
- [Mariel Cartwright on fluid, powerful animation (80.lv)](https://80.lv/articles/tips-on-making-fluid-and-powerful-animations): anticipation frame, smears, overshoot
- [Studying game animation principles (80.lv)](https://80.lv/articles/studying-game-animation-principles/): squashed wind-up / stretched apex, line of action
- lihfolk-animation house style: drive 4-6 frames, hold after contact, overshoot in the follow-through
