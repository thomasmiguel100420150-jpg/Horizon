--!strict
-- Janela deslizante: no máximo `limit` ações em qualquer intervalo de `window` segundos.
local RateLimiter = {}

export type Limiter = { limit: number, window: number, times: { number }, cursor: number }

function RateLimiter.new(limit: number, window: number): Limiter
	return { limit = limit, window = window, times = table.create(limit, -math.huge), cursor = 1 }
end

function RateLimiter.take(limiter: Limiter, now: number): boolean
	-- O cursor aponta sempre para a ação aceita mais antiga.
	if now - limiter.times[limiter.cursor] < limiter.window then
		return false
	end
	limiter.times[limiter.cursor] = now
	limiter.cursor = limiter.cursor % limiter.limit + 1
	return true
end

return RateLimiter
