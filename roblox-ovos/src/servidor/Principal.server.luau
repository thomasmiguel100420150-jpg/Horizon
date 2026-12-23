-- ServerScriptService > Principal
-- Liga tudo: entrada e saída, batidas, lojas, prêmios e o relógio do jogo. O cliente pede; quem decide é aqui.

local MarketplaceService = game:GetService("MarketplaceService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Dados = require(script.Parent:WaitForChild("Dados"))
local Carga = require(script.Parent:WaitForChild("Carga"))
local Bases = require(script.Parent:WaitForChild("Bases"))
local Ovos = require(script.Parent:WaitForChild("Ovos"))
local Guardioes = require(script.Parent:WaitForChild("Guardioes"))

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local acao = remotes:WaitForChild("Acao") :: RemoteEvent
local bater = remotes:WaitForChild("Bater") :: RemoteEvent
local avisar = remotes:WaitForChild("Aviso") :: RemoteEvent
local anuncio = remotes:WaitForChild("Anuncio") :: RemoteEvent
local efeito = remotes:WaitForChild("Efeito") :: RemoteEvent

local NO_STUDIO = RunService:IsStudio()
local ultimaAcao: { [Player]: number } = {}
local ultimaBatida: { [Player]: number } = {}
local ultimoGolpe: { [Player]: number } = {}
local rastro: { [Player]: { pos: Vector3, quando: number } } = {}

local function erro(player: Player, texto: string)
	avisar:FireClient(player, "erro", texto)
end

------------------------------------------------------------------ Bater em ovo ou em quem está fugindo
local function baterEmPlayer(player: Player, alvo: Player, raiz: BasePart)
	local agora = os.clock()
	local c, corpo = Carga.Todos[alvo], Carga.raiz(alvo)
	if not c or not corpo or alvo == player or agora - (ultimoGolpe[player] or -math.huge) < Config.Martelo.EsperaPlayer then
		return
	end
	if (corpo.Position - raiz.Position).Magnitude > Config.Martelo.AlcancePlayer + 4 then
		return
	end
	-- Bicho de ninho só pode ser tomado nas zonas, e a Floresta é livre de briga
	local zona = Mapa.zonaDe(corpo.Position)
	if c.origem == "ninho" and (not zona or zona == 1) then
		return
	end
	ultimoGolpe[player] = agora
	local fora = (corpo.Position - raiz.Position) * Vector3.new(1, 0, 1)
	fora = if fora.Magnitude > 0.5 then fora.Unit else Vector3.zAxis
	efeito:FireClient(alvo, "empurrao", fora * 45 + Vector3.yAxis * 35)
	if c.escudo then
		c.escudo = false
		alvo:SetAttribute("Poder", nil)
		avisar:FireClient(alvo, "compra", `🛡️ {c.bicho.id} aguentou a pancada! Corre!`)
		return
	end
	Carga.tirar(alvo)
	if c.origem == "roubo" then
		avisar:FireClient(alvo, "erro", `{player.DisplayName} te acertou! O bicho voltou pro dono.`)
		avisar:FireClient(player, "compra", "Boa! O bicho voltou pra casa.")
	else
		avisar:FireClient(alvo, "erro", `{player.DisplayName} tomou seu bicho!`)
		if Carga.pegar(player, c.bicho, "ninho", c.zona) then
			avisar:FireClient(player, "roubo", `Você tomou {Calculos.nomeDoBicho(c.bicho)}! Foge!`)
		end
	end
end

bater.OnServerEvent:Connect(function(player: Player, alvo: unknown)
	local agora = os.clock()
	if agora - (ultimaBatida[player] or -math.huge) < Config.Martelo.Intervalo * 0.85 or typeof(alvo) ~= "Instance" then
		return
	end
	local raiz = Carga.raiz(player)
	if not Dados.pegar(player) or not raiz or not (player.Character :: Model):FindFirstChild("Martelo") then
		return
	end
	ultimaBatida[player] = agora
	if Ovos.eh(alvo) then
		Ovos.bater(player, alvo :: Model, raiz)
	else
		local outro = Players:GetPlayerFromCharacter(alvo :: Model)
		if outro then
			baterEmPlayer(player, outro, raiz)
		end
	end
end)

------------------------------------------------------------------ Robux
local function entregarPasse(player: Player, id: string)
	local e = Dados.pegar(player)
	if e then
		e.passes[id] = true
		Dados.mudou(player)
		Bases.desenhar(player)
	end
end

local function pedirRobux(player: Player, item, entregarTeste: () -> ())
	local id = item.passe or item.produto
	if id == 0 then
		if NO_STUDIO then
			entregarTeste()
			avisar:FireClient(player, "compra", item.nome .. " liberado (teste no Studio)")
		else
			erro(player, "Essa compra ainda não foi configurada pelo dono do jogo.")
		end
	elseif item.passe then
		MarketplaceService:PromptGamePassPurchase(player, id)
	else
		MarketplaceService:PromptProductPurchase(player, id)
	end
end

MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player: Player, passe: number, comprou: boolean)
	for _, item in Config.Passes do
		if comprou and item.passe == passe and passe ~= 0 then
			entregarPasse(player, item.id)
			avisar:FireClient(player, "compra", item.nome .. " é seu! Valeu!")
		end
	end
