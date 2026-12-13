--[[
	PAINEL DO UNIVERSO: a tela da viagem pelo espaço profundo.

	- Em cima: onde você está, a distância do Sol, a velocidade e o piloto automático (com barra).
	- Botão "Universo" (tecla U): abre a janela com os lugares do catálogo separados por tipo,
	  e o mapa (Vizinhança, Via Láctea, Grupo Local, Universo).
	- Tocar num lugar abre o cartão: o que ele tem de especial, a distância e o botão Viajar.
	- Ao chegar num lugar, o cartão aparece sozinho por uns segundos.
	Só desenha e avisa o que foi tocado; quem decide o que fazer é o módulo Universo.
]]

local AssetService = game:GetService("AssetService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Interface = require(script.Parent.Interface)
local Galaxia = require(ReplicatedStorage:WaitForChild("Galaxia"))

local PainelUniverso = {}

local eu = Players.LocalPlayer
local COR, novo, canto, borda, animar = Interface.COR, Interface.novo, Interface.canto, Interface.borda, Interface.animar
local GROSSA, NEGRITO = Interface.GROSSA, Interface.NEGRITO
local sqrt, floor, min, max, clamp, exp = math.sqrt, math.floor, math.min, math.max, math.clamp, math.exp
local rgb = Color3.fromRGB
local BRANCO = Color3.new(1, 1, 1)
local AL = Galaxia.AL
local GX, GY = Galaxia.GX, Galaxia.GY

local ABAS = {
	{ id = "estrela", nome = "Estrelas", tipos = { estrela = true } },
	{ id = "nebulosa", nome = "Nebulosas", tipos = { nebulosa = true, aglomerado = true } },
	{ id = "buraco", nome = "Buracos negros", tipos = { buraco = true } },
	{ id = "galaxia", nome = "Galáxias", tipos = { galaxia = true, quasar = true } },
	{ id = "mapa", nome = "Mapa" },
}

-- zoom do mapa: metade da largura, em anos-luz. O mapa é a galáxia vista de cima (o plano dela);
-- no zoom do universo a distância vai em escala de 10 em 10 (log), senão nada caberia
local ZOOMS = {
	{ nome = "Vizinhança", al = 60 },
	{ nome = "Via Láctea", al = 64000, imagem = true, centro = { Galaxia.CX, Galaxia.CY, Galaxia.CZ } },
	{ nome = "Grupo Local", al = 3.2e6 },
	{ nome = "Universo", al = 3e9, log = true },
}

local ICONES = { estrela = "✦", buraco = "●", nebulosa = "☁", aglomerado = "✧", galaxia = "◉", quasar = "✺" }

local tela, hud, hudOnde, hudInfo, hudRumo, hudBarra, botao, janela, contador, abas, lista, mapa, cartao
local cartaoNome, cartaoSub, cartaoFato, cartaoLonge, cartaoViajar, cartaoNovo, cartaoIcone
local mapaDesenho, mapaPontos, mapaVoce, mapaRumo, mapaZoom, mapaImagem
local itens = {} -- [o] = { linha, sub, marca }
local pontos = {} -- [o] = { ponto, nome }
local aba = "estrela"
local aberto = false
local selecionado
local cartaoSozinho = 0 -- id do cartão que abriu sozinho (chegada)
local zoom = 2
local irPara = function(_) end
local descobertos, nDescobertos = {}, 0
local ux, uy, uz = 0, 0, 0
local destinoAtual

------------------------------------------------------------------ pedaços

local function texto(props)
	props.BackgroundTransparency = 1
	props.Font = props.Font or NEGRITO
	props.TextColor3 = props.TextColor3 or COR.texto
	return novo("TextLabel", props)
end

local function botaoDe(props, rotulo, estilo, aoTocar)
	props.Text = rotulo
	props.Font = GROSSA
	props.TextSize = props.TextSize or 17
	props.AutoButtonColor = true
	props.BackgroundColor3 = if estilo == "forte" then COR.amarelo else COR.claro
	props.TextColor3 = if estilo == "forte" then COR.fundo else COR.texto
	local b = novo("TextButton", props, { canto(10) })
	b.Activated:Connect(aoTocar)
	return b
end

local function distancia(o)
	local dx, dy, dz = o.x - ux, o.y - uy, o.z - uz
	return sqrt(dx * dx + dy * dy + dz * dz)
end

------------------------------------------------------------------ cartão

local function mostrarCartao(o, sozinho)
	selecionado = o
	cartao.Visible = true
	cartaoIcone.Text = ICONES[o.tipo] or "✦"
	cartaoIcone.TextColor3 = if o.tipo == "buraco" then rgb(255, 170, 90) elseif o.cor then o.cor elseif o.cores then o.cores[1] else COR.amarelo
	cartaoNome.Text = o.nome
	cartaoSub.Text = o.sub or ""
	cartaoFato.Text = o.fato or ""
	cartaoNovo.Visible = descobertos[o.id] == true and sozinho == true
	cartaoViajar.Visible = not sozinho
	cartaoViajar.Text = if o.sol then "Voltar para casa" else "Viajar"
	local d = distancia(o)
	cartaoLonge.Text = "A " .. Galaxia.distancia(d) .. " de você" .. (if o.sol then "" else "  ·  " .. Galaxia.distancia(sqrt(o.x * o.x + o.y * o.y + o.z * o.z)) .. " do Sol")
	if sozinho then
		cartaoSozinho += 1
		local id = cartaoSozinho
		cartao.Parent = tela
		cartao.Position = UDim2.new(0, 16, 0.5, 0)
		cartao.AnchorPoint = Vector2.new(0, 0.5)
		cartao.GroupTransparency = 1
		animar(cartao, 0.3, { GroupTransparency = 0 })
		task.delay(9, function()
			if id == cartaoSozinho and cartao.Parent == tela then
				animar(cartao, 0.6, { GroupTransparency = 1 })
				task.wait(0.6)
				if id == cartaoSozinho and cartao.Parent == tela then
					cartao.Visible = false
				end
			end
		end)
	else
		cartaoSozinho += 1
		cartao.Parent = janela
		cartao.AnchorPoint = Vector2.new(1, 0)
		cartao.Position = UDim2.new(1, -14, 0, 104)
		cartao.GroupTransparency = 0
	end
end

local function criarCartao()
	cartao = novo("CanvasGroup", {
		Name = "Cartao", Visible = false, Size = UDim2.fromOffset(300, 300), BackgroundColor3 = COR.fundo, BackgroundTransparency = 0.04, Parent = tela,
	}, { canto(14), borda(BRANCO, 0.85) })
	cartaoIcone = texto({ Name = "Icone", Text = "✦", TextSize = 40, Font = GROSSA, Position = UDim2.fromOffset(14, 10), Size = UDim2.fromOffset(46, 46), Parent = cartao })
	cartaoNome = texto({ Name = "Nome", Text = "", TextSize = 21, Font = GROSSA, TextColor3 = COR.amarelo, TextXAlignment = Enum.TextXAlignment.Left, TextScaled = true, Position = UDim2.fromOffset(68, 12), Size = UDim2.new(1, -80, 0, 24), Parent = cartao })
	novo("UITextSizeConstraint", { MaxTextSize = 21, MinTextSize = 12, Parent = cartaoNome })
	cartaoSub = texto({ Name = "Sub", Text = "", TextSize = 15, TextColor3 = COR.fraco, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(68, 36), Size = UDim2.new(1, -80, 0, 18), Parent = cartao })
	cartaoNovo = texto({
		Name = "Novo", Visible = false, Text = "NOVA DESCOBERTA!", TextSize = 14, Font = GROSSA, TextColor3 = COR.fundo, BackgroundTransparency = 0, BackgroundColor3 = COR.amarelo,
		Position = UDim2.fromOffset(14, 64), Size = UDim2.fromOffset(150, 22), Parent = cartao,
	})
	cartaoNovo.BackgroundTransparency = 0
	canto(6).Parent = cartaoNovo
	cartaoFato = texto({ Name = "Fato", Text = "", TextSize = 16, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, TextYAlignment = Enum.TextYAlignment.Top, Position = UDim2.fromOffset(14, 94), Size = UDim2.new(1, -28, 0, 110), Parent = cartao })
	cartaoLonge = texto({ Name = "Longe", Text = "", TextSize = 14, TextColor3 = COR.fraco, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(14, 206), Size = UDim2.new(1, -28, 0, 34), Parent = cartao })
	cartaoViajar = botaoDe({ Name = "Viajar", AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 14, 1, -12), Size = UDim2.new(1, -28, 0, 44) }, "Viajar", "forte", function()
		if selecionado then
			irPara(selecionado)
			PainelUniverso.fechar()
		end
	end)
	cartaoViajar.Parent = cartao
