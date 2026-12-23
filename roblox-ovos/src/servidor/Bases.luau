-- ServerScriptService > Bases
-- Dá uma base pra cada player, mostra os bichos, vende, tranca e deixa roubar.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Bichos = require(ReplicatedStorage:WaitForChild("Bichos"))
local Dados = require(script.Parent:WaitForChild("Dados"))
local Carga = require(script.Parent:WaitForChild("Carga"))

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local avisar = remotes:WaitForChild("Aviso") :: RemoteEvent
local anuncio = remotes:WaitForChild("Anuncio") :: RemoteEvent
local pastaBases = workspace:WaitForChild("Bases")

local pasta = Instance.new("Folder")
pasta.Name = "BichosDasBases"
pasta.Parent = workspace

local Bases = {}
local numeroDe: { [Player]: number } = {}
local desenhos: { [number]: { [number]: { chave: string, modelo: Model } } } = {}

function Bases.numero(player: Player): number?
	return numeroDe[player]
end

function Bases.dono(numero: number): Player?
	for player, n in numeroDe do
		if n == numero then
			return player
		end
	end
	return nil
end

function Bases.modelo(numero: number): any
	return pastaBases:WaitForChild("Base" .. numero)
end

function Bases.trancada(numero: number): boolean
	return (Bases.modelo(numero):GetAttribute("TrancaAte") or 0) > workspace:GetServerTimeNow()
end

function Bases.protegido(player: Player): boolean
	local e = Dados.pegar(player)
	return e ~= nil and Dados.jogado(e) < Config.NovatoProtegido
end

local function vender(player: Player, bicho)
	local e = Dados.pegar(player)
	local onde = table.find(e.bichos, bicho)
	if not onde or bicho.fora then
		return
	end
	if #e.bichos <= 1 then
		avisar:FireClient(player, "erro", "Esse é seu único bicho, não vende não!")
		return
	end
	local preco = Calculos.precoVenda(bicho, e)
	table.remove(e.bichos, onde)
	e.dinheiro += preco
	Dados.mudou(player)
	Bases.desenhar(player)
	avisar:FireClient(player, "venda", `+{Calculos.dinheiro(preco)}`)
end

local function roubar(ladrao: Player, dono: Player, bicho)
	local e, numero = Dados.pegar(dono), numeroDe[dono]
	local raiz = Carga.raiz(ladrao)
	if not e or not numero or not raiz or not numeroDe[ladrao] or bicho.fora or not table.find(e.bichos, bicho) then
		return
	end
	if not Mapa.dentroDaBase(numero, raiz.Position) then
		return
	end
	local motivo = if Carga.Todos[ladrao] then "Você já está carregando um bicho!"
		elseif Bases.trancada(numero) then "Essa base está trancada!"
		elseif Bases.protegido(dono) then `{dono.DisplayName} é novato e está protegido.`
		elseif #e.bichos <= 1 then "Não dá pra levar o único bicho da pessoa."
		else nil
	if motivo then
		avisar:FireClient(ladrao, "erro", motivo)
		return
	end
	if Carga.pegar(ladrao, bicho, "roubo", nil, dono) then
		bicho.fora = true
		Dados.mudou(dono)
		Bases.desenhar(dono)
		avisar:FireClient(ladrao, "roubo", "Corre pra sua base antes que te peguem!")
		avisar:FireClient(dono, "alarme", `🚨 {ladrao.DisplayName} está levando {bicho.id}! Bate nele!`)
	end
end

