--[[
	VOO: pilota o foguete. Roda no cliente de quem está no banco da frente.

	- Perto do chão de um mundo: Espaço sobe, Shift desce, WASD vai para os lados.
	  Soltou tudo, ele desce e pousa sozinho.
	- No espaço ele voa para onde a câmera olha, mais rápido quanto mais longe dos astros.
	- Piloto automático: escolha um destino e ele decola, viaja desviando do Sol e pousa.
]]

local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage.Config)
local Efeitos = require(script.Parent.Efeitos)
local Interface = require(script.Parent.Interface)
local Mundos = require(ReplicatedStorage.Mundos)
local PainelDeVoo = require(script.Parent.PainelDeVoo)
local Universo = require(script.Parent.Universo)
local Uso = require(script.Parent.Uso)
local Viagem = require(script.Parent.Viagem)
local Remotes = ReplicatedStorage.Remotes

local Voo = { sobe = false, desce = false, rota = nil, potencia = 0 }

local eu = Players.LocalPlayer
local CIMA = Vector3.yAxis
local ZERO = Vector3.zero
local ZOOM = eu.CameraMaxZoomDistance

local foguete, piloto, humanoide
local vel = ZERO
local nariz, frente = CIMA, -Vector3.zAxis -- para onde apontam a ponta e a frente do foguete
local pousado, tChao, tLigou, tEntrou = true, 0, 0, 0
local soltou = false -- largou as teclas depois que o piloto automático começou
local esperaSoltar = false -- acabou de chegar no espaço com a tecla apertada: para e mostra o globo
local viraDe, viraAte = 0, 0 -- quando a câmera gira para mostrar o destino
local controles
local params = RaycastParams.new()
params.RespectCanCollide = true

-- aproxima x de alvo, igual em qualquer velocidade de quadros
local function seguir(x, alvo, rapidez, dt)
	return x + (alvo - x) * (1 - math.exp(-rapidez * dt))
end

------------------------------------------------------------------ entrar e sair

local function lerFoguete()
	local n = foguete.Nucleo
	vel = n.AssemblyLinearVelocity
	nariz, frente = n.CFrame.UpVector, n.CFrame.LookVector
end

-- a câmera olha um pouco acima do foguete: voando de costas para ela, ele não tapa o destino
local function focar()
	local n = foguete and foguete:FindFirstChild("Nucleo")
	local raiz = n and humanoide.RootPart
	if not raiz then
		return
	end
	local cam = workspace.CurrentCamera
	local zoom = (cam.CFrame.Position - cam.Focus.Position).Magnitude
	local foco = n.Position + cam.CFrame.UpVector * math.min(zoom * 0.24, 22)
	local cabeca = raiz.CFrame * Vector3.new(0, 1.5, 0)
	-- de perto volta para os olhos do piloto: dá para voar de dentro da cabine
	humanoide.CameraOffset = raiz.CFrame:VectorToObjectSpace(foco - cabeca) * math.clamp((zoom - 8) / 20, 0, 1)
end

local function entrou(f, ehPiloto, hum)
	foguete, piloto, humanoide = f, ehPiloto, hum
	-- sem isto a câmera padrão acha que o foguete é uma parede e cola no piloto
	local cam = workspace.CurrentCamera
	cam.CameraSubject = hum.RootPart
	cam.CameraSubject = hum
	params.FilterDescendantsInstances = { f, hum.Parent }
	lerFoguete()
	pousado, tChao, tEntrou = Viagem.mundo ~= nil, 0, os.clock()
	Voo.irPara(nil)
	Uso.pausar(true)
	Interface.modoVoo(true)
	PainelDeVoo.mostrar(true, ehPiloto)
	ProximityPromptService.Enabled = false
	hum:SetStateEnabled(Enum.HumanoidStateType.Jumping, false) -- Espaço é do foguete, não do pulo
	-- afasta a câmera para ver o foguete inteiro
	eu.CameraMaxZoomDistance = 140
	eu.CameraMinZoomDistance = 46
	task.delay(0.3, function()
		eu.CameraMinZoomDistance = 0.5
	end)