end

------------------------------------------------------------------ lista

local function marcarItem(o)
	local it = itens[o]
	if it then
		local sim = descobertos[o.id] == true
		it.marca.Text = if sim then "✓" else ""
		it.nome.TextColor3 = if sim then COR.amarelo else COR.texto
	end
end

local function criarLista()
	lista = novo("ScrollingFrame", {
		Name = "Lista", Position = UDim2.fromOffset(14, 104), Size = UDim2.new(1, -340, 1, -118), CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y,
		ScrollBarThickness = 6, ScrollBarImageColor3 = COR.fraco, BackgroundTransparency = 1, BorderSizePixel = 0, Parent = janela,
	}, { novo("UIListLayout", { Padding = UDim.new(0, 5), SortOrder = Enum.SortOrder.LayoutOrder }), novo("UIPadding", { PaddingRight = UDim.new(0, 10) }) })
	local todos = { Galaxia.SOL }
	for _, o in Galaxia.CATALOGO do
		table.insert(todos, o)
	end
	for i, o in todos do
		local linha = novo("TextButton", {
			Name = o.id, LayoutOrder = i, Size = UDim2.new(1, 0, 0, 48), BackgroundColor3 = COR.claro, BackgroundTransparency = 0.25, AutoButtonColor = true, Text = "", Visible = false, Parent = lista,
		}, { canto(10) })
		texto({ Name = "Icone", Text = ICONES[o.tipo] or "✦", TextSize = 22, TextColor3 = if o.tipo == "buraco" then rgb(255, 170, 90) elseif o.cor then o.cor elseif o.cores then o.cores[1] else rgb(220, 224, 255), Position = UDim2.fromOffset(6, 0), Size = UDim2.fromOffset(34, 48), Parent = linha })
		local nome = texto({ Name = "Nome", Text = if o.sol then "Sol (voltar para casa)" else o.nome, TextSize = 16, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, Position = UDim2.fromOffset(44, 5), Size = UDim2.new(1, -80, 0, 20), Parent = linha })
		local sub = texto({ Name = "Sub", Text = o.sub or "", TextSize = 13, TextColor3 = COR.fraco, TextXAlignment = Enum.TextXAlignment.Left, TextTruncate = Enum.TextTruncate.AtEnd, Position = UDim2.fromOffset(44, 25), Size = UDim2.new(1, -80, 0, 17), Parent = linha })
		local marca = texto({ Name = "Marca", Text = "", TextSize = 20, Font = GROSSA, TextColor3 = COR.amarelo, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -8, 0, 0), Size = UDim2.fromOffset(28, 48), Parent = linha })
		linha.Activated:Connect(function()
			mostrarCartao(o, false)
		end)
		itens[o] = { linha = linha, sub = sub, nome = nome, marca = marca }
		marcarItem(o)
	end
