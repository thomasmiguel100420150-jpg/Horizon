-- ServerScriptService > Ovos
-- Ovos nos ninhos, as batidas e o sorteio do bicho.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Dados = require(script.Parent:WaitForChild("Dados"))
local Carga = require(script.Parent:WaitForChild("Carga"))
local Guardioes = require(script.Parent:WaitForChild("Guardioes"))

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local avisar = remotes:WaitForChild("Aviso") :: RemoteEvent
local anuncio = remotes:WaitForChild("Anuncio") :: RemoteEvent
local efeito = remotes:WaitForChild("Efeito") :: RemoteEvent

local pasta = Instance.new("Folder")
pasta.Name = "Ovos"
pasta.Parent = workspace

local Ovos = {}
local sorteio = Random.new()
local RESERVA = 5 -- segundos em que o ovo continua sendo de quem começou a bater

local function criar(zona: number, ninho: number)
	local dados = Config.Zonas[zona]
	local modelo = Instance.new("Model")
	modelo.Name = "Ovo"
	modelo.ModelStreamingMode = Enum.ModelStreamingMode.Atomic
	local pe = Mapa.ninho(zona, ninho)
	local function bola(tamanho: Vector3, onde: Vector3, cor: Color3): Part
		local p = Instance.new("Part")
		p.Size = tamanho
		p.CFrame = CFrame.new(pe + onde)
		p.Color = cor
		p.Material = Enum.Material.SmoothPlastic
		p.Anchored = true
		p.CastShadow = false
		p.CanTouch = false
		local malha = Instance.new("SpecialMesh")
		malha.MeshType = Enum.MeshType.Sphere
		malha.Parent = p
		p.Parent = modelo
		return p
	end
	local casca = bola(Vector3.new(5, 6.4, 5), Vector3.new(0, 4, 0), dados.ovo)
	casca.Name = "Casca"
	modelo.PrimaryPart = casca
	for _, p in { Vector3.new(1.5, 4.8, 1.3), Vector3.new(-1.7, 3.4, 1.1), Vector3.new(0.4, 5, -1.7) } do
		local pinta = bola(Vector3.new(1.5, 1.8, 1.5), p, dados.pinta)
		pinta.CanCollide = false
		pinta.CanQuery = false
	end
	modelo:SetAttribute("Zona", zona)
	modelo:SetAttribute("Ninho", ninho)
	modelo:SetAttribute("Vida", dados.vida)
	modelo:SetAttribute("VidaMaxima", dados.vida)
	modelo.Parent = pasta
end

function Ovos.sortear(zona: number, sorte: number): any
	local n = sorteio:NextNumber(0, 100)
	local bicho = Config.Zonas[zona].bichos[1]
	for raridade, dados in Config.Raridades do
		n -= dados.chance
		if n <= 0 then
			bicho = Config.Zonas[zona].bichos[raridade]
			break
		end
	end
	for _, id in Config.OrdemMutacoes do
		if sorteio:NextNumber() < Config.Mutacoes[id].chance * sorte then
			return { id = bicho.id, mut = id }
		end
	end
	return { id = bicho.id }
end

function Ovos.eh(coisa: unknown): boolean
	return typeof(coisa) == "Instance" and coisa.Parent == pasta
end

function Ovos.bater(player: Player, ovo: Model, raiz: BasePart)
	local e = Dados.pegar(player)
	if (ovo:GetPivot().Position - raiz.Position).Magnitude > Config.Martelo.Alcance + 4 then
		return
	end
	if Carga.Todos[player] then
		avisar:FireClient(player, "erro", "Leva esse bicho pra base primeiro!")
		return
	end
	local zona = ovo:GetAttribute("Zona") :: number
	if e.velocidade < Config.Zonas[zona].velocidade then
		return
	end
	local agora = os.clock()
	local dono = ovo:GetAttribute("Batendo")
	if dono and dono ~= player.UserId and agora < (ovo:GetAttribute("BatendoAte") or 0) then
		avisar:FireClient(player, "erro", "Outra pessoa está quebrando este ovo.")
		return
	end
	ovo:SetAttribute("Batendo", player.UserId)
	ovo:SetAttribute("BatendoAte", agora + RESERVA)
	Dados.passo(player, 1)
	local vida = (ovo:GetAttribute("Vida") :: number) - Calculos.dano(e)
	if vida > 0 then
		ovo:SetAttribute("Vida", vida)
		return
	end

	local ninho = ovo:GetAttribute("Ninho") :: number
	local lugar = ovo:GetPivot().Position
	ovo:Destroy()
	task.delay(Config.OvoRenasce, criar, zona, ninho)
	local sorte = (if workspace:GetAttribute("Evento") then Config.Evento.sorte else 1) * (if e.passes.Sorte then 2 else 1) * (if Mapa.ninhoDourado(ninho) then Config.SorteNinhoDourado else 1)
	local bicho = Ovos.sortear(zona, sorte)
	if not Carga.pegar(player, bicho, "ninho", zona) then
		return
	end
	Guardioes.acordar(zona, e.tutorial <= 3)
	Dados.passo(player, 2)
	efeito:FireAllClients("quebra", lugar, Config.Zonas[zona].ovo)
	local dados = Mapa.PorId[bicho.id]
	local poder = Config.Poderes[dados.poder]
	avisar:FireClient(player, "nasceu", `{Calculos.nomeDoBicho(bicho)}!  {poder.icone} {poder.nome}`, bicho.mut or tostring(dados.raridade))
	if dados.raridade == #Config.Raridades or (bicho.mut and bicho.mut ~= "Ouro") then
		anuncio:FireAllClients(`🥚 {player.DisplayName} achou {Calculos.nomeDoBicho(bicho)} ({Config.Raridades[dados.raridade].nome})!`)
	end
end

function Ovos.iniciar()
	for zona in Config.Zonas do
		for ninho = 1, Config.OvosPorZona do
			criar(zona, ninho)
		end
	end
end

return Ovos
