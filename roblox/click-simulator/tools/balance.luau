-- Simula jogadores com as regras REAIS do jogo e mostra quanto demora cada rebirth.
--   lune run tools/balance report
local process = require("@lune/process")
local Sim = require("../tests/roblox")
local Economy, Config = Sim.economy()

-- Compra o upgrade mais barato assim que dá, e junta para o rebirth quando o próximo
-- upgrade não se paga mais no tempo que falta.
local function run(style, rebirths, log)
	local profile = Economy.newProfile()
	profile.rebirths = rebirths
	local need = Economy.rebirthRequirement(rebirths)
	local function rate(click, auto)
		return style.cps * Economy.coinsPerClick(click, rebirths, style.training)
			+ Economy.autoPerSecond(click, auto, rebirths)
	end
	for second = 1, 6 * 3600 do
		local levels = profile.levels
		Economy.addCoins(profile, rate(levels.Click, levels.Auto))
		if Economy.rebirth(profile) then
			return second
		end
		local cheapest
		for _, id in Config.UpgradeOrder do
			local cost = Economy.nextCost(id, levels[id])
			local now = rate(levels.Click, levels.Auto)
			local after =
				rate(levels.Click + (if id == "Click" then 1 else 0), levels.Auto + (if id == "Auto" then 1 else 0))
			local wanted = if id == "Speed"
				then levels.Speed < style.speedLevels
				else cost and need / now > (need + cost) / after
			if cost and wanted and (not cheapest or cost < cheapest.cost) then
				cheapest = { id = id, cost = cost }
			end
		end
		if cheapest and Economy.buy(profile, cheapest.id) then
			if log then
				log(second, cheapest.id, cheapest.cost, levels, rate(levels.Click, levels.Auto))
			end
		end
	end
	return math.huge
end

local STYLES = {
	{
		name = "Referência: média de 4 cliques/s no treino, 3 de velocidade",
		cps = 4,
		training = true,
		speedLevels = 3,
	},
	{
		name = "Tranquilo: média de 2,5 cliques/s no treino, 3 de velocidade",
		cps = 2.5,
		training = true,
		speedLevels = 3,
	},
	{ name = "Rápido: 7 cliques/s no treino, sem velocidade", cps = 7, training = true, speedLevels = 0 },
	{ name = "Limite do servidor: 10 cliques/s (autoclicker)", cps = 10, training = true, speedLevels = 0 },
	{ name = "4 cliques/s sem nunca entrar no treino", cps = 4, training = false, speedLevels = 3 },
}

local function clock(t)
	return string.format("%d:%02d", t // 60, t % 60)
end

local function report()
	print("PRIMEIRO REBIRTH (min:seg)")
	for _, style in STYLES do
		print(string.format("  %6s  %s", clock(run(style, 0)), style.name))
	end
	print("\nPASSO A PASSO DA REFERÊNCIA")
	print("  tempo   compra  preço    níveis C/A/V   moedas/s")
	run(STYLES[1], 0, function(t, id, cost, l, r)
		print(
			string.format(
				"  %5s   %-6s  %-7s  %2d/%2d/%2d       %s",
				clock(t),
				id,
				Economy.format(cost),
				l.Click,
				l.Auto,
				l.Speed,
				Economy.format(r)
			)
		)
	end)
	print("\nREBIRTHS SEGUINTES (referência)")
	for k = 0, 9 do
		print(
			string.format(
				"  #%-2d  precisa %-7s com x%-2d  %s",
				k + 1,
				Economy.format(Economy.rebirthRequirement(k)),
				Economy.multiplier(k),
				clock(run(STYLES[1], k))
			)
		)
	end
end

if process.args[1] == "report" then
	report()
end

return { run = run, styles = STYLES, config = Config, economy = Economy }