end

------------------------------------------------------------------ mapa

-- desenho da Via Láctea vista de cima, feito com a mesma conta da quantidade de estrelas
local function pintarVia(n)
	local ok, c = pcall(function()
		local buf = buffer.create(n * n * 4)
		local CX, CY, CZ = Galaxia.CX, Galaxia.CY, Galaxia.CZ
		local metade = ZOOMS[2].al * AL
		for j = 0, n - 1 do
			for i = 0, n - 1 do
				local a, b = ((i + 0.5) / n * 2 - 1) * metade, (1 - (j + 0.5) / n * 2) * metade
				-- o meio da imagem é o centro da galáxia; para a esquerda fica o Sol
				local x, y, z = CX + GX.X * a + GY.X * b, CY + GX.Y * a + GY.Y * b, CZ + GX.Z * a + GY.Z * b
				local d = Galaxia.densidade(x, y, z)
				local r = sqrt(a * a + b * b) / AL
				local k = clamp(d / 3, 0, 1) ^ 0.6
				local miolo = exp(-r / 4000)
				local cr, cg, cb = 120 + 135 * miolo, 140 + 100 * miolo, 255 - 90 * miolo
				buffer.writeu32(buf, (j * n + i) * 4, floor(clamp(k * 0.95, 0, 1) * 255) * 0x1000000 + floor(cb) * 0x10000 + floor(cg) * 0x100 + floor(cr))
			end
			if j % 16 == 0 then
				task.wait()
			end
		end
		local img = AssetService:CreateEditableImage({ Size = Vector2.new(n, n) })
		img:WritePixelsBuffer(Vector2.zero, Vector2.new(n, n), buf)
		return Content.fromObject(img)
	end)
	return if ok then c else nil
