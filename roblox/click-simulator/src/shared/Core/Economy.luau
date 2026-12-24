--!strict
-- Regras do jogo, sem tocar em nenhuma Instance. O servidor aplica; o cliente só lê para mostrar.
local Config = require(script.Parent.Parent.Config)

export type Profile = {
	coins: number,
	rebirths: number,
	levels: { [string]: number },
	settings: { [string]: boolean },
}

local Economy = {}

function Economy.newProfile(): Profile
	local levels = {}
	for id in Config.Upgrades do
		levels[id] = 0
	end
	return { coins = 0, rebirths = 0, levels = levels, settings = table.clone(Config.Settings) }
end

function Economy.multiplier(rebirths: number): number
	return 1 + rebirths * Config.Rebirth.MultiplierPerRebirth
end

function Economy.coinsPerClick(clickLevel: number, rebirths: number, inTraining: boolean): number
	local base = Config.Click.BaseCoins + clickLevel * Config.Click.CoinsPerLevel
	local bonus = if inTraining then Config.Click.TrainingBonus else 1
	return math.floor(base * Economy.multiplier(rebirths) * bonus)
end

-- O clique automático não recebe o bônus da área de treino: quem clica ganha mais.
function Economy.autoPerSecond(clickLevel: number, autoLevel: number, rebirths: number): number
	return autoLevel * Config.AutoClicksPerLevel * Economy.coinsPerClick(clickLevel, rebirths, false)
end

function Economy.walkSpeed(speedLevel: number): number
	return Config.Speed.Base + speedLevel * Config.Speed.PerLevel
end

-- Preço do próximo nível, ou nil se já está no máximo.
function Economy.nextCost(id: string, level: number): number?
	local upgrade = Config.Upgrades[id]
	if not upgrade or level >= upgrade.maxLevel then
		return nil
	end
	return math.floor(upgrade.baseCost * upgrade.costGrowth ^ level)
end

function Economy.rebirthRequirement(rebirths: number): number
	local raw = Config.Rebirth.BaseRequirement * Config.Rebirth.RequirementGrowth ^ rebirths
	return math.min(math.floor(raw), Config.MaxCoins)
end

function Economy.addCoins(profile: Profile, amount: number)
	profile.coins = math.min(profile.coins + amount, Config.MaxCoins)
end

function Economy.buy(profile: Profile, id: string): boolean
	local level = profile.levels[id]
	local cost = if level then Economy.nextCost(id, level) else nil
	if not cost or profile.coins < cost then
		return false
	end
	profile.coins -= cost
	profile.levels[id] = level + 1
	return true
end

function Economy.rebirth(profile: Profile): boolean
	if profile.coins < Economy.rebirthRequirement(profile.rebirths) then
		return false
	end
	profile.coins = 0
	profile.rebirths += 1
	for id in profile.levels do
		profile.levels[id] = 0
	end
	return true
end

function Economy.setSetting(profile: Profile, key: string, value: boolean): boolean
	if profile.settings[key] == nil then
		return false
	end
	profile.settings[key] = value
	return true
end

local SUFFIXES = { "K", "M", "B", "T", "Qa" }

-- 999 -> "999", 1500 -> "1.5K", 999950 -> "1M" (nunca "1000K").
function Economy.format(value: number): string
	if value < 1000 then
		return tostring(math.floor(value))
	end
	local tier = 0
	while value >= 1000 and tier < #SUFFIXES do
		value /= 1000
		tier += 1
	end
	local rounded = math.floor(value * 10 + 0.5) / 10
	if rounded >= 1000 and tier < #SUFFIXES then
		rounded /= 1000
		tier += 1
	end
	return (string.format("%.1f", rounded):gsub("%.0$", "")) .. SUFFIXES[tier]
end

-- O contrário de format: "10K" -> 10000, "2,5m" -> 2500000. nil se não der para entender.
function Economy.parse(text: string): number?
	local digits, suffix = text:gsub("%s", ""):gsub(",", "."):match("^(%d*%.?%d+)(%a*)$")
	local value = tonumber(digits)
	if not value or suffix == "" then
		return value
	end
	for tier, name in SUFFIXES do
		if name:lower() == (suffix :: string):lower() then
			return value * 1000 ^ tier
		end
	end
	return nil
end

return Economy
