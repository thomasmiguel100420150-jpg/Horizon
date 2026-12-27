-- ServerScriptService > Planetas
-- Só cria o chão, os minérios e a relíquia quando alguém chega perto. Assim o jogo abre rápido.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Universo = require(ReplicatedStorage:WaitForChild("Universo"))

local Planetas = {}
local VOXEL = 4
local PEDACO = 24 -- colunas por vez, pra não travar o servidor

local sorteio = Random.new()
local situacao: { [string]: string } = {} -- "fazendo" | "pronto"
local pastaMinerios = Instance.new("Folder")
pastaMinerios.Name = "Minerios"
pastaMinerios.Parent = workspace
local pastaReliquias = Instance.new("Folder")
pastaReliquias.Name = "Reliquias"
pastaReliquias.Parent = workspace
local pastaEnfeites = Instance.new("Folder")
pastaEnfeites.Name = "EnfeitesDeChao"
pastaEnfeites.Parent = workspace

local function peca(pai: Instance, forma: Enum.PartType, tamanho: Vector3, cframe: CFrame, cor: Color3, material: Enum.Material): Part
	local p = Instance.new("Part")
	p.Shape = forma
	p.Size = tamanho
	p.CFrame = cframe
	p.Color = cor
	p.Material = material
	p.Anchored = true
	p.CastShadow = false
	p.CanTouch = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Parent = pai
	return p
end

local function pontoNoChao(planeta, menor: number, maior: number): Vector3
	local giro = sorteio:NextNumber(0, math.pi * 2)
	local longe = math.sqrt(sorteio:NextNumber(menor * menor, maior * maior))
	local dx, dz = math.cos(giro) * longe, math.sin(giro) * longe
	return Vector3.new(planeta.polo.X + dx, Universo.altura(planeta, dx, dz) :: number, planeta.polo.Z + dz)
end

local function fazerChao(planeta)
	local terreno = workspace.Terrain
	local area = planeta.areaUtil
	local base = planeta.material
	local alto = math.ceil((planeta.polo.Y + 44) / VOXEL) * VOXEL
	local beira = planeta.centro.Y + math.sqrt(planeta.raio ^ 2 - area ^ 2) - 12
	local baixo = math.floor(beira / VOXEL) * VOXEL
	local camadas = (alto - baixo) / VOXEL
	local x0 = math.floor((planeta.polo.X - area) / VOXEL) * VOXEL
	local z0 = math.floor((planeta.polo.Z - area) / VOXEL) * VOXEL
	local colunas = math.ceil(area * 2 / VOXEL) + 1
	local AR = Enum.Material.Air

	for cx = 0, colunas - 1, PEDACO do
		for cz = 0, colunas - 1, PEDACO do
			local nx, nz = math.min(PEDACO, colunas - cx), math.min(PEDACO, colunas - cz)
			local materiais, cheios = table.create(nx), table.create(nx)
			for i = 1, nx do
				local mx, ox = table.create(camadas), table.create(camadas)
				for j = 1, camadas do
					mx[j], ox[j] = table.create(nz, AR), table.create(nz, 0)
				end
				local dx = x0 + (cx + i - 0.5) * VOXEL - planeta.polo.X
				for k = 1, nz do
					local dz = z0 + (cz + k - 0.5) * VOXEL - planeta.polo.Z
					local altura = Universo.altura(planeta, dx, dz)
					if altura then
						local fundo = Universo.alturaDaBola(planeta, dx, dz) - 10
						local inicio = math.max(1, math.floor((fundo - baixo) / VOXEL))
						local fim = math.min(camadas, math.ceil((altura - baixo) / VOXEL))
						for j = inicio, fim do
							mx[j][k] = base
							ox[j][k] = math.clamp((altura - (baixo + (j - 1) * VOXEL)) / VOXEL, 0, 1)
						end
					end
				end
				materiais[i], cheios[i] = mx, ox
			end
			local canto = Vector3.new(x0 + cx * VOXEL, baixo, z0 + cz * VOXEL)
			local regiao = Region3.new(canto, canto + Vector3.new(nx, camadas, nz) * VOXEL)
			terreno:WriteVoxels(regiao, VOXEL, materiais, cheios)
			task.wait()
		end
	end
end

