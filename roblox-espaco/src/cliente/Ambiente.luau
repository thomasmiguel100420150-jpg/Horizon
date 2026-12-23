-- Cliente > Ambiente
-- Céu e gravidade de cada planeta, placas com nome e distância, e o modo leve pra celular fraco.

local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Universo = require(ReplicatedStorage:WaitForChild("Universo"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))

local criar, C = Visual.criar, Visual.Cores
local eu = Players.LocalPlayer
local GRAVIDADE = 196.2
local CHEGADA = 420 -- studs da superfície em que o céu do planeta aparece

local Ambiente = {}
local placas: { BillboardGui } = {}

local function novaPlaca(gui: ScreenGui, c: Color3): BillboardGui
	return criar("BillboardGui", { Size = UDim2.fromOffset(150, 36), AlwaysOnTop = true, Enabled = false, ResetOnSpawn = false, Parent = gui.Parent }, {
		Visual.texto({ Name = "Texto", TextSize = 14, TextColor3 = c, TextStrokeTransparency = 0.35, Size = UDim2.fromScale(1, 1) }),
	})
end

local function usarPlaca(placa: BillboardGui, alvo: BasePart?, frase: string)
	placa.Adornee = alvo
	placa.Enabled = alvo ~= nil;
	(placa :: any).Texto.Text = frase
end

local function entrarNoPlaneta(planeta)
	local terreno = workspace.Terrain
	local atmosfera = Lighting:WaitForChild("Atmosphere") :: Atmosphere
	if planeta then
		-- cada planeta pinta o chão da cor dele, só na sua tela
		terreno:SetMaterialColor(planeta.material, planeta.chao or planeta.cor)
	end
	local ceu = planeta and planeta.ceu
	if ceu then
		atmosfera.Color = ceu
		atmosfera.Decay = ceu:Lerp(Color3.new(0, 0, 0), 0.45)
	end
	Visual.animar(atmosfera, 1.5, { Density = if ceu then 0.36 else 0, Haze = if ceu then 2.6 else 0 })
	Lighting.ClockTime = if ceu then 14 else 0
	local claro = if ceu then ceu:Lerp(Color3.new(0.6, 0.6, 0.6), 0.6) else Color3.fromRGB(150, 152, 172)
	Visual.animar(Lighting, 1.5, { Ambient = claro, OutdoorAmbient = claro, Brightness = if ceu then 1.8 else 2.4 })
end

local function aplicarLeve()
	local brilho = Lighting:FindFirstChildOfClass("BloomEffect")
	if brilho then
		brilho.Enabled = not Sessao.leve
	end
	local enfeites = ReplicatedStorage:FindFirstChild("Enfeites") or workspace:FindFirstChild("Enfeites")
	if enfeites then
		enfeites.Parent = if Sessao.leve then ReplicatedStorage else workspace
	end
end

function Ambiente.iniciar(gui: ScreenGui)
	for i = 1, 12 do
		placas[i] = novaPlaca(gui, C.traco)
	end
	local placaNave = novaPlaca(gui, C.dinheiro)
	local placaRadar = novaPlaca(gui, Color3.fromRGB(255, 170, 255))
	placaNave.StudsOffsetWorldSpace = Vector3.new(0, 16, 0)
	placaRadar.StudsOffsetWorldSpace = Vector3.new(0, 10, 0)

	Sessao.ouvir("leve", aplicarLeve)
	aplicarLeve()
	entrarNoPlaneta(nil)

	-- Mede o FPS: se ficar ruim por uns segundos, liga o modo leve sozinho
	local quadros = 0
	RunService.Heartbeat:Connect(function()
		quadros += 1
	end)
	task.spawn(function()
		task.wait(8)
		local ruins = 0
		while not Sessao.leve do
			quadros = 0
			local inicio = os.clock()
			task.wait(3)
			ruins = if quadros / (os.clock() - inicio) < 32 then ruins + 1 else 0
			if ruins >= 2 then
				Sessao.leve = true
				Sessao.emitir("leve")
				Sessao.emitir("aviso", "compra", "Modo leve ligado pra rodar liso ⚡")
			end
		end
	end)

	local planetas = workspace:WaitForChild("Planetas")
	while true do
		task.wait(0.5)
		local personagem = eu.Character
		local raiz = personagem and personagem:FindFirstChild("HumanoidRootPart") :: BasePart?
		if not raiz then
			continue
		end
		local posicao = raiz.Position
		local pilotando = eu:GetAttribute("Pilotando")
		local perto, altura = Universo.maisPerto(posicao)
		local atual = if altura < CHEGADA then perto else nil
		if atual ~= Sessao.planetaAtual then
			Sessao.planetaAtual = atual
			entrarNoPlaneta(atual)
		end
		workspace.Gravity = GRAVIDADE * (if atual then math.max(atual.gravidade, 0.3) else 0.8)

		-- Nomes dos planetas do sistema enquanto pilota
		local usadas = 0
		if pilotando then
			for _, planeta in Universo.Planetas do
				local distancia = (planeta.centro - posicao).Magnitude - planeta.raio
				local modelo = planetas:FindFirstChild(planeta.id)
				if modelo and distancia < 5200 and distancia > 120 and usadas < #placas then
					usadas += 1
					usarPlaca(placas[usadas], (modelo :: Model).PrimaryPart, `{planeta.nome}\n{math.floor(distancia)}m`)
				end
			end
		end
		for i = usadas + 1, #placas do
			if placas[i].Enabled then
				usarPlaca(placas[i], nil, "")
			end
		end

		local pasta = workspace:FindFirstChild("NavesDosPlayers")
		local nave = pasta and pasta:FindFirstChild(tostring(eu.UserId)) :: Model?
		local longe = if nave then (nave:GetPivot().Position - posicao).Magnitude else 0
		usarPlaca(placaNave, if nave and not pilotando and longe > 24 then nave.PrimaryPart else nil, `🚀 SUA NAVE\n{math.floor(longe)}m`)

		local reliquias = workspace:FindFirstChild("Reliquias")
		local achada = atual and Sessao.estado and Sessao.estado.passes.Radar and reliquias and reliquias:FindFirstChild(atual.id)
		usarPlaca(placaRadar, if achada then (achada :: Model).PrimaryPart else nil, "📡 RELÍQUIA")
	end
end

return Ambiente
