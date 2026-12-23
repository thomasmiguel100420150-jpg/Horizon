-- Cliente > Tela
-- O que fica sempre na tela: passo do tutorial, menu, ofertas, dinheiro e avisos.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))
local Janelas = require(script.Parent:WaitForChild("Janelas"))
local Guia = require(script.Parent:WaitForChild("Guia"))

local criar, texto, C = Visual.criar, Visual.texto, Visual.Cores
local dim, FREDOKA = UDim2.fromOffset, Enum.Font.FredokaOne
local eu = Players.LocalPlayer
local Tela = {}

local gui: ScreenGui
local topo: Frame
local escalas: { UIScale } = {}
local botoes: { [string]: any } = {}
local avisoAtual: Frame? = nil

local function novaEscala(): UIScale
	local e = criar("UIScale", {})
	table.insert(escalas, e)
	return e
end

local MENU = {
	{ "Loja", "🛒", "Loja", C.verde },
	{ "Melhorias", "🔧", "Oficina", C.azul },
	{ "Colecao", "📖", "Coleção", C.roxo },
	{ "Diario", "📅", "Diário", C.rosa },
	{ "Presentes", "🎁", "Presentes", C.robux },
	{ "Renascer", "🌟", "Renascer", C.roxo },
}

function Tela.ajustar()
	local t = workspace.CurrentCamera.ViewportSize
	local valor = math.clamp(math.min(t.X / 960, t.Y / 540), 0.72, 1.3)
	for _, e in escalas do
		e.Scale = valor
	end
	-- Tela baixinha de celular: menu em 3 colunas, pra não cobrir o analógico
	local colunas = if t.Y / valor < 520 then 3 else 2
	for i, item in MENU do
		botoes[item[1]].Position = dim((i - 1) % colunas * 80, (i - 1) // colunas * 98)
	end
	Janelas.ajustarTamanho()
end

function Tela.aviso(tipo: string, frase: string)
	if avisoAtual then
		avisoAtual:Destroy()
	end
	local fundo = if tipo == "erro" or tipo == "alarme" or tipo == "roubo" then C.vermelho elseif tipo == "entrega" then C.roxo else C.verde
	local caixa = criar("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 122), Size = dim(440, 44), BackgroundColor3 = fundo, Parent = topo }, {
		Visual.canto(22), Visual.traco(Color3.new(1, 1, 1), 3),
		texto({ Text = frase, TextSize = 20, Font = FREDOKA, Position = dim(14, 5), Size = UDim2.new(1, -28, 1, -10) }),
	})
	avisoAtual = caixa
	task.delay(if tipo == "alarme" then 5 else 3, function()
		if avisoAtual == caixa then
			avisoAtual = nil
		end
		caixa:Destroy()
	end)
end

-- Texto que sobe e some no meio da tela
function Tela.subir(frase: string, c: Color3, tamanho: number)
	local t = texto({
		Text = frase, TextSize = tamanho, Font = FREDOKA, TextColor3 = c, AnchorPoint = Vector2.new(0.5, 0.5),
		Position = UDim2.fromScale(0.5 + (math.random() - 0.5) * 0.06, 0.46), Size = UDim2.new(0.8, 0, 0, tamanho + 18), Parent = gui,
	}, 3)
	Visual.animar(t, 1.5, { Position = UDim2.fromScale(0.5, 0.32) })
	task.delay(1.6, t.Destroy, t)
end

local function bolinha(nome: string, liga: boolean)
	botoes[nome].Aviso.Visible = liga
end

