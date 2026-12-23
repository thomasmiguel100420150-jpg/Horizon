# the katana: one curved blade in both hands. Everything the pipeline needs to know.
NAME='Katana'; WEAPON='katanasaya'
KEYS=14                                       # first free Keys<n> under SlashAuthor
BUILD=['katana.py']; JSON=['katana.json']
ONE_EDGE=True                                 # -Z cuts
NOEDGE=()                                     # thrusts: no edge to line up
AIR=('KatanaSideR','KatanaSideL','KatanaFront','KatanaBack','KatanaCork') # cartwheels: high above the floor
BLADE=5.2; SPAN=(1.1,5.1)                    # hit reach along the weapon; where the trail sits (studs above the grip)
TOUR=dict(walk=10,run=30,g=110.,v=42.,idle='KatanaFlick')
LUA='''-- long two-handed katana (moves 101-109). One module = the whole set
local V, C = Vector3.new, Color3.fromRGB
return {
	name = "Katana", after = "Spear", blade = 5.2, subtle = true, world = true, body = C(206, 214, 228), edge = C(255, 255, 255), -- bare steel; subtle = thin trails and small hits; world = every cut throws a crescent of cut air (SwordFX)
	row = { label = "Katana", shared = true, first = 101, cuts = 7, last = 110, weapon = "Katana", walk = 10, run = 30, attack = 7,
		-- off guard: flow = prefix of the authored changes <from>_<to> and of the first cuts out of each guard (<Guard>H1); calm = what he stands and walks with when no fight is on (GaitPlayer); on guard for alert seconds after a cut, a hit taken or a stance change
		calm = { ready = "KatanaCalm", gait = { NewWalk = "KatanaStroll", NewRun = "KatanaRun" } }, alert = 8, flow = "Katana", stances = { "KatanaReady", "KatanaWater", "KatanaWind", "KatanaMoon", "KatanaSheath" }, -- F / gamepad X steps through the guards (Sheath = iai: blade in the saya, its first cut is the draw)
		carry = "KatanaCarry", runCarry = "KatanaRunCarry", ready = "KatanaReady", idle = { "KatanaFlick", "KatanaRest" }, gait = { NewWalk = "KatanaWalk", NewRun = "KatanaRun" },
		air = { name = "Katana", v = 42, g = 110, lead = 5 / 60, flip = 44, turn = 0.72, push = 20, sides = true, ahead = { "Front", "SideR", "Cork", "SideL" }, still = { "Back", "Cork", "Front" }, heft = 1 } },
	-- pause / shake / frame = hit stop; fx = the base move whose effects it borrows; lands = cracks the floor; react = the victim's reaction, one per hit; dir = which way it knocks him
	moves = {
		{ clip = "Katana1", damage = 16, push = 22, box = { V(10, 9, 11), V(0, 0, -6) }, pause = 0.07, shake = .8, fx = 16, react = { "cut", 1 } }, -- one slow circle past the hip and over the back, kesa
		{ clip = "Katana2", damage = 16, push = 22, box = { V(10, 10, 11), V(0, 0.5, -6) }, pause = 0.07, shake = .8, fx = 17, react = { "rise", 1 } }, -- the answer: back across, rising
		{ clip = "Katana3", damage = 16, push = 20, box = { V(14, 7, 12), V(0, 0.5, -5.5) }, pause = 0.06, shake = .65, fx = 18, react = { "whirl", 1 } }, -- coil: his back goes all the way round, flat cut to the right
		{ clip = "Katana4", damage = 10, push = 12, box = { V(11, 9, 11), V(0, 0, -6) }, pause = 0.05, shake = .6, fx = 16, react = { { "cut", 0.9 }, { "cut", 1.1 } } }, -- figure of eight, one hand
		{ clip = "Katana5", damage = 11, push = 14, box = { V(13, 10, 12), V(0, 1, -5) }, pause = 0.06, shake = .7, fx = 17, react = { { "rise", 1 }, { "crumple", 1.2 } } }, -- the dragon rises: cut on the way up, flat cut out of a turn in the air
		{ clip = "Katana6", damage = 32, push = 24, box = { V(6, 10, 13), V(0, 0, -6.5) }, pause = 0.09, shake = 1.1, frame = "hard", fx = 20, zoom = true, react = { "down", 1.4 } }, -- one slow halo round the head, hangs, the overhead, then he sweeps the blade clean
		{ clip = "Katana7", damage = 44, push = 34, box = { V(14, 11, 18), V(0, 1, -9) }, pause = 0.1, shake = .9, frame = "hard", fx = 20, react = { "down", 1.6 } }, -- sheathe, a held beat, the draw
		{ clip = "KatanaH1", damage = 21, push = 24, box = { V(14, 7, 13), V(0, 0.5, -6.5) }, pause = 0.08, shake = 1, frame = "hard", fx = 18, zoom = true, react = { { "whirl", 1.1 }, { "down", 1.4 } } }, -- from the hip, one flash, then the second
		{ clip = "KatanaH2", damage = 20, push = 22, box = { V(8, 11, 12), V(0, 1, -5.5) }, pause = 0.08, shake = 1.1, frame = "hard", fx = 20, lands = true, react = { { "rise", 1.1 }, { "down", 1.5 } } }, -- rising cut that throws him over backwards, chop on landing
		{ clip = "KatanaH3", damage = 17, push = 14, box = { V(15, 8, 15), V(0, 0.5, -4) }, pause = 0.08, shake = 1, frame = "hard", fx = 22, zoom = true, react = { { "cut", 0.9 }, { "whirl", 1 }, { "down", 1.5 } } }, -- storm: two whole turns with the blade out, one long pass
	},
}
'''
SMOOTH=1 # gate.py also checks that nothing jumps from one frame to the next
