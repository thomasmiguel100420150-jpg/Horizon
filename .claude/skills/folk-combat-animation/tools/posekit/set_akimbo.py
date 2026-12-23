# akimbo short katanas: everything the pipeline needs to know. Two blades: the weapon module has Handle + Handle2 (parts L_*), the frames a 9th part.
NAME='Akimbo'; WEAPON='twinkatana'            # clip prefix = set name; python module with .parts and .CLOUD
KEYS=10                                       # first free Keys<n> under SlashAuthor
BUILD=['akimbo.py']; JSON=['akimbo.json']
ONE_EDGE=True                                 # a katana cuts with one side only
NOEDGE=('Akimbo4','Akimbo6')                  # straight thrusts: no edge to line up
AIR=('AkimboSideR','AkimboSideL')             # cartwheels: the blades pass under the feet, high above the floor
BLADE=2.95; SPAN=(0.62,2.95)                  # hit reach along the weapon; where the trail sits (studs above the grip)
TOUR=dict(walk=10,run=30,g=110.,v=42.,idle='AkimboSpin')
LUA='''-- akimbo short katanas (moves 83-91): two blades, both in reverse grip. One module = the whole set; every combat script reads it through SwordSets.moves
local V, C = Vector3.new, Color3.fromRGB
return {
	name = "Akimbo", after = "Short", blade = 2.95, body = C(150, 70, 255), edge = C(236, 220, 255), -- violet
	row = { label = "Akimbo Katanas", shared = true, first = 83, cuts = 6, last = 91, weapon = "Akimbo", walk = 10, run = 30, attack = 6,
		carry = "AkimboCarry", runCarry = "AkimboRunCarry", ready = "AkimboReady", idle = { "AkimboSpin", "AkimboWhet" }, gait = { NewWalk = "AkimboWalk", NewRun = "AkimboRun" },
		air = { name = "Akimbo", v = 42, g = 110, lead = 5 / 60, flip = 44, turn = 0.72, push = 20, sides = true, ahead = { "Front", "SideR", "Cork", "SideL" }, still = { "Back", "Cork", "Front" }, heft = 1 } }, -- the unarmed jumps and flips with the blades in hand
	-- pause / shake / frame = hit stop; fx = the base move whose effects it borrows; lands = cracks the floor; react = the victim's reaction, one per hit; dir = which way it knocks him
	moves = {
		{ clip = "Akimbo1", damage = 12, push = 16, box = { V(10, 5, 8), V(0, 1, -4) }, pause = 0.07, shake = 0.5, frame = "soft", fx = 16, react = { "cut", 1 }, dir = V(0, 0, -1) }, -- scissor
		{ clip = "Akimbo2", damage = 13, push = 18, box = { V(10, 7, 8), V(0, 1, -4) }, pause = 0.07, shake = 0.5, frame = "soft", fx = 17, react = { "rise", 0.9 }, dir = V(0, 0.5, -1).Unit }, -- wings
		{ clip = "Akimbo3", damage = 7, push = 12, box = { V(7, 8, 9), V(0, 1, -4.5) }, pause = 0.045, shake = 0.4, frame = "soft", fx = 18, react = { { "flick", 0.8 }, { "flick", 0.9 }, { "crumple", 1 } } }, -- paddle wheel
		{ clip = "Akimbo4", damage = 18, push = 26, box = { V(6, 6, 10), V(0, 0.5, -5) }, pause = 0.11, shake = 0.8, frame = "hard", fx = 19, react = { "thrust", 1.1 }, dir = V(0, 0, -1) }, -- both points out behind him
		{ clip = "Akimbo5", damage = 16, push = 24, box = { V(11, 8, 8), V(0, 1, -4) }, pause = 0.09, shake = 0.7, frame = "soft", fx = 17, react = { "whirl", 1.1 } }, -- unwinds, two lines side by side
		{ clip = "Akimbo6", damage = 34, push = 34, box = { V(8, 8, 10), V(0, 0, -4.5) }, pause = 0.17, shake = 1.05, frame = "hard", fx = 20, zoom = true, lands = true, react = { "down", 1.4 } }, -- leaps, both points down
		{ clip = "AkimboH1", damage = 14, push = 26, box = { V(8, 8, 10), V(0, 0.5, -4.5) }, pause = 0.06, shake = 0.7, frame = "soft", fx = 21, react = { { "flick", 1 }, { "flick", 1.1 }, { "whirl", 1.5 } } }, -- the drill
		{ clip = "AkimboH2", damage = 9, push = 10, box = { V(9, 8, 9), V(0, 1, -4) }, pause = 0.04, shake = 0.5, frame = "soft", fx = 18, react = { { "flick", 0.8 }, { "flick", 0.8 }, { "flick", 0.9 }, { "flick", 0.9 }, { "flick", 1 }, { "crumple", 1.5 } } }, -- five crossing cuts and the X
		{ clip = "AkimboH3", damage = 24, push = 36, box = { V(8, 9, 10), V(0, 0.5, -4.5) }, pause = 0.12, shake = 1, frame = "hard", fx = 22, react = { { "cut", 1.1 }, { "down", 1.5 } } }, -- the saw
	},
}
'''
