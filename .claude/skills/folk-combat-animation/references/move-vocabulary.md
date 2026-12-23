# Every attack that exists, measured

Read off the clips in the place on 2026-12-19 with `tools/src/MoveTable.lua` (run it again after adding a set; it needs no Play). Use it for one question:
**does the blow I'm about to pose already exist?**

How to read it: *way* = which way the point of the right weapon travels over the last 3 frames into the first hit (U D = up down, F B = away from / back to him, L R; numbers = % of the travel,
parts under 25 left out). *Tip* = its height over the floor at the hit (hips are at 2, shoulders 3.5, top of the head 5). *Hips* = studs against standing. *Tilt* = torso off upright, degrees.
*Speed* = fastest point in the whole clip, studs/s (body only, the lunge comes on top). Not listed: the ninja versions of greatsword, heavy, dagger and axe (N...), which re-cut the rows here.

A new move must differ from EVERY row of its own set, and from the same weapon class elsewhere, in at least two of: way, tip height (by 1 stud), hips or tilt (by .5 stud / 15 degrees), hit count.

### Long katana, two hands on the grip
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Katana1 | one slow circle past the left hip and over the back, the kesa grows out of it | 0.70 | 0.90 | 1.48 | D67 F53 L52 | 3.6 | -1.0 | 7 | 174 |
| Katana2 | swallow: up from the left hip, a whole turn under the blade, back down | 0.40, 1.03 | 1.27 | 1.90 | R70 U65 F29 | 4.1 | -0.3 | 0 | 160 |
| Katana3 | coil: back goes all the way round, flat cut to the right | 0.82 | 1.05 | 1.70 | R92 F38 | 4.4 | -1.2 | 9 | 159 |
| Katana4 | figure of eight, one hand, two cuts | 0.48, 0.90 | 1.18 | 1.88 | D69 L67 F27 | 2.9 | -0.9 | 8 | 186 |
| Katana5 | the dragon rises: cut on the way up, flat cut out of a turn in the air | 0.48, 0.87 | 1.25 | 1.92 | L83 U53 | 5.5 | +0.3 | 0 | 167 |
| Katana6 | one slow halo round the head, hangs, the overhead, then he sweeps the blade clean | 1.25 | 1.52 | 2.72 | F79 D61 | 5.1 | -0.9 | 7 | 176 |
| KatanaH1 | at the hip, one-handed flash, then overhead cut | 0.80, 1.40 | 1.75 | 2.37 | R93 F36 | 2.7 | -1.2 | 4 | 182 |
| KatanaH2 | rising cut into a back flip, chop on landing | 0.47, 1.30 | 1.60 | 2.23 | U75 L65 | 5.6 | -0.3 | 4 | 144 |
| KatanaH3 | storm: two whole turns with the blade out, one long pass, flick | 0.65, 1.03, 1.42 | 1.80 | 3.07 | L88 F47 | 3.4 | -0.6 | 7 | 195 |

### Two blades: Akimbo Katanas
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Akimbo1 | scissor, both blades in | 0.35 | 0.52 | 1.00 | F93 L38 | 2.8 | -0.5 | 14 | 154 |
| Akimbo2 | wings, crossed low to out and up | 0.30 | 0.50 | 0.97 | R73 U64 | 4.2 | -0.4 | 2 | 148 |
| Akimbo3 | paddle wheel, right left right | 0.28, 0.43, 0.58 | 0.75 | 1.23 | D85 F46 R25 | 1.8 | -0.5 | 19 | 135 |
| Akimbo4 | back turned, both points out behind | 0.43 | 0.63 | 1.27 | F83 D48 R29 | 1.7 | -0.9 | 32 | 66 |
| Akimbo5 | two parallel lines, low right to high left | 0.35 | 0.57 | 1.07 | F80 R57 | 1.9 | -0.5 | 8 | 236 |
| Akimbo6 | leap, double plunge | 0.75 | 1.07 | 1.53 | D97 | -0.3 | -0.9 | 36 | 141 |
| AkimboH1 | corkscrew dive, lying flat in the air | 0.66, 0.78, 0.90 | 1.23 | 1.67 | D95 | 3.1 | +0.2 | 99 | 144 |
| AkimboH2 | five crossing cuts and an X | 0.40 .. 0.93 x5, 1.30 | 1.62 | 2.05 | F81 L41 D41 | 4.3 | -0.4 | 14 | 142 |
| AkimboH3 | front roll, blades as a saw | 0.60, 0.88 | 1.30 | 1.77 | B89 U43 | 2.9 | +2.9 | 155 | 116 |