end

local function saiu()
	if piloto and foguete:FindFirstChild("Nucleo") then
		foguete.Nucleo.Motor.Enabled, foguete.Nucleo.Leme.Enabled = false, false
	end
	if humanoide.Parent then
		humanoide:SetStateEnabled(Enum.HumanoidStateType.Jumping, true)
		humanoide.CameraOffset = ZERO
	end
	foguete, piloto, humanoide = nil, nil, nil
	Voo.irPara(nil)
	Voo.potencia = 0
	Uso.pausar(false)
	Interface.modoVoo(false)
	PainelDeVoo.mostrar(false)
	ProximityPromptService.Enabled = true
	eu.CameraMinZoomDistance = 0.5
	eu.CameraMaxZoomDistance = 15
	task.delay(0.3, function()
		if not foguete then
			eu.CameraMaxZoomDistance = ZOOM
		end
	end)
end

-- tecla F: sai do foguete, ou chama um quando não está na Terra
function Voo.tecla()
	if foguete then
		if os.clock() - tEntrou > 0.8 then
			Remotes.Acao:FireServer("foguete")
		end
	elseif not Voo.perto then
		Remotes.Acao:FireServer("foguete")
	end
end

-- o Viagem levou o foguete para outro lugar
function Voo.chegou()
	if foguete then
		lerFoguete()
		pousado, tChao = false, 0
		if not Viagem.mundo then
			esperaSoltar = true
			viraDe, viraAte = os.clock() + 1.4, os.clock() + 3.4
		end
	end
end

------------------------------------------------------------------ piloto automático

function Voo.irPara(m)
	if m then
		if not piloto then
			return Interface.avisar("Entre num foguete para viajar. Aperte F para chamar um.")
		elseif m == Viagem.mundo then
			return Interface.avisar("Você já está aqui.")
		elseif m.destruido then
			return Interface.avisar(m.nome .. " não existe mais. O buraco negro engoliu.")
		end
	end
	Voo.rota = if m ~= Voo.rota then m else nil
	soltou = false
	viraDe, viraAte = os.clock(), os.clock() + 2
	PainelDeVoo.escolher(Voo.rota)
	if Voo.rota == Mundos.buraco then
		Interface.avisar("Do buraco negro ninguém volta!")
	elseif Voo.rota == Mundos.sol then
		Interface.avisar("O Sol não tem onde pousar. Você vai virar carvão!")
	end
end

-- direção até o destino, dando a volta no que estiver no caminho
local function caminho(pos, m)
	local d = m.centro - pos
	local dist = d.Magnitude
	local u = d / dist
	local alvo, primeiro = m.centro, dist
	local function desviar(x, r)
		local t = (x.centro - pos):Dot(u)
		if x ~= m and t > 0 and t < primeiro then
			local lado = pos + u * t - x.centro
			if lado.Magnitude < r then
				primeiro = t
				alvo = x.centro + (if lado.Magnitude > 1 then lado.Unit else u:Cross(CIMA).Unit) * r * 1.15
			end
		end
	end
	for _, x in Mundos.lista do
		if not x.destruido then
			desviar(x, x.raio * (if x == Mundos.sol then 2.2 else 1.35) + 60)
		end
	end
	if Mundos.buraco.aberto then
		desviar(Mundos.buraco, Mundos.buraco.raio * 3.2)
	end
	return (alvo - pos).Unit
end

------------------------------------------------------------------ perto do chão

-- empurra de volta quando passa do limite
local function barrar(x, limite, v)
	local sobra = math.abs(x) - limite
	if sobra > 0 then
		return -math.sign(x) * math.min(sobra + 4, 90)
	end
	return v
end

