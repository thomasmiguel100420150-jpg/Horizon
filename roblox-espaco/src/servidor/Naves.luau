-- ServerScriptService > Naves
-- Cria a nave de cada player, cuida de pilotar, pousar, viajar e da máquina de vender.

local PhysicsService = game:GetService("PhysicsService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Universo = require(ReplicatedStorage:WaitForChild("Universo"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Dados = require(script.Parent:WaitForChild("Dados"))
local Planetas = require(script.Parent:WaitForChild("Planetas"))

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local avisar = remotes:WaitForChild("Aviso") :: RemoteEvent
local viagem = remotes:WaitForChild("Viagem") :: RemoteEvent
local modelos = ReplicatedStorage:WaitForChild("Naves")

local ALTURA = 4.6 -- do solo até o chão da nave

PhysicsService:RegisterCollisionGroup("Naves")
PhysicsService:CollisionGroupSetCollidable("Naves", "Naves", false)

local pasta = Instance.new("Folder")
pasta.Name = "NavesDosPlayers"
pasta.Parent = workspace

local Naves = {}
local naves: { [Player]: Model } = {}
local vagas: { [Player]: number } = {}
local viajando: { [Player]: boolean } = {}

local function raizDo(player: Player): BasePart?
	local personagem = player.Character
	return personagem and personagem:FindFirstChild("HumanoidRootPart") :: BasePart?
end

local function lugarDaVaga(player: Player): CFrame
	if not vagas[player] then
		local usadas = {}
		for _, numero in vagas do
			usadas[numero] = true
		end
		local livre = 1
		while usadas[livre] and livre < 8 do
			livre += 1
		end
		vagas[player] = livre
	end
	local vaga = workspace.Estacao.Vagas:WaitForChild("Vaga" .. vagas[player]) :: BasePart
	return CFrame.new(vaga.Position + Vector3.new(0, ALTURA + 0.2, 0)) * CFrame.Angles(0, math.rad(vaga:GetAttribute("Giro") :: number), 0)
end

local function emPe(cframe: CFrame): CFrame
	local frente = cframe.LookVector
	return CFrame.new(cframe.Position) * CFrame.Angles(0, math.atan2(-frente.X, -frente.Z), 0)
end

function Naves.atualizarTela(player: Player)
	local nave, estado = naves[player], Dados.pegar(player)
	if not nave or not estado then
		return
	end
	local quantos = Calculos.contar(estado.maquina)
	local texto = (nave :: any).Tela.Placa.Texto :: TextLabel
	texto.Text = if quantos == 0
		then "MÁQUINA VAZIA"
		else `{quantos} minérios\n{Calculos.dinheiro(Calculos.valorDosMinerios(estado.maquina, estado))}`
end

local function ficarParada(nave: Model, lugar: CFrame?)
	local raiz = nave.PrimaryPart :: BasePart
	local r = raiz :: any
	r.Empurrao.Enabled = false
	r.Giro.Enabled = false
	raiz.Anchored = true
	raiz.AssemblyLinearVelocity = Vector3.zero
	raiz.AssemblyAngularVelocity = Vector3.zero
	if lugar then
		nave:PivotTo(lugar)
	end
end

local function decolar(player: Player, nave: Model)
	local raiz = nave.PrimaryPart :: BasePart
	local r = raiz :: any
	r.Empurrao.VectorVelocity = Vector3.zero
	r.Giro.CFrame = raiz.CFrame.Rotation
	r.Empurrao.Enabled = true
	r.Giro.Enabled = true
	raiz.Anchored = false
	if raiz:CanSetNetworkOwnership() then
		raiz:SetNetworkOwner(player)
	end
	player:SetAttribute("Pilotando", true)
	Dados.passo(player, 1)
end

local function pousar(player: Player, nave: Model)
	local raiz = nave.PrimaryPart :: BasePart
	local filtro = RaycastParams.new()
	filtro.FilterType = Enum.RaycastFilterType.Exclude
	local ignorar: { Instance } = { pasta }
	for _, outro in Players:GetPlayers() do
		if outro.Character then
			table.insert(ignorar, outro.Character)
		end
	end
	filtro.FilterDescendantsInstances = ignorar

	local lugar = emPe(raiz.CFrame)
	local chao = workspace:Raycast(lugar.Position + Vector3.yAxis * 12, Vector3.yAxis * -130, filtro)
	if chao then
		lugar = lugar.Rotation + Vector3.new(lugar.X, chao.Position.Y + ALTURA, lugar.Z)
	end
	ficarParada(nave, lugar)
end

local function visitar(player: Player, planeta)
	local estado = Dados.pegar(player)
	if estado and not estado.visitados[planeta.id] then
		estado.visitados[planeta.id] = true
		local premio = Config.BonusDescoberta[planeta.indiceGalaxia]
		estado.dinheiro += premio
		Dados.mudou(player)
		avisar:FireClient(player, "descoberta", `Nova descoberta: {planeta.nome}!  +{Calculos.dinheiro(premio)}`)
	end
end

local function ligarNave(player: Player, nave: Model)
	local n = nave :: any
	local assento = n.Assento :: Seat

	n.Assento.Pilotar.Triggered:Connect(function(quem: Player)
		if quem ~= player then
			avisar:FireClient(quem, "erro", "Essa nave não é sua, mano!")
			return
		end
		local humanoid = quem.Character and quem.Character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 and not assento.Occupant then
			assento:Sit(humanoid)
		end
	end)

	assento:GetPropertyChangedSignal("Occupant"):Connect(function()
		if naves[player] ~= nave then
			return
		end
		local humanoid = assento.Occupant
		n.Assento.Pilotar.Enabled = humanoid == nil
		if humanoid then
			if Players:GetPlayerFromCharacter(humanoid.Parent) == player then
				decolar(player, nave)
			else
				humanoid.Sit = false
			end
		elseif player:GetAttribute("Pilotando") then
			player:SetAttribute("Pilotando", false)
			pousar(player, nave)
			task.wait(0.1)
			-- põe o piloto em pé atrás do banco
			local raiz = raizDo(player)
			local pessoa = raiz and (raiz.Parent :: Model):FindFirstChildOfClass("Humanoid")
			if raiz and pessoa and pessoa.Health > 0 and naves[player] == nave then
				(raiz.Parent :: Model):PivotTo(nave:GetPivot() * CFrame.new(0, 3.6, -3))
			end
		end
	end)

	n.Maquina.Depositar.Triggered:Connect(function(quem: Player)
		local estado = Dados.pegar(player)
		if quem ~= player then
			avisar:FireClient(quem, "erro", "Use a máquina da sua nave!")
		elseif estado then
			local quantos = Calculos.contar(estado.carga)
			if quantos == 0 then
				avisar:FireClient(player, "erro", "Sua mochila está vazia. Vai minerar!")
				return
			end
			for id, quantidade in estado.carga do
				estado.maquina[id] = (estado.maquina[id] or 0) + quantidade
			end
			estado.carga = {}
			Dados.passo(player, 6)
			Dados.mudou(player)
			Naves.atualizarTela(player)
			avisar:FireClient(player, "deposito", `{quantos} minérios na máquina. Aperta VENDER!`)
		end
	end)

	local function vender(quem: Player)
		local estado = Dados.pegar(player)
		if quem ~= player then
			avisar:FireClient(quem, "erro", "Só o dono da nave pode vender aqui!")
		elseif estado then
			local total = Calculos.valorDosMinerios(estado.maquina, estado)
			if total <= 0 then
				avisar:FireClient(player, "erro", if Calculos.contar(estado.carga) > 0
					then "Primeiro coloca os minérios na máquina!"
					else "A máquina está vazia. Vai minerar!")
				return
			end
			estado.maquina = {}
			estado.dinheiro += total
			Dados.passo(player, 7)
			Dados.mudou(player)
			Naves.atualizarTela(player)
			avisar:FireClient(player, "venda", `+{Calculos.dinheiro(total)}`)
		end
	end
	n.Botao.Vender.Triggered:Connect(vender)
	n.Botao.Clique.MouseClick:Connect(vender)
end

-- Cria (ou troca) a nave do player. Sem lugar, nasce na vaga dele na estação.
function Naves.criar(player: Player, lugar: CFrame?)
	local estado = Dados.pegar(player)
	if not estado then
		return
	end
	local antiga = naves[player]
	local nave = modelos:WaitForChild(estado.nave):Clone() :: Model
	nave.Name = tostring(player.UserId)
	local raiz = nave.PrimaryPart :: BasePart
	for _, p in nave:GetDescendants() do
		if p:IsA("BasePart") and p ~= raiz then
			local solda = Instance.new("Weld")
			solda.Part0 = raiz
			solda.Part1 = p
			solda.C0 = raiz.CFrame:ToObjectSpace(p.CFrame)
			solda.Parent = p
			p.Anchored = false
		end
	end
	raiz.Anchored = true
	nave:PivotTo(lugar or lugarDaVaga(player))
	naves[player] = nave
	if antiga then
		antiga:Destroy()
	end
	nave.Parent = pasta
	nave:AddPersistentPlayer(player)
	ligarNave(player, nave)
	Naves.atualizarTela(player)
end

function Naves.trocar(player: Player): boolean
	if player:GetAttribute("Pilotando") or viajando[player] then
		return false
	end
	local antiga = naves[player]
	Naves.criar(player, antiga and antiga:GetPivot())
	return true
end

function Naves.sair(player: Player)
	local nave = naves[player]
	local humanoid = nave and (nave :: any).Assento.Occupant
	if humanoid and not viajando[player] then
		humanoid.Sit = false
	end
end

function Naves.voltarPraNave(player: Player)
	local nave, raiz = naves[player], raizDo(player)
	if nave and raiz and not player:GetAttribute("Pilotando") then
		local humanoid = (raiz.Parent :: Model):FindFirstChildOfClass("Humanoid")
		if humanoid then
			humanoid.Sit = false
		end
		raiz.AssemblyLinearVelocity = Vector3.zero;
		(raiz.Parent :: Model):PivotTo(nave:GetPivot() * CFrame.new(0, 3.6, 6))
	end
end

local function teleportar(player: Player, nave: Model, destino: CFrame, nome: string)
	viajando[player] = true
	viagem:FireClient(player, nome)
	local raiz = nave.PrimaryPart :: BasePart
	raiz.Anchored = true
	pcall(function()
		player:RequestStreamAroundAsync(destino.Position, 3)
	end)
	task.wait(1.4)
	if nave.Parent then
		nave:PivotTo(destino)
		if (nave :: any).Assento.Occupant then
			decolar(player, nave)
		end
	end
	viajando[player] = nil
	viagem:FireClient(player, nil)
end

local function chegadaEm(planeta): CFrame
	local acima = planeta.polo + Vector3.new(0, 230, 260)
	return CFrame.lookAt(acima, planeta.polo)
end

function Naves.viajar(player: Player, idPlaneta: string)
	local estado, nave = Dados.pegar(player), naves[player]
	if not estado or not nave or viajando[player] then
		return
	end
	if not player:GetAttribute("Pilotando") then
		avisar:FireClient(player, "erro", "Senta no banco do piloto pra viajar!")
		return
	end
	if idPlaneta == "Estacao" then
		local alvo = Config.Estacao + Vector3.new(0, 90, 260)
		teleportar(player, nave, CFrame.lookAt(alvo, Config.Estacao), "Estação Horizonte")
		return
	end
	local planeta = Universo.PorId[idPlaneta]
	if not planeta then
		return
	end
	local salto = Universo.NavePorId[estado.nave].salto
	if planeta.galaxia.salto > salto then
		avisar:FireClient(player, "erro", `Precisa de uma nave com Hipersalto {planeta.galaxia.salto}!`)
		return
	end
	task.spawn(Planetas.ativar, planeta)
	Dados.passo(player, 2)
	teleportar(player, nave, chegadaEm(planeta), planeta.nome)
end

function Naves.remover(player: Player)
	local nave = naves[player]
	naves[player], vagas[player], viajando[player] = nil, nil, nil
	if nave then
		nave:Destroy()
	end
end

-- Quem cai no vazio volta pra dentro da própria nave
local function resgatar(player: Player, nave: Model, raiz: BasePart, distanciaDoPlaneta: number)
	local humanoid = (raiz.Parent :: Model):FindFirstChildOfClass("Humanoid")
	if not humanoid or humanoid.Health <= 0 or humanoid.SeatPart or viajando[player] then
		return
	end
	local daEstacao = raiz.Position - Config.Estacao
	local naEstacao = daEstacao.Magnitude < 170 and daEstacao.Y > -12
	local naNave = (raiz.Position - nave:GetPivot().Position).Magnitude < 60
	if distanciaDoPlaneta > 100 and not naEstacao and not naNave then
		Naves.voltarPraNave(player)
		avisar:FireClient(player, "erro", "Você saiu flutuando! Sua nave te resgatou.")
	end
end

-- Confere duas vezes por segundo quem chegou perto de planeta ou do buraco negro
function Naves.vigiar()
	while true do
		task.wait(0.5)
		for player, nave in naves do
			local posicao = nave:GetPivot().Position
			local planeta, altura = Universo.maisPerto(posicao)
			if altura < 1100 then
				task.spawn(Planetas.ativar, planeta)
			end
			local personagem = raizDo(player)
			if personagem then
				local perto, distancia = Universo.maisPerto(personagem.Position)
				if distancia < 90 then
					visitar(player, perto)
					if not player:GetAttribute("Pilotando") then
						Dados.passo(player, 3)
					end
				end
				resgatar(player, nave, personagem, distancia)
			end
			if player:GetAttribute("Pilotando") and not viajando[player] then
				for _, galaxia in Config.Galaxias do
					if galaxia.buracoNegro and (posicao - galaxia.buracoNegro).Magnitude < 420 then
						local sorteado = Universo.Planetas[math.random(#Universo.Planetas)]
						avisar:FireClient(player, "descoberta", "O buraco negro te cuspiu em " .. sorteado.nome .. "!")
						task.spawn(Planetas.ativar, sorteado)
						task.spawn(teleportar, player, nave, chegadaEm(sorteado), "???")
					end
				end
			end
		end
	end
end

return Naves
