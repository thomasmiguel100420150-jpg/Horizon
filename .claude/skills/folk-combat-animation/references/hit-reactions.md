# Hit reactions (HitAuthor)

Source `tools/src/HitAuthor.lua` → `ReplicatedStorage.HitAnims.Hit_<Move>` and, for multi-hit moves, `Hit_<Move>_<k>`
(k = hit index). Action3, 30 fps. Rebuild after every SlashAuthor rebuild: `require(SS.HitAuthor:Clone()).build()`.
Rig = `workspace.SwordDummy` if present, else StarterCharacter.

## Direction from the blade

Push direction = the baked swing tip's travel at each hit time (from `A.bake` / `M.tips`, not SlashPaths, whose rows end before a
burst's later hits), seen by a victim facing the attacker (mirrored). `M.FIXED` for things with no swing: arrows fly -Z, the
returning axe pulls `(0.25, 0, 1)`.

## Kinds (one row per move in `M.MOVES`, `{kind, strength}`, or a list per hit)

| Kind | Reaction | Used for |
|---|---|---|
| cut | jolted along the cut, twisted with it, a catch step, rocks back past rest, settles | Slash1/2, Axe1/2 |
| flick | sharp flinch: head snaps, chest twists, shoulders jump, back in 0.5 s | dagger burst hits |
| rise | arched back by an upward cut, sinks and catches itself | Slash3, Great3 |
| spin | spun round, arms wide, staggers out (turns on its feet) | Slash4, Heavy2, GreatH1 |
| whirl | whipped round by a blade going straight through, hunched, comes back round | dagger spins |
| thrust | doubled over the point, driven back a step, straightens | Heavy4 |
| crumple | knees give, folds over, hangs, pushes back up | Heavy1 |
| stagger | knocked along the cut, two stumbling steps back, hunched, slow to straighten (1.3 s) | greatsword Great1/2, Heavy3 |
| down | knocked down and gets up | finishers Slash5, Great4, GreatH2, Swift5 |

Weight per set: dagger = quick flinches that chain, sword = jolt and step, greatsword = staggers and knockdowns; every combo's last
hit and the heavies throw hardest. A burst reads hit by hit: flicks then a bigger last hit.

## Body model

Torso authored; head and arms ride springs on it (`M.SPRING` head {5.2 Hz, 0.2 damping}, arm {2.8, 0.17}: low damping = loose
overshoot); legs stay full length and reach for authored foot spots, kept above the floor.
User: "the hit reactions look too stiff, make them more dramatic" → `M.DRAMA` body ×1.5 (lean cap 72°), arms ×1.6, steps ×1.35 on every
kind but the knockdown (which keeps its own floor-measured lean). Body y ≤ 0 always (user: no elevation): the old "launch" kind was
removed; spin / whirl turn on the feet. Reactions are rounded after frame 5 (landings popped 107° in a frame).
Limits: assumes the victim faces the attacker; R6 box feet dip up to ~0.4 studs into the floor at the deepest sink (lowest limb -3.10).

## Server / client

- Server (SwordServer) picks hits by move number: `DAMAGE`, `PUSH`, `BOXES` per move (per hit on multi-hit moves), overlap excludes
  the attacker, pushes victims along the ground only. Sends `"hit", player, n, points, victims, hi`.
- Client (SwordCombat.react(model, n, hi)) plays `Hit_<Move>_<hi>` if it exists, else `Hit_<Move>`, on every R6 victim's Animator on every
  client, cross-fades from the last reaction (combo chains), freezes for `HIT_PAUSE[n]` after 0.04 s
  (0.03-0.18 s per move; dagger 0.03-0.07, finishers 0.13-0.18). A knocked-down dummy is heaved up over 0.2 s by the next hit.
- Dummies: Humanoid attribute `Dummy = true` so the server never kills them.