local function noAr(dt, n, m, mov, sobe, desce)
	local base = foguete:GetPivot().Position
	local naTerra = m == Mundos.terra
	local r = workspace:Raycast(base + CIMA * 3, CIMA * -(Mundos.ALTURA_DO_ESPACO + 400), params)
	local alt = math.max(base.Y - m.solo.Y, 0)
	local h = if r then base.Y - r.Position.Y else alt
	-- sentar às vezes empurra o foguete para cima: assenta de novo
	if pousado and h > 0.8 and os.clock() - tEntrou < 1.5 then
		pousado = false
	end

	-- para os lados, conforme a câmera
	local direita = workspace.CurrentCamera.CFrame.RightVector
	direita = Vector3.new(direita.X, 0, direita.Z).Unit
	local alvo = (direita * mov.X - CIMA:Cross(direita) * mov.Z) * math.clamp(22 + alt * 0.25, 22, 90)
	-- quanto mais alto, mais longe do centro dá para ir
	local d = base - m.solo
	if naTerra then
		local limite = 108 + alt * 0.3
		alvo = Vector3.new(barrar(d.X, limite, alvo.X), 0, barrar(d.Z, limite, alvo.Z))
	else
		local longe = Vector3.new(d.X, 0, d.Z)
		local sobra = longe.Magnitude - (Mundos.AREA + alt * 0.25)
		if sobra > 0 then
			alvo = longe.Unit * -math.min(sobra + 4, 90)
		end
	end

	local vy
	if sobe then
		if pousado then
			pousado, tLigou = false, os.clock()
			Remotes.Acao:FireServer("decolar")
		end
		-- o motor pega força antes de tirar o peso do chão
		local ligando = os.clock() - tLigou
		vy = if ligando < 0.5 then 0 else math.clamp(42 + alt * 0.42, 42, 420)
		Voo.potencia = if ligando < 0.5 then 0.7 else 1
	elseif pousado then
		vy, alvo = 0, ZERO
		Voo.potencia = 0
	else
		local teto = if naTerra then 330 else 150
		vy = if desce then -math.clamp(h * 0.95, 9, teto * 1.45) else -math.clamp(h * (if naTerra then 0.6 else 0.45), 6, teto)
		-- freia com o motor perto do chão
		Voo.potencia = if h < 160 then 0.75 else 0.3
		local parado = vel.Y < -3 and math.abs(n.AssemblyLinearVelocity.Y) < 0.7
		tChao = if parado then tChao + dt else 0
		if h < 0.45 or tChao > 0.25 then
			pousado = true
			vel, vy, alvo = ZERO, 0, ZERO
			if os.clock() - tEntrou > 4 then
				Efeitos.mostrar("pouso", base)
			end
		end
	end
	vel = Vector3.new(seguir(vel.X, alvo.X, 2, dt), seguir(vel.Y, vy, if sobe then 1.5 else 2.8, dt), seguir(vel.Z, alvo.Z, 2, dt))
	nariz = seguir(nariz, (CIMA + Vector3.new(vel.X, 0, vel.Z) * 0.006).Unit, 3, dt).Unit
	return h
end

------------------------------------------------------------------ no espaço

local depoisDaVolta -- planeta escolhido no espaço profundo: o piloto automático segue para ele na volta

