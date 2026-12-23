# Ready stances, idles, carries, draws

## Ready stances (looping, whole body, Idle priority)

`M.READY` in SlashAuthor; HeavyReady is built from the shoulder carry. GaitPlayer plays the set's `ready` clip instead of the
default idle while standing and stops the carry clip meanwhile (the stance holds the weapon itself).

Final stances (all pen 0, found by search for a hand / tip target, not hand-keyed):

| Stance | Body | Sword arm | Notes |
|---|---|---|---|
| SwordReady | feet apart, right foot back + turned out (rt -28), soft knees, lean back 7° | arm {25,-10,25} bend 50, hand (2.16,-0.96,-0.27) out at the side | left arm hangs just off the body (lp 12-14, lw -6, lr -12) |
| SwiftReady | low: y -0.38, yaw -18, pitch -4, rx 0.95 rz 0.4, lx -0.85 lz -0.5, rt -26 lt 14 | arm {26,0,15} bend 55, dagger reverse grip along the forearm, hand (1.67,-0.80,-0.81) by the hip | left hand (-0.74,0.07,-1.22) in front of the chest (lp 70 lw 4 lr 34); feet 2.0 apart. User called the earlier one "a lil messed up" (hands 2 studs out to both sides, feet 2.6) |
| HeavyReady | carry stance, no torso yaw / roll (would slide the shoulder carry) | greatsword on the right shoulder | breath flow 0.8 |

## Breathing and flow (`breathe()`)

User: "a lil more flow and movement on the idle stances". Every term is zero at frame 0 and runs whole cycles per loop, so the loop
is seamless:
- Breath: chest rises, arm then blade lag the chest.
- Once a loop: weight shift (x 0.14, roll 2.6) with the hips' yaw (5°) arriving late; head glances (hs 9); free-hand drift; sword-arm sway.
- Loop lengths: Sword 6 s (2 breaths), Swift 4.8 s (6 breaths, flow 1.25, dagger rock -14, wrist breath one-sided away from the
  forearm), Heavy 6 s (2 breaths, flow 0.8).
- Pass lines: max step ≤ 2.2° per 2 frames, start within 4° of the stance, loop wraps 0°.
- Ready-loop clearance uses the body only (`M.BODY_ONLY`): a blade lying along its own forearm made the free arm jerk 55-60°.

## Idle tricks (Action2, played now and then)

`M.IDLE` keys are offsets over the ready stance (`d.b` per-channel body offsets: yaw / pitch / y / hs / lp), so tricks start and end on it.
Shape every trick as **wind-up → show → catch that lands in the body (dip) → settle**, whole body, not just the arm and Handle (an early
version wrote only arm + Handle: the body acting never played).
- Sword: IdleTwirl (2 twirls with a coil; twirls only with the arm raised 130°, the one pose where 4.7 studs turns clear),
  IdleFlip (reverse-grip stab and back), IdleToss (toss + crouch catch).
- Dagger: IdleSpin (butterfly by the face, 2 turns not 3; 3 ended 65° off the stance), IdleToss2 (high toss caught low + a twirl).
- Greatsword: HeavyHeft, HeavyRoll (share one free-arm pose with the run carry; per-frame clearing jumped it 72°).
- Pass lines: peak jerk 3-4°/frame, start / end 0-1° off the stance, pen 0.
- Tricks use lift 0 + `M.guide` (`M.idleSeries`): the wrist must not freeze on the floor limit and then flip.

GaitPlayer: standing 6-10 s → random trick (never the same twice running), fade in 0.25; stops (0.1) on move, jump, Attacking,
air, death, set change; a trick fades out over its last 0.3 s; when a cut / draw / trick ends on the stance, the ready loop is set
back to its first frame underneath (it had swayed on up to ~20°, which read as a pop). Air must last 0.08 s before the stance stops.

## Carries (hold the weapon while walking / running)

`carry` / `runCarry` per set: SwordCarry / SwordRunCarry, HeavyCarry / HeavyRunCarry (two hands, Action so they beat the walk's arm
swing), SwiftCarry / SwiftRunCarry (reverse grip along the forearm), AxeCarry, BowCarry. Measured bugs fixed: SwordCarry tip 1.2 under
the floor on the walk (wrist -3), SwordRunCarry 1.5 under (122 ± 5), SwiftRunCarry through the head (35).
Blend out of walk / run into a cut: 0.11 s.

## Weapon switch (draw)

`M.DRAW` = {len 52, swap 14, top pose arm {165,-10,18}}: arm thrown overhead with the blade straight up, then it sweeps into the new
set's stance; sword and dagger turn 1 time in the hand (2 was too busy, and a greatsword spin made the clearance jerk the free arm).
`Draw_Sword / Draw_Heavy / Draw_Swift`, 0.87 s, Action (Action2 fought the attacks), `SwapTime` 0.23 s = when the server swaps the
model mid-clip. Pen 0, max step ≤ 11.5°/frame. A white flash at the grip when the new model appears (SwordSetPicker).
