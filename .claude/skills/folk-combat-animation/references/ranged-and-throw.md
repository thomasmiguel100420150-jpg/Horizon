# Bow and thrown axe

Sources: `BowAxeAuthor` (clips: bow shots, BowAim, axe throw / call / catch, carries), `BowAxeConfig` (numbers + flight maths
shared by client and server), `BowAxeServer` (ServerScriptService), `BowAxeClient` (StarterPlayerScripts), `BowAxeModels`
(builds RS.SwordWeapons Axe / Bow / Arrow from Parts). RemoteEvent `RS.BowAxe`. `SwordSets` rows have `own = true` (BowAxeClient
plays them, SwordCombat returns early) and the bow `ranged = true` (SwordServer refuses melee).

## Rule: the client only sends intents

The server flies and hits every arrow and the thrown axe. The client sends `what` + an aim point; the server checks:
- the player's current set matches the action (`FOR[what]`), a root exists, the point is a finite Vector3 near enough;
- rate: quick shots no faster than `QUICK.gap` 0.33 s; a loose needs a started draw; a throw needs the axe in hand
  (`AxeOut` nil), the held model's `Weapon` attribute = "Axe", and ≥ 0.4 s since the last shot;
- leash: a stuck axe further than 160 studs is recalled by itself; nothing hit → the axe turns round by itself.
Both sides use the same `C.velocity` / `C.at` / `C.back`, so every client draws exactly the path the server flies.

## Numbers (BowAxeConfig)

| Shot | Damage | Push | Speed | Gravity |
|---|---|---|---|---|
| Quick | 9 | 6 | 170 | 30 |
| Fan (3rd quick, -7/0/+7°) | 7 each | 10 | 170 | 30 |
| Charged (0 → 0.8 s) | 14 → 48 | 10 → 45 | 170 → 290 | 22 |
| Axe throw | 36 (16 on the way back) | 30 / 16 | 115 | 14, life 1.1 s |

Aim: `C.velocity` aims at the point, lifts by the drop (for flights < 1.2 s), never behind the body, pitch clamped ±60°.
Muzzles (root space): arrow (-0.8, 0.85, -2.2), axe (1, 1.8, -2.4); catch point `C.HAND` (1.2, 0.7, -1.6).
Recall: `C.returnTime(dist) = clamp(dist / 95, 0.28, 0.9)`; path `C.back` = slow tug then whip in (`e = u²(2-u)`), bowed out to the
thrower's right (≤ 2.6 studs) and up (≤ 2.5).

## Bow animation

- The bow sits in the RIGHT hand (the weapon motor is there); the left hand draws the string. Aim states are given in root space so
  the bow holds still while the body turns.
- Keys: `{frame, state}` with R / L = where each arm points (torso space), RS / LS shoulder roll, bowY / bowZ = the bow's up and
  string side. `rel` = frame the arrow leaves (KS `ReleaseTime`), `cancel` = next shot may start.
- Bow1 (rel 17, cancel 32), Bow2 (14 / 29), Bow3 fan (bow laid over, 20 / 38), BowDraw (slow pull, held by looping BowAim with a
  trembling hold), BowLoose (rel 1, cancel 28), BowTwirl idle.
- Clearance: `M.LIMB` = the bow's outline (12 points) checked against torso, head, legs, left arm and the floor (`M.check`).
- Controls: click = quick shots (3rd = fan); hold = full draw, release = loose; right-click tap / L2 = one full-power shot.

## Axe throw and recall

- States in the character attribute `AxeOut`: nil (in hand) → "fly" → "stuck" (hit a part) → "back" → nil (caught).
- Moves 24-28 are ordinary melee cuts in SwordServer; move 29 AxeThrow is only a clip (`ReleaseTime` set by BowAxeAuthor after
  SlashAuthor rewrote it: keep the rebuild order SlashAuthor → SlashPaths → BowAxeAuthor → HitAuthor).
- Empty-handed clips: AxeCall (hand out, pulling), AxeCatch (catch absorbs into the body). The held model is hidden while out.
- Controls: R / gamepad Y = throw, again = call back (a click with an empty hand also calls it back).
- Hit reactions: `Arrow`, `ArrowHeavy`, `AxeBack` use fixed directions (`HitAuthor.M.FIXED`).

## Testing

`BowAxeServerTest` (server rules with fake remotes) and `BowAxeLoopTest` (client + server together in Edit, real time, stand-in
services, input and animation tracks: taps, fan, held draw, heavy, chops, throw, recall, switch while out). Same pattern as ParkourTest.