local function noEspaco(dt, pos, mov, sobe, desce)
	Universo.pilotou()
	if Universo.longe() then
		-- espaço profundo: o foguete fica parado na beirada do sistema solar e quem anda é o universo
		local cam = workspace.CurrentCamera.CFrame
		local dir = cam.RightVector * mov.X - cam.LookVector * mov.Z + CIMA * ((if sobe then 1 else 0) - (if desce then 1 else 0))
		dir = if dir.Magnitude > 0.1 then dir.Unit else nil
		if Voo.rota then
			-- tocou num planeta da lista do sistema solar: primeiro volta para casa
			depoisDaVolta = Voo.rota
			Voo.irPara(nil)
			Universo.irPara(Universo.achar("sol"))
		end
		local volta = Universo.voar(dt, dir, pos)
		vel = seguir(vel, ZERO, 3, dt)
		if volta then
			-- chegou de volta: o foguete aparece no sistema solar, onde ele estava no universo
			foguete:PivotTo(foguete:GetPivot() + volta)
			local d = Universo.direcao() or nariz
			vel = d * 300
			if depoisDaVolta then
				local m = depoisDaVolta
				depoisDaVolta = nil
				Voo.irPara(m)
			end
		end
		local rumo = Universo.direcao()
		if rumo then
			nariz = seguir(nariz, rumo, 3.5, dt)
			nariz = if nariz.Magnitude > 0.05 then nariz.Unit else frente
		end
		Voo.potencia = if dir or Universo.destino() then 0.9 else 0.12
		return
	end
	local astro, dist = Mundos.maisPerto(pos)
	local maximo = math.clamp(150 + dist * 0.55, 180, Config.Espaco.velocidade)
	local dir
	if Voo.rota then
		dir = caminho(pos, Voo.rota)
	else
		local cam = workspace.CurrentCamera.CFrame
		dir = cam.RightVector * mov.X - cam.LookVector * mov.Z + CIMA * ((if sobe then 1 else 0) - (if desce then 1 else 0))
		dir = if dir.Magnitude > 1 then dir.Unit elseif dir.Magnitude > 0.1 then dir else nil
	end
	-- perto de um astro que está se mexendo, acompanha ele
	local junto = (astro.vel or ZERO) * math.clamp(1.4 - dist / 900, 0, 1)
	vel = seguir(vel, (if dir then dir * maximo else ZERO) + junto, if dir then 1.7 else 0.6, dt)
	vel += Mundos.atracao(pos) * dt
	-- fim do sistema solar: daqui para frente é o universo
	local doSol = pos - Mundos.sol.casa
	if doSol.Magnitude > Mundos.LIMITE and vel:Dot(doSol) > 0 then
		Universo.entrar(vel)
		vel -= doSol.Unit * vel:Dot(doSol.Unit)
	end
	if vel.Magnitude > 25 then
		nariz = seguir(nariz, vel.Unit, 3.5, dt)
		nariz = if nariz.Magnitude > 0.05 then nariz.Unit else frente
	end
	Voo.potencia = if dir then 0.9 else 0.12
end

------------------------------------------------------------------ a cada passo da física

-- orientação com a ponta em `cima`, mantendo a frente o mais parecida possível
local function orientar(cima)
	local f = frente - cima * frente:Dot(cima)
	if f.Magnitude < 0.05 then
		f = cima:Cross(if math.abs(cima.X) < 0.9 then Vector3.xAxis else CIMA)
	end
	frente = f.Unit
	return CFrame.fromMatrix(ZERO, cima:Cross(-frente), cima, -frente)
end

local function passo(dt)
	local _, hum, raiz = Viagem.corpo()
	local f, p = Viagem.foguete(hum)
	if hum and hum.Health <= 0 then
		f, p = nil, false
	end
	if f ~= foguete or (f and p ~= piloto) then
		if foguete then
			saiu()
		end
		if f then
			entrou(f, p, hum)
		end
	end
	if not foguete or not piloto then
		return
	end
	local n = foguete.Nucleo
	if n.Anchored then
		return -- o servidor ainda não entregou o foguete
	end
	local mov = if controles then controles:GetMoveVector() else ZERO
	local sobe, desce = Voo.sobe or PainelDeVoo.sobe, Voo.desce or PainelDeVoo.desce
	local m = Viagem.mundo
	if esperaSoltar then
		esperaSoltar = sobe or mov.Magnitude > 0.3
		mov, sobe = ZERO, false
	end
	if Voo.rota and (Voo.rota.destruido or (Voo.rota == Mundos.buraco and not Mundos.buraco.aberto)) then
		Interface.avisar(Voo.rota.nome .. " não existe mais.")
		Voo.irPara(nil)
	end
	if Voo.rota then
		local mexeu = sobe or desce or mov.Magnitude > 0.3
		soltou = soltou or not mexeu
		if m == Voo.rota then
			Voo.irPara(nil) -- chegou: agora é só pousar
		elseif mexeu and soltou then
			Voo.irPara(nil)
			Interface.avisar("Piloto automático desligado.")
		else
			mov, sobe, desce = ZERO, true, false
		end
	end
	if m then
		noAr(dt, n, m, mov, sobe, desce)
	else
		noEspaco(dt, raiz.Position, mov, sobe, desce)
	end
	n.Motor.VectorVelocity = vel
	n.Leme.CFrame = orientar(nariz)
	if not n.Motor.Enabled then
		n.Motor.Enabled, n.Leme.Enabled = true, true
	end
