# SAL & ASFALTO: game bible

An ORIGINAL open-world driving and action game for the browser. Invented city, people, brands, songs and look.
Everything the player reads is Brazilian Portuguese first, with an English version.

## Pitch
Santa Maré, a made-up salt-trade port on the Brazilian coast, 20 December 1999. Everyone fears the millennium bug.
You play **Lúcia Tavares**, the fastest motorcycle courier in town, and **Jason Nascimento**, her partner, switching between them. One delivery goes wrong and Lúcia learns that the
casino owner and the police chief will use the "bug" at midnight on New Year's Eve to make half the city's savings vanish.
Their crew decides to steal the money back first: at midnight, in the blackout, under the fireworks.

Tone: warm, funny, sun-struck, a little melancholic. A caper with heart. Violence is stylised: no blood, no gore,
people are knocked out in a puff of dust. No sexual content, no drugs, no children in danger. Jokes about life, never about groups of people.

## Cast (ids in brackets)
- **Lúcia Tavares** [lucia] she/her, 27. Motorcycle courier. Dry humour, stubborn, never late. Yellow courier jacket, black curly ponytail, brown skin, cargo trousers, white trainers.
- **Jason Nascimento** [jason] he/him, 30. Her partner. Ex-security guard of the Miragem casino (knows its corridors), fired for returning a lost wallet to the wrong rich man. Calm, big-hearted, sings badly. Black, short cropped hair, open sea-green flower shirt over a white tee, sand bermudas.
- **Dirceu "Válvula" Prado** [valvula] he/him, 61. Radio repairman, fired from the bank for warning about the fraud. Talks to his valves.
- **Tônho Bigorna** [bigorna] he/him, 38. Huge, gentle mechanic. Swears by his mother's coffee.
- **Iara Mendes** [iara] she/her, 33. Boat pilot. Fearless at sea, seasick on land.
- **Dona Cida** [cida] she/her, 66. Beach kiosk owner. Knows everything that happens on the sand.
- **Pardal** [pardal] he/him, 22. Kite champion of the Morro, the crew's lookout.
- **DJ Tarrafa** [tarrafa] voice of the pirate radio. Nobody knows their face.
- **Marlene Quintanilha** [marlene] she/her, 58. Owner of the casino Grande Hotel Miragem. Elegant, patient, dangerous.
- **Delegado Anselmo Fontoura** [anselmo] he/him, 51. Police chief on Marlene's payroll. Obsessed with his moustache.
- Factions: **Os Caranguejos** (faction `crabs`): port gang, orange bandanas. **A Firma** (`firma`): Marlene's private security, wine-red blazers. **Polícia de Santa Maré** (`police`): navy and white, small blue lights.

## Words we use
Knocked out screen: **APAGOU** (EN "OUT COLD"). Arrested: **EM CANA** (EN "LOCKED UP"). Wanted level: **CALOR** (EN "HEAT"), 5 levels
shown as five siren lamps. Mission done: **FEITO!** Mission failed: **DEU RUIM**. Money: R$ 1.250. Phone calls happen at egg-shaped street phone booths
(orelhões); messages arrive on a **pager** (bip). No smartphones, no internet: it is 1999.

## Calendar
day 0 = 20 Dec 1999. The story moves the date: missions set day and hour. The finale starts on day 11 (31 Dec) at 21:00.

# The city: master plan
Metres. x = east, z = SOUTH (north is -z). Sea level y = 0. Bounds x and z in [-1300, 1300]. Keep these anchors within about 25 m.

| District (id) | Area | Character |
|---|---|---|
| Orla das Garças (orla) | x -820..400, z 330..coast | Seafront avenue, wavy fish-scale mosaic promenade, hotels, kiosks, wide beach, pier with a Ferris wheel |
| Centro Velho (centro) | x -560..0, z 0..330 | Narrow one-way streets, 2-5 floor colonial and art-deco fronts, azulejo tiles, market, main square |
| Torres do Sal (torres) | x 0..420, z 0..330 | Bank towers 40-150 m, plazas, wide streets, hospital |
| Cais do Ferro (cais) | x 420..790, z -330..470 | Container port, cranes, warehouses, shipyard, rust |
| Vila Operária (operaria) | x 0..420, z -380..0 | Factories, workers' houses, rail yard, junkyard, Bigorna's workshop |
| Vila Bromélia (bromelia) | x -560..0, z -420..0 | Leafy houses with gardens, football pitch, small shops |
| Morro do Farol (morro) | hill centred (-830, 150), radius 270, 140 m high | Stacked bright houses, stairs, rooftops, kites, cable car, the white-and-ochre lighthouse on top |
| Salinas (salinas) | x 420..1250, z -1250..-330 | Flat salt pans (white, some pink water), windmills, salt mounds, airstrip in the north |
| Mata do Vento (mata) | x -1300..420, z -1300..-420 and x < -1100 | Rainforest mountains to 240 m, winding road, waterfall, lookout, radio mast |
| Ilha da Coroa (coroa) | island centred (880, 800), about 520 × 400 m | Casino hotel, marina, gardens, ring road |
| Mar (mar) | the rest | Sea to the south and east |