-- Refaz só as vagas que mudaram
function Bases.desenhar(player: Player)
	local numero, e = numeroDe[player], Dados.pegar(player)
	if not numero or not e then
		return
	end
	local base = Bases.modelo(numero)
	local prontos = desenhos[numero]
	local vagas = Calculos.vagas(e)
	for vaga = 1, Config.VagasMaximo do
		local bicho = e.bichos[vaga]
		local piso = base["Vaga" .. vaga] :: BasePart
		piso.Color = if vaga <= vagas then Color3.new(1, 1, 1) else Color3.fromRGB(70, 74, 92)
		local chave = if bicho then `{bicho.id}|{bicho.mut}|{bicho.fora}|{math.floor(Calculos.rendaBase(bicho) * Calculos.multiplicador(e))}` else ""
		local antigo = prontos[vaga]
		if antigo and (antigo.chave ~= chave or (antigo :: any).bicho ~= bicho) then
			antigo.modelo:Destroy()
			prontos[vaga] = nil
			antigo = nil
		end
		if bicho and not antigo and not bicho.fora then
			local dados = Mapa.PorId[bicho.id]
			local raridade = Config.Raridades[dados.raridade]
			local modelo = Bichos.criar(bicho.id, bicho.mut)
			modelo.ModelStreamingMode = Enum.ModelStreamingMode.Atomic
			local corpo = modelo.PrimaryPart :: BasePart
			modelo:PivotTo(Mapa.vaga(numero, vaga) * CFrame.new(0, corpo.Position.Y - 0.1, 0))

			local placa = Instance.new("BillboardGui")
			placa.Name = "Placa"
			placa.Size = UDim2.fromScale(7, 2.6)
			placa.StudsOffsetWorldSpace = Vector3.new(0, 4.6 * raridade.tamanho, 0)
			placa.MaxDistance = 70
			placa.LightInfluence = 0
			for i, linha in {
				{ Calculos.nomeDoBicho(bicho), if bicho.mut then Config.Mutacoes[bicho.mut].cor else Color3.new(1, 1, 1) },
				{ raridade.nome, raridade.cor },
				{ Calculos.dinheiro(Calculos.rendaBase(bicho) * Calculos.multiplicador(e)) .. "/s", Color3.fromRGB(110, 255, 140) },
			} do
				local t = Instance.new("TextLabel")
				t.Size = UDim2.fromScale(1, 0.34)
				t.Position = UDim2.fromScale(0, (i - 1) * 0.33)
				t.BackgroundTransparency = 1
				t.Font = Enum.Font.FredokaOne
				t.TextScaled = true
				t.TextStrokeTransparency = 0
				t.TextColor3 = linha[2] :: Color3
				t.Text = linha[1] :: string
				t.Parent = placa
			end
			placa.Parent = corpo

			local prompt = Instance.new("ProximityPrompt")
			prompt.Name = "Mexer"
			prompt.ObjectText = Calculos.nomeDoBicho(bicho)
			prompt.ActionText = "Roubar" -- na tela do dono vira "Vender"
			prompt.HoldDuration = 1.2
			prompt.MaxActivationDistance = 8
			prompt.RequiresLineOfSight = false
			prompt:SetAttribute("Dono", player.UserId)
			prompt:SetAttribute("Preco", Calculos.precoVenda(bicho, e))
			prompt.Parent = corpo
			prompt.Triggered:Connect(function(quem: Player)
				if quem == player then
					vender(player, bicho)
				else
					roubar(quem, player, bicho)
				end
			end)
			modelo.Parent = pasta
			prontos[vaga] = { chave = chave, modelo = modelo, bicho = bicho } :: any
		end
	end
	base.Placa.Placa.Texto.Text = `{string.upper(player.DisplayName)}\n{Calculos.dinheiro(Calculos.renda(e))}/s`
end
Carga.aoDevolver = function(dono: Player)
	Dados.mudou(dono)
	Bases.desenhar(dono)
end

-- Chegou em casa com o bicho
function Bases.entregar(player: Player)
	local e = Dados.pegar(player)
	local c = Carga.tirar(player, true)
	if not c or not e then
		return
	end
	local bicho = { id = c.bicho.id, mut = c.bicho.mut }
	if c.origem == "roubo" then
		local vitima = Dados.pegar(c.dono)
		local onde = vitima and table.find(vitima.bichos, c.bicho)
		if not onde then
			return
		end
		table.remove(vitima.bichos, onde)
		Dados.mudou(c.dono)
		Bases.desenhar(c.dono)
		avisar:FireClient(c.dono, "alarme", `{player.DisplayName} levou seu {bicho.id}. Vai lá buscar!`)
		anuncio:FireAllClients(`😈 {player.DisplayName} roubou {Calculos.nomeDoBicho(bicho)} de {c.dono.DisplayName}!`)
	end

	local novo = not e.descobertas[bicho.id]
	e.descobertas[bicho.id] = true
	local frase = Calculos.nomeDoBicho(bicho) .. (if novo then " é novo na coleção!  +3% de renda" else " é seu!")
	if #e.bichos < Calculos.vagas(e) then
		table.insert(e.bichos, bicho)
	else
		-- Base cheia: fica com os melhores e vende o mais fraco sozinho
		local pior, menor = 0, Calculos.rendaBase(bicho)
		for i, outro in e.bichos do
			if not outro.fora and Calculos.rendaBase(outro) < menor then
				pior, menor = i, Calculos.rendaBase(outro)
			end
		end
		local vendido = if pior > 0 then e.bichos[pior] else bicho
		local preco = Calculos.precoVenda(vendido, e)
		e.dinheiro += preco
		if pior > 0 then
			e.bichos[pior] = bicho
		end
		frase = `Base cheia! {vendido.id} vendido por {Calculos.dinheiro(preco)}`
	end
	Dados.passo(player, 3)
	Dados.passo(player, 6)
	Dados.mudou(player)
	Bases.desenhar(player)
	avisar:FireClient(player, "entrega", frase)