### Long shaft, two hands: Spear
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Spear1 | lunge thrust, two hands | 0.33 | 0.52 | 0.97 | F91 L41 | 2.1 | -0.8 | 15 | 84 |
| Spear2 | butt end up, arched | 0.33 | 0.53 | 1.07 | B78 R62 | 6.8 | -0.2 | 5 | 192 |
| Spear3 | backhand at the neck | 0.40 | 0.58 | 1.13 | R94 F35 | 2.8 | -0.4 | 6 | 367 |
| Spear4 | three jabs: high, low, middle | 0.31, 0.50, 0.68 | 0.83 | 1.30 | F91 L40 | 3.2 | -0.2 | 7 | 243 |
| Spear5 | squat, full turn at the ankles | 0.63 | 0.83 | 1.43 | F98 | 0.7 | -1.3 | 16 | 421 |
| Spear6 | turns away, comes round one-handed | 0.72 | 0.93 | 1.57 | F76 L65 | 1.9 | -0.9 | 14 | 234 |
| SpearH1 | propeller walking in, then a thrust | 0.43 .. 0.90 x5, 1.43 | 1.73 | 2.13 | U73 R68 | 6.9 | -0.4 | 5 | 108 |
| SpearH2 | leap, roll, dives in behind the point | 0.95 | 1.30 | 1.77 | D94 L31 | 0.5 | -0.1 | 32 | 60 |
| SpearH3 | wheel overhead, long cut into a split | 0.66, 0.86, 1.51 | 1.83 | 2.37 | R69 B60 D40 | 4.2 | -0.3 | 13 | 287 |

### Shortsword (tricks: both hands, feet)
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Short1 | round the back, left hand rips it up | 0.33 | 0.53 | 1.02 | R70 F59 U40 | 3.1 | -0.3 | 2 | 317 |
| Short2 | over the head, chopped down outside | 0.35 | 0.53 | 1.00 | D74 R56 F37 | 2.4 | -0.6 | 16 | 245 |
| Short3 | front kick, sword cocked | 0.32 | 0.67 | 1.10 | F75 R61 | 6.1 | -0.2 | 24 | 66 |
| Short4 | side wheel, chop on landing | 0.62 | 0.83 | 1.33 | U77 R48 F43 | 4.2 | -0.4 | 3 | 115 |
| Short5 |  | 0.33 | 0.77 | 1.20 | B99 | 3.0 | -1.0 | 22 | 162 |
| Short6 |  | 0.77 | 1.07 | 1.50 | R90 D34 F27 | 3.4 | -0.4 | 23 | 145 |
| ShortH1 | over the shoulders, flat cut | 0.77 | 1.10 | 1.67 | F82 R58 | 2.4 | -0.8 | 11 | 283 |
| ShortH2 | tossed and kicked at him | 0.80 | 1.53 | 1.90 | F100 | 2.8 | -0.5 | 43 | 76 |
| ShortH3 |  | 0.88 | 1.20 | 2.00 | D71 F60 L37 | 2.4 | -0.9 | 22 | 39 |
| ShortH4 |  | 0.75 | 1.30 | 1.67 | still | 0.0 | +1.2 | 65 | 53 |

### Greataxe
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Hammer1 |  | 0.52 | 0.80 | 1.37 | F67 L64 D38 | 2.3 | -0.9 | 18 | 282 |
| Hammer2 |  | 0.40 | 0.70 | 1.28 | R88 U42 | 2.9 | -0.4 | 3 | 287 |
| Hammer3 |  | 0.60 | 0.92 | 1.52 | F93 L36 | 1.9 | -0.9 | 11 | 432 |
| Hammer4 | overhead chop | 0.67 | 1.05 | 1.68 | F87 D49 | 2.6 | -0.9 | 31 | 309 |
| HammerH1 |  | 0.85 | 1.32 | 1.72 | R71 F70 | 2.5 | -0.4 | 10 | 338 |
| HammerH2 | slam | 1.03 | 1.50 | 2.13 | D91 F40 | 1.3 | -1.0 | 38 | 202 |

