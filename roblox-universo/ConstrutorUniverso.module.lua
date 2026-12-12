--[[
	ConstrutorUniverso  (ModuleScript)

	Monta a parte visual do universo: céu, estação espacial com portais, sol,
	planetas (alguns com anéis), luas, cinturão de asteroides e estrelas coletáveis.

	É usado de dois jeitos:
	  * pelo script UniversoServer, quando o mapa ainda não existe no jogo;
	  * pelo gerar-lugar.luau (Lune), que salva o mapa pronto no Universo.rbxl / .rbxlx.
	Os sorteios usam uma semente fixa, então o mapa sai sempre igual.
]]

local Construtor = {}

------------------------------------------------------------
-- CONFIGURAÇÃO (mude à vontade)
------------------------------------------------------------
Construtor.CONFIG = {
	GRAVIDADE = 40, -- padrão do Roblox é 196.2
	ESTRELAS_POR_PLANETA = 6,
	ASTEROIDES = 70,
	SEMENTE = 42, -- troque o número pra sortear outro cinturão de asteroides e outras estrelas

	PLANETAS = {
		{ nome = "Terra Nova", tamanho = 160, cor = Color3.fromRGB(60, 140, 220), material = Enum.Material.Grass, pos = Vector3.new(0, 0, -450) },
		{ nome = "Vulcânia", tamanho = 120, cor = Color3.fromRGB(200, 70, 30), material = Enum.Material.CrackedLava, pos = Vector3.new(500, 80, -300), brilho = true },
		{ nome = "Gelo Azul", tamanho = 140, cor = Color3.fromRGB(180, 230, 255), material = Enum.Material.Ice, pos = Vector3.new(-520, -40, -350) },
		{ nome = "Anelar", tamanho = 220, cor = Color3.fromRGB(230, 190, 120), material = Enum.Material.Sand, pos = Vector3.new(250, 150, -1000), aneis = true },
		{ nome = "Roxo X", tamanho = 100, cor = Color3.fromRGB(150, 60, 220), material = Enum.Material.Neon, pos = Vector3.new(-350, 200, -900), aneis = true, brilho = true },
	},
}

-- propriedades que não puderam ser aplicadas (o jogo continua sem elas)
Construtor.avisos = {}

------------------------------------------------------------
-- UTILITÁRIOS
------------------------------------------------------------
local OURO = Color3.fromRGB(255, 240, 120)

-- gerador de números com semente própria: dá o mesmo resultado em qualquer lugar
local function novoSorteio(semente)
	local estado = semente % 2147483647
	if estado <= 0 then
		estado += 2147483646
	end
	local function proximo()
		estado = (estado * 16807) % 2147483647
		return estado / 2147483647
	end
	return {
		numero = function(min, max)
			return min + (max - min) * proximo()
		end,
		inteiro = function(min, max)
			return math.floor(min + (max - min + 1) * proximo())
		end,
	}
end

local function definir(obj, prop, valor)
	local ok, erro = pcall(function()
		obj[prop] = valor
	end)
	if not ok then
		table.insert(Construtor.avisos, obj.ClassName .. "." .. prop .. ": " .. tostring(erro))
	end
end

-- cria uma instância; o formato (Shape) vem antes do tamanho e o Parent por último
local function novo(classe, props, pai)
	local obj = Instance.new(classe)
	if props.Shape ~= nil then
		definir(obj, "Shape", props.Shape)
	end
	for prop, valor in pairs(props) do
		if prop ~= "Shape" then
			definir(obj, prop, valor)
		end
	end
	obj.Parent = pai
	return obj
end

local function parte(props, pai)
	local classe = props.Classe or "Part"
	props.Classe = nil
	props.Anchored = true
	props.TopSurface = Enum.SurfaceType.Smooth
	props.BottomSurface = Enum.SurfaceType.Smooth
	return novo(classe, props, pai)
end

local function placa(adorno, texto, cor, altura, distancia)
	local gui = novo("BillboardGui", {
		Name = "Placa",
		Size = UDim2.new(0, 260, 0, 50),
		StudsOffset = Vector3.new(0, altura, 0),
		AlwaysOnTop = true,
		LightInfluence = 0,
		MaxDistance = distancia,
	}, adorno)
	local rotulo = novo("TextLabel", {
		Name = "Texto",
		Size = UDim2.new(1, 0, 1, 0),
		BackgroundTransparency = 1,
		Text = texto,
		TextColor3 = cor,
		TextStrokeTransparency = 0,
		TextScaled = true,
	}, gui)
	-- fonte negrito: FontFace no Roblox atual, Font como reserva
	local ok = pcall(function()
		rotulo.FontFace = Font.fromEnum(Enum.Font.GothamBold)
	end)
	if not ok then
		definir(rotulo, "Font", Enum.Font.GothamBold)
	end
	return gui
end

-- ponto aleatório na metade de cima de um planeta, onde dá pra andar
function Construtor.pontoNaSuperficie(centro, tamanho, sortear)
	local direcao = Vector3.new(sortear(-1, 1), sortear(0.5, 1.5), sortear(-1, 1)).Unit
	return centro + direcao * (tamanho / 2 + 3)
