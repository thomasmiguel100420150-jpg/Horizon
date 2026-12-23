-- ServerScriptService > Principal
-- Liga tudo: entrada e saída de players, mineração e lojas. O cliente só pede; quem decide é aqui.

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Universo = require(ReplicatedStorage:WaitForChild("Universo"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Dados = require(script.Parent:WaitForChild("Dados"))
local Planetas = require(script.Parent:WaitForChild("Planetas"))
local Naves = require(script.Parent:WaitForChild("Naves"))

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local acao = remotes:WaitForChild("Acao") :: RemoteEvent
local minerar = remotes:WaitForChild("Minerar") :: RemoteEvent
local avisar = remotes:WaitForChild("Aviso") :: RemoteEvent

local anuncio = remotes:WaitForChild("Anuncio") :: RemoteEvent

local NO_STUDIO = RunService:IsStudio()
local ultimaAcao: { [Player]: number } = {}
local ultimoTiro: { [Player]: number } = {}

local function avisarErro(player: Player, texto: string)
	avisar:FireClient(player, "erro", texto)
end

------------------------------------------------------------------ Mineração
minerar.OnServerEvent:Connect(function(player: Player, alvo: unknown)
	local agora = os.clock()
	if agora - (ultimoTiro[player] or -math.huge) < Config.Mineracao.Intervalo * 0.85 then
		return
	end
	if not Planetas.ehMinerio(alvo) then
		return
	end
	local modelo = alvo :: Model
	local estado = Dados.pegar(player)
	local personagem = player.Character
	local raiz = personagem and personagem:FindFirstChild("HumanoidRootPart") :: BasePart?
	if not estado or not personagem or not raiz or not personagem:FindFirstChild("Laser") then
		return
	end
	if (modelo:GetPivot().Position - raiz.Position).Magnitude > Config.Mineracao.Alcance + 4 then
		return
	end
	ultimoTiro[player] = agora

	local livre = Calculos.capacidade(estado) - Calculos.contar(estado.carga)
	if livre <= 0 then
		avisar:FireClient(player, "cheia", "Mochila cheia! Leva pra máquina da nave.")
		return
	end
	local vida = (modelo:GetAttribute("Vida") :: number) - Calculos.dano(estado)
	if vida > 0 then
		modelo:SetAttribute("Vida", vida)
		return
	end
	local id = modelo:GetAttribute("Minerio") :: string
	local ganho = math.min(modelo:GetAttribute("Quantidade") :: number, livre)
	Planetas.quebrarMinerio(modelo)
	estado.carga[id] = (estado.carga[id] or 0) + ganho
	Dados.passo(player, 4)
	if Calculos.contar(estado.carga) >= 10 then
		Dados.passo(player, 5)
	end
	Dados.mudou(player)
	avisar:FireClient(player, "minerio", `+{ganho} {Config.Minerios[id].nome}`, id)
end)

------------------------------------------------------------------ Relíquias
Planetas.aoPegarReliquia = function(player: Player, planeta): boolean
	local estado = Dados.pegar(player)
	if not estado then
		return false
	end
	estado.reliquias[planeta.id] = (estado.reliquias[planeta.id] or 0) + 1
	local nova = not estado.descobertas[planeta.id]
	estado.descobertas[planeta.id] = true
	Dados.mudou(player)
	Naves.atualizarTela(player)
	avisar:FireClient(player, "reliquia", `{planeta.reliquia[2]} {planeta.reliquia[1]}` .. (if nova then "  (+2% em toda venda!)" else ""))
	if nova then
		anuncio:FireAllClients(`{planeta.reliquia[2]} {player.DisplayName} achou {planeta.reliquia[1]} em {planeta.nome}!`)
	end
	return true
end

------------------------------------------------------------------ Robux
local function entregarPasse(player: Player, id: string)
	local estado = Dados.pegar(player)
	if estado then
		estado.passes[id] = true
		Dados.mudou(player)
		Naves.atualizarTela(player)
	end
end

local function pedirRobux(player: Player, item, entregarTeste: () -> ())
	local id = item.passe or item.produto
	if id == 0 then
		if NO_STUDIO then
			entregarTeste()
			avisar:FireClient(player, "compra", item.nome .. " liberado (teste no Studio)")
		else
			avisarErro(player, "Essa compra ainda não foi configurada pelo dono do jogo.")
		end
	elseif item.passe then
		MarketplaceService:PromptGamePassPurchase(player, id)
	else
		MarketplaceService:PromptProductPurchase(player, id)
	end
end

local itensComPasse = {}
for _, lista in { Config.Passes, Config.Naves } :: { any } do
	for _, item in lista do
		if item.passe and item.passe ~= 0 then
			table.insert(itensComPasse, item)
		end
	end
end

MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player: Player, passe: number, comprou: boolean)
	if not comprou then
		return
	end
	for _, item in itensComPasse do
		if item.passe == passe then
			entregarPasse(player, item.id)
			avisar:FireClient(player, "compra", item.nome .. " é seu! Valeu!")
		end
	end
end)