### Colossal Axe
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Titan1 | scrapes the floor, rips up | 0.77 | 1.10 | 2.23 | U72 L62 F32 | 4.8 | -0.7 | 9 | 220 |
| Titan2 | scythe at the shins, on a knee | 0.80 | 1.17 | 2.03 | R94 F35 | 0.8 | -1.9 | 17 | 309 |
| Titan3 | ram along the haft | 1.07 | 1.37 | 2.37 | F89 L44 | 2.1 | -1.3 | 18 | 69 |
| Titan4 | vault off the planted axe, both boots | 1.05 | 1.67 | 2.60 | F86 U51 | 2.0 | +2.6 | 69 | 32 |
| TitanH1 | tornado, two rising turns | 1.08 | 1.53 | 2.37 | R86 F44 | 4.0 | -0.6 | 5 | 329 |
| TitanH2 | back turned, leap, splits down | 1.70 | 2.13 | 3.07 | R84 D53 | 0.9 | -1.4 | 29 | 255 |

### Greatsword lights
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Great1 |  | 0.40 | 0.63 | 1.23 | F66 L56 D50 | 4.3 | -0.3 | 9 | 188 |
| Great2 |  | 0.23 | 0.58 | 1.18 | R81 F59 | 3.1 | -0.3 | 7 | 203 |
| Great3 |  | 0.37 | 0.68 | 1.32 | L66 F64 U38 | 3.2 | -0.3 | 3 | 215 |
| Great4 |  | 0.73 | 1.17 | 1.62 | F95 D32 | 5.1 | -0.4 | 16 | 308 |
| GreatH1 |  | 0.85 | 1.52 | 2.03 | F89 R46 | 2.4 | -0.3 | 7 | 455 |
| GreatH2 |  | 0.73 | 1.42 | 1.95 | F93 D37 | 4.8 | -0.4 | 17 | 307 |

### Greatsword heavies
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Heavy1 |  | 0.90 | 1.35 | 1.83 | F93 D36 | 5.0 | -0.3 | 15 | 308 |
| Heavy2 |  | 0.78 | 1.38 | 1.87 | F74 R67 | 2.1 | -0.2 | 7 | 497 |
| Heavy3 |  | 0.80 | 1.47 | 1.88 | F69 L60 U41 | 3.2 | -0.2 | 1 | 232 |
| Heavy4 |  | 0.70 | 1.25 | 1.77 | F72 L59 U36 | 3.1 | -0.3 | 9 | 60 |

### Sword
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Slash1 |  | 0.23 | 0.38 | 0.73 | F72 D50 L47 | 3.8 | -0.2 | 8 | 177 |
| Slash2 |  | 0.18 | 0.37 | 0.70 | R91 F42 | 3.3 | -0.2 | 5 | 150 |
| Slash3 |  | 0.20 | 0.40 | 0.75 | F74 L52 U42 | 3.3 | -0.2 | 1 | 166 |
| Slash4 |  | 0.30 | 0.52 | 0.87 | F94 R33 | 3.3 | -0.3 | 5 | 232 |
| Slash5 |  | 0.43 | 0.83 | 1.17 | F93 D38 | 4.4 | -0.3 | 15 | 200 |

### Ninja sword
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| NSlash1 |  | 0.20 | 0.32 | 0.72 | U88 L38 F29 | 3.4 | -0.3 | 1 | 138 |
| NSlash2 |  | 0.25 | 0.47 | 0.80 | F80 R60 | 2.9 | -0.3 | 6 | 346 |
| NSlash3 |  | 0.27 | 0.40 | 0.82 | F95 D31 | 4.5 | -0.3 | 15 | 225 |
| NSlash4 |  | 0.23, 0.35 | 0.48 | 0.88 | F71 D52 L48 | 3.7 | -0.3 | 8 | 201 |
| NSlash5 |  | 0.52 | 0.93 | 1.28 | R97 | 2.7 | -0.3 | 8 | 134 |

