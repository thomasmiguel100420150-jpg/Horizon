-- Cliente > Laser
-- Um clique ou toque e o laser trabalha sozinho até o cristal quebrar.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))
local minerar = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Minerar") :: RemoteEvent

local criar, C = Visual.criar, Visual.Cores
local eu = Players.LocalPlayer
local Laser = {}
local vez = 0
local feixe: Beam
local pontaB: Attachment
local barra: BillboardGui
local cheia: Frame
local nomeDoAlvo: TextLabel

local function minhaRaiz(): BasePart?
	local personagem = eu.Character
	return personagem and personagem:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function longe(modelo: Model, raiz: BasePart): number
	return (modelo:GetPivot().Position - raiz.Position).Magnitude
end

local function acharAlvo(raiz: BasePart): (Model?, boolean)
	local pasta = workspace:FindFirstChild("Minerios")
	if not pasta then
		return nil, false
	end
	local mouse = UserInputService:GetMouseLocation()
	local raio = workspace.CurrentCamera:ViewportPointToRay(mouse.X, mouse.Y)
	local filtro = RaycastParams.new()
	filtro.FilterType = Enum.RaycastFilterType.Exclude
	filtro.FilterDescendantsInstances = { eu.Character :: Instance }
	local acerto = workspace:Raycast(raio.Origin, raio.Direction * 400, filtro)
	local mirado = acerto and acerto.Instance:FindFirstAncestorOfClass("Model")
	if mirado and mirado.Parent == pasta then
		if longe(mirado, raiz) <= Config.Mineracao.Alcance then
			return mirado, false
		end
		return nil, true
	end
	-- Errou a mira? Pega o cristal mais perto, que no celular ajuda muito
	local melhor, menor = nil, Config.Mineracao.Alcance
	for _, modelo in pasta:GetChildren() do
		local distancia = longe(modelo :: Model, raiz)
		if distancia < menor then
			melhor, menor = modelo, distancia
		end
	end
	return melhor :: Model?, false
end

local function apagar()
	feixe.Enabled = false
	barra.Enabled = false
	barra.Adornee = nil
end

local function trabalhar(ferramenta: Tool)
	vez += 1
	local minhaVez = vez
	local raiz = minhaRaiz()
	if not raiz then
		return
	end
	local alvo, distante = acharAlvo(raiz)
	if not alvo then
		apagar()
		Sessao.emitir("aviso", "erro", if distante then "Chega mais perto do cristal!" else "Nenhum cristal por perto.")
		return
	end
	local cristal = alvo:FindFirstChild("Cristal") :: BasePart?
	local dados = Config.Minerios[alvo:GetAttribute("Minerio") :: string]
	local cabo = ferramenta:FindFirstChild("Handle") :: BasePart
	if not cristal or not dados then
		return
	end
	feixe.Attachment0 = cabo:FindFirstChild("PontaDoLaser") :: Attachment
	pontaB.Position = cristal.Position
	feixe.Color = ColorSequence.new(dados.cor)
	feixe.Enabled = true
	barra.Adornee = cristal
	barra.Enabled = true
	nomeDoAlvo.Text = dados.nome .. (if (alvo:GetAttribute("Quantidade") :: number) > 1 then " ⭐ VEIA RICA" else "")
	while vez == minhaVez and alvo.Parent and ferramenta.Parent == eu.Character and longe(alvo, raiz) <= Config.Mineracao.Alcance do
		minerar:FireServer(alvo)
		Visual.som("laser")
		cheia.Size = UDim2.fromScale(math.clamp((alvo:GetAttribute("Vida") :: number) / (alvo:GetAttribute("VidaMaxima") :: number), 0, 1), 1)
		task.wait(Config.Mineracao.Intervalo)
	end
	if vez == minhaVez then
		apagar()
	end
end

function Laser.iniciar(gui: ScreenGui)
	-- fica no terreno (que está na origem do mundo), porque o cristal some quando quebra
	pontaB = criar("Attachment", { Parent = workspace.Terrain })
	feixe = criar("Beam", {
		Attachment1 = pontaB, Width0 = 0.35, Width1 = 0.7, FaceCamera = true, Segments = 1,
		LightEmission = 1, LightInfluence = 0, Transparency = NumberSequence.new(0.1), Enabled = false, Parent = workspace.Terrain,
	})
	cheia = criar("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.verde }, { Visual.canto(6) })
	nomeDoAlvo = Visual.texto({ TextSize = 16, TextStrokeTransparency = 0.3, Size = UDim2.new(1, 0, 0, 20) })
	barra = criar("BillboardGui", { Name = "Alvo", Size = UDim2.fromOffset(150, 34), StudsOffset = Vector3.new(0, 5, 0), AlwaysOnTop = true, Enabled = false, ResetOnSpawn = false, Parent = gui.Parent }, {
		nomeDoAlvo,
		criar("Frame", { Position = UDim2.fromOffset(0, 22), Size = UDim2.new(1, 0, 0, 10), BackgroundColor3 = C.fundo }, { Visual.canto(6), cheia }),
	})

	local ligadas = setmetatable({}, { __mode = "k" }) :: any
	local function aoGanhar(item: Instance)
		if item:IsA("Tool") and item.Name == "Laser" and not ligadas[item] then
			ligadas[item] = true
			item.Activated:Connect(function()
				trabalhar(item)
			end)
			item.Unequipped:Connect(function()
				vez += 1
				apagar()
			end)
		end
	end
	local function aoNascer(personagem: Model)
		personagem.ChildAdded:Connect(aoGanhar)
		for _, item in personagem:GetChildren() do
			aoGanhar(item)
		end
	end
	eu.CharacterAdded:Connect(aoNascer)
	if eu.Character then
		aoNascer(eu.Character)
	end
end

return Laser
