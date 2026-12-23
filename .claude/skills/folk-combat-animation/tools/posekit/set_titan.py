# the colossal axe: everything the pipeline needs to know. Copy this file for the next set.
NAME='Titan'; WEAPON='titan'                  # clip prefix = set name; python module with .parts and .CLOUD
KEYS=8                                        # first free Keys<n> under SlashAuthor
BUILD=['titanaxe.py','titanmove.py 1']        # makes the jsons, in order
JSON=['titan.json','titanmove.json']; DROP=['TitanFront']
NOEDGE=('Titan3','Titan4')                    # a thrust along the haft, a kick: no cutting edge to line up
BLADE=6.0; SPAN=(2.75,6.4)                    # hit reach along the weapon; where the trail sits (studs above the grip)
TOUR=dict(walk=5,run=10,g=102.,v=30.,idle='TitanHeft')
LUA='''-- the colossal axe (moves 77-82): an axe he can barely lift. One module = the whole set; every combat script reads it through SwordSets.moves
local V, C = Vector3.new, Color3.fromRGB
return {
	name = "Titan", after = "Hammer", blade = 6, body = C(255, 60, 20), edge = C(255, 222, 190), -- red-hot iron
	row = { label = "Colossal Axe", shared = true, first = 77, cuts = 4, last = 82, weapon = "Titan", walk = 5, run = 10, attack = 1,
		carry = "TitanCarry", runCarry = "TitanRunCarry", ready = "TitanReady", idle = { "TitanRest", "TitanHeft" }, gait = { NewWalk = "TitanWalk", NewRun = "TitanRun" },
		air = { name = "Titan", v = 30, g = 102, lead = 8 / 60, flip = 0, turn = 0.68, push = 8, ahead = {}, still = {}, stop = true, heft = 1.7, thud = 0.6 } }, -- empty lists = no flips
	-- pause / shake / frame = hit stop; fx = the base move whose effects it borrows; lands = cracks the floor; react = the victim's reaction; kick = a boot, not the blade (height of the air ring); dir = which way it knocks him
	moves = {
		{ clip = "Titan1", damage = 30, push = 26, box = { V(8, 11, 11), V(0, 1, -5) }, pause = 0.16, shake = 1, frame = "soft", fx = 12, smash = true, react = { "rise", 1.4 } }, -- scoop, up off the floor
		{ clip = "Titan2", damage = 36, push = 34, box = { V(15, 6, 11), V(0, -1, -4.5) }, pause = 0.18, shake = 1.05, frame = "soft", fx = 10, smash = true, react = { "crumple", 1.45 } }, -- scythe, left to right on one knee
		{ clip = "Titan3", damage = 42, push = 62, box = { V(6, 7, 15), V(0, 0, -7.5) }, pause = 0.2, shake = 1.15, frame = "hard", fx = 9, smash = true, react = { "thrust", 1.6 }, dir = V(0, 0, -1) }, -- battering ram
		{ clip = "Titan4", damage = 58, push = 70, box = { V(8, 8, 10), V(0, 1, -5) }, pause = 0.22, shake = 1.2, frame = "hard", fx = 5, zoom = true, smash = true, kick = 1.4, react = { "down", 1.6 }, dir = V(0, 0.2, -1).Unit }, -- pole vault, both boots
		{ clip = "TitanH1", damage = 78, push = 75, box = { V(17, 9, 14), V(0, 1, -4) }, pause = 0.24, shake = 1.25, frame = "hard", fx = 14, smash = true, react = { "spin", 1.8 } }, -- tornado, rising
		{ clip = "TitanH2", damage = 95, push = 60, box = { V(13, 9, 14), V(0, 0, -6.5) }, pause = 0.28, shake = 1.4, frame = "hard", fx = 13, lands = true, smash = true, react = { "down", 1.8 } }, -- turns his back, leaps round, high left to low right
	},
}
'''