function Tela.iniciar()
	gui = criar("ScreenGui", { Name = "Ovos", ResetOnSpawn = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, Parent = eu:WaitForChild("PlayerGui") })
	Janelas.iniciar(gui)

	-- Topo: passo atual + notícias do servidor
	topo = criar("Frame", { Name = "Topo", AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 6), Size = dim(500, 170), BackgroundTransparency = 1, Parent = gui }, { novaEscala() })
	local faixa = criar("Frame", { Name = "Faixa", Size = dim(500, 66), BackgroundColor3 = C.fundo, BackgroundTransparency = 0.08, Parent = topo }, { Visual.canto(20) })
	local borda = Visual.traco(C.traco, 4)
	borda.Parent = faixa
	local selo = texto({ Text = "PASSO 1/8", TextSize = 20, Font = FREDOKA, TextColor3 = C.contorno, BackgroundTransparency = 0, BackgroundColor3 = C.traco, Position = dim(10, 10), Size = dim(104, 34), Parent = faixa })
	Visual.canto(12).Parent = selo
	local pontos = {}
	for i = 1, #Config.Tutorial do
		pontos[i] = criar("Frame", { BackgroundColor3 = C.cartaoClaro, Position = dim(12 + (i - 1) * 12.6, 50), Size = dim(9, 9), Parent = faixa }, { criar("UICorner", { CornerRadius = UDim.new(0.5, 0) }) })
	end
	local frase = texto({ TextSize = 22, Font = FREDOKA, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(126, 6), Size = dim(362, 54), Parent = faixa })
	local noticia = texto({ Name = "Noticia", TextSize = 16, Font = FREDOKA, BackgroundTransparency = 0.12, BackgroundColor3 = C.contorno, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 76), Size = dim(420, 32), Visible = false, Parent = topo })
	Visual.canto(16).Parent = noticia
	Visual.traco(C.rosa, 2).Parent = noticia

	-- Menu da esquerda
	local menu = criar("Frame", { Name = "Menu", Position = dim(8, 8), Size = dim(240, 300), BackgroundTransparency = 1, Parent = gui }, { novaEscala() })
	for _, item in MENU do
		botoes[item[1]] = Visual.ovo({ Name = item[1], Parent = menu }, item[2] :: string, item[3] :: string, item[4] :: Color3, function()
			Janelas.abrir(item[1] :: string)
		end)
	end

	-- Ofertas da direita
	local toque = UserInputService.TouchEnabled
	local ofertas = criar("Frame", { Name = "Ofertas", AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -10, if toque then 0.16 else 0.42, 0), Size = dim(104, 230), BackgroundTransparency = 1, Parent = gui }, { novaEscala() })
	local precosDaOferta = {}
	for i, dado in { { 1, C.verde }, { 4, C.dinheiro } } do
		local passe = Config.Passes[dado[1] :: number]
		local ovo = Visual.ovo({ Position = dim(6, (i - 1) * 116), Size = dim(92, 108), Parent = ofertas }, passe.icone, passe.nome, dado[2] :: Color3, function()
			Sessao.pedir("ComprarPasse", passe.id)
		end)
		ovo.Botao.Size = UDim2.new(1, -20, 1, -30)
		local preco = texto({ TextSize = 14, Font = FREDOKA, BackgroundTransparency = 0, BackgroundColor3 = C.verde, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 62), Size = dim(82, 22), ZIndex = 5, Parent = ovo })
		Visual.canto(11).Parent = preco
		Visual.traco(C.contorno, 2).Parent = preco
		precosDaOferta[i] = { ovo = ovo, texto = preco, passe = passe }
	end

	-- Embaixo: ajustes, dinheiro e voltar pra base
	local baixo = criar("Frame", { Name = "Baixo", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -8), Size = dim(404, 60), BackgroundTransparency = 1, Parent = gui }, { novaEscala() })
	Visual.botao({ Text = "⚙️", TextSize = 28, BackgroundColor3 = C.cartaoClaro, Position = dim(0, 6), Size = dim(50, 50), Parent = baixo }, function()
		Janelas.abrir("Ajustes")
	end)
	Visual.botao({ Text = "🏠", TextSize = 28, BackgroundColor3 = C.azul, Position = dim(354, 6), Size = dim(50, 50), Parent = baixo }, function()
		Sessao.pedir("IrPraBase")
	end)
	local pilula = criar("Frame", { Position = dim(60, 2), Size = dim(284, 56), BackgroundColor3 = C.fundo, BackgroundTransparency = 0.08, Parent = baixo }, { Visual.canto(28), Visual.traco(C.verde, 4) })
	texto({ Text = "💵", TextSize = 34, Position = dim(12, 8), Size = dim(42, 40), Parent = pilula })
	local dinheiro = texto({ TextSize = 28, Font = FREDOKA, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(60, 3), Size = dim(168, 32), Parent = pilula })
	local renda = texto({ TextSize = 15, Font = FREDOKA, TextColor3 = Color3.fromRGB(120, 255, 150), TextXAlignment = Enum.TextXAlignment.Left, Position = dim(61, 34), Size = dim(168, 18), Parent = pilula })
	Visual.botao({ Text = "+", TextSize = 30, Font = FREDOKA, BackgroundColor3 = C.verde, Position = dim(234, 8), Size = dim(40, 40), Parent = pilula }, function()
		Janelas.abrir("Loja")
	end)

	Sessao.ouvir("janela", function(aberta: string?)
		for _, parte in { menu, ofertas, baixo } do
			parte.Visible = aberta == nil
		end
		faixa.Visible = aberta == nil
	end)

	local function atualizarBolinhas()
		local e = Sessao.estado
		if not e then
			return
		end
		local pronto = false
		for i in Config.Presentes do
			pronto = pronto or Calculos.presentePronto(e, i)
		end
		local _, diario = Calculos.diario(e)
		local martelo, corrida = Calculos.precoMelhoria("martelo", e.martelo), Calculos.precoMelhoria("velocidade", e.velocidade)
		bolinha("Presentes", pronto)
		bolinha("Diario", diario)
		bolinha("Melhorias", (martelo ~= nil and e.dinheiro >= martelo) or (corrida ~= nil and e.dinheiro >= corrida))
		bolinha("Renascer", e.dinheiro >= Calculos.precoRenascer(e))
	end

	local anterior = 0
	Sessao.ouvir("estado", function()
		local e = Sessao.estado
		dinheiro.Text = Calculos.dinheiro(e.dinheiro)
		renda.Text = `+{Calculos.dinheiro(Calculos.renda(e))} por segundo`
		if e.dinheiro > anterior then
			dinheiro.TextColor3 = C.dinheiro
			Visual.animar(dinheiro, 0.7, { TextColor3 = C.texto })
		end
		anterior = e.dinheiro
		for _, o in precosDaOferta do
			o.ovo.Visible = not e.passes[o.passe.id]
			o.texto.Text = Janelas.preco(o.passe)
		end
		atualizarBolinhas()
	end)

	Tela.ajustar()
	workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(Tela.ajustar)

	local remotes = ReplicatedStorage:WaitForChild("Remotes");
	(remotes:WaitForChild("Aviso") :: RemoteEvent).OnClientEvent:Connect(function(tipo: string, texto: string, extra: string?)
		if tipo == "venda" or tipo == "caixa" then
			Visual.som(tipo)
			Tela.subir(texto, C.dinheiro, if tipo == "venda" then 52 else 36)
		elseif tipo == "nasceu" then
			Visual.som("venda")
			local mutacao = extra and Config.Mutacoes[extra]
			local raridade = Config.Raridades[tonumber(extra) or 1]
			Tela.subir(texto, if mutacao then mutacao.cor else raridade.cor, 44)
		else
			Visual.som(if tipo == "erro" then "erro" elseif tipo == "alarme" or tipo == "roubo" then "alarme" else "venda")
			Tela.aviso(tipo, texto)
		end
	end)
	local vez = 0;
	(remotes:WaitForChild("Anuncio") :: RemoteEvent).OnClientEvent:Connect(function(texto: string)
		vez += 1
		local minha = vez
		noticia.Text = texto
		noticia.Visible = true
		task.wait(5)
		if vez == minha then
			noticia.Visible = false
		end
	end)

	task.spawn(function()
		local pisca = false
		while true do
			local fala, passo, ponto, menuAlvo, urgente = Guia.objetivo()
			pisca = not pisca
			Guia.apontar(ponto)
			frase.Text = fala
			selo.Visible = passo ~= nil
			for i, p in pontos do
				p.Visible = passo ~= nil
				p.BackgroundColor3 = if passo and i < passo then C.verde elseif i == passo then C.traco else C.cartaoClaro
			end
			if passo then
				selo.Text = `PASSO {passo}/{#Config.Tutorial}`
			end
			faixa.Size = dim(500, if passo then 66 else 46)
			frase.Position = dim(if passo then 126 else 16, if passo then 6 else 5)
			frase.Size = dim(if passo then 362 else 468, if passo then 54 else 36)
			frase.TextXAlignment = if passo then Enum.TextXAlignment.Left else Enum.TextXAlignment.Center
			borda.Color = if urgente then (if pisca then C.vermelho else C.dinheiro) else C.traco
			atualizarBolinhas()
			if menuAlvo then
				botoes[menuAlvo].Aviso.Visible = pisca
			end
			task.wait(0.4)
		end
	end)
	return gui, novaEscala
end

return Tela