end)

local function pagarPacote(player: Player, pacote)
	local e = Dados.pegar(player)
	local valor = pacote.dinheiro * Calculos.escala(e)
	e.dinheiro += valor
	Dados.mudou(player)
	avisar:FireClient(player, "venda", `+{Calculos.dinheiro(valor)}`)
end

MarketplaceService.ProcessReceipt = function(recibo)
	local player = Players:GetPlayerByUserId(recibo.PlayerId)
	local e = player and Dados.pegar(player)
	local pacote
	for _, p in Config.Pacotes do
		if p.produto == recibo.ProductId then
			pacote = p
		end
	end
	if not player or not e or not pacote then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if not table.find(e.recibos, recibo.PurchaseId) then
		table.insert(e.recibos, recibo.PurchaseId)
		if #e.recibos > 40 then
			table.remove(e.recibos, 1)
		end
		pagarPacote(player, pacote)
	end
	-- Só confirma pro Roblox depois de salvo. Se falhar, ele tenta de novo e o recibo evita pagar duas vezes.
	return if Dados.salvar(player) then Enum.ProductPurchaseDecision.PurchaseGranted else Enum.ProductPurchaseDecision.NotProcessedYet
end

------------------------------------------------------------------ Pedidos da tela
local acoes = {}

function acoes.Pronto(player: Player)
	Dados.mudou(player)
end

function acoes.Melhorar(player: Player, tipo: string)
	if not Config.Melhorias[tipo] then
		return
	end
	local e = Dados.pegar(player)
	if tipo == "vagas" and Calculos.vagas(e) >= Config.VagasMaximo then
		return
	end
	local preco = Calculos.precoMelhoria(tipo, e[tipo])
	if not preco then
		return
	elseif e.dinheiro < preco then
		erro(player, `Falta {Calculos.dinheiro(preco - e.dinheiro)}.`)
		return
	end
	local zonaAntes = Calculos.melhorZona(e)
	e.dinheiro -= preco
	e[tipo] += 1
	Carga.ajustarCorpo(player)
	Bases.desenhar(player)
	Dados.passo(player, if tipo == "martelo" then 5 elseif tipo == "velocidade" then 7 else 0)
	Dados.mudou(player)
	local zona = Calculos.melhorZona(e)
	if zona > zonaAntes then
		avisar:FireClient(player, "nasceu", `{Config.Zonas[zona].icone} {Config.Zonas[zona].nome} liberado!`, "4")
	else
		avisar:FireClient(player, "compra", `{Config.Melhorias[tipo].nome} no nível {e[tipo]}!`)
	end
end

function acoes.ComprarPasse(player: Player, id: string)
	for _, passe in Config.Passes do
		if passe.id == id and not Dados.pegar(player).passes[id] then
			pedirRobux(player, passe, function()
				entregarPasse(player, id)
			end)
		end
	end
end

function acoes.ComprarPacote(player: Player, id: string)
	for _, pacote in Config.Pacotes do
		if pacote.id == id then
			pedirRobux(player, pacote, function()
				pagarPacote(player, pacote)
			end)
		end
	end