end

local function noMapa(x, y, z)
	local zm = ZOOMS[zoom]
	if zm.centro then
		x, y, z = x - zm.centro[1], y - zm.centro[2], z - zm.centro[3]
	end
	local a = (x * GX.X + y * GX.Y + z * GX.Z) / AL
	local b = (x * GY.X + y * GY.Y + z * GY.Z) / AL
	if zm.log then
		-- 100 mil anos-luz no meio, o tamanho do universo na beirada
		local d = sqrt(x * x + y * y + z * z) / AL
		local plano = sqrt(a * a + b * b)
		if plano < 1 then
			return 0.5, 0.5
		end
		local k = clamp(math.log10(max(d, 1e5) / 1e5) / math.log10(zm.al / 1e5), 0, 1) * 0.47
		return 0.5 + a / plano * k, 0.5 - b / plano * k
	end
	return 0.5 + a / zm.al * 0.5, 0.5 - b / zm.al * 0.5
end

local function desenharMapa()
	if not mapa.Visible then
		return
	end
	local z = ZOOMS[zoom]
	mapaZoom.Text = z.nome
	mapaImagem.Visible = z.imagem == true and mapaImagem.ImageContent ~= nil
	local ocupados = {}
	for o, p in pontos do
		local px, py = noMapa(o.x, o.y, o.z)
		-- grande demais para esta escala (ou pequeno demais): não mostra
		local cabe = px > 0.02 and px < 0.98 and py > 0.02 and py < 0.98
		local tamanho = if z.log then 0.01 else o.raio / AL / z.al
		local mostra = cabe and tamanho < 0.6 and (o.tipo ~= "estrela" or z.al < 20000 or o.sol) and not (o.casa and z.imagem)
		if o.id == "m87bn" or (o.id == "centro" and not z.imagem) or (o.id == "sgra" and not z.imagem) then
			mostra = false
		end
		p.ponto.Visible = mostra
		if mostra then
			p.ponto.Position = UDim2.fromScale(px, py)
			local s = clamp(tamanho * 2 * 300, 7, 26)
			p.ponto.Size = UDim2.fromOffset(s, s)
			-- nomes não ficam um em cima do outro
			local chave = floor(px * 12) .. "," .. floor(py * 20)
			p.nome.Visible = not ocupados[chave] or o == destinoAtual
			ocupados[chave] = true
			p.nome.TextColor3 = if o == destinoAtual then COR.amarelo elseif descobertos[o.id] then rgb(255, 230, 160) else COR.texto
		end
	end
	local px, py = noMapa(ux, uy, uz)
	mapaVoce.Position = UDim2.fromScale(clamp(px, 0, 1), clamp(py, 0, 1))
	if destinoAtual then
		-- o desenho é quadrado: a mesma conta vale para os dois eixos
		local dx, dy = noMapa(destinoAtual.x, destinoAtual.y, destinoAtual.z)
		local a, b = Vector2.new(clamp(px, 0, 1), clamp(py, 0, 1)), Vector2.new(dx, dy)
		local meio = (a + b) / 2
		mapaRumo.Visible = true
		mapaRumo.Position = UDim2.fromScale(meio.X, meio.Y)
		mapaRumo.Size = UDim2.new((b - a).Magnitude, 0, 0, 2)
		mapaRumo.Rotation = math.deg(math.atan2(b.Y - a.Y, b.X - a.X))
	else
		mapaRumo.Visible = false
	end
end

