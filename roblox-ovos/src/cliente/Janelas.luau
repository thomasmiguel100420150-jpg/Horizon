-- Cliente > Janelas
-- Lojas, coleção e prêmios. Cada janela só existe enquanto está aberta, pra não pesar no celular.

local MarketplaceService = game:GetService("MarketplaceService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Bichos = require(ReplicatedStorage:WaitForChild("Bichos"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))

local criar, texto, botao, C = Visual.criar, Visual.texto, Visual.botao, Visual.Cores
local dim, FREDOKA = UDim2.fromOffset, Enum.Font.FredokaOne
local ESQUERDA = Enum.TextXAlignment.Left

local Janelas = {}
local LARGURA, ALTURA = 740, 440
local camada: ScreenGui
local janela: Frame? = nil
local escala: UIScale
local atualizar: (() -> ())? = nil

local function rolagem(pai: Instance, y: number, celula: UDim2): ScrollingFrame
	return criar("ScrollingFrame", {
		Position = dim(16, y), Size = UDim2.new(1, -28, 1, -y - 14), BackgroundTransparency = 1, ScrollBarThickness = 8, ScrollBarImageColor3 = C.traco,
		CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollingDirection = Enum.ScrollingDirection.Y, Parent = pai,
	}, {
		criar("UIPadding", { PaddingTop = UDim.new(0, 4), PaddingLeft = UDim.new(0, 4), PaddingBottom = UDim.new(0, 8) }),
		criar("UIGridLayout", { CellSize = celula, CellPadding = dim(10, 10), SortOrder = Enum.SortOrder.LayoutOrder }),
	})
end

local function cartao(pai: Instance, ordem: number, borda: Color3?): Frame
	return criar("Frame", { BackgroundColor3 = C.cartao, LayoutOrder = ordem, Parent = pai }, { Visual.canto(16), Visual.traco(borda or C.cartaoClaro, 3) })
end

local function pintar(b: TextButton, frase: string, c: Color3, ligado: boolean)
	b.Text = frase
	b.BackgroundColor3 = c
	b.Active = ligado
	b.AutoButtonColor = ligado
end

local function rodar(ajustes)
	return function()
		for _, ajuste in ajustes do
			ajuste()
		end
	end
end

-- Preço de verdade do Roblox quando o ID já foi colocado no Config
local precos: { [number]: number } = {}
function Janelas.preco(item): string
	local id = item.passe or item.produto
	if id ~= 0 and not precos[id] then
		precos[id] = item.robux
		task.spawn(function()
			local ok, info = pcall(MarketplaceService.GetProductInfoAsync, MarketplaceService, id, if item.passe then Enum.InfoType.GamePass else Enum.InfoType.Product)
			if ok and info and info.PriceInRobux then
				precos[id] = info.PriceInRobux
				Sessao.emitir("estado")
			end
		end)
	end
	return `{precos[id] or item.robux} Robux`
end

local function foto(pai: Instance, id: string, conhecido: boolean, props): ViewportFrame
	props.BackgroundColor3 = C.fundo
	props.Ambient = Color3.fromRGB(190, 190, 205)
	props.LightDirection = Vector3.new(-1, -2, 1)
	props.Parent = pai
	local f = criar("ViewportFrame", props, { Visual.canto(12) })
	local modelo = Bichos.criar(id)
	if not conhecido then
		for _, p in modelo:GetDescendants() do
			if p:IsA("BasePart") then
				p.Color = Color3.fromRGB(12, 8, 24) -- só a sombra, pra dar vontade de achar
			end
		end
	end
	modelo.Parent = f
	local t = Config.Raridades[Mapa.PorId[id].raridade].tamanho
	f.CurrentCamera = criar("Camera", { FieldOfView = 32, CFrame = CFrame.lookAt(Vector3.new(-6, 5, -11) * t, Vector3.new(0, 2.15, 0) * t), Parent = f })
	return f
end

local telas = {}

telas.Loja = { "🛒 Loja", "Vantagens pra sempre e dinheiro na hora", C.robux, function(corpo: Frame)
	local lista = rolagem(corpo, 72, dim(164, 206))
	local ajustes = {}
	local function item(ordem: number, dados, acao: string)
		local c = cartao(lista, ordem, C.dinheiro)
		texto({ Text = dados.icone, TextSize = 56, Position = dim(8, 8), Size = UDim2.new(1, -16, 0, 60), Parent = c })
		texto({ Text = dados.nome, TextSize = 21, Font = FREDOKA, Position = dim(6, 70), Size = UDim2.new(1, -12, 0, 26), Parent = c }, 2)
		local fala = texto({ TextSize = 13, Font = Enum.Font.GothamMedium, TextColor3 = C.fraco, Position = dim(10, 98), Size = UDim2.new(1, -20, 0, 50), Parent = c })
		local b = botao({ Position = UDim2.new(0, 10, 1, -50), Size = UDim2.new(1, -20, 0, 40), TextSize = 18, Font = FREDOKA, Parent = c }, function()
			Sessao.pedir(acao, dados.id)
		end)
		table.insert(ajustes, function()
			local e = Sessao.estado
			fala.Text = dados.texto or `Receba {Calculos.dinheiro(dados.dinheiro * Calculos.escala(e))} agora.`
			if e.passes[dados.id] then
				pintar(b, "✔ É SEU", C.cinza, false)
			else
				pintar(b, Janelas.preco(dados), C.verde, true)
			end
		end)
	end
	for i, passe in Config.Passes do
		item(i, passe, "ComprarPasse")
	end
	for i, pacote in Config.Pacotes do
		item(10 + i, pacote, "ComprarPacote")
	end
	return rodar(ajustes)
end }

telas.Melhorias = { "🔧 Oficina", "Quebre mais rápido, corra mais e guarde mais bichos", C.azul, function(corpo: Frame)
	local ajustes = {}
	for i, tipo in { "martelo", "velocidade", "vagas" } do
		local dados = Config.Melhorias[tipo]
		local c = cartao(corpo, i, C.azul)
		c.Position = dim(20 + (i - 1) * 236, 78)
		c.Size = dim(226, 290)
		texto({ Text = dados.icone, TextSize = 74, Position = dim(8, 12), Size = UDim2.new(1, -16, 0, 80), Parent = c })
		local nivel = texto({ TextSize = 23, Font = FREDOKA, Position = dim(8, 98), Size = UDim2.new(1, -16, 0, 28), Parent = c }, 2)
		local muda = texto({ TextSize = 17, TextColor3 = C.traco, Position = dim(8, 130), Size = UDim2.new(1, -16, 0, 24), Parent = c })
		local trilho = criar("Frame", { BackgroundColor3 = C.fundo, Position = dim(16, 164), Size = UDim2.new(1, -32, 0, 14), Parent = c }, { Visual.canto(7) })
		local barra = criar("Frame", { BackgroundColor3 = C.verde, Size = UDim2.fromScale(0, 1), Parent = trilho }, { Visual.canto(7) })
		local extra = texto({ TextSize = 13, Font = Enum.Font.GothamMedium, TextColor3 = C.fraco, Position = dim(10, 184), Size = UDim2.new(1, -20, 0, 36), Parent = c })
		local b = botao({ Position = UDim2.new(0, 12, 1, -62), Size = UDim2.new(1, -24, 0, 50), TextSize = 22, Font = FREDOKA, Parent = c }, function()
			Sessao.pedir("Melhorar", tipo)
		end)
		table.insert(ajustes, function()
			local e = Sessao.estado
			local n = e[tipo]
			local depois = table.clone(e)
			depois[tipo] = n + 1
			local function valor(estado): string
				if tipo == "martelo" then
					local d = Calculos.dano(estado)
					return if d < 100 then tostring(math.floor(d * 10 + 0.5) / 10) else (string.gsub(Calculos.dinheiro(d), "%$", ""))
				elseif tipo == "velocidade" then
					return tostring(math.floor(Calculos.velocidade(estado.velocidade)))
				end
				return tostring(Calculos.vagas(estado))
			end
			local preco = if tipo == "vagas" and Calculos.vagas(e) >= Config.VagasMaximo then nil else Calculos.precoMelhoria(tipo, n)
			nivel.Text = `{dados.nome} {n}`
			muda.Text = if preco then `{valor(e)}  →  {valor(depois)}` else valor(e)
			barra.Size = UDim2.fromScale(if preco then n / dados.maximo else 1, 1)
			if tipo == "velocidade" then
				local proxima = Config.Zonas[Calculos.melhorZona(e) + 1]
				extra.Text = if proxima then `Nível {proxima.velocidade} libera {proxima.icone} {proxima.nome}` else "Todas as zonas liberadas!"
			elseif tipo == "martelo" then
				local vida = Config.Zonas[Calculos.melhorZona(e)].vida
				extra.Text = `Ovo da sua zona: {math.ceil(vida / Calculos.dano(e))} batidas`
			else
				extra.Text = `{#e.bichos} de {Calculos.vagas(e)} vagas usadas`
			end
			if preco then
				pintar(b, Calculos.dinheiro(preco), if e.dinheiro >= preco then C.verde else C.vermelho, true)
			else
				pintar(b, "MÁXIMO", C.cinza, false)
			end
		end)
	end
	local rodape = texto({ TextSize = 16, TextColor3 = C.fraco, Position = dim(20, 382), Size = UDim2.new(1, -40, 0, 36), Parent = corpo })
	table.insert(ajustes, function()
		local e = Sessao.estado
		rodape.Text = `Seus bichos rendem {Calculos.dinheiro(Calculos.renda(e))} por segundo  •  bônus x{string.format("%.2f", Calculos.multiplicador(e))}`
	end)
	return rodar(ajustes)
end }

telas.Colecao = { "📖 Coleção", "Cada bicho novo dá +3% de renda pra sempre", C.roxo, function(corpo: Frame)
	local resumo = texto({ TextSize = 17, Font = FREDOKA, TextColor3 = C.dinheiro, TextXAlignment = ESQUERDA, Position = dim(22, 70), Size = UDim2.new(1, -40, 0, 22), Parent = corpo })
	local lista = rolagem(corpo, 96, dim(164, 176))
	local ajustes = {}
	for _, dados in Mapa.Bichos do
		local raridade, zona, poder = Config.Raridades[dados.raridade], Config.Zonas[dados.zona], Config.Poderes[dados.poder]
		local c = cartao(lista, dados.ordem, raridade.cor)
		local titulo = texto({ TextSize = 18, Font = FREDOKA, Position = dim(6, 104), Size = UDim2.new(1, -12, 0, 22), Parent = c })
		texto({ Text = `{raridade.nome} {raridade.chance}%  •  {zona.icone} {zona.nome}`, TextSize = 12, TextColor3 = raridade.cor, Position = dim(6, 127), Size = UDim2.new(1, -12, 0, 17), Parent = c })
		texto({ Text = `{poder.icone} {poder.nome}`, TextSize = 12, Font = Enum.Font.GothamMedium, TextColor3 = C.fraco, Position = dim(6, 148), Size = UDim2.new(1, -12, 0, 18), Parent = c })
		local imagem: ViewportFrame? = nil
		local mostrado: boolean? = nil
		table.insert(ajustes, function()
			local achou = Sessao.estado.descobertas[dados.id] == true
			if mostrado ~= achou then
				mostrado = achou
				if imagem then
					imagem:Destroy()
				end
				imagem = foto(c, dados.id, achou, { Position = dim(8, 8), Size = UDim2.new(1, -16, 0, 92) })
				titulo.Text = if achou then dados.id else "???"
			end
		end)
	end
	table.insert(ajustes, function()
		local n = Calculos.contar(Sessao.estado.descobertas)
		local sorte = if Sessao.estado.passes.Sorte then 2 else 1
		local partes = { `{n}/{#Mapa.Bichos} achados`, `+{math.floor(n * Config.BonusPorDescoberta * 100 + 0.5)}% de renda` }
		for _, id in Config.OrdemMutacoes do
			table.insert(partes, `{Config.Mutacoes[id].nome} {Config.Mutacoes[id].chance * 100 * sorte}%`)
		end
		resumo.Text = table.concat(partes, "   •   ")
	end)
	return rodar(ajustes)
end }

telas.Diario = { "📅 Prêmio Diário", "Entre 7 dias seguidos pra pegar o maior", C.rosa, function(corpo: Frame)
	local ajustes = {}
	for dia, valor in Config.Diario do
		local grande = dia == #Config.Diario
		local c = cartao(corpo, dia, C.rosa)
		c.Position = dim(20 + (dia - 1) % 4 * 178, 78 + (dia - 1) // 4 * 142)
		c.Size = dim(if grande then 344 else 166, 132)
		texto({ Text = `DIA {dia}`, TextSize = 18, Font = FREDOKA, Position = dim(6, 6), Size = UDim2.new(1, -12, 0, 22), Parent = c })
		local icone = texto({ TextSize = 46, Position = dim(6, 30), Size = UDim2.new(1, -12, 0, 56), Parent = c })
		local quanto = texto({ TextSize = 20, Font = FREDOKA, TextColor3 = C.dinheiro, Position = dim(6, 92), Size = UDim2.new(1, -12, 0, 28), Parent = c })
		local borda = c:FindFirstChildOfClass("UIStroke") :: UIStroke
		table.insert(ajustes, function()
			local e = Sessao.estado
			local atual, pode = Calculos.diario(e)
			local pego = if pode then dia < atual else dia <= e.diario.seguidos
			icone.Text = if pego then "✅" elseif grande then "👑" else "💵"
			quanto.Text = Calculos.dinheiro(valor * Calculos.escala(e))
			borda.Color = if pode and dia == atual then C.dinheiro else C.cartaoClaro
			c.BackgroundColor3 = if pode and dia == atual then C.cartaoClaro else C.cartao
		end)
	end
	local b = botao({ Position = dim(200, 372), Size = dim(340, 52), TextSize = 24, Font = FREDOKA, Parent = corpo }, function()
		Sessao.pedir("PegarDiario")
	end)
	table.insert(ajustes, function()
		local dia, pode = Calculos.diario(Sessao.estado)
		local faltam = 86400 - os.time() % 86400
		pintar(b, if pode then `PEGAR DIA {dia}` else `Próximo em {faltam // 3600}h {faltam % 3600 // 60}min`, if pode then C.verde else C.cinza, pode)
	end)
	return rodar(ajustes)
end }

telas.Presentes = { "🎁 Presentes", "Quanto mais você joga hoje, mais você ganha", C.verde, function(corpo: Frame)
	local ajustes = {}
	for i, presente in Config.Presentes do
		local c = cartao(corpo, i, C.verde)
		c.Position = dim(20 + (i - 1) % 3 * 236, 78 + (i - 1) // 3 * 174)
		c.Size = dim(226, 164)
		texto({ Text = "🎁", TextSize = 56, Position = dim(8, 6), Size = UDim2.new(1, -16, 0, 64), Parent = c })
		local quanto = texto({ TextSize = 22, Font = FREDOKA, TextColor3 = C.dinheiro, Position = dim(8, 74), Size = UDim2.new(1, -16, 0, 28), Parent = c }, 2)
		local b = botao({ Position = UDim2.new(0, 12, 1, -52), Size = UDim2.new(1, -24, 0, 42), TextSize = 19, Font = FREDOKA, Parent = c }, function()
			Sessao.pedir("PegarPresente", tostring(i))
		end)
		table.insert(ajustes, function()
			local e = Sessao.estado
			quanto.Text = Calculos.dinheiro(presente.dinheiro * Calculos.escala(e))
			local falta = presente.minutos * 60 - Calculos.segundosHoje(e)
			if e.presentes.pegos[tostring(i)] then
				pintar(b, "✔ PEGO", C.cinza, false)
			elseif falta <= 0 then
				pintar(b, "ABRIR!", C.verde, true)
			else
				pintar(b, string.format("%d:%02d", falta // 60, falta % 60), C.cartaoClaro, false)
			end
		end)
	end
	return rodar(ajustes)
end }

telas.Renascer = { "🌟 Renascer", "Comece de novo, muito mais forte", C.roxo, function(corpo: Frame)
	local certeza = false
	local agora = texto({ TextSize = 30, Font = FREDOKA, TextColor3 = C.dinheiro, Position = dim(20, 80), Size = UDim2.new(1, -40, 0, 40), Parent = corpo }, 2)
	for i, lado in { { "✅ VOCÊ FICA COM", "Seu melhor bicho\nToda a coleção\nTudo que comprou com Robux\n+50% de renda pra sempre", C.verde }, { "🔄 VOLTA DO ZERO", "Dinheiro\nMartelo, velocidade e vagas\nOs outros bichos", C.vermelho } } do
		local c = cartao(corpo, i, lado[3] :: Color3)
		c.Position = dim(20 + (i - 1) * 356, 132)
		c.Size = dim(344, 190)
		texto({ Text = lado[1], TextSize = 22, Font = FREDOKA, Position = dim(10, 12), Size = UDim2.new(1, -20, 0, 28), Parent = c })
		texto({ Text = lado[2], TextSize = 18, TextColor3 = C.fraco, Position = dim(10, 48), Size = UDim2.new(1, -20, 1, -60), Parent = c })
	end
	local b: TextButton
	b = botao({ Position = dim(160, 344), Size = dim(420, 64), TextSize = 26, Font = FREDOKA, Parent = corpo }, function()
		if certeza then
			certeza = false
			Sessao.pedir("Renascer")
		elseif Sessao.estado.dinheiro >= Calculos.precoRenascer(Sessao.estado) then
			certeza = true
			pintar(b, "TEM CERTEZA? TOCA DE NOVO", C.vermelho, true)
			task.delay(4, function()
				certeza = false
				if atualizar and Sessao.janelaAberta == "Renascer" then
					atualizar()
				end
			end)
		end
	end)
	return function()
		local e = Sessao.estado
		local r = e.renascimentos
		agora.Text = `Renda agora: +{r * Config.Renascimento.bonus * 100}%   →   +{(r + 1) * Config.Renascimento.bonus * 100}%`
		local preco = Calculos.precoRenascer(e)
		if not certeza then
			pintar(b, `RENASCER  {Calculos.dinheiro(preco)}`, if e.dinheiro >= preco then C.roxo else C.cinza, true)
		end
	end
end }

telas.Ajustes = { "⚙️ Ajustes e Ajuda", "Deixe do seu jeito", C.cinza, function(corpo: Frame)
	local leve, som
	leve = botao({ Position = dim(20, 78), Size = dim(344, 56), TextSize = 20, Font = FREDOKA, Parent = corpo }, function()
		Sessao.leve = not Sessao.leve
		Sessao.emitir("leve")
		if atualizar then
			atualizar()
		end
	end)
	som = botao({ Position = dim(376, 78), Size = dim(344, 56), TextSize = 20, Font = FREDOKA, Parent = corpo }, function()
		Visual.mudo = not Visual.mudo
		if atualizar then
			atualizar()
		end
	end)
	local c = cartao(corpo, 1)
	c.Position = dim(20, 148)
	c.Size = dim(700, 272)
	texto({
		Text = table.concat({
			"🔨 Toque num ovo pra bater. O martelo continua sozinho até quebrar.",
			"🏃 Quebrou? O guardião acorda! Quando ele parar e aparecer a faixa vermelha, corra pro lado.",
			"✨ Os ninhos dourados, no fundo de cada zona, dão o dobro de chance de Ouro, Diamante e Arco-íris.",
			"🦘 Cada bicho tem um poder enquanto você carrega: pular mais, correr mais, aguentar pancada ou deixar o guardião lento.",
			"🏠 Na sua base ele rende dinheiro. Pise no tapete verde pra pegar.",
			"😈 Dá pra roubar bicho das bases abertas. Tranque a sua no botão vermelho!",
			"💥 Bata em quem está levando seu bicho pra ele voltar.",
		}, "\n"),
		TextSize = 16, Font = Enum.Font.GothamMedium, TextXAlignment = ESQUERDA, Position = dim(16, 10), Size = UDim2.new(1, -32, 1, -20), Parent = c,
	})
	return function()
		pintar(leve, if Sessao.leve then "⚡ Modo leve: LIGADO" else "⚡ Modo leve: desligado", if Sessao.leve then C.verde else C.cinza, true)
		pintar(som, if Visual.mudo then "🔇 Som: desligado" else "🔊 Som: LIGADO", if Visual.mudo then C.cinza else C.verde, true)
	end
end }

function Janelas.fechar()
	if janela then
		janela:Destroy()
		janela = nil
	end
	atualizar = nil
	Sessao.janelaAberta = nil
	Sessao.emitir("janela", nil)
end

function Janelas.abrir(nome: string)
	local jaEstava = Sessao.janelaAberta == nome
	Janelas.fechar()
	local tela = telas[nome]
	if jaEstava or not tela or not Sessao.estado then
		return
	end
	local corpo = criar("Frame", {
		Name = nome, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = dim(LARGURA, ALTURA),
		BackgroundColor3 = C.fundo, Active = true, Parent = camada,
	}, { Visual.canto(24), Visual.traco(tela[3] :: Color3, 5) })
	escala = criar("UIScale", { Parent = corpo })
	janela = corpo
	Janelas.ajustarTamanho()
	criar("Frame", { BackgroundColor3 = tela[3], Size = UDim2.new(1, 0, 0, 62), Parent = corpo }, { Visual.canto(24) })
	texto({ Text = tela[1], TextSize = 30, Font = FREDOKA, TextXAlignment = ESQUERDA, Position = dim(20, 5), Size = dim(420, 34), Parent = corpo }, 2)
	texto({ Text = tela[2], TextSize = 14, TextXAlignment = ESQUERDA, Position = dim(22, 38), Size = dim(440, 19), Parent = corpo })
	local saldo = texto({ TextSize = 24, Font = FREDOKA, TextColor3 = C.dinheiro, TextXAlignment = Enum.TextXAlignment.Right, Position = UDim2.new(1, -256, 0, 14), Size = dim(182, 34), Parent = corpo }, 2)
	botao({ Text = "X", TextSize = 26, Font = FREDOKA, BackgroundColor3 = C.vermelho, Position = UDim2.new(1, -60, 0, 8), Size = dim(48, 46), Parent = corpo }, Janelas.fechar)
	Sessao.janelaAberta = nome
	local conteudo = (tela[4] :: any)(corpo)
	atualizar = function()
		saldo.Text = Calculos.dinheiro(Sessao.estado.dinheiro)
		conteudo()
	end;
	(atualizar :: () -> ())()
	Sessao.emitir("janela", nome)
end

function Janelas.ajustarTamanho()
	local tela = workspace.CurrentCamera.ViewportSize
	if janela and escala then
		escala.Scale = math.clamp(math.min((tela.X - 24) / LARGURA, (tela.Y - 56) / ALTURA), 0.4, 1.4)
	end
end

function Janelas.iniciar(gui: ScreenGui)
	camada = gui
	Sessao.ouvir("estado", function()
		if atualizar then
			atualizar()
		end
	end)
	task.spawn(function()
		while true do
			task.wait(1)
			if atualizar and (Sessao.janelaAberta == "Presentes" or Sessao.janelaAberta == "Diario") then
				atualizar() -- relógios andando
			end
		end
	end)
end

return Janelas