end

------------------------------------------------------------------ fogo e barulho de todos os foguetes

local motores = {} -- [foguete] = { fogos, fumaca, luz, ronco, p }

local function motorDe(f)
	local x = motores[f]
	if not x then
		local n = f:FindFirstChild("Nucleo")
		local bocal = f:FindFirstChild("Bocal")
		local chama = bocal and bocal:FindFirstChild("Chama")
		local fumaca, luz = chama and chama:FindFirstChild("Fumaca"), chama and chama:FindFirstChild("Clarao")
		if not n or not n:FindFirstChild("Ronco") or not fumaca or not luz then
			return nil -- ainda está chegando do servidor
		end
		x = { fogos = {}, nucleo = n, fumaca = fumaca, luz = luz, ronco = n.Ronco, p = 0 }
		for _, d in f:GetDescendants() do
			if d.Name == "Fogo" then
				table.insert(x.fogos, d)
			end
		end
		motores[f] = x
		f.Destroying:Once(function()
			motores[f] = nil
		end)
	end
	return x
end

local function acender(dt)
	for _, f in workspace.Foguetes:GetChildren() do
		local x = motorDe(f)
		if x then
			local v = x.nucleo.AssemblyLinearVelocity
			local alvo
			if Universo.escondido(f) then
				-- foguete que está em outro lugar do universo: some daqui, e o fogo também
				alvo = 0
			elseif f == foguete and piloto then
				alvo = Voo.potencia
			elseif x.nucleo.Anchored then
				alvo = 0
			else
				-- foguete dos outros: adivinha pela velocidade
				alvo = if v.Magnitude < 1.5 then 0 elseif v.Y > 5 or v.Magnitude > 300 then 1 else 0.6
			end
			x.p += (alvo - x.p) * math.min(dt * 5, 1)
			local aceso = x.p > 0.06
			for _, e in x.fogos do
				e.Enabled = aceso
				e.TimeScale = 0.55 + 0.45 * x.p
			end
			x.luz.Enabled = aceso
			x.luz.Brightness = x.p * 1.3
			local mundo, altura = Mundos.em(x.nucleo.Position)
			x.fumaca.Enabled = aceso and x.p > 0.4 and mundo ~= nil and altura < 260
			if aceso and not x.ronco.Playing then
				x.ronco:Play()
			elseif not aceso and x.ronco.Playing then
				x.ronco:Stop()
			end
			x.ronco.Volume = x.p * 0.9
			x.ronco.PlaybackSpeed = 0.8 + x.p * 0.5
		end
	end
end

------------------------------------------------------------------ painel

-- gira a câmera aos poucos até o destino ficar no meio da tela
local function mostrarDestino(dir, dt)
	local cam = workspace.CurrentCamera.CFrame
	local olho = cam.LookVector
	if olho:Dot(dir) < -0.95 then
		olho += cam.RightVector * 0.3 -- está bem de costas: escolhe um lado para girar
	end
	dir = (CFrame.lookAlong(ZERO, dir) * CFrame.Angles(math.rad(-4), 0, 0)).LookVector
	Viagem.olhar(olho:Lerp(dir, 1 - math.exp(-3 * dt)).Unit)
end

