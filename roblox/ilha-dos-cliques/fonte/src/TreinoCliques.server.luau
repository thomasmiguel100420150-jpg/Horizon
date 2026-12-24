-- ServerScriptService/TreinoCliques (Script)
-- Clicar num botão da área de treino dá moedas. O valor fica no atributo "Moedas" de cada botão.
-- Já tem seu próprio sistema de cliques? Apague este script: o mapa continua funcionando.
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")

local ESPERA = 0.08 -- segundos entre cliques do mesmo jogador
local ultimoClique: { [Player]: number } = {}

local function moedasDe(player: Player): IntValue
	local stats = player:FindFirstChild("leaderstats")
	if not stats then
		stats = Instance.new("Folder")
		stats.Name = "leaderstats"
		stats.Parent = player
	end
	local moedas = stats:FindFirstChild("Moedas")
	if not moedas then
		moedas = Instance.new("IntValue")
		moedas.Name = "Moedas"
		moedas.Parent = stats
	end
	return moedas
end

local function ligar(botao: Instance)
	local detector = botao:FindFirstChildOfClass("ClickDetector")
	if not detector then
		return
	end
	detector.MouseClick:Connect(function(player: Player)
		local agora = os.clock()
		if agora - (ultimoClique[player] or 0) < ESPERA then
			return
		end
		ultimoClique[player] = agora
		moedasDe(player).Value += botao:GetAttribute("Moedas") or 1
	end)
end

for _, botao in CollectionService:GetTagged("BotaoTreino") do
	ligar(botao)
end

Players.PlayerAdded:Connect(moedasDe)
for _, player in Players:GetPlayers() do
	moedasDe(player)
end
Players.PlayerRemoving:Connect(function(player)
	ultimoClique[player] = nil
end)