Coast: (-1300,420) → headland (-1000,600) → beach arc (-820,520), (-400,575), (0,570), (300,530) → quay corner (430,480) → straight quay x≈790 from z=440 to z=-330 → (900,-430) → (1180,-600) → (1260,-1000) → (1200,-1300).
Beach: sand slopes gently from the promenade (y≈3) to the water about 70 m further. City ground is y≈3-6, Salinas y≈1.3, port quay y≈3.

Main roads
- **Avenida Beira-Sal** (avenue 2+2, palm median): along the beach, (-800,430) → (-400,480) → (0,475) → (390,430).
- **Avenida dos Navegantes** (avenue 2+2): x≈0 from the beach (0,475) north to (0,-400).
- **Avenida Salineira** (avenue 2+2): z≈0 from (-560,0) to (780,0), passing under the expressway.
- **Via Expressa** (highway 2+2, elevated 9 m on pillars): x≈420 from (420,420) north to (420,-400), with ramps down at both ends and at z≈0. Then ground level as **Estrada das Salinas** to the airfield (900,-1120).
- **Ponte das Garças** (bridge 2+2, cable-stayed, deck up to 24 m): (430,430) → (700,640) to the island.
- **Estrada da Mata** (mountain 1+1): (-300,-420) → hairpins → lookout (-620,-900) at about 200 m → radio mast (-780,-1080) → down to the salt road (420,-820).
- **Ladeira do Farol** (mountain 1+1): (-560,200) winds up to the lighthouse (-850,130).
- Street grids with character: Centro blocks 60-85 m, one-way; Torres about 105 m; Bromélia 90 × 110 m gently curved; Operária 100 × 130 m. No perfectly straight chessboard: bend it slightly.
- Dirt tracks between salt pans; concrete lanes in the port; ring road on the island; a coastal dirt road round the headland to the fishing beach.

Places that must exist as POIs (id, kind, where)
`casa_jo` home (shown as "Casa da Lúcia e do Jason"), Centro near (-300,250) · `quiosque_cida` mission, promenade (-250,520) · `radio_valvula` mission, Centro (-420,120) · `oficina` garage, Operária (150,-180) ·
`ferro_velho` landmark, Operária (330,-310) · `farol` landmark, (-850,130) · `laje_pipa` activity, Morro (-720,230) · `bondinho_base` landmark (-600,280) · `bondinho_topo` landmark (-800,170) ·
`cais_pesca` dock, fishing beach (-1080,480) · `roda_gigante` landmark, pier (150,620) · `praia_altinha` activity, beach (-520,550) · `estacao_barcas` landmark, quay corner (410,470) ·
`porto_patio` landmark, container yard (640,150) · `porto_galpao` mission, warehouse (600,-120) · `estaleiro` dock, shipyard (760,-260) · `banco` landmark, Torres (220,170) · `hospital` hospital, Torres (330,60) · `delegacia` police, Centro (-120,90) ·
`praca_matriz` landmark, Centro square (-280,140) · `mercado` shop, Centro (-460,260) · `campo_bola` activity, Bromélia (-420,-220) · `igrejinha` landmark, Bromélia (-160,-330) ·
`mirante` landmark, Mata (-620,-900) · `torre_radio` landmark (-780,-1080) · `cachoeira` landmark, waterfall (-200,-820) ·
`aeroclube` helipad, Salinas (900,-1120) · `moinhos` landmark, windmills (720,-650) · `pista_sal` activity, salt race start (820,-520) · `heliponto` helipad, Torres (90,60) ·
`cassino` landmark, island (900,820) · `marina` dock, island (700,860) · `subestacao_1` Operária (60,-330) · `subestacao_2` Bromélia (-520,-380) · `subestacao_3` Cais (480,-300) (landmark) ·
`loja_roupas_1` shop Orla (100,400) · `loja_roupas_2` shop Torres (300,250) · `loja_pesca` shop Orla (-600,430) · `loja_caca` shop Operária (240,-90) · `lanche_1` shop Orla (-80,430) · `lanche_2` shop Centro (-200,60) · `lanche_3` shop Bromélia (-260,-120) · `lanche_4` shop Cais (520,60) ·
`posto_1` shop Bromélia (-60,-250) · `posto_2` shop Orla (330,390) · `posto_3` shop Salinas road (470,-560) · `pintura_1` garage Centro (-520,60) · `pintura_2` garage Cais (560,300) ·
`telefone_1`…`telefone_8` phone, one in each land district · `largada_centro` activity (-60,280) · `largada_orla` activity (-700,440) · `largada_serra` activity (-620,-880) · `largada_mar` dock (250,600) · `hospital_orla` hospital (-480,420) · `delegacia_cais` police (460,220)

