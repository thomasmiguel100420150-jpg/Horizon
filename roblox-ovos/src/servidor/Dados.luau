-- ServerScriptService > Dados
-- Guarda o progresso de cada player e manda pra tela dele quando muda.

local DataStoreService = game:GetService("DataStoreService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local remotoEstado = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Estado") :: RemoteEvent

local NO_STUDIO = RunService:IsStudio()
local TENTATIVAS = if NO_STUDIO then 1 else 4

-- Em jogo não publicado o GetDataStore dá erro. O pcall deixa o resto funcionar no teste.
local _, guardado = pcall(function()
	return DataStoreService:GetDataStore("FogeComOOvo")
end)

local Dados = {}
local perfis: { [Player]: any } = {}
local marcado: { [Player]: boolean } = {}
local salvando = 0

local function novoEstado()
	return {
		dinheiro = 0,
		caixa = 0, -- dinheiro esperando no tapete verde
		martelo = 1,
		velocidade = 1,
		vagas = 1,
		bichos = {}, -- lista de { id, mut }
		descobertas = {}, -- [id] = true
		renascimentos = 0,
		tutorial = 1,
		jogado = 0, -- segundos no total
		saiu = 0, -- hora em que saiu, pra renda offline
		diario = { dia = 0, seguidos = 0 },
		presentes = { dia = 0, segundos = 0, pegos = {} },
		recibos = {},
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

function Dados.pegar(player: Player): any
	local perfil = perfis[player]
	return perfil and perfil.estado
end

function Dados.todos()
	return perfis
end

local function placar(player: Player, e)
	local pasta = player:FindFirstChild("leaderstats") :: any
	if pasta then
		pasta.Dinheiro.Value = Calculos.dinheiro(e.dinheiro)
		pasta.Renascer.Value = e.renascimentos
	end
end

-- Chame depois de mexer no estado. Junta várias mudanças num envio só.
function Dados.mudou(player: Player)
	if marcado[player] then
		return
	end
	marcado[player] = true
	task.delay(0.1, function()
		marcado[player] = nil
		local e = Dados.pegar(player)
		if e and player.Parent then
			placar(player, e)
			remotoEstado:FireClient(player, e)
		end
	end)
end

-- Virou o dia? Os presentes por tempo de jogo começam de novo.
function Dados.acertarDia(e)
	if e.presentes.dia ~= Calculos.hoje() then
		e.presentes = { dia = Calculos.hoje(), segundos = 0, pegos = {} }
		e.relogio = os.time()
	end
end

function Dados.passo(player: Player, numero: number): boolean
	local e = Dados.pegar(player)
	if not e or e.tutorial ~= numero then
		return false
	end
	e.tutorial += 1
	Dados.mudou(player)
	return true
end

-- Devolve quanto rendeu com o player fora, ou nil se não carregou
function Dados.carregar(player: Player): number?
	local ok, salvo = tentar(function()
		return guardado:GetAsync("User_" .. player.UserId)
	end)
	if not player.Parent then
		return nil
	end
	if not ok and not NO_STUDIO then
		-- Entrar zerado e salvar por cima apagaria o progresso dele
		player:Kick("Não consegui ler seu progresso. Entra de novo em um minuto.")
		return nil
	elseif not ok then
		warn("[Ovos] Studio sem acesso ao DataStore: jogando do zero, sem salvar.")
		salvo = nil
	end

	local e: any = novoEstado()
	if typeof(salvo) == "table" then
		for chave, padrao in e do
			if typeof(salvo[chave]) == typeof(padrao) then
				e[chave] = salvo[chave]
			end
		end
		-- Bicho que saiu do Config não pode quebrar o save
		local validos = {}
		for _, bicho in e.bichos do
			if Mapa.PorId[bicho.id] then
				table.insert(validos, { id = bicho.id, mut = bicho.mut })
			end
		end
		e.bichos = validos
	end
	e.passes = {} -- conferidos com o Roblox a cada entrada
	e.relogio = os.time() - e.presentes.segundos
	e.entrou = os.time()
	Dados.acertarDia(e)

	local offline = 0
	if e.saiu > 0 then
		local fora = math.clamp(os.time() - e.saiu, 0, Config.Offline.maximoHoras * 3600)
		offline = math.floor(Calculos.renda(e) * fora * Config.Offline.fracao)
		e.caixa += offline
	end

	local pasta = Instance.new("Folder")
	pasta.Name = "leaderstats"
	local dinheiro = Instance.new("StringValue")
	dinheiro.Name = "Dinheiro"
	dinheiro.Parent = pasta
	local renascer = Instance.new("IntValue")
	renascer.Name = "Renascer"
	renascer.Parent = pasta
	pasta.Parent = player

	perfis[player] = { estado = e, podeSalvar = ok }
	placar(player, e)
	return offline
end

function Dados.jogado(e): number
	return e.jogado + os.time() - e.entrou
end

function Dados.salvar(player: Player): boolean
	local perfil = perfis[player]
	if not perfil or not perfil.podeSalvar then
		return false
	end
	local e = perfil.estado
	local copia = {}
	for chave in novoEstado() do
		copia[chave] = e[chave]
	end
	copia.bichos = {}
	for _, bicho in e.bichos do
		table.insert(copia.bichos, { id = bicho.id, mut = bicho.mut })
	end
	copia.presentes = { dia = e.presentes.dia, pegos = e.presentes.pegos, segundos = os.time() - e.relogio }
	copia.jogado = Dados.jogado(e)
	copia.saiu = os.time()
	copia.versao = 1

	salvando += 1
	local ok, erro = tentar(function()
		return guardado:UpdateAsync("User_" .. player.UserId, function()
			return copia
		end)
	end)
	salvando -= 1
	if not ok then
		warn(`[Ovos] Não salvou {player.UserId}: {erro}`)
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
