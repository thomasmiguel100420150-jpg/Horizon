# Numbers that worked

Measured on the shipped clips. Use them as starting values, then measure your own.

## Timing

| What | Value | Why |
|---|---|---|
| Wind-up : strike : follow speed | `{1.45, 1, 1.15}` | tip-speed peak lands on the strike, not the gather |
| Spin that is its own wind-up | `{1.1, 1, 1.1}` | at 1.45 it hit at 0.35 s, slower than the cut it replaced |
| Set 1 sword cancels | 0.37 / 0.37 / 0.40 / 0.52 / 0.83 s | agile combo; finisher longest |
| Set 2 sword hits / cancels | 0.20 / 0.28 / 0.23 / 0.20 / 0.52 s hit, 0.32 / 0.47 / 0.38 / 0.45 / 0.93 cancel | snappier than set 1 |
| Dagger cancels | 0.20-0.60 s | bursts |
| Greatsword cancels | 0.32-0.92 s | slow gather, fast cut |
| Cancel after last hit | ≥ hit + 4 frames | the hit must have landed before the next cut can start |
| Hit vs tip-speed peak | ±2 frames (bursts' first hit up to +8) | the reaction lines up with the visible pass |
| Rest after finisher / heavy | 0.2 / 0.25 s (x0.5 set 2) | breath between combos |
| Combo reset | 0.45 s after `readyAt` | |
| Hit pause | 0.03 (dagger) .. 0.18 s (greatsword heavy), last hit of a burst only | |
| Server gap slack | 0.75 x CancelTime; 0.2 s after a dash cancel | jitter tolerance without allowing spam |
| Blend in | 0.05 chained, 0.07 still, 0.11 from walk, 0.14 over a clip | |
| Clearance ramp (`M.ease`) | 7 frames in / out, 15° grid ±75° | one smooth offset per collision region |

## Pose

| What | Value |
|---|---|
| Root travel / body offset | ≤ 0.25 studs (`M.PLANT`) |
| Floor | tip ≥ -2.95 below the root (floor -3); hit-reaction limbs ≥ -3.11 |
| Weapon in body | 0.00 every frame and between frames (`M.half`) |
| Free-arm flare | ≤ 45-50° (Slash1 43, fixed Slash2 29); damping x0.55-0.6 vs the body |
| Swing arm behind the side plane | ≤ 45°, soft cap 65° |
| Shoulder socket shift | ≤ 0.9 |
| Joint step | ≤ ~45°/frame (designed spins ≤ 83); idles ≤ 2°/frame |
| Seam to previous cancel | ≤ 12° every joint; end on stance 0-1° |
| Agile swing scaling (`M.AGILE`) | yaw x0.85, pitch x0.55, roll x0.5 |
| Body lead | chest peaks 0-2 frames before the arm (`M.BODY.lead` 2, clamp ±0.05 s) |
| Thrust | level dir y ≈ 0.05, body turn ≤ 24°, reach -4.6 → -7.5 |
| Twirl clearance | arm raised 130° (only pose a 4.7 blade turns clear) |

## Carries and stances

- Greatsword carry: arm {76, 48, 57}, bend -60, flat on the right shoulder 1.8 up the blade, tip behind the head (≥ 0.2 clear).
- Set 2 stance: y -0.18, pitch +6°, feet x1.08, 3-3.6 s loop with 6 bounces.
- Run carry arm translations ≤ 0.35 (NewRun slid arms 1.2 studs).

## Speeds (WalkSpeed, set 1 / set 2 = x1.15, attack x1.2)

Sword 8 / 24 / 3, Greatsword 6 / 16 / 1.5, Dagger 10 / 30 / 7, Axe 7 / 21 / 2.5, Bow 9 / 26 / 3 (walk / run / attack).

Unarmed idle: torso tilt 1-3, yaw -3..-7, hips .07 low. Unarmed 10 / 30 (walk / run), jump 42 studs/s under gravity 110 (7.8 studs, .83 s with the 5-frame crouch), flip 44, flip clip speed .8-1.7.
Shortsword and idle tosses: gravity 80 for body and blade.

## Parkour additions

Shimmy 5 studs/s, ledge must continue 1.4 ahead, top within 0.6. Slide fits a gap ≥ 2.9 (floor to ceiling), stands when 5.2 is clear,
holds low ≤ 2.5 s under a ceiling. Looped clips: seam ≤ 3° (whole multiples of w only).