local function criarMapa()
	mapa = novo("Frame", { Name = "Mapa", Visible = false, BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 104), Size = UDim2.new(1, -28, 1, -118), Parent = janela })
	mapaDesenho = novo("Frame", {
		Name = "Desenho", ClipsDescendants = true, BackgroundColor3 = rgb(6, 8, 16), AnchorPoint = Vector2.new(0, 0), Size = UDim2.new(1, -160, 1, 0), Parent = mapa,
	}, { canto(10), novo("UIAspectRatioConstraint", { AspectRatio = 1, DominantAxis = Enum.DominantAxis.Height }) })
	mapaImagem = novo("ImageLabel", { Name = "Via", BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Visible = false, Parent = mapaDesenho })
	mapaRumo = novo("Frame", { Name = "Rumo", AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = COR.amarelo, BackgroundTransparency = 0.3, BorderSizePixel = 0, Visible = false, Parent = mapaDesenho })
	mapaPontos = novo("Frame", { Name = "Pontos", BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Parent = mapaDesenho })
	local todos = { Galaxia.SOL }
	for _, o in Galaxia.CATALOGO do
		table.insert(todos, o)
	end
	for _, o in todos do
		local cor = if o.tipo == "buraco" then rgb(255, 150, 60) elseif o.cor then o.cor elseif o.cores then o.cores[1] else rgb(200, 210, 255)
		local p = novo("TextButton", { Name = o.id, Text = "", AutoButtonColor = false, AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = cor, Size = UDim2.fromOffset(8, 8), Visible = false, Parent = mapaPontos }, { canto(13) })
		local n = texto({ Name = "Nome", Text = o.nome, TextSize = 12, AnchorPoint = Vector2.new(0, 0.5), Position = UDim2.new(1, 4, 0.5, 0), Size = UDim2.fromOffset(150, 14), TextXAlignment = Enum.TextXAlignment.Left, TextStrokeTransparency = 0.3, Parent = p })
		p.Activated:Connect(function()
			mostrarCartao(o, false)
		end)
		pontos[o] = { ponto = p, nome = n }
	end
	mapaVoce = texto({ Name = "Voce", Text = "▲", TextSize = 18, Font = GROSSA, TextColor3 = COR.amarelo, TextStrokeTransparency = 0.2, AnchorPoint = Vector2.new(0.5, 0.5), Size = UDim2.fromOffset(20, 20), ZIndex = 3, Parent = mapaDesenho })
	-- controles do zoom
	local lado = novo("Frame", { Name = "Lado", BackgroundTransparency = 1, AnchorPoint = Vector2.new(1, 0), Position = UDim2.fromScale(1, 0), Size = UDim2.new(0, 150, 1, 0), Parent = mapa },
		{ novo("UIListLayout", { Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }) })
	texto({ Name = "Titulo", Text = "Escala", TextSize = 14, TextColor3 = COR.fraco, LayoutOrder = 0, Size = UDim2.new(1, 0, 0, 18), TextXAlignment = Enum.TextXAlignment.Left, Parent = lado })
	mapaZoom = texto({ Name = "Zoom", Text = "", TextSize = 18, Font = GROSSA, TextColor3 = COR.amarelo, LayoutOrder = 1, Size = UDim2.new(1, 0, 0, 24), TextXAlignment = Enum.TextXAlignment.Left, Parent = lado })
	for i, z in ZOOMS do
		local b = botaoDe({ Name = z.nome, LayoutOrder = 1 + i, Size = UDim2.new(1, 0, 0, 38), TextSize = 15 }, z.nome, "normal", function()
			zoom = i
			desenharMapa()
		end)
		b.Parent = lado
	end
	texto({ Name = "Legenda", Text = "▲ você   ✓ dourado = descoberto", TextSize = 12, TextColor3 = COR.fraco, TextWrapped = true, LayoutOrder = 9, Size = UDim2.new(1, 0, 0, 34), TextXAlignment = Enum.TextXAlignment.Left, Parent = lado })
	task.spawn(function()
		local c = pintarVia(160)
		if c then
			mapaImagem.ImageContent = c
			desenharMapa()
		end
	end)
end

------------------------------------------------------------------ janela

local function trocarAba(id)
	aba = id
	for _, a in ABAS do
		local b = abas[a.id]
		local sim = a.id == id
		b.BackgroundColor3 = if sim then COR.amarelo else COR.claro
		b.TextColor3 = if sim then COR.fundo else COR.texto
	end
	local naLista = id ~= "mapa"
	lista.Visible = naLista
	mapa.Visible = not naLista
	if naLista then
		local tipos
		for _, a in ABAS do
			if a.id == id then
				tipos = a.tipos
			end
		end
		for o, it in itens do
			it.linha.Visible = tipos[o.tipo] == true
		end
		lista.CanvasPosition = Vector2.zero
	else
		cartao.Visible = false
		desenharMapa()
	end
end

