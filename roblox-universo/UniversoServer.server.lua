--[[
	UNIVERSO - Script do servidor
	Onde colocar: ServerScriptService  (tipo: Script)

	Gera tudo sozinho quando o jogo começa:
	  - céu de espaço, gravidade baixa
	  - estação espacial (spawn) com portais para cada planeta
	  - sol, planetas (alguns com anéis), luas orbitando e um cinturão de asteroides
	  - estrelas coletáveis que contam ponto no placar
]]

local Players = game:GetService("Players")
local Lighting = game:GetService("Lighting")
local RunService = game:GetService("RunService")

------------------------------------------------------------
-- CONFIGURAÇÃO (mude à vontade)
------------------------------------------------------------
local GRAVIDADE = 40            -- padrão do Roblox é 196.2
local ESTRELAS_POR_PLANETA = 6
local TEMPO_RENASCER_ESTRELA = 15 -- segundos
local SEED = 42                 -- mude pra gerar asteroides diferentes

local PLANETAS = {
	{ nome = "Terra Nova", tamanho = 160, cor = Color3.fromRGB(60, 140, 220), material = Enum.Material.Grass,     pos = Vector3.new(0, 0, -450) },
	{ nome = "Vulcânia",   tamanho = 120, cor = Color3.fromRGB(200, 70, 30),  material = Enum.Material.CrackedLava, pos = Vector3.new(500, 80, -300) },
	{ nome = "Gelo Azul",  tamanho = 140, cor = Color3.fromRGB(180, 230, 255), material = Enum.Material.Ice,       pos = Vector3.new(-520, -40, -350) },
	{ nome = "Anelar",     tamanho = 220, cor = Color3.fromRGB(230, 190, 120), material = Enum.Material.Sand,      pos = Vector3.new(250, 150, -1000), aneis = true },
	{ nome = "Roxo X",     tamanho = 100, cor = Color3.fromRGB(150, 60, 220),  material = Enum.Material.Neon,      pos = Vector3.new(-350, 200, -900), aneis = true },
}

------------------------------------------------------------
-- UTILITÁRIOS
------------------------------------------------------------
local rng = Random.new(SEED)

local pastaUniverso = Instance.new("Folder")
pastaUniverso.Name = "Universo"
pastaUniverso.Parent = workspace

local function criarParte(props)
	local p = Instance.new("Part")
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in pairs(props) do
		if k ~= "Parent" then
			p[k] = v
		end
	end
	p.Parent = props.Parent or pastaUniverso
	return p
end

local function rootDe(player)
	local char = player.Character
	return char and char:FindFirstChild("HumanoidRootPart")
end

------------------------------------------------------------
-- CÉU E AMBIENTE
------------------------------------------------------------
workspace.Gravity = GRAVIDADE

local baseplate = workspace:FindFirstChild("Baseplate")
if baseplate then baseplate:Destroy() end

for _, obj in ipairs(Lighting:GetChildren()) do
	if obj:IsA("Sky") or obj:IsA("Atmosphere") or obj:IsA("Clouds") then
		obj:Destroy()
	end
end

Lighting.ClockTime = 0
Lighting.Brightness = 1
Lighting.Ambient = Color3.fromRGB(70, 70, 100)
Lighting.OutdoorAmbient = Color3.fromRGB(60, 60, 90)
Lighting.FogEnd = 100000

local ceu = Instance.new("Sky")
ceu.StarCount = 5000
ceu.CelestialBodiesShown = false
ceu.Parent = Lighting

local bloom = Instance.new("BloomEffect")
bloom.Intensity = 1.2
bloom.Size = 30
bloom.Threshold = 0.9
bloom.Parent = Lighting

------------------------------------------------------------
-- SOL
------------------------------------------------------------
local sol = criarParte({
	Name = "Sol",
	Shape = Enum.PartType.Ball,
	Size = Vector3.new(400, 400, 400),
	Position = Vector3.new(0, 300, -2200),
	Material = Enum.Material.Neon,
	Color = Color3.fromRGB(255, 190, 60),
	CanCollide = false,
})
local luzSol = Instance.new("PointLight")
luzSol.Range = 60
luzSol.Brightness = 5
luzSol.Color = sol.Color
luzSol.Parent = sol

------------------------------------------------------------
-- ESTAÇÃO ESPACIAL (spawn)
------------------------------------------------------------
local estacao = Instance.new("Model")
estacao.Name = "EstacaoEspacial"
estacao.Parent = pastaUniverso

criarParte({
	Name = "Piso",
	Size = Vector3.new(80, 2, 80),
	Position = Vector3.new(0, 0, 0),
	Material = Enum.Material.DiamondPlate,
	Color = Color3.fromRGB(90, 95, 110),
	Parent = estacao,
})

local spawn = Instance.new("SpawnLocation")
spawn.Anchored = true
spawn.Size = Vector3.new(12, 1, 12)
spawn.Position = Vector3.new(0, 1.5, 20)
spawn.Material = Enum.Material.Neon
spawn.Color = Color3.fromRGB(0, 200, 255)
spawn.Duration = 0
spawn.Parent = estacao