local function escolherMinerio(planeta): string
	local pesos = planeta.pesos
	if not pesos then
		return planeta.minerios[sorteio:NextInteger(1, #planeta.minerios)]
	end
	local total = 0
	for _, peso in pesos do
		total += peso
	end
	local n = sorteio:NextNumber(0, total)
	for i, peso in pesos do
		n -= peso
		if n <= 0 then
			return planeta.minerios[i]
		end
	end
	return planeta.minerios[1]
end

local function criarMinerio(planeta)
	local id = escolherMinerio(planeta)
	local dados = Config.Minerios[id]
	local rica = sorteio:NextNumber() < Config.Mineracao.ChanceVeiaRica
	local escala = if rica then 1.7 else 1
	local chao = CFrame.new(pontoNoChao(planeta, 52, planeta.areaUtil * 0.72)) * CFrame.Angles(0, sorteio:NextNumber(0, 6), 0)

	local modelo = Instance.new("Model")
	modelo.Name = id
	modelo.ModelStreamingMode = Enum.ModelStreamingMode.Atomic
	local pedra = peca(modelo, Enum.PartType.Block, Vector3.new(4.2, 2.4, 3.6) * escala, chao * CFrame.Angles(0.15, 0, 0.12), Color3.fromRGB(92, 88, 96), Enum.Material.Slate)
	modelo.PrimaryPart = pedra
	for i, dado in { { 0, 2.4, 0, 1.3, 4.4, 0.1 }, { 1.2, 1.6, 0.5, 1, 3.2, -0.5 }, { -1.2, 1.5, -0.3, 1.1, 2.8, 0.55 } } do
		local cristal = peca(
			modelo, Enum.PartType.Block,
			Vector3.new(dado[4], dado[5], dado[4]) * escala,
			chao * CFrame.new(Vector3.new(dado[1], dado[2], dado[3]) * escala) * CFrame.Angles(0.1 * i, 0.7 * i, dado[6]),
			dados.cor, if rica or i == 1 then Enum.Material.Neon else Enum.Material.SmoothPlastic
		)
		cristal.Name = "Cristal"
	end
	local vida = dados.vida * (if rica then 2 else 1)
	modelo:SetAttribute("Minerio", id)
	modelo:SetAttribute("Planeta", planeta.id)
	modelo:SetAttribute("Vida", vida)
	modelo:SetAttribute("VidaMaxima", vida)
	modelo:SetAttribute("Quantidade", if rica then Config.Mineracao.QuantidadeVeiaRica else 1)
	modelo.Parent = pastaMinerios
end

local function criarReliquia(planeta)
	local dados = planeta.reliquia
	local lugar = pontoNoChao(planeta, 60, planeta.areaUtil * 0.72)
	local modelo = Instance.new("Model")
	modelo.Name = planeta.id
	modelo.ModelStreamingMode = Enum.ModelStreamingMode.Atomic
	local altar = peca(modelo, Enum.PartType.Cylinder, Vector3.new(1.4, 6, 6), CFrame.new(lugar + Vector3.yAxis * 0.4) * CFrame.Angles(0, 0, math.pi / 2), Color3.fromRGB(60, 50, 80), Enum.Material.Slate)
	modelo.PrimaryPart = altar
	peca(modelo, Enum.PartType.Ball, Vector3.one * 2.6, CFrame.new(lugar + Vector3.yAxis * 3.4), Color3.fromRGB(255, 214, 90), Enum.Material.Neon)
	local facho = peca(modelo, Enum.PartType.Cylinder, Vector3.new(50, 0.7, 0.7), CFrame.new(lugar + Vector3.yAxis * 29) * CFrame.Angles(0, 0, math.pi / 2), Color3.fromRGB(255, 214, 90), Enum.Material.Neon)
	facho.Transparency = 0.6
	facho.CanCollide = false
	facho.CanQuery = false

	local placa = Instance.new("BillboardGui")
	placa.Size = UDim2.fromScale(4, 4)
	placa.StudsOffset = Vector3.new(0, 6.5, 0)
	placa.MaxDistance = 90
	placa.Adornee = altar
	local icone = Instance.new("TextLabel")
	icone.Size = UDim2.fromScale(1, 1)
	icone.BackgroundTransparency = 1
	icone.TextScaled = true
	icone.Text = dados[2]
	icone.Parent = placa
	placa.Parent = altar

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "Pegar"
	prompt.ActionText = "Pegar relíquia"
	prompt.ObjectText = dados[1]
	prompt.HoldDuration = 0.8
	prompt.MaxActivationDistance = 10
	prompt.RequiresLineOfSight = false
	prompt.Parent = altar
	modelo.Parent = pastaReliquias
	prompt.Triggered:Connect(function(player)
		if modelo.Parent and Planetas.aoPegarReliquia(player, planeta) then
			modelo:Destroy()
			task.delay(Config.ReliquiaRenasce, criarReliquia, planeta)
		end
	end)
end

local function criarEnfeites(planeta)
	local modelo = Instance.new("Model")
	modelo.Name = planeta.id
	for _ = 1, 12 do
		local lugar = CFrame.new(pontoNoChao(planeta, 56, planeta.areaUtil * 0.8)) * CFrame.Angles(0, sorteio:NextNumber(0, 6), 0)
		local t = sorteio:NextNumber(0.8, 1.7)
		if planeta.enfeite == "arvore" then
			peca(modelo, Enum.PartType.Block, Vector3.new(1.4, 11, 1.4) * t, lugar * CFrame.new(0, 5 * t, 0), Color3.fromRGB(104, 74, 52), Enum.Material.Wood)
			peca(modelo, Enum.PartType.Ball, Vector3.one * 9 * t, lugar * CFrame.new(0, 12 * t, 0), planeta.cor2, Enum.Material.Grass).CanCollide = false
		elseif planeta.enfeite == "cogumelo" then
			peca(modelo, Enum.PartType.Block, Vector3.new(1.6, 9, 1.6) * t, lugar * CFrame.new(0, 4 * t, 0), Color3.fromRGB(236, 224, 210), Enum.Material.SmoothPlastic)
			peca(modelo, Enum.PartType.Cylinder, Vector3.new(2, 9, 9) * t, lugar * CFrame.new(0, 9 * t, 0) * CFrame.Angles(0, 0, math.pi / 2), planeta.cor2, Enum.Material.Neon)
		elseif planeta.enfeite == "cristal" then
			peca(modelo, Enum.PartType.Block, Vector3.new(2, 12, 2) * t, lugar * CFrame.new(0, 4 * t, 0) * CFrame.Angles(0.35, 0.8, 0.2), planeta.cor2, Enum.Material.Glass)
		elseif planeta.enfeite == "gelo" then
			peca(modelo, Enum.PartType.Block, Vector3.new(4, 9, 3) * t, lugar * CFrame.new(0, 2.5 * t, 0) * CFrame.Angles(0.5, 0.4, 0.3), Color3.fromRGB(200, 235, 255), Enum.Material.Ice)
		else
			peca(modelo, Enum.PartType.Block, Vector3.new(7, 5, 6) * t, lugar * CFrame.new(0, 1.2 * t, 0) * CFrame.Angles(0.4, 0.6, 0.3), planeta.cor2, Enum.Material.Slate)
		end
	end
	modelo.Parent = pastaEnfeites
end

-- Prepara o planeta. Quem chama espera até ele ficar pronto.
function Planetas.ativar(planeta)
	if situacao[planeta.id] == "fazendo" then
		while situacao[planeta.id] == "fazendo" do
			task.wait()
		end
		return
	elseif situacao[planeta.id] == "pronto" then
		return
	end
	situacao[planeta.id] = "fazendo"
	local ok, erro = pcall(function()
		fazerChao(planeta)
		criarEnfeites(planeta)
		criarReliquia(planeta)
		for _ = 1, Config.Mineracao.PorPlaneta do
			criarMinerio(planeta)
		end
	end)
	if not ok then
		warn(`[Horizonte] Problema criando {planeta.nome}: {erro}`)
	end
	situacao[planeta.id] = "pronto"
end

function Planetas.quebrarMinerio(modelo: Model)
	local planeta = Universo.PorId[modelo:GetAttribute("Planeta")]
	modelo:Destroy()
	task.delay(Config.Mineracao.Renascer, criarMinerio, planeta)
end

function Planetas.ehMinerio(coisa: unknown): boolean
	return typeof(coisa) == "Instance" and coisa.Parent == pastaMinerios
end

-- O Principal troca esta função. Devolve true se o player ficou com a relíquia.
function Planetas.aoPegarReliquia(_player: Player, _planeta): boolean
	return false
end

return Planetas
