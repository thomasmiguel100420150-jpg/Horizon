-- Cliente > Janelas
-- As lojas e o mapa. Cada janela só existe enquanto está aberta, pra não pesar no celular.

local MarketplaceService = game:GetService("MarketplaceService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Universo = require(ReplicatedStorage:WaitForChild("Universo"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))

local criar, texto, botao, C = Visual.criar, Visual.texto, Visual.botao, Visual.Cores
local dim = UDim2.fromOffset

local Janelas = {}
local LARGURA, ALTURA = 740, 440

local camada: ScreenGui
local escala: UIScale
local janela: Frame? = nil
local atualizar: (() -> ())? = nil
local abaRobux = "Passes"
local galaxiaDoMapa = 1

local function rolagem(pai: Instance, y: number, celula: UDim2?): ScrollingFrame
	local lista = criar("ScrollingFrame", {
		Position = dim(16, y), Size = UDim2.new(1, -32, 1, -y - 14),
		BackgroundTransparency = 1, ScrollBarThickness = 8, ScrollBarImageColor3 = C.traco,
		CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollingDirection = Enum.ScrollingDirection.Y,
		Parent = pai,
	}, { criar("UIPadding", { PaddingTop = UDim.new(0, 3), PaddingLeft = UDim.new(0, 3), PaddingBottom = UDim.new(0, 8) }) })
	if celula then
		criar("UIGridLayout", { CellSize = celula, CellPadding = dim(10, 10), SortOrder = Enum.SortOrder.LayoutOrder, Parent = lista })
	else
		criar("UIListLayout", { Padding = UDim.new(0, 8), SortOrder = Enum.SortOrder.LayoutOrder, Parent = lista })
	end
	return lista
end

local function cartao(pai: Instance, ordem: number, corDoTraco: Color3?): Frame
	return criar("Frame", { BackgroundColor3 = C.cartao, LayoutOrder = ordem, Parent = pai }, { Visual.canto(14), Visual.traco(corDoTraco or C.cartaoClaro) })
end

local function pintar(b: TextButton, frase: string, c: Color3, ligado: boolean)
	b.Text = frase
	b.BackgroundColor3 = c
	b.Active = ligado
	b.AutoButtonColor = ligado
end

-- Preço de verdade do Roblox quando o ID já foi colocado no Config
local precos: { [number]: number } = {}
local function mostrarPreco(item, tipo: Enum.InfoType, usar: (string) -> ())
	local id = item.passe or item.produto
	usar(`{precos[id] or item.robux} Robux`)
	if id ~= 0 and not precos[id] then
		task.spawn(function()
			local ok, info = pcall(MarketplaceService.GetProductInfoAsync, MarketplaceService, id, tipo)
			if ok and info and info.PriceInRobux then
				precos[id] = info.PriceInRobux
				if atualizar then
					atualizar()
				end
			end
		end)
	end
end

local function fotoDaNave(pai: Instance, id: string)
	local foto = criar("ViewportFrame", {
		Position = dim(8, 8), Size = UDim2.new(1, -16, 0, 108), BackgroundColor3 = Color3.fromRGB(16, 21, 46),
		Ambient = Color3.fromRGB(170, 175, 200), LightColor = Color3.new(1, 1, 1), LightDirection = Vector3.new(-1, -2, 1), Parent = pai,
	}, { Visual.canto(10) })
	local modelo = ReplicatedStorage:WaitForChild("Naves"):FindFirstChild(id)
	if modelo then
		local copia = modelo:Clone()
		for _, item in copia:GetDescendants() do
			-- só o lado de fora aparece na foto
			if item:IsA("LuaSourceContainer") or item:IsA("SurfaceGui") or item:IsA("ProximityPrompt") or item:IsA("Constraint") or item:IsA("Seat") then
				item:Destroy()
			end
		end
		copia:PivotTo(CFrame.identity)
		copia.Parent = foto
		local camera = criar("Camera", { FieldOfView = 29, CFrame = CFrame.lookAt(Vector3.new(-46, 30, -62), Vector3.new(0, 3, 0)), Parent = foto })
		foto.CurrentCamera = camera
	end
end

local function cartoesDeNave(lista: Instance, comRobux: boolean)
	local ajustes = {}
	for ordem, nave in Config.Naves do
		if (nave.preco == nil) == comRobux then
			local c = cartao(lista, ordem, if comRobux then C.dinheiro else C.azul)
			fotoDaNave(c, nave.id)
			texto({ Text = nave.nome, TextSize = 20, Font = Enum.Font.FredokaOne, Position = dim(8, 119), Size = UDim2.new(1, -16, 0, 22), Parent = c })
			texto({ Text = nave.texto, TextSize = 12, Font = Enum.Font.Gotham, TextColor3 = C.fraco, Position = dim(8, 141), Size = UDim2.new(1, -16, 0, 16), Parent = c })
			texto({
				Text = `🚀 {nave.velocidade}   🌌 Salto {nave.salto}   💰 +{math.floor(nave.bonus * 100 + 0.5)}%`,
				TextSize = 13, TextColor3 = C.traco, Position = dim(8, 160), Size = UDim2.new(1, -16, 0, 18), Parent = c,
			})
			local b = botao({ Position = UDim2.new(0, 10, 1, -46), Size = UDim2.new(1, -20, 0, 38), TextSize = 18, Parent = c }, function()
				Sessao.pedir(if Calculos.temNave(Sessao.estado, nave.id) then "UsarNave" else "ComprarNave", nave.id)
			end)
			table.insert(ajustes, function()
				local e = Sessao.estado
				if e.nave == nave.id then
					pintar(b, "✔ EM USO", C.cinza, false)
				elseif Calculos.temNave(e, nave.id) then
					pintar(b, "USAR", C.azul, true)
				elseif nave.preco then
					pintar(b, Calculos.dinheiro(nave.preco), if e.dinheiro >= nave.preco then C.verde else C.vermelho, true)
				else
					mostrarPreco(nave, Enum.InfoType.GamePass, function(t)
						pintar(b, t, C.robux, true)
					end)
				end
			end)
		end
	end
	return ajustes
end

local function cartoesDeCompra(lista: Instance, itens, tipo: Enum.InfoType, acao: string)
	local ajustes = {}
	for ordem, item in itens do
		local c = cartao(lista, ordem, C.dinheiro)
		texto({ Text = item.icone, TextSize = 58, Position = dim(8, 10), Size = UDim2.new(1, -16, 0, 66), Parent = c })
		texto({ Text = item.nome, TextSize = 20, Font = Enum.Font.FredokaOne, Position = dim(8, 80), Size = UDim2.new(1, -16, 0, 24), Parent = c })
		texto({
			Text = item.texto or ("Receba " .. Calculos.dinheiro(item.dinheiro) .. " na hora."),
			TextSize = 14, Font = Enum.Font.Gotham, TextColor3 = C.fraco, Position = dim(12, 108), Size = UDim2.new(1, -24, 0, 52), Parent = c,
		})
		local b = botao({ Position = UDim2.new(0, 10, 1, -46), Size = UDim2.new(1, -20, 0, 38), TextSize = 18, Parent = c }, function()
			Sessao.pedir(acao, item.id)
		end)
		table.insert(ajustes, function()
			if Sessao.estado.passes[item.id] then
				pintar(b, "✔ COMPRADO", C.cinza, false)
			else
				mostrarPreco(item, tipo, function(t)
					pintar(b, t, C.robux, true)
				end)
			end
		end)
	end
	return ajustes
end

local function rodar(ajustes)
	return function()
		for _, ajuste in ajustes do
			ajuste()
		end
	end
end

local telas = {}

telas.Naves = { "🚀 Loja de Naves", "Compradas com o dinheiro da mineração", function(corpo: Frame)
	return rodar(cartoesDeNave(rolagem(corpo, 68, dim(222, 232)), false))
end }

telas.Robux = { "💎 Loja Robux", "Passes, naves especiais e créditos", function(corpo: Frame)
	local lista: Instance? = nil
	local ajustes = {}
	local abas = {}
	local function trocar(nome: string)
		abaRobux = nome
		if lista then
			lista:Destroy()
		end
		lista = rolagem(corpo, 112, dim(222, 232))
		ajustes = if nome == "Naves" then cartoesDeNave(lista :: Instance, true)
			elseif nome == "Dinheiro" then cartoesDeCompra(lista :: Instance, Config.PacotesDeDinheiro, Enum.InfoType.Product, "ComprarDinheiro")
			else cartoesDeCompra(lista :: Instance, Config.Passes, Enum.InfoType.GamePass, "ComprarPasse")
		for id, b in abas do
			b.BackgroundColor3 = if id == nome then C.robux else C.cartaoClaro
		end
		rodar(ajustes)()
	end
	for i, aba in { { "Passes", "⭐ PASSES" }, { "Naves", "🚀 NAVES ROBUX" }, { "Dinheiro", "🪙 DINHEIRO" } } do
		abas[aba[1]] = botao({ Text = aba[2], TextSize = 16, Position = dim(19 + (i - 1) * 180, 68), Size = dim(172, 36), Parent = corpo }, function()
			trocar(aba[1])
		end)
	end
	trocar(abaRobux)
	return function()
		rodar(ajustes)()
	end
end }

telas.Reliquias = { "🏺 Relíquias do Universo", "Uma por planeta. Procure o facho dourado!", function(corpo: Frame)
	local resumo = texto({ TextSize = 15, TextColor3 = C.dinheiro, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(20, 64), Size = UDim2.new(1, -40, 0, 22), Parent = corpo })
	local lista = rolagem(corpo, 92, dim(164, 178))
	local ajustes = {}
	for ordem, planeta in Universo.Planetas do
		local nome, icone, valor = planeta.reliquia[1], planeta.reliquia[2], planeta.reliquia[3]
		local c = cartao(lista, ordem)
		local desenho = texto({ TextSize = 50, Position = dim(8, 8), Size = UDim2.new(1, -16, 0, 56), Parent = c })
		local titulo = texto({ TextSize = 15, Position = dim(8, 66), Size = UDim2.new(1, -16, 0, 34), Parent = c })
		texto({ Text = "📍 " .. planeta.nome, TextSize = 12, Font = Enum.Font.Gotham, TextColor3 = C.fraco, Position = dim(8, 102), Size = UDim2.new(1, -16, 0, 18), Parent = c })
		local b = botao({ Position = UDim2.new(0, 8, 1, -44), Size = UDim2.new(1, -16, 0, 36), TextSize = 14, Parent = c }, function()
			Sessao.pedir("VenderReliquia", planeta.id)
		end)
		local borda = c:FindFirstChildOfClass("UIStroke") :: UIStroke
		table.insert(ajustes, function()
			local e = Sessao.estado
			local achou, tem = e.descobertas[planeta.id], e.reliquias[planeta.id] or 0
			desenho.Text = if achou then icone else "❓"
			titulo.Text = if achou then nome .. (if tem > 1 then ` x{tem}` else "") else "???"
			titulo.TextColor3 = if achou then C.texto else C.fraco
			borda.Color = if achou then C.dinheiro else C.cartaoClaro
			if tem > 0 then
				pintar(b, "VENDER " .. Calculos.dinheiro(valor * (if e.passes.DobroDinheiro then 2 else 1)), C.verde, true)
			else
				pintar(b, if achou then "VENDIDA" else "NÃO ACHADA", C.cinza, false)
			end
		end)
	end
	table.insert(ajustes, function()
		local n = 0
		for _ in Sessao.estado.descobertas do
			n += 1
		end
		resumo.Text = `Descobertas: {n}/{#Universo.Planetas}   •   Bônus de venda: +{math.floor(n * Config.BonusPorReliquia * 100 + 0.5)}%  (fica mesmo se vender)`
	end)
	return rodar(ajustes)
end }

telas.Melhorias = { "🔧 Oficina", "Minere mais rápido e carregue mais", function(corpo: Frame)
	local ajustes = {}
	for i, tipo in { "laser", "mochila" } do
		local dados = Config.Melhorias[tipo]
		local c = cartao(corpo, i, C.verde)
		c.Position = dim(20 + (i - 1) * 356, 72)
		c.Size = dim(344, 210)
		texto({ Text = dados.icone, TextSize = 60, Position = dim(12, 14), Size = dim(80, 80), Parent = c })
		local nivel = texto({ TextSize = 24, Font = Enum.Font.FredokaOne, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(104, 18), Size = dim(228, 30), Parent = c })
		local efeito = texto({ TextSize = 16, TextColor3 = C.traco, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(104, 52), Size = dim(228, 40), Parent = c })
		local trilho = criar("Frame", { BackgroundColor3 = C.fundo, Position = dim(14, 108), Size = UDim2.new(1, -28, 0, 14), Parent = c }, { Visual.canto(7) })
		local barra = criar("Frame", { BackgroundColor3 = C.verde, Size = UDim2.fromScale(0, 1), Parent = trilho }, { Visual.canto(7) })
		local b = botao({ Position = UDim2.new(0, 14, 1, -66), Size = UDim2.new(1, -28, 0, 50), TextSize = 20, Parent = c }, function()
			Sessao.pedir("Melhorar", tipo)
		end)
		table.insert(ajustes, function()
			local e = Sessao.estado
			local n = e[tipo]
			local depois = table.clone(e)
			depois[tipo] = n + 1
			nivel.Text = `{dados.nome} nível {n}`
			local conta = if tipo == "laser" then Calculos.dano else Calculos.capacidade
			local unidade = if tipo == "laser" then "dano" else "minérios"
			local function arrumar(v: number)
				return if v < 100 then math.floor(v * 10 + 0.5) / 10 else math.floor(v)
			end
			local preco = Calculos.precoMelhoria(tipo, n)
			efeito.Text = if preco then `{arrumar(conta(e))} → {arrumar(conta(depois))} {unidade}` else `{arrumar(conta(e))} {unidade}`
			barra.Size = UDim2.fromScale(n / dados.maximo, 1)
			if preco then
				pintar(b, "MELHORAR  " .. Calculos.dinheiro(preco), if e.dinheiro >= preco then C.verde else C.vermelho, true)
			else
				pintar(b, "NÍVEL MÁXIMO", C.cinza, false)
			end
		end)
	end
	local resumo = texto({ TextSize = 16, TextColor3 = C.fraco, Position = dim(20, 296), Size = UDim2.new(1, -40, 0, 120), Parent = corpo })
	table.insert(ajustes, function()
		local e = Sessao.estado
		local partes = {}
		for _, id in Universo.OrdemMinerios do
			local n = (e.carga[id] or 0) + (e.maquina[id] or 0)
			if n > 0 then
				table.insert(partes, `{n} {Config.Minerios[id].nome}`)
			end
		end
		resumo.Text = if #partes > 0
			then "Seus minérios: " .. table.concat(partes, "  •  ") .. `\nCada venda sua vale x{string.format("%.2f", Calculos.multiplicador(e))}`
			else "Mochila e máquina vazias. Bora minerar!"
	end)
	return rodar(ajustes)
end }

telas.Mapa = { "🗺️ Mapa do Universo", "Escolha um planeta e faça o hipersalto", function(corpo: Frame)
	local lista: Instance? = nil
	local abas = {}
	local ajustes = {}
	local function trocar(numero: number)
		galaxiaDoMapa = numero
		if lista then
			lista:Destroy()
		end
		local galaxia = Config.Galaxias[numero]
		local quadro = criar("Frame", { BackgroundTransparency = 1, Position = dim(196, 60), Size = UDim2.new(1, -196, 1, -60), Parent = corpo })
		lista = quadro
		ajustes = {}
		texto({ Text = galaxia.texto, TextSize = 14, TextColor3 = galaxia.cor, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(18, 0), Size = UDim2.new(1, -36, 0, 24), Parent = quadro })
		local rolo = rolagem(quadro, 28)
		local ordem = 0
		for _, sistema in galaxia.sistemas do
			ordem += 1
			criar("Frame", { BackgroundTransparency = 1, Size = UDim2.new(1, -14, 0, 26), LayoutOrder = ordem, Parent = rolo }, {
				texto({ Text = `☀️ {sistema.nome}  •  estrela {sistema.estrela.nome}`, TextSize = 16, Font = Enum.Font.FredokaOne, TextColor3 = sistema.estrela.cor, TextXAlignment = Enum.TextXAlignment.Left, Size = UDim2.fromScale(1, 1) }),
			})
			for _, p in sistema.planetas do
				ordem += 1
				local c = cartao(rolo, ordem)
				c.Size = UDim2.new(1, -14, 0, 58)
				local bola = criar("Frame", { BackgroundColor3 = Color3.new(1, 1, 1), Position = dim(10, 9), Size = dim(40, 40), Parent = c }, {
					criar("UICorner", { CornerRadius = UDim.new(1, 0) }),
					criar("UIGradient", { Color = ColorSequence.new(p.cor, p.cor2), Rotation = 60 }),
				})
				if p.aneis then
					criar("Frame", { BackgroundColor3 = p.aneis, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = dim(54, 4), Rotation = -18, Parent = bola }, { Visual.canto(2) })
				end
				local nome = texto({ TextSize = 17, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(62, 6), Size = UDim2.new(1, -196, 0, 22), Parent = c })
				local nomes = {}
				for _, id in p.minerios do
					table.insert(nomes, Config.Minerios[id].nome)
				end
				texto({ Text = `⛏️ {table.concat(nomes, ", ")}   ⬇️ {p.gravidade}g`, TextSize = 12, Font = Enum.Font.Gotham, TextColor3 = C.fraco, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(62, 30), Size = UDim2.new(1, -196, 0, 18), Parent = c })
				local b = botao({ AnchorPoint = Vector2.new(1, 0.5), Position = UDim2.new(1, -8, 0.5, 0), Size = dim(118, 42), TextSize = 15, Parent = c }, function()
					Sessao.pedir("Viajar", p.id)
					Janelas.fechar()
				end)
				table.insert(ajustes, function()
					local e = Sessao.estado
					nome.Text = p.nome .. (if e.visitados[p.id] then "  ✅" else "  ✨ novo")
					if Universo.NavePorId[e.nave].salto >= galaxia.salto then
						pintar(b, "VIAJAR", C.azul, true)
					else
						pintar(b, `🔒 SALTO {galaxia.salto}`, C.cinza, false)
					end
				end)
			end
		end
		for i, b in abas do
			b.BackgroundColor3 = if i == numero then C.roxo else C.cartaoClaro
		end
		rodar(ajustes)()
	end
	for i, galaxia in Config.Galaxias do
		abas[i] = botao({ Text = galaxia.icone .. " " .. galaxia.nome, TextSize = 16, Position = dim(18, 66 + (i - 1) * 56), Size = dim(172, 48), Parent = corpo }, function()
			trocar(i)
		end)
	end
	botao({ Text = "🛰️ Voltar pra Estação", TextSize = 14, BackgroundColor3 = C.verde, Position = dim(18, 66 + 5 * 56 + 6), Size = dim(172, 46), Parent = corpo }, function()
		Sessao.pedir("Viajar", "Estacao")
		Janelas.fechar()
	end)
	trocar(galaxiaDoMapa)
	return function()
		rodar(ajustes)()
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
	}, { Visual.canto(20), Visual.traco(C.traco, 3) })
	escala = criar("UIScale", { Parent = corpo })
	janela = corpo
	Janelas.ajustarTamanho()
	texto({ Text = tela[1], TextSize = 28, Font = Enum.Font.FredokaOne, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(20, 8), Size = dim(400, 32), Parent = corpo })
	texto({ Text = tela[2], TextSize = 13, Font = Enum.Font.Gotham, TextColor3 = C.fraco, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(20, 40), Size = dim(420, 18), Parent = corpo })
	local saldo = texto({ TextSize = 22, Font = Enum.Font.FredokaOne, TextColor3 = C.dinheiro, TextXAlignment = Enum.TextXAlignment.Right, Position = UDim2.new(1, -250, 0, 14), Size = dim(180, 30), Parent = corpo })
	botao({ Text = "X", TextSize = 24, Font = Enum.Font.FredokaOne, BackgroundColor3 = C.vermelho, Position = UDim2.new(1, -58, 0, 10), Size = dim(46, 42), Parent = corpo }, Janelas.fechar)
	Sessao.janelaAberta = nome
	local conteudo = tela[3](corpo)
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
		escala.Scale = math.clamp(math.min((tela.X - 20) / LARGURA, (tela.Y - 50) / ALTURA), 0.4, 1.35)
	end
end

function Janelas.iniciar(gui: ScreenGui)
	camada = gui
	Sessao.ouvir("estado", function()
		if atualizar then
			atualizar()
		end
	end)
end

return Janelas