# Story missions (13)
1 `m01_entrega` **Entrega Atrasada** · day 0, 17:00. Collect a box at the ferry station, ride across town, ambush at the warehouse, chase, the bike dies. Teaches walking, riding, map.
2 `m02_ferro` **Ferro-Velho** · day 1, 10:00. Get a wreck out of the junkyard and to Bigorna without destroying it. Teaches cars, handbrake, heat.
3 `m03_antenas` **Frequência Pirata** · day 2, 15:00. With Pardal, place three antennas on the Morro, by stairs, roofs and cable car. Teaches climbing and fists.
4 `m04_balde` **Caranguejo no Balde** · day 3, 21:00. The Crabs hold Iara's boat in the port. First firefight, escape by sea.
5 `m05_racha` **Racha no Sal** · day 4, 16:30. Win the race on the salt flats.
6 `m06_contramare` **Contra a Maré** · day 5, 6:00. Fog, a boat chase, a crate of bank tapes.
7 `m07_carroforte` **Carro-Forte** · day 6, 11:00. Stop the bank's armoured van in traffic, take the tapes, lose heat 3.
8 `m08_miragem` **Noite na Miragem** · day 7, 22:00. Undercover in the casino: vision cones, small talk, photograph the vault.
9 `m09_cola` **Na Cola do Delegado** · day 8, 18:00. Tail Anselmo up the mountain, record the meeting, escape in the storm.
10 `m10_oficina` **Bigorna e Martelo** · day 9, 20:00. The Firma attacks the workshop: hold out in waves, then hunt the leader.
11 `m11_ensaio` **Ensaio Geral** · day 10, 19:00. Three substations against the clock.
12 `m12_voo` **Voo Rasante** · day 10, 5:30. Steal a helicopter from the airfield, fly low under the radar.
13 `m13_virada` **A Virada** · day 11, 21:00. The heist: party traffic, the casino, the vault, midnight blackout and fireworks, escape by road, sea or air, and one last choice: give the savings back or sail away.

# Activities
Courier runs, taxi, four street races plus a boat race and a helicopter course, kite fights on the rooftops, altinha (keep the ball up on the beach), stunt jumps, 40 hidden cassette tapes, bounty chases, fishing, sea rescue, three short stories for Dona Cida, two for Pardal, two for DJ Tarrafa.

# Radio (all music is original, instrumental and synthesised in code)
Ressaca 93,5 garage and surf rock · Pirata 99,9 bass and electro with DJ Tarrafa · Sal FM 101,1 lounge and bossa-flavoured jazz · Onda Tropical 96,7 fast tropical dance · Madrugada AM 870 slow synth ballads and night talk · Caixa-Preta 105,3 drum'n'bass and techno.

# Art direction
**A sun-bleached, slightly chunky, hand-made look.** Clear silhouettes, bevelled forms, rich colour, surfaces that carry pattern (tiles, stains, corrugation, posters) from shaders and not from polygons. Light does the rest.
- Day: warm hard sun, turquoise sea, long violet shadows, light sea haze. Golden hour is the hero look. Night: amber sodium lamps, green-white shop tubes, few neon signs, deep blue sky, reflections on wet streets.
- District palettes: centro ochre #d9a441, tile blue #2f6f9f, dusty rose #d98c7a, lime white #f3ead7 · orla white, sea green #4fb3a5, awning red #d8382b · torres smoked glass #38505c, concrete #a39c90, brass #b98b3e · cais rust #a4492b, container blue/orange/green, soot #3b3a3c · morro every bright colour at once on raw brick #b5654a · bromelia cream, moss #7d9150, terracotta #c4633c · operaria brick #9c4f38, faded green #7fa08a, zinc · salinas white #f1ece6, pink lagoon #e8a1a8, sky · mata deep greens #2f5d3a, #6f9a3e, red earth #a5563a · coroa marble, gold, wine #7a1f3d.
- **UI = lambe-lambe street posters**: heavy wood type (Bowlby One, Anton) in ink #14202b on flat paper colours (yellow #f2b632, red #d8382b, sea green #1f8a7d, paper #f4ead2), slight misregistration, torn or taped edges, small text in Barlow Condensed. The minimap is a round brass porthole. No glassy panels, no neon-pink sunset look, no pastiche of any existing game's interface or lettering.