end

function acoes.PegarDiario(player: Player)
	local e = Dados.pegar(player)
	local dia, pode = Calculos.diario(e)
	if not pode then
		erro(player, "Você já pegou o de hoje. Volta amanhã!")
		return
	end
	local premio = Config.Diario[dia] * Calculos.escala(e)
	e.diario = { dia = Calculos.hoje(), seguidos = dia }
	e.dinheiro += premio
	Dados.mudou(player)
	avisar:FireClient(player, "venda", `Dia {dia}: +{Calculos.dinheiro(premio)}`)
end

function acoes.PegarPresente(player: Player, qual: string)
	local e = Dados.pegar(player)
	Dados.acertarDia(e)
	Dados.mudou(player)
	local numero = tonumber(qual)
	if not numero or not Calculos.presentePronto(e, numero) then
		return
	end
	e.presentes.pegos[tostring(numero)] = true
	local premio = Config.Presentes[numero].dinheiro * Calculos.escala(e)
	e.dinheiro += premio
	avisar:FireClient(player, "venda", `🎁 +{Calculos.dinheiro(premio)}`)
end

function acoes.Renascer(player: Player)
	local e = Dados.pegar(player)
	local preco = Calculos.precoRenascer(e)
	if e.dinheiro < preco then
		erro(player, `Falta {Calculos.dinheiro(preco - e.dinheiro)} pra renascer.`)
		return
	end
	for _, bicho in e.bichos do
		if bicho.fora then
			erro(player, "Estão roubando um bicho seu! Resolve isso antes.")
			return
		end
	end
	-- O melhor bicho fica
	table.sort(e.bichos, function(a, b)
		return Calculos.rendaBase(a) > Calculos.rendaBase(b)
	end)
	Carga.tirar(player)
	e.bichos = { e.bichos[1] }
	e.dinheiro, e.caixa, e.martelo, e.velocidade, e.vagas = 0, 0, 1, 1, 1
	e.renascimentos += 1
	Carga.ajustarCorpo(player)
	Bases.desenhar(player)
	Dados.mudou(player)
	avisar:FireClient(player, "nasceu", `🌟 Renascimento {e.renascimentos}!  Renda +{e.renascimentos * Config.Renascimento.bonus * 100}%`, "4")
	anuncio:FireAllClients(`🌟 {player.DisplayName} renasceu pela {e.renascimentos}ª vez!`)
end

function acoes.IrPraBase(player: Player)
	local raiz, numero = Carga.raiz(player), Bases.numero(player)
	if Carga.Todos[player] then
		erro(player, "Com bicho na cabeça tem que ir correndo!")
	elseif raiz and numero then
		rastro[player] = nil;
		(raiz.Parent :: Model):PivotTo(Mapa.frente(numero))
	end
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
local function aoNascer(player: Player, personagem: Model)
	local raiz = personagem:WaitForChild("HumanoidRootPart", 10)
	local humanoid = personagem:WaitForChild("Humanoid", 10) :: Humanoid?
	local numero = Bases.numero(player)
	if not raiz or not humanoid or not numero then
		return
	end
	task.wait() -- espera o Roblox terminar de pôr o personagem no spawn
	rastro[player] = nil
	personagem:PivotTo(Mapa.frente(numero))
	Carga.ajustarCorpo(player)
	humanoid.Died:Connect(function()
		Carga.tirar(player)
	end)
end

local entrou: { [Player]: boolean } = {}
local function aoEntrar(player: Player)
	if entrou[player] then
		return
	end
	entrou[player] = true
	local offline = Dados.carregar(player)
	if not offline then
		return
	end
	if not Bases.ocupar(player) then
		player:Kick("Servidor cheio! Entra de novo pra cair em outro.")
		return
	end
	player.CharacterAdded:Connect(function(personagem)
		Carga.tirar(player)
		aoNascer(player, personagem)
	end)
	if player.Character then
		task.spawn(aoNascer, player, player.Character)
	end
	Dados.mudou(player)
	if offline > 0 then
		task.delay(3, function()
			avisar:FireClient(player, "entrega", `Seus bichos renderam {Calculos.dinheiro(offline)} enquanto você estava fora!`)
		end)
	end
	for _, item in Config.Passes do
		if item.passe ~= 0 then
			task.spawn(function()
				local ok, tem = pcall(MarketplaceService.UserOwnsGamePassAsync, MarketplaceService, player.UserId, item.passe)
				if ok and tem then
					entregarPasse(player, item.id)
				end
			end)
		end
	end