MarketplaceService.ProcessReceipt = function(recibo)
	local player = Players:GetPlayerByUserId(recibo.PlayerId)
	local estado = player and Dados.pegar(player)
	if not player or not estado then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local pacote
	for _, p in Config.PacotesDeDinheiro do
		if p.produto == recibo.ProductId then
			pacote = p
		end
	end
	if not pacote then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if not table.find(estado.recibos, recibo.PurchaseId) then
		table.insert(estado.recibos, recibo.PurchaseId)
		if #estado.recibos > 40 then
			table.remove(estado.recibos, 1)
		end
		estado.dinheiro += pacote.dinheiro
		Dados.mudou(player)
		avisar:FireClient(player, "venda", `+{Calculos.dinheiro(pacote.dinheiro)}`)
	end
	-- Só confirma pro Roblox depois de salvo. Se falhar, ele tenta de novo e o recibo evita pagar duas vezes.
	return if Dados.salvar(player) then Enum.ProductPurchaseDecision.PurchaseGranted else Enum.ProductPurchaseDecision.NotProcessedYet
end

------------------------------------------------------------------ Pedidos da tela
local acoes = {}

function acoes.Pronto(player: Player)
	Dados.mudou(player)
end

function acoes.ComprarNave(player: Player, id: string)
	local estado, nave = Dados.pegar(player), Universo.NavePorId[id]
	if not nave or Calculos.temNave(estado, id) then
		return
	end
	if not nave.preco then
		pedirRobux(player, nave, function()
			entregarPasse(player, id)
		end)
	elseif estado.dinheiro < nave.preco then
		avisarErro(player, `Falta {Calculos.dinheiro(nave.preco - estado.dinheiro)} pra essa nave.`)
	else
		estado.dinheiro -= nave.preco
		estado.naves[id] = true
		Dados.mudou(player)
		avisar:FireClient(player, "compra", nave.nome .. " comprada! Aperta USAR.")
		anuncio:FireAllClients(`🚀 {player.DisplayName} comprou a nave {nave.nome}!`)
	end
end

function acoes.UsarNave(player: Player, id: string)
	local estado = Dados.pegar(player)
	if not Calculos.temNave(estado, id) or estado.nave == id then
		return
	end
	local antes = estado.nave
	estado.nave = id
	if Naves.trocar(player) then
		Dados.mudou(player)
		avisar:FireClient(player, "compra", Universo.NavePorId[id].nome .. " pronta pra decolar!")
	else
		estado.nave = antes
		avisarErro(player, "Sai do banco do piloto pra trocar de nave.")
	end
end

function acoes.ComprarPasse(player: Player, id: string)
	local passe = Universo.PassePorId[id]
	if passe and not Dados.pegar(player).passes[id] then
		pedirRobux(player, passe, function()
			entregarPasse(player, id)
		end)
	end
end

function acoes.ComprarDinheiro(player: Player, id: string)
	local pacote = Universo.PacotePorId[id]
	if pacote then
		pedirRobux(player, pacote, function()
			Dados.pegar(player).dinheiro += pacote.dinheiro
			Dados.mudou(player)
		end)
	end
end

function acoes.Melhorar(player: Player, tipo: string)
	if not Config.Melhorias[tipo] then
		return
	end
	local estado = Dados.pegar(player)
	local preco = Calculos.precoMelhoria(tipo, estado[tipo])
	if not preco then
		return
	elseif estado.dinheiro < preco then
		avisarErro(player, `Falta {Calculos.dinheiro(preco - estado.dinheiro)} pra melhorar.`)
		return
	end
	estado.dinheiro -= preco
	estado[tipo] += 1
	Dados.mudou(player)
	avisar:FireClient(player, "compra", `{Config.Melhorias[tipo].nome} no nível {estado[tipo]}!`)
	if estado.tutorial == #Config.Tutorial and Dados.passo(player, #Config.Tutorial) then
		estado.dinheiro += Config.PremioTutorial
		avisar:FireClient(player, "venda", `Tutorial completo! +{Calculos.dinheiro(Config.PremioTutorial)}`)
	end
end

function acoes.PegarDiario(player: Player)
	local estado = Dados.pegar(player)
	local dia, pode = Calculos.diario(estado)
	if not pode then
		avisarErro(player, "Você já pegou o de hoje. Volta amanhã!")
		return
	end
	local premio = Config.Diario[dia] * Calculos.escala(estado)
	estado.diario = { dia = Calculos.hoje(), seguidos = dia }
	estado.dinheiro += premio
	Dados.mudou(player)
	avisar:FireClient(player, "venda", `Dia {dia}: +{Calculos.dinheiro(premio)}`)
