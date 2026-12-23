-- Cliente > Martelo
-- Um toque e o martelo bate sozinho até o ovo quebrar. Também acerta quem está fugindo com bicho.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local StarterGui = game:GetService("StarterGui")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))
local bater = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Bater") :: RemoteEvent

local criar, C = Visual.criar, Visual.Cores
local eu = Players.LocalPlayer
local Martelo = {}
local vez = 0
local barra: BillboardGui
local cheia: Frame

local function minhaRaiz(): BasePart?
	return eu.Character and eu.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function longe(modelo: Model, raiz: BasePart): number
	return (modelo:GetPivot().Position - raiz.Position).Magnitude
end

-- Quem está com bicho na cabeça e ao alcance do martelo
local function fugitivoPerto(raiz: BasePart): Model?
	for _, outro in Players:GetPlayers() do
		local corpo = outro.Character
		if outro ~= eu and corpo and outro:GetAttribute("Carregando") and corpo:FindFirstChild("HumanoidRootPart") and longe(corpo, raiz) <= Config.Martelo.AlcancePlayer then
			return corpo
		end
	end
	return nil
end

local function acharOvo(raiz: BasePart, mirar: boolean): (Model?, boolean)
	local pasta = workspace:FindFirstChild("Ovos")
	if not pasta then
		return nil, false
	end
	if mirar then
		local mouse = UserInputService:GetMouseLocation()
		local raio = workspace.CurrentCamera:ViewportPointToRay(mouse.X, mouse.Y)
		local filtro = RaycastParams.new()
		filtro.FilterType = Enum.RaycastFilterType.Exclude
		filtro.FilterDescendantsInstances = { eu.Character :: Instance }
		local acerto = workspace:Raycast(raio.Origin, raio.Direction * 300, filtro)
		local mirado = acerto and acerto.Instance:FindFirstAncestorOfClass("Model")
		if mirado and mirado.Parent == pasta then
			if longe(mirado, raiz) <= Config.Martelo.Alcance then
				return mirado, false
			end
			return nil, true
		end
	end
	local melhor, menor = nil, Config.Martelo.Alcance
	for _, ovo in pasta:GetChildren() do
		local distancia = longe(ovo :: Model, raiz)
		if distancia < menor then
			melhor, menor = ovo, distancia
		end
	end
	return melhor :: Model?, false
end

local function balancar(ferramenta: Tool)
	-- o script de animação padrão do Roblox faz o golpe quando acha este valor
	local golpe = Instance.new("StringValue")
	golpe.Name = "toolanim"
	golpe.Value = "Slash"
	golpe.Parent = ferramenta
	Visual.som("bater")
end

local function trabalhar(ferramenta: Tool, mirar: boolean)
	vez += 1
	local minha = vez
	local raiz = minhaRaiz()
	if not raiz then
		return
	end
	local fugitivo = fugitivoPerto(raiz)
	if fugitivo then
		balancar(ferramenta)
		bater:FireServer(fugitivo)
		return
	end
	local ovo, distante = acharOvo(raiz, mirar)
	local casca = ovo and ovo:FindFirstChild("Casca") :: BasePart?
	if not ovo or not casca then
		barra.Enabled = false
		if distante then
			Sessao.emitir("aviso", "erro", "Chega mais perto do ovo!")
		elseif not mirar then
			Sessao.emitir("aviso", "erro", "Nenhum ovo por perto.")
		end
		return
	end
	barra.Adornee = casca
	barra.Enabled = true
	local malha = casca:FindFirstChildOfClass("SpecialMesh")
	while vez == minha and ovo.Parent and ferramenta.Parent == eu.Character and longe(ovo, raiz) <= Config.Martelo.Alcance do
		balancar(ferramenta)
		bater:FireServer(ovo)
		if malha then
			malha.Scale = Vector3.new(1.16, 0.88, 1.16)
			Visual.animar(malha, 0.25, { Scale = Vector3.one }, Enum.EasingStyle.Back)
		end
		cheia.Size = UDim2.fromScale(math.clamp((ovo:GetAttribute("Vida") :: number) / (ovo:GetAttribute("VidaMaxima") :: number), 0, 1), 1)
		if eu:GetAttribute("Carregando") then
			break
		end
		task.wait(Config.Martelo.Intervalo)
	end
	if vez == minha then
		barra.Enabled = false
		barra.Adornee = nil
	end
end

function Martelo.iniciar(gui: ScreenGui, novaEscala: () -> UIScale)
	-- O martelo fica sempre na mão, então a barra de itens do Roblox não precisa aparecer
	pcall(function()
		StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
	end)
	cheia = criar("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.verde }, { Visual.canto(7) })
	barra = criar("BillboardGui", { Name = "Alvo", Size = UDim2.fromOffset(130, 18), StudsOffsetWorldSpace = Vector3.new(0, 5, 0), AlwaysOnTop = true, Enabled = false, ResetOnSpawn = false, Parent = gui.Parent }, {
		criar("Frame", { Size = UDim2.new(1, -4, 1, -4), Position = UDim2.fromOffset(2, 2), BackgroundColor3 = C.contorno }, { Visual.canto(8), cheia }),
	})

	local ligadas = setmetatable({}, { __mode = "k" }) :: any
	local function aoGanhar(item: Instance)
		if item:IsA("Tool") and item.Name == "Martelo" and not ligadas[item] then
			ligadas[item] = true
			item.Activated:Connect(function()
				trabalhar(item, true)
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
	task.spawn(function()
		while true do
			task.wait(0.5)
			local mochila = eu:FindFirstChildOfClass("Backpack")
			local martelo = mochila and mochila:FindFirstChild("Martelo")
			local humanoid = eu.Character and eu.Character:FindFirstChildOfClass("Humanoid")
			if martelo and humanoid and humanoid.Health > 0 then
				humanoid:EquipTool(martelo)
			end
		end
	end)

	if UserInputService.TouchEnabled then
		-- ao lado do botão de pulo
		local curta = workspace.CurrentCamera.ViewportSize.Y < 500
		local b = Visual.ovo({ Name = "Bater", AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, if curta then -104 else -184, 1, -12), Size = UDim2.fromOffset(104, 122), Parent = gui }, "🔨", "BATER", C.vermelho, function()
			local ferramenta = eu.Character and eu.Character:FindFirstChild("Martelo")
			if ferramenta then
				trabalhar(ferramenta :: Tool, false)
			end
		end)
		novaEscala().Parent = b
		Sessao.ouvir("janela", function(aberta: string?)
			b.Visible = aberta == nil
		end)
	end
end

return Martelo
