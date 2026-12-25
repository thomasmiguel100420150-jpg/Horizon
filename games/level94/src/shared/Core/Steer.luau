--!strict
-- Movimento das Animações no plano: anda até o alvo contornando círculos, sem nunca entrar neles.
local Steer = {}

export type Circle = { x: number, z: number, r: number }

function Steer.step(x: number, z: number, tx: number, tz: number, dist: number, circles: { Circle }): (number, number)
	local dx, dz = tx - x, tz - z
	local len = math.sqrt(dx * dx + dz * dz)
	if len < 1e-3 then
		return x, z
	end
	dx, dz = dx / len, dz / len
	-- desvio: perto de um círculo e indo para dentro, troca a direção pela tangente
	for _, c in circles do
		local ox, oz = x - c.x, z - c.z
		local d = math.sqrt(ox * ox + oz * oz)
		if d < c.r + 3 and d > 1e-3 then
			local nx, nz = ox / d, oz / d
			if dx * nx + dz * nz < 0 then
				local side = if dx * -nz + dz * nx >= 0 then 1 else -1
				dx, dz = -nz * side, nx * side
			end
		end
	end
	local move = math.min(dist, len)
	x, z = x + dx * move, z + dz * move
	for _, c in circles do
		local ox, oz = x - c.x, z - c.z
		local d = math.sqrt(ox * ox + oz * oz)
		if d < c.r then
			if d < 1e-3 then
				ox, oz, d = 1, 0, 1
			end
			x, z = c.x + ox / d * c.r, c.z + oz / d * c.r
		end
	end
	return x, z
end

return Steer