end

-- anéis feitos de pedaços em volta do planeta (dá pra andar em cima!)
local function criarAneis(pai, cfg)
	local inclinacao = CFrame.new(cfg.pos) * CFrame.Angles(math.rad(15), 0, math.rad(8))
	local SEGMENTOS = 40
	local modelo = novo("Model", { Name = "Anéis de " .. cfg.nome }, pai)
	for faixa, info in ipairs({ { raio = 0.8, transparencia = 0.25 }, { raio = 1.0, transparencia = 0.45 } }) do
		local raio = cfg.tamanho * info.raio
		local largura = cfg.tamanho * 0.18
		local comprimento = 2 * math.pi * raio / SEGMENTOS * 1.12
		local cor = cfg.cor:Lerp(Color3.new(1, 1, 1), 0.25 + faixa * 0.2)
		for k = 1, SEGMENTOS do
			local angulo = k / SEGMENTOS * math.pi * 2
			parte({
				Name = "Anel" .. faixa,
				Size = Vector3.new(largura, 0.8, comprimento),
				CFrame = inclinacao * CFrame.Angles(0, angulo, 0) * CFrame.new(raio, 0, 0),
				Material = Enum.Material.Glass,
				Color = cor,
				Transparency = info.transparencia,
			}, modelo)
		end
	end
end