-- grades de proteção
for _, info in ipairs({
	{ Vector3.new(80, 4, 1), Vector3.new(0, 3, 40) },
	{ Vector3.new(80, 4, 1), Vector3.new(0, 3, -40) },
	{ Vector3.new(1, 4, 80), Vector3.new(40, 3, 0) },
	{ Vector3.new(1, 4, 80), Vector3.new(-40, 3, 0) },
}) do
	criarParte({
		Name = "Grade",
		Size = info[1],
		Position = info[2],
		Material = Enum.Material.ForceField,
		Color = Color3.fromRGB(0, 170, 255),
		Transparency = 0.3,
		Parent = estacao,
	})
end

local function placa(parte, texto, cor)
	local gui = Instance.new("BillboardGui")
	gui.Size = UDim2.fromOffset(220, 50)
	gui.StudsOffset = Vector3.new(0, 5, 0)
	gui.AlwaysOnTop = true
	gui.MaxDistance = 300
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Text = texto
	label.TextColor3 = cor or Color3.new(1, 1, 1)
	label.TextStrokeTransparency = 0
	label.Font = Enum.Font.GothamBold
	label.TextScaled = true
	label.Parent = gui
	gui.Parent = parte
end

------------------------------------------------------------
-- PLANETAS
------------------------------------------------------------
local planetasCriados = {}

local function pontoNaSuperficie(planeta)
	-- ponto aleatório no "hemisfério de cima" do planeta, onde dá pra andar
	local raio = planeta.Size.X / 2
	local dir = Vector3.new(rng:NextNumber(-1, 1), rng:NextNumber(0.35, 1), rng:NextNumber(-1, 1)).Unit
	return planeta.Position + dir * (raio + 3)
end

for _, cfg in ipairs(PLANETAS) do
	local planeta = criarParte({
		Name = cfg.nome,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(cfg.tamanho, cfg.tamanho, cfg.tamanho),
		Position = cfg.pos,
		Material = cfg.material,
		Color = cfg.cor,
	})
	placa(planeta, "🪐 " .. cfg.nome, cfg.cor)
	planeta:FindFirstChildOfClass("BillboardGui").StudsOffset = Vector3.new(0, cfg.tamanho / 2 + 15, 0)
	planeta:FindFirstChildOfClass("BillboardGui").MaxDistance = 5000

	if cfg.material == Enum.Material.Neon or cfg.material == Enum.Material.CrackedLava then
		local luz = Instance.new("PointLight")
		luz.Range = 60
		luz.Color = cfg.cor
		luz.Parent = planeta
	end

	if cfg.aneis then
		for i = 1, 3 do
			local d = cfg.tamanho * (1.4 + i * 0.25)
			criarParte({
				Name = "Anel",
				Shape = Enum.PartType.Cylinder,
				Size = Vector3.new(0.6, d, d),
				CFrame = CFrame.new(cfg.pos) * CFrame.Angles(0, 0, math.rad(90)) * CFrame.Angles(math.rad(15), 0, 0),
				Material = Enum.Material.Glass,
				Color = cfg.cor:Lerp(Color3.new(1, 1, 1), 0.3 + i * 0.15),
				Transparency = 0.5 + i * 0.1,
				CanCollide = false,
			})
		end
	end

	-- uma lua pequena que orbita
	local lua = criarParte({
		Name = "Lua de " .. cfg.nome,
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(cfg.tamanho / 6, cfg.tamanho / 6, cfg.tamanho / 6),
		Material = Enum.Material.Slate,
		Color = Color3.fromRGB(170, 170, 170),
		CanCollide = false,
	})

	table.insert(planetasCriados, {
		parte = planeta,
		lua = lua,
		raioOrbita = cfg.tamanho * 1.3,
		velocidade = rng:NextNumber(0.15, 0.4),
		fase = rng:NextNumber(0, math.pi * 2),
	})
end

-- luas girando
RunService.Heartbeat:Connect(function()
	local t = os.clock()
	for _, p in ipairs(planetasCriados) do
		local a = p.fase + t * p.velocidade
		p.lua.Position = p.parte.Position + Vector3.new(math.cos(a), math.sin(a) * 0.3, math.sin(a)) * p.raioOrbita
	end
end)

------------------------------------------------------------
-- PORTAIS DA ESTAÇÃO (teleporte para cada planeta)
------------------------------------------------------------
local cooldown = {}

