# the spear: one long weapon in two hands. Everything the pipeline needs to know.
NAME='Spear'; WEAPON='spearmodel'
KEYS=12                                       # first free Keys<n> under SlashAuthor
BUILD=['spear.py']; JSON=['spear.json']
ONE_EDGE=False                                # a leaf head cuts with either side
NOEDGE=('Spear1','Spear2','Spear4','Spear6','SpearH2') # thrusts and the butt end: no edge to line up
AIR=('SpearSideR','SpearSideL','SpearFront','SpearBack','SpearCork')               # cartwheels: high above the floor
BLADE=4.7; SPAN=(3.2,4.7)                     # hit reach along the weapon; where the trail sits (studs above the grip)
TOUR=dict(walk=10,run=29,g=110.,v=42.,idle='SpearTwirl')
LUA='''-- spear (moves 92-100): one long shaft in both hands. The motor slides the shaft through the right hand, the left hand rides on it (all of it baked into the clips). One module = the whole set
local V, C = Vector3.new, Color3.fromRGB
return {
	name = "Spear", after = "Akimbo", blade = 4.7, body = C(40, 220, 140), edge = C(214, 255, 236), -- jade
	row = { label = "Spear", shared = true, first = 92, cuts = 6, last = 100, weapon = "Spear", walk = 10, run = 29, attack = 6,
		carry = "SpearCarry", runCarry = "SpearRunCarry", ready = "SpearReady", idle = { "SpearTwirl", "SpearRest" }, gait = { NewWalk = "SpearWalk", NewRun = "SpearRun" },
		air = { name = "Spear", v = 42, g = 110, lead = 5 / 60, flip = 44, turn = 0.72, push = 20, sides = true, ahead = { "Front", "SideR", "Cork", "SideL" }, still = { "Back", "Cork", "Front" }, heft = 1 } },
	-- pause / shake / frame = hit stop; fx = the base move whose effects it borrows; lands = cracks the floor; react = the victim's reaction, one per hit; dir = which way it knocks him
	moves = {
		{ clip = "Spear1", damage = 14, push = 24, box = { V(5, 6, 13), V(0, 0.5, -7) }, pause = 0.09, shake = 0.6, frame = "hard", fx = 19, react = { "thrust", 1 }, dir = V(0, 0, -1) }, -- lunge
		{ clip = "Spear2", damage = 12, push = 16, box = { V(7, 8, 8), V(0, 1.5, -4) }, pause = 0.08, shake = 0.6, frame = "soft", fx = 17, react = { "rise", 1 }, dir = V(0, 0.5, -1).Unit }, -- butt end up
		{ clip = "Spear3", damage = 15, push = 20, box = { V(13, 6, 10), V(0, 1.5, -5) }, pause = 0.08, shake = 0.6, frame = "soft", fx = 16, react = { "cut", 1.1 } }, -- backhand at the neck
		{ clip = "Spear4", damage = 7, push = 12, box = { V(5, 7, 13), V(0, 0.5, -7) }, pause = 0.045, shake = 0.4, frame = "soft", fx = 19, react = { { "flick", 0.8 }, { "flick", 0.9 }, { "thrust", 1 } } }, -- three jabs
		{ clip = "Spear5", damage = 17, push = 22, box = { V(14, 5, 12), V(0, -1, -4.5) }, pause = 0.1, shake = 0.8, frame = "soft", fx = 18, react = { "whirl", 1.2 } }, -- round at the ankles
		{ clip = "Spear6", damage = 32, push = 40, box = { V(6, 7, 15), V(0, 0.5, -8) }, pause = 0.16, shake = 1, frame = "hard", fx = 19, zoom = true, react = { "thrust", 1.5 }, dir = V(0, 0, -1) }, -- turns away, comes round at full length
		{ clip = "SpearH1", damage = 9, push = 10, box = { V(9, 9, 10), V(0, 0.5, -5) }, pause = 0.04, shake = 0.5, frame = "soft", fx = 18, react = { { "flick", 0.8 }, { "flick", 0.8 }, { "flick", 0.9 }, { "flick", 0.9 }, { "crumple", 1 }, { "thrust", 1.5 } } }, -- propeller, then the thrust
		{ clip = "SpearH2", damage = 42, push = 34, box = { V(8, 9, 12), V(0, -0.5, -5.5) }, pause = 0.17, shake = 1.1, frame = "hard", fx = 20, zoom = true, lands = true, react = { "down", 1.5 } }, -- dives in behind the point
		{ clip = "SpearH3", damage = 15, push = 26, box = { V(15, 8, 13), V(0, 0.5, -5.5) }, pause = 0.1, shake = 0.9, frame = "hard", fx = 22, react = { { "cut", 1 }, { "whirl", 1.1 }, { "down", 1.5 } } }, -- wheel overhead, one long cut
	},
}
'''
