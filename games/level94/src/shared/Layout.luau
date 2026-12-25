--!strict
-- Onde cada coisa fica (só números: o mesmo arquivo serve o jogo, o bake do mapa e os testes).
export type House = { id: number, x: number, z: number, rot: number, style: number, town: boolean }

export type Key = { id: number, hint: string, ly: number, house: number?, lx: number?, lz: number?, x: number?, z: number? }

local Layout = {}
local H = math.pi / 2

Layout.HouseW = 30
Layout.HouseD = 24
Layout.Spawn = { x = 0, z = 345 }
Layout.Castle = { x = 0, z = -430, y = 86, half = 48 }
Layout.Stairs = { x = 0, z0 = -205, z1 = -382 }
Layout.WaterTower = { x = 205, z = 175 }
Layout.Lounge = { x = -165, z = 265 } -- sala de estar no meio do gramado
Layout.TownFlat = 145
Layout.TownBlend = 215

local raw = {
	-- cidade (rua principal)
	{ -46, 58, -H, 1 }, { -46, 104, -H, 2 }, { 46, 58, H, 3 }, { 46, 104, H, 1 },
	{ -46, -58, -H, 2 }, { -46, -104, -H, 1 }, { 46, -58, H, 1 }, { 46, -104, H, 3 },
	-- cidade (rua transversal)
	{ -106, 38, 0, 1 }, { 106, 38, 0, 2 }, { -106, -38, math.pi, 3 }, { 106, -38, math.pi, 1 },
	-- colinas: posições e ângulos "errados" de propósito
	{ -95, 385, 0.4, 1 }, { 110, 300, 2.3, 1 }, { 255, 330, 1.1, 2 }, { -270, 340, -0.8, 1 },
	{ -285, 190, 2.9, 3 }, { 330, 210, -2.2, 1 }, { 300, 40, 1.9, 1 }, { -310, 20, -1.2, 1 },
	{ -265, -140, 0.7, 2 }, { 250, -150, 2.6, 1 }, { 380, -110, -0.5, 1 }, { -400, -170, 1.5, 1 },
	{ -180, -290, -2.7, 1 }, { 185, -300, 0.2, 3 }, { -420, 120, 0.9, 1 }, { 420, 330, 2.0, 1 },
}

Layout.Houses = {} :: { House }
for i, h in raw do
	table.insert(Layout.Houses, { id = i, x = h[1], z = h[2], rot = h[3], style = h[4], town = i <= 12 })
end

-- Cordas: seis chaves de dar corda. `house` = dentro da casa (posição local); senão, no mundo.
Layout.Keys = {
	{ id = 1, house = 3, lx = 9, lz = 7.5, ly = 4.05, hint = "Uma cama feita há muito tempo, perto da fonte." },
	{ id = 2, house = 11, lx = -8, lz = -1.2, ly = 3.0, hint = "A TV ficou ligada na rua transversal." },
	{ id = 3, house = 16, lx = 9, lz = 7.5, ly = 4.05, hint = "Uma casa torta na colina do sudoeste." },
	{ id = 4, house = 22, lx = -8, lz = -1.2, ly = 3.0, hint = "Uma casa de costas para a cidade, a nordeste." },
	{ id = 5, x = Layout.WaterTower.x, z = Layout.WaterTower.z, ly = 2.2, hint = "Embaixo da caixa d'água." },
	{ id = 6, x = Layout.Lounge.x, z = Layout.Lounge.z, ly = 2.7, hint = "Uma sala de estar sem paredes." },
} :: { Key }

Layout.Cars = {
	{ x = 4.4, z = 98, rot = 0.03, c = 1 }, { x = -4.4, z = -62, rot = math.pi, c = 2 },
	{ x = 150, z = 250, rot = 0.9, c = 3 }, { x = -215, z = 60, rot = 2.2, c = 1 }, { x = 60, z = 400, rot = -0.6, c = 2 },
}

Layout.Lamps = {
	{ 13, 40 }, { -13, 80 }, { 13, 122 }, { -13, -40 }, { 13, -80 }, { -13, -122 }, { 60, 13 }, { -60, -13 }, { 125, -13 }, { -125, 13 },
}

-- converte ponto do mundo para o espaço local da casa (frente = -Z local)
function Layout.toHouse(h: House, x: number, z: number): (number, number)
	local dx, dz = x - h.x, z - h.z
	local c, s = math.cos(h.rot), math.sin(h.rot)
	return dx * c - dz * s, dx * s + dz * c
end

function Layout.fromHouse(h: House, lx: number, lz: number): (number, number)
	local c, s = math.cos(h.rot), math.sin(h.rot)
	return h.x + lx * c + lz * s, h.z - lx * s + lz * c
end

function Layout.insideHouse(x: number, z: number): House?
	for _, h in Layout.Houses do
		local lx, lz = Layout.toHouse(h, x, z)
		if math.abs(lx) <= Layout.HouseW / 2 and math.abs(lz) <= Layout.HouseD / 2 then
			return h
		end
	end
	return nil
end

-- círculos que as Animações contornam
function Layout.obstacles(): { { x: number, z: number, r: number } }
	local out = {}
	for _, h in Layout.Houses do
		table.insert(out, { x = h.x, z = h.z, r = 21 })
	end
	table.insert(out, { x = 0, z = 0, r = 12 })
	table.insert(out, { x = Layout.WaterTower.x, z = Layout.WaterTower.z, r = 14 })
	table.insert(out, { x = Layout.Lounge.x, z = Layout.Lounge.z, r = 9 })
	for _, c in Layout.Cars do
		table.insert(out, { x = c.x, z = c.z, r = 9 })
	end
	return out
end

return Layout
