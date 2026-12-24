--!strict
-- Formato do save e a trava de sessão. Tudo puro: é o que roda dentro do UpdateAsync.
local Config = require(script.Parent.Parent.Config)
local Economy = require(script.Parent.Economy)

export type Lock = { owner: string, at: number }
export type Record = { data: any?, lock: Lock? }

local SaveData = {}

local function wholeNumber(value: unknown, max: number): number
	if type(value) ~= "number" or value ~= value or value < 0 then
		return 0
	end
	return math.min(math.floor(value), max)
end

-- Aceita qualquer coisa que venha do DataStore e devolve um perfil válido.
function SaveData.deserialize(data: any): Economy.Profile
	local profile = Economy.newProfile()
	if type(data) ~= "table" then
		return profile
	end
	profile.coins = wholeNumber(data.coins, Config.MaxCoins)
	profile.rebirths = wholeNumber(data.rebirths, 1e6)
	if type(data.levels) == "table" then
		for id, upgrade in Config.Upgrades do
			profile.levels[id] = wholeNumber(data.levels[id], upgrade.maxLevel)
		end
	end
	if type(data.settings) == "table" then
		for key in Config.Settings do
			if type(data.settings[key]) == "boolean" then
				profile.settings[key] = data.settings[key]
			end
		end
	end
	return profile
end

-- Cópia: o perfil continua mudando enquanto o DataStore responde.
function SaveData.serialize(profile: Economy.Profile)
	return {
		version = 1,
		coins = profile.coins,
		rebirths = profile.rebirths,
		levels = table.clone(profile.levels),
		settings = table.clone(profile.settings),
	}
end

-- Pega a trava. nil = outra sessão viva é dona do save, então cancela a escrita.
function SaveData.claim(record: any, owner: string, now: number, lease: number): Record?
	local current: Record = if type(record) == "table" then record else {}
	local lock = current.lock
	if lock and lock.owner ~= owner and now - lock.at < lease then
		return nil
	end
	return { data = current.data, lock = { owner = owner, at = now } }
end

-- Escreve só se ainda for dono. nil = perdeu a trava, nunca grava dado velho por cima.
function SaveData.write(record: any, owner: string, now: number, data: any, release: boolean): Record?
	if type(record) ~= "table" or not record.lock or record.lock.owner ~= owner then
		return nil
	end
	return { data = data, lock = if release then nil else { owner = owner, at = now } }
end

return SaveData