local tLento, tAlarme = 0, 0

local function painel(dt)
	acender(dt)
	local _, hum, raiz = Viagem.corpo()
	if not raiz then
		return
	end
	local agora = os.clock()
	local m, pos = Viagem.mundo, raiz.Position
	local calor = not m and not Mundos.sol.destruido and (pos - Mundos.sol.centro).Magnitude / Mundos.sol.raio < 2.1
	-- o buraco já puxa mais forte do que dá para ignorar
	local puxado = not m and Mundos.atracao(pos).Magnitude > 150
	if foguete then
		local recado
		if calor then
			recado = "Calor demais! Afaste-se do Sol"
		elseif puxado then
			recado = "O buraco negro está puxando você!"
		elseif piloto and Universo.longe() then
			recado = Universo.recado()
		elseif Voo.rota then
			recado = "Automático: " .. Voo.rota.nome
		elseif piloto and m and pousado then
			recado = "Pousado"
		elseif piloto and not m then
			recado = "Mire num planeta e vá"
		end
		if piloto and Voo.rota and not m and agora > viraDe and agora < viraAte then
			mostrarDestino(caminho(pos, Voo.rota), dt)
		end
		PainelDeVoo.numeros({ mundo = m, altura = if m then foguete:GetPivot().Position.Y - m.solo.Y - 1.1 else 0, vel = if pousado and piloto then 0 else foguete.Nucleo.AssemblyLinearVelocity.Magnitude, recado = recado, perigo = calor or puxado })
		if piloto and Voo.potencia > 0.6 and m then
			-- o foguete treme, mais forte perto do chão
			Efeitos.tremer(workspace.CurrentCamera.CFrame.Position, dt * (if Viagem.altura < 300 then 2.2 else 1.1), 10)
		end
	end
	if calor then
		Efeitos.tremer(workspace.CurrentCamera.CFrame.Position, dt * 2, 10)
		if agora > tAlarme and hum.Health > 0 then
			tAlarme = agora + 1.6
			Efeitos.tocar("alarme")
			if not foguete then
				Interface.avisar("Calor demais! Afaste-se do Sol")
			end
		end
	elseif puxado then
		Efeitos.tremer(workspace.CurrentCamera.CFrame.Position, dt * 2, 10)
		if agora > tAlarme and hum.Health > 0 then
			tAlarme = agora + 1.6
			Efeitos.tocar("alarme")
		end
	end
	if agora > tLento then
		tLento = agora + 0.2
		PainelDeVoo.distancias(pos + Universo.desvio(), m, m == nil and not Universo.longe())
		local p = m == Mundos.terra and not foguete and workspace.Mapa.Lancamento.OndeNasce.Position
		local d = p and (p - pos).Magnitude
		PainelDeVoo.foguete(if d and d > 26 then d else nil)
	end
end

function Voo.iniciar()
	-- o mesmo controle que move o personagem (teclado, analógico ou toque)
	task.spawn(function()
		local ok, modulo = pcall(function()
			return require(eu:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule"))
		end)
		controles = ok and modulo:GetControls()
	end)
	workspace:WaitForChild("Foguetes")
	workspace:WaitForChild("Mapa"):WaitForChild("Lancamento"):WaitForChild("OndeNasce")
	PainelDeVoo.aoEscolher = Voo.irPara
	PainelDeVoo.aoSair = Voo.tecla
	-- com a placa "Entrar" na tela, a tecla F é dela
	local vistos = 0
	ProximityPromptService.PromptShown:Connect(function()
		vistos += 1
		Voo.perto = true
	end)
	ProximityPromptService.PromptHidden:Connect(function()
		vistos = math.max(vistos - 1, 0)
		Voo.perto = vistos > 0
	end)
	RunService.PreSimulation:Connect(passo)
	RunService.Heartbeat:Connect(painel)
	RunService:BindToRenderStep("FocoDoFoguete", Enum.RenderPriority.Camera.Value - 1, focar)
end

return Voo