------------------------------------------------------------
-- MONTAGEM
------------------------------------------------------------
-- opcoes.camera = true posiciona a câmera do editor olhando pra estação
function Construtor.construir(jogo, opcoes)
	opcoes = opcoes or {}
	local cfg = Construtor.CONFIG
	local Workspace = jogo:GetService("Workspace")
	local Lighting = jogo:GetService("Lighting")
	local sorteio = novoSorteio(cfg.SEMENTE)

	-- tira o chão e o spawn do modelo "Baseplate" e qualquer universo antigo
	for _, nome in ipairs({ "Baseplate", "SpawnLocation", "Universo" }) do
		local velho = Workspace:FindFirstChild(nome)
		if velho then
			velho:Destroy()
		end
	end
	definir(Workspace, "Gravity", cfg.GRAVIDADE)

	-- CÉU ----------------------------------------------------
	for _, obj in ipairs(Lighting:GetChildren()) do
		if obj:IsA("Sky") or obj:IsA("Atmosphere") or obj:IsA("BloomEffect") then
			obj:Destroy()
		end
	end
	definir(Lighting, "TimeOfDay", "00:00:00")
	definir(Lighting, "Brightness", 2)
	definir(Lighting, "Ambient", Color3.fromRGB(120, 120, 140))
	definir(Lighting, "OutdoorAmbient", Color3.fromRGB(120, 120, 140))
	definir(Lighting, "FogEnd", 100000)
	novo("Sky", { Name = "CeuEstrelado", StarCount = 5000, CelestialBodiesShown = false }, Lighting)
	novo("BloomEffect", { Name = "BrilhoNeon", Intensity = 1.2, Size = 30, Threshold = 0.9 }, Lighting)

	-- tudo vai dentro desta pasta, que só entra no Workspace no final
	local universo = novo("Folder", { Name = "Universo" }, nil)

	-- SOL ----------------------------------------------------
	local corSol = Color3.fromRGB(255, 190, 60)
	local sol = parte({
		Name = "Sol",
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(400, 400, 400),
		CFrame = CFrame.new(0, 300, -2200),
		Material = Enum.Material.Neon,
		Color = corSol,
		CanCollide = false,
	}, universo)
	novo("PointLight", { Range = 60, Brightness = 5, Color = corSol }, sol)

	-- ESTAÇÃO ESPACIAL ------------------------------------------
	local estacao = novo("Model", { Name = "EstacaoEspacial" }, universo)
	parte({
		Name = "Piso",
		Size = Vector3.new(80, 2, 80),
		CFrame = CFrame.new(0, 0, 0),
		Material = Enum.Material.DiamondPlate,
		Color = Color3.fromRGB(90, 95, 110),
	}, estacao)

	local nascer = parte({
		Classe = "SpawnLocation",
		Name = "Spawn",
		Size = Vector3.new(12, 1, 12),
		CFrame = CFrame.new(0, 1.5, 0),
		Material = Enum.Material.Neon,
		Color = Color3.fromRGB(0, 200, 255),
		Duration = 0,
	}, estacao)
	placa(nascer, "🌌 Estação Universo", Color3.fromRGB(150, 220, 255), 10, 250)

	for _, grade in ipairs({
		{ Vector3.new(80, 4, 1), Vector3.new(0, 3, 40) },
		{ Vector3.new(80, 4, 1), Vector3.new(0, 3, -40) },
		{ Vector3.new(1, 4, 80), Vector3.new(40, 3, 0) },
		{ Vector3.new(1, 4, 80), Vector3.new(-40, 3, 0) },
	}) do
		parte({
			Name = "Grade",
			Size = grade[1],
			CFrame = CFrame.new(grade[2]),
			Material = Enum.Material.Neon,
			Color = Color3.fromRGB(0, 170, 255),
			Transparency = 0.6,
		}, estacao)
	end

	-- portais: um disco no chão pra cada planeta, em volta do spawn
	local pastaPortais = novo("Folder", { Name = "Portais" }, estacao)
	for i, p in ipairs(cfg.PLANETAS) do
		local angulo = (i - 1) / #cfg.PLANETAS * math.pi * 2
		local x, z = math.cos(angulo) * 28, math.sin(angulo) * 28
		local disco = parte({
			Name = "Portal_" .. p.nome,
			Shape = Enum.PartType.Cylinder,
			Size = Vector3.new(1, 10, 10),
			CFrame = CFrame.new(x, 1.5, z) * CFrame.Angles(0, 0, math.rad(90)),
			Material = Enum.Material.Neon,
			Color = p.cor,
		}, pastaPortais)
		parte({
			Name = "Feixe",
			Shape = Enum.PartType.Cylinder,
			Size = Vector3.new(14, 8, 8),
			CFrame = CFrame.new(x, 9, z) * CFrame.Angles(0, 0, math.rad(90)),
			Material = Enum.Material.Neon,
			Color = p.cor,
			Transparency = 0.75,
			CanCollide = false,
			CanTouch = false,
		}, disco)
		placa(disco, "Ir para " .. p.nome, p.cor, 18, 250)
	end

	-- PLANETAS, ANÉIS, LUAS E ESTRELAS ------------------------------
	local pastaPlanetas = novo("Folder", { Name = "Planetas" }, universo)
	local pastaAneis = novo("Folder", { Name = "Aneis" }, universo)
	local pastaLuas = novo("Folder", { Name = "Luas" }, universo)
	local pastaEstrelas = novo("Folder", { Name = "Estrelas" }, universo)

	for _, p in ipairs(cfg.PLANETAS) do
		local t = p.tamanho
		local planeta = parte({
			Name = p.nome,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(t, t, t),
			CFrame = CFrame.new(p.pos),
			Material = p.material,
			Color = p.cor,
		}, pastaPlanetas)
		placa(planeta, "🪐 " .. p.nome, p.cor, t / 2 + 15, 5000)
		if p.brilho then
			novo("PointLight", { Range = 60, Brightness = 2, Color = p.cor }, planeta)
		end

		if p.aneis then
			criarAneis(pastaAneis, p)
		end

		local tamanhoLua = t / 6
		parte({
			Name = "Lua de " .. p.nome,
			Shape = Enum.PartType.Ball,
			Size = Vector3.new(tamanhoLua, tamanhoLua, tamanhoLua),
			CFrame = CFrame.new(p.pos + Vector3.new(t * 1.3, 0, 0)),
			Material = Enum.Material.Slate,
			Color = Color3.fromRGB(170, 170, 170),
			CanCollide = false,
		}, pastaLuas)

		local estrelasDoPlaneta = novo("Folder", { Name = p.nome }, pastaEstrelas)
		for _ = 1, cfg.ESTRELAS_POR_PLANETA do
			local estrela = parte({
				Name = "Estrela",
				Shape = Enum.PartType.Ball,
				Size = Vector3.new(3, 3, 3),
				CFrame = CFrame.new(Construtor.pontoNaSuperficie(p.pos, t, sorteio.numero)),
				Material = Enum.Material.Neon,
				Color = OURO,
				CanCollide = false,
			}, estrelasDoPlaneta)
			novo("PointLight", { Range = 12, Color = OURO }, estrela)
		end
	end

	-- CINTURÃO DE ASTEROIDES (dá pra pular de um pro outro) ---------------
	local pastaAsteroides = novo("Folder", { Name = "Asteroides" }, universo)
	for i = 1, cfg.ASTEROIDES do
		local angulo = i / cfg.ASTEROIDES * math.pi * 2
		local raio = sorteio.numero(700, 850)
		local tam = sorteio.numero(6, 22)
		local altura = sorteio.numero(-30, 60)
		local tamanho = Vector3.new(tam, tam * sorteio.numero(0.6, 1), tam * sorteio.numero(0.7, 1.2))
		local giro = CFrame.Angles(sorteio.numero(0, 6), sorteio.numero(0, 6), sorteio.numero(0, 6))
		local cinza = sorteio.inteiro(80, 120)
		parte({
			Name = "Asteroide",
			Size = tamanho,
			CFrame = CFrame.new(math.cos(angulo) * raio, altura, math.sin(angulo) * raio - 500) * giro,
			Material = Enum.Material.Slate,
			Color = Color3.fromRGB(cinza, cinza - 15, cinza - 30),
		}, pastaAsteroides)
	end

	universo.Parent = Workspace

	-- câmera do editor olhando a estação com os planetas ao fundo
	if opcoes.camera then
		local camera = Workspace:FindFirstChildOfClass("Camera")
		if not camera then
			camera = novo("Camera", { Name = "Camera" }, Workspace)
		end
		definir(camera, "CFrame", CFrame.lookAt(Vector3.new(0, 45, 75), Vector3.new(0, 20, -400)))
		definir(Workspace, "CurrentCamera", camera)
	end

	return universo
end

return Construtor
