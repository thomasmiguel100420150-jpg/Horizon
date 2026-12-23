-- Cliente > Efeitos
-- Move os guardiões na tela, quebra ovo, balança bichos, ajeita textos e cuida do modo leve.

local Debris = game:GetService("Debris")
local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))

local criar = Visual.criar
local eu = Players.LocalPlayer
local Efeitos = {}

local function novaPeca(tamanho: Vector3, c: Color3): Part
	local p = Instance.new("Part")
	p.Size = tamanho
	p.Color = c
	p.Material = Enum.Material.Neon
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.CanTouch = false
	p.CastShadow = false
	return p
end

------------------------------------------------------------------ Guardiões
local SINAIS = { dormindo = "💤", acordando = "❗", tonto = "💫", mirando = "💢" }
local function prepararGuardioes()
	local lista = {}
	local pasta = workspace:WaitForChild("Guardioes")
	for _, zona in Config.Zonas do
		local modelo = pasta:WaitForChild(zona.id) :: Model
		local corpo = modelo.PrimaryPart or modelo:WaitForChild("Corpo") :: BasePart
		local sinal = Visual.texto({ Name = "Sinal", TextSize = 90, Size = UDim2.fromScale(1, 1) })
		criar("BillboardGui", { Name = "Placa", Size = UDim2.fromScale(7, 7), StudsOffsetWorldSpace = Vector3.new(0, 16, 0), MaxDistance = 260, LightInfluence = 0, Parent = corpo }, { sinal })
		local faixa = novaPeca(Vector3.new(8, 0.2, 44), Color3.fromRGB(255, 50, 60))
		faixa.Transparency = 0.45
		local base = modelo:GetPivot()
		table.insert(lista, { modelo = modelo, pos = base.Position * Vector3.new(1, 0, 1), alto = base.Position.Y, giro = base.Rotation, sinal = sinal, faixa = faixa, parado = false })
	end
	RunService.Heartbeat:Connect(function(dt: number)
		local camera = workspace.CurrentCamera.CFrame.Position
		for _, g in lista do
			local estado = g.modelo:GetAttribute("Estado") or "dormindo"
			local alvo = g.modelo:GetAttribute("Pos") or g.pos
			local falta = alvo - g.pos
			local dormindo = estado == "dormindo"
			g.sinal.Text = SINAIS[estado] or ""
			local mira = estado == "mirando" and g.modelo:GetAttribute("Rumo")
			g.faixa.Parent = if mira then workspace else nil
			if mira then
				g.faixa.CFrame = CFrame.lookAt(g.pos + Vector3.yAxis * 0.3, g.pos + mira + Vector3.yAxis * 0.3) * CFrame.new(0, 0, -22)
			end
			-- Dormindo e parado não gasta nada
			if not (dormindo and falta.Magnitude < 0.1 and g.parado) and (camera - g.pos).Magnitude < 700 then
				g.parado = dormindo
				local rumo = mira or (if falta.Magnitude > 0.15 then falta.Unit else nil)
				if rumo then
					g.giro = g.giro:Lerp(CFrame.lookAt(Vector3.zero, rumo), math.min(dt * 10, 1))
				end
				g.pos += falta * math.min(dt * 11, 1)
				local pulo = if falta.Magnitude > 0.3 then math.abs(math.sin(os.clock() * 11)) * 1.6 else 0
				local tremor = if mira then math.sin(os.clock() * 60) * 0.3 else 0
				g.modelo:PivotTo(CFrame.new(g.pos + Vector3.new(tremor, g.alto + pulo, 0)) * g.giro)
			end
		end
	end)
end

