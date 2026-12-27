-- Cliente > Voo
-- Voo NEWTONIANO: o empuxo acelera e a velocidade PERMANECE (inércia). A nave aponta pra onde você olha.
-- Pra parar, freia (Q / botão 🛑). Funciona no teclado, toque e controle.

local ContextActionService = game:GetService("ContextActionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Universo = require(ReplicatedStorage:WaitForChild("Universo"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))

local criar, texto, C = Visual.criar, Visual.texto, Visual.Cores
local dim = UDim2.fromOffset
local eu = Players.LocalPlayer
local PASSO = "CameraDaNave"
local ALTURA_POUSO = 5.4

local Voo = {}
local voando = false
local yaw, pitch = 0, 0
local velocidade = Vector3.zero
local subir, turbo = 0, false
local frear = false
local analogico = Vector2.zero
local toques: { [InputObject]: boolean } = {}
local controles: any = nil
local painel: Frame
local medidor: TextLabel
local botaoPousar: TextButton
local nomeDoPouso = ""
local pouso: { alvo: Vector3, topo: number, limite: number }? = nil

local function minhaNave(): Model?
	local pasta = workspace:FindFirstChild("NavesDosPlayers")
	return pasta and pasta:FindFirstChild(tostring(eu.UserId)) :: Model?
end

local function vetorDoControle(): Vector3
	if not controles then
		local ok, resultado = pcall(function()
			local modulo = eu:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule", 5)
			return (require(modulo) :: any):GetControls()
		end)
		controles = if ok then resultado else {
			GetMoveVector = function()
				return Vector3.zero
			end,
		}
	end
	return controles:GetMoveVector()
end

-- Lugar mais perto pra pousar: planeta ou estação
local function lugarDePouso(posicao: Vector3): (string?, Vector3?, number)
	local giro = math.rad(eu.UserId % 8 * 45 + 22.5)
	if (posicao - Config.Estacao).Magnitude < 700 then
		return "Estação", Config.Estacao + Vector3.new(-math.sin(giro) * 98, 0.3, -math.cos(giro) * 98), Config.Estacao.Y + 60
	end
	local planeta, distancia = Universo.maisPerto(posicao)
	if distancia < 750 then
		local dx, dz = math.cos(giro) * 24, math.sin(giro) * 24
		return planeta.nome, Vector3.new(planeta.polo.X + dx, Universo.altura(planeta, dx, dz) :: number, planeta.polo.Z + dz), planeta.polo.Y + 60
	end
	return nil, nil, 0
end

local function velocidadeDePouso(posicao: Vector3): Vector3
	local p = pouso :: any
	local falta = p.alvo + Vector3.yAxis * ALTURA_POUSO - posicao
	local plano = Vector3.new(falta.X, 0, falta.Z)
	if plano.Magnitude < 5 then
		return plano * 3 + Vector3.yAxis * math.clamp(falta.Y * 1.5, -90, 60)
	end
	local ir = plano.Unit * math.clamp(plano.Magnitude * 1.8, 6, 190)
	if posicao.Y < p.topo then
		-- embaixo do planeta: sai de lado primeiro, depois sobe por fora e só então vai pro meio
		local planeta = Universo.maisPerto(posicao)
		local fora = posicao - planeta.centro
		local deLado = Vector3.new(fora.X, 0, fora.Z)
		if nomeDoPouso ~= "Estação" and fora.Y < 0 and deLado.Magnitude < planeta.raio + 60 then
			return (if deLado.Magnitude > 1 then deLado.Unit else Vector3.xAxis) * 170
		end
		return Vector3.yAxis * 150
	end
	return ir + Vector3.yAxis * math.clamp((p.topo + 25 - posicao.Y) * 1.2, -110, 60)
end

local function passo(dt: number)
	local nave = minhaNave()
	local raiz = nave and nave.PrimaryPart
	if not nave or not raiz or not Sessao.estado then
		return
	end
	local camera = workspace.CurrentCamera
	local comMouse = UserInputService.MouseEnabled and not Sessao.janelaAberta
	UserInputService.MouseBehavior = if comMouse then Enum.MouseBehavior.LockCenter else Enum.MouseBehavior.Default
	yaw -= analogico.X * dt * 2.4
	pitch = math.clamp(pitch + analogico.Y * dt * 1.8, -1.25, 1.25)

	local olhar = CFrame.Angles(0, yaw, 0) * CFrame.Angles(pitch, 0, 0)
	camera.CameraType = Enum.CameraType.Scriptable
	camera.CFrame = CFrame.new(raiz.Position) * olhar * CFrame.new(0, 15, 62)
	camera.FieldOfView += ((if turbo then 84 else 70) - camera.FieldOfView) * math.min(dt * 5, 1)

	local empurrao = raiz:FindFirstChild("Empurrao") :: LinearVelocity?
	local giro = raiz:FindFirstChild("Giro") :: AlignOrientation?
	if not empurrao or not giro then
		return
	end
	local mover = if Sessao.janelaAberta then Vector3.zero else vetorDoControle()
	if pouso and (mover.Magnitude > 0.5 or frear or os.clock() > pouso.limite) then
		pouso = nil -- mexeu no controle ou freou, cancela o piloto automático
	end
	if pouso then
		velocidade = velocidade:Lerp(velocidadeDePouso(raiz.Position), math.min(dt * 5, 1))
		giro.CFrame = CFrame.Angles(0, yaw, 0)
		local falta = pouso.alvo + Vector3.yAxis * ALTURA_POUSO - raiz.Position
		if falta.Magnitude < 3.5 then
			pouso = nil
			Sessao.pedir("SairDaNave")
		end
	else
		-- VOO NEWTONIANO: o empuxo acelera; a velocidade PERMANECE (inércia). Pra parar, freia (Q / 🛑).
		local naveCfg = Universo.NavePorId[Sessao.estado.nave]
		local F = Config.Voo
		local maxima = naveCfg.velocidade * (if turbo then F.maxTurbo else 1)
		local rumo = olhar.LookVector * -mover.Z + olhar.RightVector * mover.X * 0.6 + Vector3.yAxis * subir * 0.6
		if rumo.Magnitude > 1 then
			rumo = rumo.Unit
		end
		if frear then
			-- retro-empuxo contra a própria velocidade (amortecedor inercial)
			local v = velocidade.Magnitude
			velocidade = if v > 0.01 then velocidade - velocidade.Unit * math.min(F.freio * dt, v) else Vector3.zero
		else
			local empuxo = (if turbo then F.empuxoTurbo else F.empuxo) * ((naveCfg :: any).aceleracao or 1)
			velocidade += rumo * empuxo * dt -- 0 de empuxo = segue na inércia
			velocidade *= math.max(1 - F.dampingLeve * dt, 0) -- assist leve (dampingLeve=0 vira inércia pura)
			if velocidade.Magnitude > maxima then
				velocidade = velocidade.Unit * maxima
			end
		end
		giro.CFrame = CFrame.Angles(0, yaw, 0) * CFrame.Angles(math.clamp(pitch, -0.9, 0.9) * math.min(math.abs(mover.Z), 1), 0, -mover.X * 0.35)
	end
	empurrao.VectorVelocity = velocidade
end

local function comecar()
	local nave = minhaNave()
	if voando or not nave then
		return
	end
	voando = true
	pouso = nil
	velocidade = Vector3.yAxis * 34 -- pulinho pra sair do chão
	local frente = nave:GetPivot().LookVector
	yaw = math.atan2(-frente.X, -frente.Z)
	pitch = -0.12
	local humanoid = eu.Character and eu.Character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		humanoid:UnequipTools()
		humanoid:SetStateEnabled(Enum.HumanoidStateType.Jumping, false) -- espaço sobe a nave em vez de levantar do banco
	end
	painel.Visible = true
	ContextActionService:BindAction("Subir", function(_, estado)
		subir = if estado == Enum.UserInputState.Begin then 1 else 0
		return Enum.ContextActionResult.Sink
	end, false, Enum.KeyCode.Space, Enum.KeyCode.ButtonR1)
	ContextActionService:BindAction("Descer", function(_, estado)
		subir = if estado == Enum.UserInputState.Begin then -1 else 0
		return Enum.ContextActionResult.Sink
	end, false, Enum.KeyCode.C, Enum.KeyCode.LeftControl, Enum.KeyCode.ButtonL1)
	ContextActionService:BindAction("Turbo", function(_, estado)
		turbo = estado == Enum.UserInputState.Begin
		return Enum.ContextActionResult.Sink
	end, false, Enum.KeyCode.LeftShift, Enum.KeyCode.ButtonR2)
	ContextActionService:BindAction("Frear", function(_, estado)
		frear = estado == Enum.UserInputState.Begin
		return Enum.ContextActionResult.Sink
	end, false, Enum.KeyCode.Q, Enum.KeyCode.ButtonL3)
	ContextActionService:BindAction("Pousar", function(_, estado)
		if estado == Enum.UserInputState.Begin then
			Voo.pousar()
		end
		return Enum.ContextActionResult.Sink
	end, false, Enum.KeyCode.G, Enum.KeyCode.ButtonX)
	ContextActionService:BindAction("Sair", function(_, estado)
		if estado == Enum.UserInputState.Begin then
			Sessao.pedir("SairDaNave")
		end
		return Enum.ContextActionResult.Sink
	end, false, Enum.KeyCode.X, Enum.KeyCode.ButtonB)
	RunService:BindToRenderStep(PASSO, Enum.RenderPriority.Camera.Value + 1, passo)
end

local function parar()
	if not voando then
		return
	end
	voando = false
	subir, turbo, frear, pouso = 0, false, false, nil
	RunService:UnbindFromRenderStep(PASSO)
	for _, nome in { "Subir", "Descer", "Turbo", "Frear", "Pousar", "Sair" } do
		ContextActionService:UnbindAction(nome)
	end
	painel.Visible = false
	UserInputService.MouseBehavior = Enum.MouseBehavior.Default
	local camera = workspace.CurrentCamera
	camera.CameraType = Enum.CameraType.Custom
	camera.FieldOfView = 70
	local humanoid = eu.Character and eu.Character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		camera.CameraSubject = humanoid
		humanoid:SetStateEnabled(Enum.HumanoidStateType.Jumping, true)
	end
end

function Voo.pousar()
	local nave = minhaNave()
	if not nave then
		return
	end
	local nome, alvo, topo = lugarDePouso(nave:GetPivot().Position)
	if nome and alvo then
		nomeDoPouso = nome
		pouso = { alvo = alvo, topo = topo, limite = os.clock() + 30 }
	end
end

local function segurar(b: TextButton, ligar: () -> (), soltar: () -> ())
	b.InputBegan:Connect(function(entrada)
		if entrada.UserInputType == Enum.UserInputType.Touch or entrada.UserInputType == Enum.UserInputType.MouseButton1 then
			ligar()
		end
	end)
	b.InputEnded:Connect(function(entrada)
		if entrada.UserInputType == Enum.UserInputType.Touch or entrada.UserInputType == Enum.UserInputType.MouseButton1 then
			soltar()
		end
	end)
end

function Voo.iniciar(gui: ScreenGui, novaEscala: () -> UIScale)
	painel = criar("Frame", { Name = "Voo", Visible = false, Size = UDim2.fromScale(1, 1), BackgroundTransparency = 1, Parent = gui })
	local baixo = criar("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -10), Size = dim(330, 104), BackgroundTransparency = 1, Parent = painel }, { novaEscala() })
	medidor = texto({ TextSize = 16, TextColor3 = C.traco, Size = UDim2.new(1, 0, 0, 24), TextStrokeTransparency = 0.4, Parent = baixo })
	botaoPousar = Visual.botao({ Text = "🛬 POUSAR", TextSize = 20, Font = Enum.Font.FredokaOne, BackgroundColor3 = C.verde, Position = dim(0, 30), Size = dim(200, 48), Parent = baixo }, Voo.pousar)
	Visual.botao({ Text = "🚪 LEVANTAR", TextSize = 16, BackgroundColor3 = C.vermelho, Position = dim(210, 30), Size = dim(120, 48), Parent = baixo }, function()
		Sessao.pedir("SairDaNave")
	end)
	if UserInputService.TouchEnabled then
		local lado = criar("Frame", { AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -14, 1, -14), Size = dim(150, 226), BackgroundTransparency = 1, Parent = painel }, { novaEscala() })
		local function redondo(frase: string, x: number, y: number, ligar: () -> (), soltar: () -> ())
			segurar(Visual.botao({ Text = frase, TextSize = 28, BackgroundColor3 = C.cartaoClaro, BackgroundTransparency = 0.25, Position = dim(x, y), Size = dim(70, 70), Parent = lado }, function() end), ligar, soltar)
		end
		redondo("🔼", 78, 0, function() subir = 1 end, function() subir = 0 end)
		redondo("🔽", 78, 78, function() subir = -1 end, function() subir = 0 end)
		redondo("⚡", 78, 156, function() turbo = true end, function() turbo = false end)
		redondo("🛑", 0, 156, function() frear = true end, function() frear = false end)
	else
		texto({ Text = "W A S D empuxo  •  Espaço/C sobe/desce  •  Shift turbo  •  Q freio  •  G pousar  •  X sair   (a nave tem inércia)", TextSize = 12, TextColor3 = C.fraco, TextStrokeTransparency = 0.5, Position = UDim2.new(0.5, -300, 0, 82), Size = dim(600, 18), Parent = baixo })
	end

	UserInputService.InputBegan:Connect(function(entrada, usado)
		if voando and not usado and entrada.UserInputType == Enum.UserInputType.Touch then
			toques[entrada] = true
		end
	end)
	UserInputService.InputEnded:Connect(function(entrada)
		toques[entrada] = nil
	end)
	UserInputService.InputChanged:Connect(function(entrada)
		if not voando then
			return
		end
		if entrada.KeyCode == Enum.KeyCode.Thumbstick2 then
			local p = entrada.Position
			analogico = if Vector2.new(p.X, p.Y).Magnitude > 0.15 then Vector2.new(p.X, p.Y) else Vector2.zero
			return
		end
		local forca = if entrada.UserInputType == Enum.UserInputType.MouseMovement and not Sessao.janelaAberta then 0.0035
			elseif toques[entrada] then 0.008
			else 0
		yaw -= entrada.Delta.X * forca
		pitch = math.clamp(pitch - entrada.Delta.Y * forca, -1.25, 1.25)
	end)

	Sessao.ouvir("janela", function(aberta: string?)
		painel.Visible = voando and aberta == nil
	end)

	eu:GetAttributeChangedSignal("Pilotando"):Connect(function()
		if eu:GetAttribute("Pilotando") then
			comecar()
		else
			parar()
		end
	end)

	task.spawn(function()
		while true do
			task.wait(0.25)
			local nave = voando and minhaNave()
			if nave then
				local nome = lugarDePouso(nave:GetPivot().Position)
				botaoPousar.Visible = nome ~= nil
				botaoPousar.Text = if pouso then "POUSANDO..." else "🛬 POUSAR"
				medidor.Text = `{math.floor(velocidade.Magnitude)} studs/s`
					.. (if frear then "  •  🛑 freando" elseif nome then "  •  perto de " .. nome else "  •  inércia")
			end
		end
	end)
end

return Voo
