--!strict
-- Todos os números do jogo ficam aqui. Mudou algum preço? Rode `lune run tools/balance report`.

export type Upgrade = {
	name: string,
	baseCost: number,
	costGrowth: number,
	maxLevel: number,
}

local Upgrades: { [string]: Upgrade } = {
	Click = { name = "Força do clique", baseCost = 50, costGrowth = 1.4, maxLevel = 100 },
	Auto = { name = "Clique automático", baseCost = 200, costGrowth = 1.5, maxLevel = 50 },
	Speed = { name = "Velocidade", baseCost = 200, costGrowth = 1.6, maxLevel = 10 },
}

return {
	Upgrades = Upgrades,
	UpgradeOrder = { "Click", "Auto", "Speed" },

	Click = {
		BaseCoins = 1, -- moedas por clique no nível 0
		CoinsPerLevel = 1,
		MaxPerSecond = 10, -- limite por jogador, cobrado no servidor
		TrainingBonus = 2, -- multiplicador do clique manual dentro da área de treino
	},

	AutoClicksPerLevel = 1, -- cliques automáticos por segundo, por nível

	Speed = { Base = 16, PerLevel = 2 },

	Rebirth = {
		BaseRequirement = 100000,
		RequirementGrowth = 1.8,
		MultiplierPerRebirth = 1, -- 1 rebirth = x2, 2 = x3, 3 = x4...
	},

	-- Ajustes do jogador e o valor inicial de cada um. Salvos junto com o progresso.
	Settings = { Sound = true, Effects = true, Motion = true } :: { [string]: boolean },

	MaxCoins = 1e15, -- abaixo de 2^53, onde os números ainda são exatos

	Data = {
		StoreName = "ClickSimulator_v1",
		AutosaveSeconds = 60,
		LeaseSeconds = 180, -- 3x o autosave: depois disso a trava de um servidor morto expira
		LoadBackoff = { 2, 4, 8, 8, 8 },
		SaveBackoff = { 1, 2, 4, 8 },
		ShutdownSeconds = 28, -- o Roblox dá 30 s no BindToClose
	},
}