------------------------------------------------------------------ Bichos das bases dando pulinho (só perto e fora do modo leve)
local function balancarBichos()
	local pasta = workspace:WaitForChild("BichosDasBases")
	local base = setmetatable({}, { __mode = "k" }) :: any
	while true do
		task.wait(if Sessao.leve then 1 else 1 / 20)
		local raiz = eu.Character and eu.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
		if Sessao.leve or not raiz then
			continue
		end
		for i, modelo in pasta:GetChildren() do
			local corpo = (modelo :: Model).PrimaryPart
			if corpo then
				base[modelo] = base[modelo] or corpo.CFrame
				local casa = base[modelo]
				if (casa.Position - raiz.Position).Magnitude < 70 then
					local t = os.clock() * 5 + i
					modelo:PivotTo(casa * CFrame.new(0, math.abs(math.sin(t)) * 0.5, 0) * CFrame.Angles(0, 0, math.sin(t) * 0.06))
				end
			end
		end
	end
end

local function aplicarLeve()
	local atmosfera = Lighting:FindFirstChildOfClass("Atmosphere")
	if atmosfera then
		atmosfera.Density = if Sessao.leve then 0 else 0.28
	end
	local cor = Lighting:FindFirstChildOfClass("ColorCorrectionEffect")
	if cor then
		cor.Enabled = not Sessao.leve
	end
end

local function medirFps()
	local quadros = 0
	RunService.Heartbeat:Connect(function()
		quadros += 1
	end)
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
end

function Efeitos.iniciar()
	(ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Efeito") :: RemoteEvent).OnClientEvent:Connect(function(tipo: string, a: any, b: any)
		if tipo == "empurrao" then
			local raiz = eu.Character and eu.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
			if raiz then
				raiz.AssemblyLinearVelocity = a
			end
		elseif tipo == "quebra" and (workspace.CurrentCamera.CFrame.Position - a).Magnitude < 220 then
			Visual.som("quebra")
			for i = 1, if Sessao.leve then 4 else 9 do
				local caco = novaPeca(Vector3.new(1.6, 1.6, 0.4), b)
				caco.Material = Enum.Material.SmoothPlastic
				caco.CFrame = CFrame.new(a) * CFrame.Angles(i, i * 2, 0)
				caco.Parent = workspace
				local lado = CFrame.Angles(0, i * 2.4, 0).LookVector * 9
				Visual.animar(caco, 0.7, { CFrame = CFrame.new(a + lado + Vector3.yAxis * (2 - i % 3 * 2.5)) * CFrame.Angles(i * 3, i, 2), Transparency = 1 })
				Debris:AddItem(caco, 0.8)
			end
		end
	end)

	-- Na minha base o botão do bicho é "Vender"; na dos outros é "Roubar"
	ProximityPromptService.PromptShown:Connect(function(prompt: ProximityPrompt)
		if prompt:GetAttribute("Dono") == eu.UserId then
			prompt.ActionText = "Vender " .. Calculos.dinheiro(prompt:GetAttribute("Preco") or 0)
		end
	end)

	-- O escudo da minha base não me barra
	task.spawn(function()
		while not eu:GetAttribute("Base") do
			task.wait(0.2)
		end
		local escudo = workspace:WaitForChild("Bases"):WaitForChild("Base" .. eu:GetAttribute("Base")):WaitForChild("Escudo") :: BasePart
		local function liberar()
			if escudo.CanCollide then
				escudo.CanCollide = false
			end
		end
		escudo:GetPropertyChangedSignal("CanCollide"):Connect(liberar)
		liberar()
	end)

	-- Evento da chuva arco-íris pinta o mundo
	workspace:GetAttributeChangedSignal("Evento"):Connect(function()
		Visual.animar(Lighting, 1.5, { Ambient = if workspace:GetAttribute("Evento") then Color3.fromRGB(230, 150, 235) else Color3.fromRGB(150, 150, 165) })
	end)

	Sessao.ouvir("leve", aplicarLeve)
	aplicarLeve()
	task.spawn(prepararGuardioes)
	task.spawn(balancarBichos)
	task.spawn(medirFps)
end

return Efeitos
