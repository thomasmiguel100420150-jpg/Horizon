--!strict
local DayCycle = {}

export type Durations = { Day: number, Dusk: number, Night: number, Dawn: number }

function DayCycle.length(c: Durations): number
	return c.Day + c.Dusk + c.Night + c.Dawn
end

-- devolve: hora do relógio (0-24), fase, quanto é noite (0 dia, 1 noite)
function DayCycle.sample(c: Durations, elapsed: number): (number, string, number)
	local t = elapsed % DayCycle.length(c)
	if t < c.Day then
		return 9 + 8 * (t / c.Day), "Dia", 0
	end
	t -= c.Day
	if t < c.Dusk then
		local k = t / c.Dusk
		return 17 + 2.5 * k, "Entardecer", k
	end
	t -= c.Dusk
	if t < c.Night then
		return (19.5 + 9 * (t / c.Night)) % 24, "Noite", 1
	end
	local k = (t - c.Night) / c.Dawn
	return 4.5 + 4.5 * k, "Amanhecer", 1 - k
end

return DayCycle