end

function acoes.PegarPresente(player: Player, qual: string)
	local estado = Dados.pegar(player)
	Dados.acertarDia(estado)
	local numero = tonumber(qual)
	if not numero or not Calculos.presentePronto(estado, numero) then
		Dados.mudou(player)
		return
	end
	estado.presentes.pegos[tostring(numero)] = true
	local premio = Config.Presentes[numero].dinheiro * Calculos.escala(estado)
	estado.dinheiro += premio
	Dados.mudou(player)
	avisar:FireClient(player, "venda", `🎁 +{Calculos.dinheiro(premio)}`)
end

function acoes.Renascer(player: Player)
	local estado = Dados.pegar(player)
	local preco = Calculos.precoRenascer(estado)
	if estado.dinheiro < preco then
		avisarErro(player, `Falta {Calculos.dinheiro(preco - estado.dinheiro)} pra renascer.`)
		return
	end
	-- Volta pra nave inicial, a não ser que a atual seja paga com Robux
	local antes, frota = estado.nave, estado.naves
	estado.naves = {}
	if not Calculos.temNave(estado, estado.nave) then
		estado.nave = Config.NaveInicial
	end
	if not Naves.trocar(player) then
		estado.nave, estado.naves = antes, frota
		avisarErro(player, "Sai do banco do piloto pra renascer.")
		return
	end
	estado.renascimentos += 1
	estado.dinheiro, estado.laser, estado.mochila = 0, 1, 1
	estado.carga, estado.maquina = {}, {}
	Dados.mudou(player)
	Naves.atualizarTela(player)
	avisar:FireClient(player, "reliquia", `🌟 Renascimento {estado.renascimentos}! Venda +{estado.renascimentos * Config.Renascimento.bonus * 100}%`)
	anuncio:FireAllClients(`🌟 {player.DisplayName} renasceu pela {estado.renascimentos}ª vez!`)
end

function acoes.VenderReliquia(player: Player, id: string)
	local estado, planeta = Dados.pegar(player), Universo.PorId[id]
	local tem = planeta and estado.reliquias[id] or 0
	if tem <= 0 then
		return
	end
	estado.reliquias[id] = if tem > 1 then tem - 1 else nil
	local valor = planeta.reliquia[3] * (if estado.passes.DobroDinheiro then 2 else 1)
	estado.dinheiro += valor
	Dados.mudou(player)
	avisar:FireClient(player, "venda", `+{Calculos.dinheiro(valor)}`)
end

function acoes.Viajar(player: Player, id: string)
	Naves.viajar(player, id)
end

function acoes.SairDaNave(player: Player)
	Naves.sair(player)
end

function acoes.VoltarPraNave(player: Player)
	Naves.voltarPraNave(player)
end

acao.OnServerEvent:Connect(function(player: Player, nome: unknown, alvo: unknown)
	local agora = os.clock()
	local funcao = typeof(nome) == "string" and acoes[nome]
	if not funcao or agora - (ultimaAcao[player] or -math.huge) < 0.15 then
		return
	end
	if (alvo ~= nil and typeof(alvo) ~= "string") or not Dados.pegar(player) then
		return
	end
	ultimaAcao[player] = agora
	funcao(player, alvo or "")
end)

------------------------------------------------------------------ Entrada e saída
local entrou: { [Player]: boolean } = {}

local function aoEntrar(player: Player)
	if entrou[player] then
		return
	end
	entrou[player] = true
	if not Dados.carregar(player) then
		return
	end
	Naves.criar(player)
	Dados.mudou(player)
	for _, item in itensComPasse do
		task.spawn(function()
			local ok, tem = pcall(MarketplaceService.UserOwnsGamePassAsync, MarketplaceService, player.UserId, item.passe)
			if ok and tem then
				entregarPasse(player, item.id)
			end
		end)
	end
	-- Se a nave salva era de um passe que ele não tem mais, volta pra inicial
	task.delay(8, function()
		local estado = Dados.pegar(player)
		if estado and not Calculos.temNave(estado, estado.nave) then
			estado.nave = Config.NaveInicial
			Naves.trocar(player)
			Dados.mudou(player)
		end
	end)
end

Players.PlayerAdded:Connect(aoEntrar)
for _, player in Players:GetPlayers() do
	task.spawn(aoEntrar, player)
end

Players.PlayerRemoving:Connect(function(player: Player)
	Naves.remover(player)
	Dados.sair(player)
	ultimaAcao[player], ultimoTiro[player], entrou[player] = nil, nil, nil
end)

game:BindToClose(function()
	Dados.salvarTodos()
	Dados.esperarSalvar()
end)

task.spawn(Naves.vigiar)
while true do
	task.wait(150)
	Dados.salvarTodos()
end