end

Players.PlayerAdded:Connect(aoEntrar)
for _, player in Players:GetPlayers() do
	task.spawn(aoEntrar, player)
end

Players.PlayerRemoving:Connect(function(player: Player)
	Carga.tirar(player)
	Bases.liberar(player)
	Dados.sair(player)
	ultimaAcao[player], ultimaBatida[player], ultimoGolpe[player], rastro[player], entrou[player] = nil, nil, nil, nil, nil
end)

game:BindToClose(function()
	Dados.salvarTodos()
	Dados.esperarSalvar()
end)

------------------------------------------------------------------ Relógios do jogo
Ovos.iniciar()
task.spawn(Guardioes.vigiar)

local function vigiarPlayer(player: Player, e, agora: number)
	local raiz, numero = Carga.raiz(player), Bases.numero(player)
	if not raiz or not numero then
		return
	end
	local pos = raiz.Position
	local c = Carga.Todos[player]

	-- Correu bem mais do que as pernas permitem com o bicho na cabeça? Perde o bicho.
	local r = rastro[player]
	if not r then
		rastro[player] = { pos = pos, quando = agora }
	elseif agora - r.quando >= 1 then
		local andou = ((pos - r.pos) * Vector3.new(1, 0, 1)).Magnitude
		if c and andou > Calculos.velocidade(e.velocidade) * 2 * (agora - r.quando) + 40 then
			Carga.tirar(player)
			c = nil
		end
		rastro[player] = { pos = pos, quando = agora }
	end

	if c and Mapa.dentroDaBase(numero, pos) then
		Bases.entregar(player)
	end
	-- Zona que ele ainda não pode entrar
	local zona = Mapa.zonaDe(pos)
	if zona and e.velocidade < Config.Zonas[zona].velocidade then
		local entrada = Mapa.centroDaZona(zona).Z + Config.Mapa.FundoZona / 2 + 10
		rastro[player] = nil;
		(raiz.Parent :: Model):PivotTo(CFrame.new(pos.X, 4, entrada))
		erro(player, `{Config.Zonas[zona].nome} precisa de Velocidade {Config.Zonas[zona].velocidade}. Melhora na OFICINA!`)
	end
	-- Tapete verde
	if e.caixa >= 1 and ((pos - Mapa.tapete(numero)) * Vector3.new(1, 0, 1)).Magnitude < 5.5 and Mapa.dentroDaBase(numero, pos) then
		local valor = math.floor(e.caixa)
		e.caixa = 0
		e.dinheiro += valor
		Dados.passo(player, 4)
		Dados.mudou(player)
		avisar:FireClient(player, "caixa", `+{Calculos.dinheiro(valor)}`)
	end
end

task.spawn(function()
	while true do
		task.wait(0.15)
		for player, perfil in table.clone(Dados.todos()) do
			vigiarPlayer(player, perfil.estado, os.clock())
		end
	end
end)

task.spawn(function()
	while true do
		task.wait(1)
		for player, perfil in Dados.todos() do
			local e, numero = perfil.estado, Bases.numero(player)
			e.caixa += Calculos.renda(e)
			if numero then
				Bases.modelo(numero).Tapete.Placa.Texto.Text = "PEGAR " .. Calculos.dinheiro(e.caixa)
			end
		end
	end
end)

task.spawn(function()
	while true do
		task.wait(Config.Evento.cada)
		workspace:SetAttribute("Evento", true)
		anuncio:FireAllClients(Config.Evento.nome)
		task.wait(Config.Evento.dura)
		workspace:SetAttribute("Evento", nil)
	end
end)

while true do
	task.wait(150)
	Dados.salvarTodos()
end