for i, p in ipairs(planetasCriados) do
	local angulo = (i - 1) / #planetasCriados * math.pi * 2
	local portal = criarParte({
		Name = "Portal_" .. p.parte.Name,
		Shape = Enum.PartType.Cylinder,
		Size = Vector3.new(1, 10, 10),
		CFrame = CFrame.new(math.cos(angulo) * 25, 1.5, math.sin(angulo) * 25 - 5) * CFrame.Angles(0, 0, math.rad(90)),
		Material = Enum.Material.Neon,
		Color = p.parte.Color,
		Parent = estacao,
	})
	placa(portal, "Ir para " .. p.parte.Name, p.parte.Color)

	portal.Touched:Connect(function(hit)
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if not player then return end
		if cooldown[player] and os.clock() - cooldown[player] < 2 then return end
		cooldown[player] = os.clock()
		local root = rootDe(player)
		if root then
			local topo = p.parte.Position + Vector3.new(0, p.parte.Size.Y / 2 + 10, 0)
			root.AssemblyLinearVelocity = Vector3.zero
			root.CFrame = CFrame.new(topo)
		end
	end)
end

Players.PlayerRemoving:Connect(function(player)
	cooldown[player] = nil
end)

------------------------------------------------------------
-- CINTURÃO DE ASTEROIDES (dá pra pular de um pro outro)
------------------------------------------------------------
local pastaAsteroides = Instance.new("Folder")
pastaAsteroides.Name = "Asteroides"
pastaAsteroides.Parent = pastaUniverso

for i = 1, 70 do
	local a = (i / 70) * math.pi * 2
	local raio = rng:NextNumber(700, 850)
	local tam = rng:NextNumber(6, 22)
	criarParte({
		Name = "Asteroide",
		Size = Vector3.new(tam, tam * rng:NextNumber(0.6, 1), tam * rng:NextNumber(0.7, 1.2)),
		CFrame = CFrame.new(math.cos(a) * raio, rng:NextNumber(-30, 60), math.sin(a) * raio - 500)
			* CFrame.Angles(rng:NextNumber(0, 6), rng:NextNumber(0, 6), rng:NextNumber(0, 6)),
		Material = Enum.Material.Basalt,
		Color = Color3.fromRGB(rng:NextInteger(80, 120), rng:NextInteger(70, 100), rng:NextInteger(60, 90)),
		Parent = pastaAsteroides,
	})
end

------------------------------------------------------------
-- PLACAR
------------------------------------------------------------
Players.PlayerAdded:Connect(function(player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	stats.Parent = player

	local estrelas = Instance.new("IntValue")
	estrelas.Name = "Estrelas"
	estrelas.Parent = stats

	local visitados = Instance.new("IntValue")
	visitados.Name = "Planetas"
	visitados.Parent = stats

	-- conta planetas visitados (ao pisar em cada um)
	local jaVisitou = {}
	player.CharacterAdded:Connect(function(char)
		local humanoid = char:WaitForChild("Humanoid")
		humanoid.Touched:Connect(function(hit)
			for _, p in ipairs(planetasCriados) do
				if hit == p.parte and not jaVisitou[hit] then
					jaVisitou[hit] = true
					visitados.Value += 1
				end
			end
		end)
	end)
end)

------------------------------------------------------------
-- ESTRELAS COLETÁVEIS
------------------------------------------------------------
local pastaEstrelas = Instance.new("Folder")
pastaEstrelas.Name = "Estrelas"
pastaEstrelas.Parent = pastaUniverso

local function criarEstrela(planeta)
	local estrela = criarParte({
		Name = "Estrela",
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(3, 3, 3),
		Position = pontoNaSuperficie(planeta),
		Material = Enum.Material.Neon,
		Color = Color3.fromRGB(255, 240, 120),
		CanCollide = false,
		Parent = pastaEstrelas,
	})
	local luz = Instance.new("PointLight")
	luz.Range = 12
	luz.Color = estrela.Color
	luz.Parent = estrela

	local pego = false
	estrela.Touched:Connect(function(hit)
		if pego then return end
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if not player then return end
		pego = true
		local stats = player:FindFirstChild("leaderstats")
		if stats then
			stats.Estrelas.Value += 1
		end
		estrela:Destroy()
		task.delay(TEMPO_RENASCER_ESTRELA, criarEstrela, planeta)
	end)
end

for _, p in ipairs(planetasCriados) do
	for _ = 1, ESTRELAS_POR_PLANETA do
		criarEstrela(p.parte)
	end
end

-- estrelas girando/pulsando
RunService.Heartbeat:Connect(function()
	local s = 3 + math.sin(os.clock() * 4) * 0.6
	for _, e in ipairs(pastaEstrelas:GetChildren()) do
		e.Size = Vector3.new(s, s, s)
	end
end)

------------------------------------------------------------
-- SE CAIR NO VAZIO, VOLTA PRA ESTAÇÃO
------------------------------------------------------------
task.spawn(function()
	while true do
		task.wait(1)
		for _, player in ipairs(Players:GetPlayers()) do
			local root = rootDe(player)
			if root and (root.Position.Y < -400 or root.Position.Magnitude > 4000) then
				root.AssemblyLinearVelocity = Vector3.zero
				root.CFrame = CFrame.new(spawn.Position + Vector3.new(0, 5, 0))
			end
		end
	end
end)

print("🌌 Universo gerado! Planetas:", #planetasCriados)
