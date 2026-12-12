--[[
	UniversoServer  (Script, em ServerScriptService)

	Faz o universo funcionar: portais da estação, estrelas coletáveis, placar,
	luas girando e quem cair no vazio volta pra estação.

	Se o mapa ainda não existir (jogo montado na mão), ele é criado pelo
	ModuleScript "ConstrutorUniverso", que deve ficar dentro deste script.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local TEMPO_RENASCER_ESTRELA = 15 -- segundos até a estrela voltar

------------------------------------------------------------
-- MAPA
------------------------------------------------------------
local universo = workspace:FindFirstChild("Universo")
if not universo then
	local modulo = script:FindFirstChild("ConstrutorUniverso") or script.Parent:FindFirstChild("ConstrutorUniverso")
	if not modulo then
		warn("Universo: coloque o ModuleScript ConstrutorUniverso dentro do script UniversoServer.")
		return
	end
	universo = require(modulo).construir(game)
end

local planetas = universo:WaitForChild("Planetas")
local luas = universo:WaitForChild("Luas")
local estrelas = universo:WaitForChild("Estrelas")
local estacao = universo:WaitForChild("EstacaoEspacial")
local spawnDaEstacao = estacao:WaitForChild("Spawn")
local portais = estacao:WaitForChild("Portais")

------------------------------------------------------------
-- UTILITÁRIOS
------------------------------------------------------------
local function jogadorDe(parteTocada)
	local modelo = parteTocada and parteTocada.Parent
	if not modelo then
		return nil
	end
	-- acessórios (chapéu, cabelo) ficam um nível abaixo do personagem
	return Players:GetPlayerFromCharacter(modelo) or Players:GetPlayerFromCharacter(modelo.Parent)
end

local function raizDe(jogador)
	local personagem = jogador.Character
	return personagem and personagem:FindFirstChild("HumanoidRootPart")
end

local function teleportar(jogador, posicao)
	local raiz = raizDe(jogador)
	if raiz then
		pcall(function()
			raiz.AssemblyLinearVelocity = Vector3.zero
		end)
		raiz.CFrame = CFrame.new(posicao)
	end
end

local function pontoNaSuperficie(planeta)
	local direcao = Vector3.new(math.random() * 2 - 1, 0.5 + math.random(), math.random() * 2 - 1).Unit
	return planeta.Position + direcao * (planeta.Size.X / 2 + 3)
end

------------------------------------------------------------
-- PLACAR
------------------------------------------------------------
local visitas = {} -- [jogador] = { [planeta] = true }
local ultimoPortal = {} -- [jogador] = hora do último teleporte

local function prepararJogador(jogador)
	visitas[jogador] = visitas[jogador] or {}
	if jogador:FindFirstChild("leaderstats") then
		return
	end
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"

	local estrelasPegas = Instance.new("IntValue")
	estrelasPegas.Name = "Estrelas"
	estrelasPegas.Parent = stats

	local planetasVisitados = Instance.new("IntValue")
	planetasVisitados.Name = "Planetas"
	planetasVisitados.Parent = stats

	stats.Parent = jogador
end

Players.PlayerAdded:Connect(prepararJogador)
for _, jogador in ipairs(Players:GetPlayers()) do
	prepararJogador(jogador)
end

Players.PlayerRemoving:Connect(function(jogador)
	visitas[jogador] = nil
	ultimoPortal[jogador] = nil
end)

local function somar(jogador, nome, quantidade)
	local stats = jogador:FindFirstChild("leaderstats")
	local valor = stats and stats:FindFirstChild(nome)
	if valor then
		valor.Value += quantidade
	end
end

------------------------------------------------------------
-- PLANETAS VISITADOS
------------------------------------------------------------
for _, planeta in ipairs(planetas:GetChildren()) do
	if planeta:IsA("BasePart") then
		planeta.Touched:Connect(function(tocou)
			local jogador = jogadorDe(tocou)
			local lista = jogador and visitas[jogador]
			if lista and not lista[planeta] then
				lista[planeta] = true
				somar(jogador, "Planetas", 1)
			end
		end)
	end
end

------------------------------------------------------------
-- PORTAIS DA ESTAÇÃO
------------------------------------------------------------
for _, portal in ipairs(portais:GetChildren()) do
	local planeta = planetas:FindFirstChild(string.sub(portal.Name, #"Portal_" + 1))
	if portal:IsA("BasePart") and planeta then
		portal.Touched:Connect(function(tocou)
			local jogador = jogadorDe(tocou)
			if not jogador then
				return
			end
			local agora = os.clock()
			if ultimoPortal[jogador] and agora - ultimoPortal[jogador] < 2 then
				return
			end
			ultimoPortal[jogador] = agora
			teleportar(jogador, planeta.Position + Vector3.new(0, planeta.Size.Y / 2 + 8, 0))
		end)
	end
end

------------------------------------------------------------
-- ESTRELAS COLETÁVEIS
------------------------------------------------------------
local estrelaAtiva = {}

for _, pastaDoPlaneta in ipairs(estrelas:GetChildren()) do
	local planeta = planetas:FindFirstChild(pastaDoPlaneta.Name)
	for _, estrela in ipairs(pastaDoPlaneta:GetChildren()) do
		if estrela:IsA("BasePart") then
			estrelaAtiva[estrela] = true
			local luz = estrela:FindFirstChildOfClass("PointLight")

			estrela.Touched:Connect(function(tocou)
				if not estrelaAtiva[estrela] then
					return
				end
				local jogador = jogadorDe(tocou)
				if not jogador then
					return
				end
				estrelaAtiva[estrela] = false
				somar(jogador, "Estrelas", 1)
				estrela.Transparency = 1
				if luz then
					luz.Enabled = false
				end

				task.delay(TEMPO_RENASCER_ESTRELA, function()
					if planeta then
						estrela.CFrame = CFrame.new(pontoNaSuperficie(planeta))
					end
					estrela.Transparency = 0
					if luz then
						luz.Enabled = true
					end
					estrelaAtiva[estrela] = true
				end)
			end)
		end
	end
end

------------------------------------------------------------
-- LUAS GIRANDO E ESTRELAS PULSANDO
------------------------------------------------------------
local orbitas = {}
for i, planeta in ipairs(planetas:GetChildren()) do
	local lua = luas:FindFirstChild("Lua de " .. planeta.Name)
	if lua then
		table.insert(orbitas, {
			lua = lua,
			planeta = planeta,
			raio = planeta.Size.X * 1.3,
			velocidade = 0.12 + 0.05 * i,
			fase = i * 1.7,
		})
	end
end

RunService.Heartbeat:Connect(function()
	local t = os.clock()
	for _, orbita in ipairs(orbitas) do
		local a = orbita.fase + t * orbita.velocidade
		local deslocamento = Vector3.new(math.cos(a), math.sin(a) * 0.3, math.sin(a)) * orbita.raio
		orbita.lua.CFrame = CFrame.new(orbita.planeta.Position + deslocamento)
	end

	local s = 3 + math.sin(t * 4) * 0.6
	local tamanho = Vector3.new(s, s, s)
	for _, pastaDoPlaneta in ipairs(estrelas:GetChildren()) do
		for _, estrela in ipairs(pastaDoPlaneta:GetChildren()) do
			if estrela:IsA("BasePart") then
				estrela.Size = tamanho
			end
		end
	end
end)

------------------------------------------------------------
-- QUEM CAIR NO VAZIO VOLTA PRA ESTAÇÃO
------------------------------------------------------------
task.spawn(function()
	while true do
		task.wait(1)
		for _, jogador in ipairs(Players:GetPlayers()) do
			local raiz = raizDe(jogador)
			if raiz and (raiz.Position.Y < -400 or raiz.Position.Magnitude > 4000) then
				teleportar(jogador, spawnDaEstacao.Position + Vector3.new(0, 5, 0))
			end
		end
	end
end)

print("🌌 Universo pronto! Planetas:", #planetas:GetChildren())