local function criarJanela()
	janela = novo("Frame", {
		Name = "Janela", Active = true, Visible = false, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.fromOffset(700, 470),
		BackgroundColor3 = COR.fundo, BackgroundTransparency = 0.05, Parent = tela,
	}, { canto(16), borda(BRANCO, 0.85) })
	texto({ Name = "Titulo", Text = "UNIVERSO", TextSize = 24, Font = GROSSA, TextColor3 = COR.amarelo, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(18, 12), Size = UDim2.fromOffset(200, 30), Parent = janela })
	contador = texto({ Name = "Contador", Text = "", TextSize = 15, TextColor3 = COR.fraco, TextXAlignment = Enum.TextXAlignment.Left, Position = UDim2.fromOffset(150, 18), Size = UDim2.fromOffset(300, 20), Parent = janela })
	local fechar = botaoDe({ Name = "Fechar", Modal = true, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -14, 0, 12), Size = UDim2.fromOffset(40, 36) }, "X", "normal", function()
		PainelUniverso.fechar()
	end)
	fechar.Parent = janela
	local faixa = novo("Frame", { Name = "Abas", BackgroundTransparency = 1, Position = UDim2.fromOffset(14, 56), Size = UDim2.new(1, -28, 0, 38), Parent = janela },
		{ novo("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 6), SortOrder = Enum.SortOrder.LayoutOrder }) })
	abas = {}
	for i, a in ABAS do
		local b = botaoDe({ Name = a.id, LayoutOrder = i, Size = UDim2.new(1 / #ABAS, -5, 1, 0), TextSize = 15 }, a.nome, "normal", function()
			trocarAba(a.id)
		end)
		b.Parent = faixa
		abas[a.id] = b
	end
	criarLista()
	criarMapa()
end

local function contar()
	if contador then
		contador.Text = "Descobertas: " .. nDescobertos .. " de " .. Galaxia.TOTAL
	end
end

------------------------------------------------------------------ o que o Universo chama

function PainelUniverso.criar(aoViajar)
	irPara = aoViajar
	local gui = eu:WaitForChild("PlayerGui")
	tela = novo("ScreenGui", { Name = "Universo", ResetOnSpawn = false, Enabled = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, DisplayOrder = 4, Parent = gui })

	hud = novo("Frame", {
		Name = "Onde", Visible = false, AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 58), Size = UDim2.fromOffset(470, 78),
		BackgroundColor3 = COR.fundo, BackgroundTransparency = 0.2, Parent = tela,
	}, { canto(14), borda(BRANCO, 0.88) })
	hudOnde = texto({ Name = "Lugar", Text = "", TextSize = 20, Font = GROSSA, TextColor3 = COR.amarelo, Position = UDim2.fromOffset(0, 6), Size = UDim2.new(1, 0, 0, 24), Parent = hud })
	hudInfo = texto({ Name = "Info", Text = "", TextSize = 15, TextColor3 = COR.fraco, Position = UDim2.fromOffset(0, 30), Size = UDim2.new(1, 0, 0, 19), Parent = hud })
	hudRumo = texto({ Name = "Rumo", Text = "", TextSize = 14, TextColor3 = COR.texto, Position = UDim2.fromOffset(0, 50), Size = UDim2.new(1, 0, 0, 17), Parent = hud })
	local fundoBarra = novo("Frame", { Name = "Barra", BackgroundColor3 = COR.claro, BorderSizePixel = 0, AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -5), Size = UDim2.new(1, -40, 0, 3), Parent = hud }, { canto(2) })
	hudBarra = novo("Frame", { Name = "Cheio", BackgroundColor3 = COR.amarelo, BorderSizePixel = 0, Size = UDim2.fromScale(0, 1), Parent = fundoBarra }, { canto(2) })

	botao = novo("TextButton", {
		Name = "Botao", Visible = false, Position = UDim2.fromOffset(12, 12), Size = UDim2.fromOffset(150, 44), BackgroundColor3 = COR.fundo, BackgroundTransparency = 0.12,
		Font = GROSSA, TextSize = 17, TextColor3 = COR.texto, Text = "✦ Universo", Parent = tela,
	}, { canto(12), borda(COR.amarelo, 0.4, 2) })
	texto({ Name = "Tecla", Text = "U", TextSize = 13, TextColor3 = COR.fraco, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -8, 0, 4), Size = UDim2.fromOffset(14, 14), Parent = botao })
	botao.Activated:Connect(function()
		PainelUniverso.alternar()
	end)

	criarJanela()
	criarCartao()
	trocarAba("estrela")
	contar()

	-- tela pequena = tudo menor
	local escalas = {}
	for _, o in { hud, botao, janela, cartao } do
		table.insert(escalas, novo("UIScale", { Parent = o }))
	end
	local function ajustar()
		local v = workspace.CurrentCamera.ViewportSize
		local e = clamp(min(v.Y / 760, v.X / 1100), 0.55, 1.2)
		for _, s in escalas do
			s.Scale = e
		end
	end
	workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(ajustar)
	ajustar()
end

-- a tela inteira (some quando o jogador está num planeta)
function PainelUniverso.mostrar(sim)
	if tela then
		tela.Enabled = sim
		if not sim then
			PainelUniverso.fechar()
		end
	end
end

-- o botão aparece para quem pilota no espaço
function PainelUniverso.botao(sim)
	if botao and botao.Visible ~= sim then
		botao.Visible = sim
		if not sim then
			PainelUniverso.fechar()
		end
	end
end

function PainelUniverso.aberto()
	return aberto
end

function PainelUniverso.fechar()
	if not janela then
		return
	end
	aberto = false
	janela.Visible = false
	if cartao.Parent == janela then
		cartao.Visible = false
	end
end

function PainelUniverso.alternar()
	if not janela then
		return
	end
	if not aberto and not botao.Visible then
		Interface.avisar("Pilote um foguete no espaço para abrir o mapa do universo.")
		return
	end
	aberto = not aberto
	janela.Visible = aberto
	if aberto then
		cartao.Visible = false
		trocarAba(aba)
		PainelUniverso.posicao(ux, uy, uz, true, destinoAtual)
	else
		PainelUniverso.fechar()
	end
end

function PainelUniverso.descobriu(id)
	if descobertos[id] then
		return
	end
	descobertos[id] = true
	nDescobertos += 1
	local o = Galaxia.porId[id]
	if o then
		marcarItem(o)
	end
	contar()
end

-- chegou num lugar: o cartão aparece sozinho
function PainelUniverso.cartao(o)
	if not aberto then
		mostrarCartao(o, true)
	end
end

local tHud = 0
-- d = { fora, onde, doSol, velocidade, destino, falta, progresso, segundos, carona }
function PainelUniverso.hud(d)
	if not hud then
		return
	end
	local agora = os.clock()
	if agora < tHud then
		return
	end
	tHud = agora + 0.15
	hud.Visible = d.fora
	if not d.fora then
		return
	end
	hudOnde.Text = d.onde
	hudInfo.Text = d.doSol .. " do Sol  ·  " .. d.velocidade
	if d.carona then
		hudRumo.Text = "De carona com " .. d.carona
	elseif d.destino then
		hudRumo.Text = "Piloto automático: "
			.. d.destino
			.. (if d.falta then "  ·  faltam " .. d.falta else "")
			.. (if d.segundos and d.segundos > 0.5 then "  ·  chegada em " .. math.ceil(d.segundos - 0.5) .. " s" else "")
	else
		hudRumo.Text = "Segure para frente para acelerar  ·  U abre o mapa"
	end
	hudBarra.Parent.Visible = d.destino ~= nil
	hudBarra.Size = UDim2.fromScale(clamp(d.progresso or 0, 0, 1), 1)
end

local tPos = 0
-- onde a câmera está no universo: distâncias da lista, do cartão e o mapa
function PainelUniverso.posicao(x, y, z, agora, destino)
	ux, uy, uz = x, y, z
	destinoAtual = destino
	if not aberto and not (cartao and cartao.Visible) then
		return
	end
	local t = os.clock()
	if t < tPos and not agora then
		return
	end
	tPos = t + 0.3
	if aberto and aba ~= "mapa" then
		for o, it in itens do
			if it.linha.Visible then
				it.sub.Text = (o.sub or "") .. "  ·  " .. Galaxia.distancia(distancia(o))
			end
		end
	end
	if selecionado and cartao.Visible then
		local d = distancia(selecionado)
		cartaoLonge.Text = "A " .. Galaxia.distancia(d) .. " de você" .. (if selecionado.sol then "" else "  ·  " .. Galaxia.distancia(sqrt(selecionado.x ^ 2 + selecionado.y ^ 2 + selecionado.z ^ 2)) .. " do Sol")
	end
	if aberto and aba == "mapa" then
		desenharMapa()
	end
end

return PainelUniverso