### Dagger (set 2)
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Swift1 |  | 0.10, 0.18 | 0.25 | 0.48 | F96 L26 | 2.9 | -0.4 | 8 | 146 |
| Swift2 |  | 0.08, 0.20 | 0.33 | 0.83 | F96 | 2.9 | -0.4 | 8 | 147 |
| Swift3 |  | 0.18, 0.31 | 0.43 | 0.93 | R99 | 2.9 | -0.4 | 8 | 355 |
| Swift4 |  | 0.33, 0.63 | 0.72 | 0.92 | F87 L38 U32 | 1.3 | -0.4 | 1 | 235 |
| Swift5 |  | 0.82 | 1.20 | 1.47 | D85 F53 | 2.7 | -0.7 | 14 | 180 |
| SwiftH1 |  | 0.36, 0.50, 0.68 | 1.00 | 1.27 | F88 R47 | 2.9 | -0.4 | 7 | 357 |
| SwiftH2 |  | 0.85 | 1.18 | 1.48 | D96 F26 | 1.9 | -0.8 | 29 | 177 |
| SwiftH3 |  | 1.00 | 1.35 | 1.63 | D99 | 1.9 | -0.4 | 12 | 72 |

### Axe
| move | what | hits s | cancel | length | way | tip | hips | tilt | speed |
|---|---|---|---|---|---|---|---|---|---|
| Axe1 |  | 0.28 | 0.50 | 0.98 | F71 D52 L48 | 3.7 | -0.3 | 9 | 146 |
| Axe2 |  | 0.25 | 0.47 | 0.93 | R92 F40 | 3.2 | -0.3 | 7 | 137 |
| Axe3 |  | 0.62 | 0.90 | 1.18 | F91 D41 | 4.2 | -0.4 | 16 | 183 |
| AxeH1 |  | 0.45 | 0.78 | 1.07 | R85 F53 | 2.6 | -0.3 | 8 | 381 |
| AxeH2 |  | 0.63 | 1.25 | 1.63 | F68 L59 U43 | 3.2 | -0.3 | 2 | 133 |

## What the table shows
- **The old sets are nearly one set.** Sword, greatsword, axe and dagger: hips -.2 to -.4, tilt under 17, tip between 2.6 and 5. They differ by speed only, which is why they read alike. The sets the user liked use the whole range: tip from under the floor to 6.9, hips -1.9 to +2.9, tilt to 155.
- First hits: light weapons .10-.35 s, medium .30-.45, long .33-.72, heavy .40-.67, colossal .77-1.08. Heavies .60-1.7.
- Cancel comes .17-.22 s after the last hit for lights, .3-.5 for heavies.
- Speed is not weight: the colossal axe (309) is slower at the tip than the greataxe (432) and reads heavier, because the wind-up is twice as long.
- Thrusts show 60-90 and look fast: the whole body goes with them. Don't chase the number.

## Not used yet
| weapon | ideas |
|---|---|
| spear / staff | planted and swung round like a pole (kick at the top); hook behind his knee and pull; rolled across the back of the neck from hand to hand; held crosswise and shoved; thrown and followed |
| two blades | one pins low, the other cuts high a beat later; hooked together and pulled apart; knee slide with both dragging; one thrown, one carried through |
| sword / katana | pommel to the face then draw cut; parry into a cut from the same bind; blade planted, kick round it; cut upward from lying on the back |
| big axe / hammer | head hooked behind him and dragged; haft shoved crosswise; let go for one turn and caught; rolls off the shoulder instead of being swung |
| dagger | in and out of one spot (hit, step off, hit from the side); wrist flip from forward to reverse grip mid-cut |
| no weapon | nothing attacks yet: palm, elbow, sweep, spinning heel, shoulder |
Filters before posing: can R6 arms do it (straight, 1.4 to the fist)? Does it read from behind him? What is the one picture he remembers?
