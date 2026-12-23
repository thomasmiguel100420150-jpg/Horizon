-- ServerScriptService > Dados
-- Guarda o progresso de cada player e manda pra tela dele quando muda.

local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local remotoEstado = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Estado") :: RemoteEvent

local NO_STUDIO = RunService:IsStudio()
local TENTATIVAS = if NO_STUDIO then 1 else 4

-- Em jogo não publicado o GetDataStore dá erro. O pcall deixa o resto funcionar no teste.
local _, guardado = pcall(function()
	return DataStoreService:GetDataStore("HorizonteEstelar")
end)

local Dados = {}
local perfis: { [Player]: any } = {}
local avisoMarcado: { [Player]: boolean } = {}
local salvando = 0

local function novoEstado()
	return {
		dinheiro = 0,
		nave = Config.NaveInicial,
		naves = {}, -- [idDaNave] = true
		laser = 1,
		mochila = 1,
		carga = {}, -- minérios na mochila
		maquina = {}, -- minérios dentro da máquina da nave
		reliquias = {}, -- [idDoPlaneta] = quantas tem guardadas
		descobertas = {}, -- [idDoPlaneta] = true, relíquias já achadas
		visitados = {}, -- [idDoPlaneta] = true
		renascimentos = 0,
		tutorial = 1, -- passo atual; passou do último, acabou
		diario = { dia = 0, seguidos = 0 },
		presentes = { dia = 0, segundos = 0, pegos = {} },
		recibos = {}, -- compras de Robux já entregues
	}
end

local function tentar(acao: () -> any): (boolean, any)
	for tentativa = 1, TENTATIVAS do
		local ok, resultado = pcall(acao)
		if ok or tentativa == TENTATIVAS then
			return ok, resultado
		end
		task.wait(2 ^ tentativa / 2 + math.random())
	end
	return false, nil
end

local function atualizarPlacar(player: Player, estado)
	local placar = player:FindFirstChild("leaderstats")
	if not placar then
		return
	end
	local visitados = 0
	for _ in estado.visitados do
		visitados += 1
	end
	(placar :: any).Dinheiro.Value = estado.dinheiro;
	(placar :: any).Planetas.Value = visitados;
	(placar :: any).Renascimentos.Value = estado.renascimentos
end

function Dados.pegar(player: Player): any
	local perfil = perfis[player]
	return perfil and perfil.estado
end

-- Chame depois de mexer no estado. Junta várias mudanças num envio só, pra gastar pouca internet.
function Dados.mudou(player: Player)
	if avisoMarcado[player] then
		return
	end
	avisoMarcado[player] = true
	task.delay(0.1, function()
		avisoMarcado[player] = nil
		local estado = Dados.pegar(player)
		if estado and player.Parent then
			atualizarPlacar(player, estado)
			remotoEstado:FireClient(player, estado)
		end
	end)
end

-- Virou o dia? Os presentes por tempo de jogo começam de novo.
function Dados.acertarDia(estado)
	local hoje = os.time() // 86400
	if estado.presentes.dia ~= hoje then
		estado.presentes = { dia = hoje, segundos = 0, pegos = {} }
		estado.relogio = os.time()
	end
end

-- O player fez o passo do tutorial. Quem se adianta pula pra frente, nunca volta.
function Dados.passo(player: Player, numero: number): boolean
	local estado = Dados.pegar(player)
	if not estado or estado.tutorial > numero then
		return false
	end
	estado.tutorial = numero + 1
	Dados.mudou(player)
	return true
end

function Dados.carregar(player: Player): boolean
	local ok, salvo = tentar(function()
		return guardado:GetAsync("User_" .. player.UserId)
	end)
	if not player.Parent then
		return false
	end
	if not ok and not NO_STUDIO then
		-- Entrar zerado e salvar por cima apagaria o progresso dele
		player:Kick("Não consegui ler seu progresso. Entra de novo em um minuto.")
		return false
	elseif not ok then
		warn("[Horizonte] Studio sem acesso ao DataStore: jogando do zero, sem salvar.")
		salvo = nil
	end

	local estado: any = novoEstado()
	if typeof(salvo) == "table" then
		for chave, padrao in estado do
			if typeof(salvo[chave]) == typeof(padrao) then
				estado[chave] = salvo[chave]
			end
		end
	end
	estado.relogio = os.time() - estado.presentes.segundos -- hora em que "começou a jogar" hoje
	Dados.acertarDia(estado)
	estado.passes = {} -- conferidos com o Roblox a cada entrada, não vão pro save

	local placar = Instance.new("Folder")
	placar.Name = "leaderstats"
	for _, nome in { "Dinheiro", "Planetas", "Renascimentos" } do
		local valor = Instance.new("IntValue")
		valor.Name = nome
		valor.Parent = placar
	end
	placar.Parent = player

	perfis[player] = { estado = estado, podeSalvar = ok }
	atualizarPlacar(player, estado)
	return true
end

function Dados.salvar(player: Player): boolean
	local perfil = perfis[player]
	if not perfil or not perfil.podeSalvar then
		return false
	end
	local copia = table.clone(perfil.estado)
	copia.passes = nil
	copia.relogio = nil
	copia.presentes = table.clone(copia.presentes)
	copia.presentes.segundos = os.time() - perfil.estado.relogio
	copia.versao = Config.VersaoDoSave

	salvando += 1
	local ok, erro = tentar(function()
		return guardado:UpdateAsync("User_" .. player.UserId, function()
			return copia
		end)
	end)
	salvando -= 1
	if not ok then
		warn(`[Horizonte] Não salvou {player.UserId}: {erro}`)
	end
	return ok
end

function Dados.sair(player: Player)
	Dados.salvar(player)
	perfis[player] = nil
end

function Dados.salvarTodos()
	for player in perfis do
		task.spawn(Dados.salvar, player)
	end
end

function Dados.esperarSalvar()
	while salvando > 0 do
		task.wait()
	end
end

return Dados
