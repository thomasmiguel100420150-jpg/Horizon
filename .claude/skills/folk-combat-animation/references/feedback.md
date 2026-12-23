# What the user says → what to change
Real complaints from the project this skill came from. Look at the sheet first; change one thing per round where you can.

| they say | usually means | change |
|---|---|---|
| "weak", "soft" | hit has no stop, finish eases away | bigger coil (`big=`), finish held longer, hit pause + shake in code |
| "body barely moves" | arm-only swing | chest yaw ≥ 130° across the move, lean in on the hit (`pitch` −20), drop `y`, step |
| "not powerful / not straight" | curved, wandering blade path | one flat plane: `cut()` with a single `tau` |
| "doesn't feel like a slash" | pushes or pokes | enter from outside, sweep ACROSS the body, follow far past |
| "slow", "not snappy" | long even motion | release + hit in 4-6 f; keep the coil and hold, cut the travel |
| "too smooth" | eased everything | hard stop into the hit and at the finish |
| "arc looks fake" | arm circles while body is still | chest leads the arm by 2-3 f |
| "stiff legs" | feet never change | new front foot per hit, knees (`y` −) on the hit |
| "goofy legs", "goofy steps" | hops, two quick steps | one step per move, both feet down on the hit |
| "too low to the ground" | stacked crouch | `y` ≥ −0.5, lean with `pitch` instead |
| "spins look bad / slow" | cut happens mid-turn or turn drags | fast turn, cut at the END, then stop dead |
| "same thing every time", "needs variety" | same shape mirrored | different KIND: spin, flip, flurry, stab rush, slam, draw |
| "clips through body" | hand or blade path too close | move the `arm` azimuth outward at that frame; check the printed frame |
| "doesn't flow / connect" | returns to ready between moves | start the next on the last one's cancel pose (`frm=`) |
| "pushes me sideways", "glitches" | game code moves the character | check for velocity / CFrame code; clip torso x should be 0 |
| "vfx too much" | | fewer particles, shorter life; keep one trail and one impact |
| "it's the same, nothing changed" | old clip still playing | check the id / module actually replaced, check console errors |

If two rounds fail, stop and ask: which move, which moment (coil / hit / after), and a GIF of what they want.