end

local function trancar(player: Player)
	local numero = numeroDe[player] :: number
	local base = Bases.modelo(numero)
	local agora = workspace:GetServerTimeNow()
	local livre = base:GetAttribute("LivreEm") or 0
	if agora < livre then
		avisar:FireClient(player, "erro", `Tranca de novo em {math.ceil(livre - agora)}s`)
		return
	end
	base:SetAttribute("LivreEm", agora + Config.TrancaDura + Config.TrancaEspera)
	base:SetAttribute("TrancaAte", agora + Config.TrancaDura)
	base.Escudo.Transparency = 0.2
	base.Escudo.CanCollide = true
	-- Põe pra fora quem estava dentro
	for _, outro in Players:GetPlayers() do
		local raiz = Carga.raiz(outro)
		if outro ~= player and raiz and Mapa.dentroDaBase(numero, raiz.Position) then
			(raiz.Parent :: Model):PivotTo(Mapa.base(numero) * CFrame.new(0, 3.5, -Config.Mapa.LadoBase / 2 - 10))
		end
	end
	if Dados.passo(player, #Config.Tutorial) then
		Dados.pegar(player).dinheiro += Config.PremioTutorial
		avisar:FireClient(player, "venda", `Tutorial completo! +{Calculos.dinheiro(Config.PremioTutorial)}`)
	end
	avisar:FireClient(player, "compra", `Base trancada por {Config.TrancaDura}s 🛡️`)
	task.delay(Config.TrancaDura, function()
		if not Bases.trancada(numero) then
			base.Escudo.Transparency = 1
			base.Escudo.CanCollide = false
		end
	end)
end

function Bases.ocupar(player: Player): boolean
	for numero = 1, Config.Mapa.Bases do
		if not Bases.dono(numero) then
			numeroDe[player] = numero
			desenhos[numero] = {}
			player:SetAttribute("Base", numero)
			Bases.modelo(numero):SetAttribute("Dono", player.UserId)
			Bases.desenhar(player)
			return true
		end
	end
	return false
end

function Bases.liberar(player: Player)
	local numero = numeroDe[player]
	if not numero then
		return
	end
	-- Quem estava levando um bicho deste player fica sem ele (o bicho é salvo com o dono)
	for ladrao, c in table.clone(Carga.Todos) do
		if c.dono == player then
			Carga.tirar(ladrao)
			avisar:FireClient(ladrao, "erro", "O dono saiu do jogo e o bicho voltou pra ele.")
		end
	end
	numeroDe[player] = nil
	for _, d in desenhos[numero] do
		d.modelo:Destroy()
	end
	desenhos[numero] = nil
	local base = Bases.modelo(numero)
	base:SetAttribute("Dono", nil)
	base:SetAttribute("TrancaAte", nil)
	base:SetAttribute("LivreEm", nil)
	base.Escudo.Transparency = 1
	base.Escudo.CanCollide = false
	base.Placa.Placa.Texto.Text = "BASE LIVRE"
	base.Tapete.Placa.Texto.Text = "$0"
end

for numero = 1, Config.Mapa.Bases do
	Bases.modelo(numero).Trancar.Trancar.Triggered:Connect(function(quem: Player)
		if numeroDe[quem] == numero then
			trancar(quem)
		else
			avisar:FireClient(quem, "erro", "Só o dono tranca esta base.")
		end
	end)
end

return Bases
