--!strict
-- Altura do terreno em qualquer ponto. Pura: terreno, mapa, entidades e testes usam a mesma função.
return function(Layout: any)
	local Height = {}

	local function smooth(a: number, b: number, v: number): number
		local t = math.clamp((v - a) / (b - a), 0, 1)
		return t * t * (3 - 2 * t)
	end

	local function rolling(x: number, z: number): number
		local r = math.sqrt(x * x + z * z)
		local hills = 26 * math.noise(x / 190, z / 190, 1.37) + 9 * math.noise(x / 88, z / 88, 7.91)
		local rise = 20 * smooth(170, 460, r)
		return (hills + rise) * smooth(Layout.TownFlat, Layout.TownBlend, r)
	end

	local pads = {}
	local function addPad(x: number, z: number, inner: number, outer: number)
		table.insert(pads, { x = x, z = z, y = rolling(x, z), inner = inner, outer = outer })
	end
	for _, h in Layout.Houses do
		if not h.town then
			addPad(h.x, h.z, 23, 46)
		end
	end
	addPad(Layout.WaterTower.x, Layout.WaterTower.z, 14, 34)
	addPad(Layout.Lounge.x, Layout.Lounge.z, 12, 30)
	addPad(Layout.Spawn.x, Layout.Spawn.z, 8, 28)

	function Height.at(x: number, z: number): number
		local y = rolling(x, z)
		for _, p in pads do
			local dx, dz = x - p.x, z - p.z
			local d2 = dx * dx + dz * dz
			if d2 < p.outer * p.outer then
				local w = 1 - smooth(p.inner, p.outer, math.sqrt(d2))
				y = y + (p.y - y) * w
			end
		end
		return y
	end

	-- distância até a trilha de terra: desce da colina inicial e segue até a escada do castelo
	function Height.trail(x: number, z: number): number
		if z > 130 then
			return math.abs(x - 14 * math.sin((z - 130) / 60) * smooth(130, 200, z)) + math.max(0, z - 350)
		elseif z < -130 then
			return math.abs(x - 7 * math.sin((z + 130) / 24) * smooth(0, 1, (z + 205) / 40))
				+ math.max(0, -205 - z)
		end
		return math.huge
	end

	-- tipo de chão; onde há piso construído não pode nascer grama (ela atravessaria a rua e o assoalho)
	function Height.surface(x: number, z: number): string
		local ax, az = math.abs(x), math.abs(z)
		if (ax < 17 and az < 148) or (az < 17 and ax < 158) or x * x + z * z < 900 then
			return "Asphalt"
		end
		for _, h in Layout.Houses do
			local lx, lz = Layout.toHouse(h, x, z)
			if math.abs(lx) < 17 and lz > -21 and lz < 14 then
				return "Ground"
			end
		end
		local dx, dz = x - Layout.Lounge.x, z - Layout.Lounge.z
		if dx * dx + dz * dz < 100 or Height.trail(x, z) < 4 then
			return "Ground"
		end
		return "Grass"
	end

	return Height
end
