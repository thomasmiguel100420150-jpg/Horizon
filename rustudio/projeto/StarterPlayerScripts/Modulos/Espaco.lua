--[[
	ESPAÇO: o cenário fora do mapa e o céu de cada lugar. Tudo só visual, roda no cliente.

	- construir() monta a ilha em volta da arena, as estrelas, o globo da Terra, os planetas e o Sol,
	  aos pouquinhos, para não travar o jogo.
	- ambiente(mundo, altura, pos) troca a luz, o ar e o céu conforme o lugar e a altura:
	  subindo, o azul vai sumindo e as estrelas aparecem.
	- A Roblox não desenha o que está a mais de uns 3000 studs da câmera (no gráfico mais baixo, 500).
	  Por isso o que está longe é desenhado mais perto e menor na mesma proporção: na tela fica igual.
]]

local AssetService = game:GetService("AssetService")
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Malhas = require(script.Parent.Malhas)
local Mundos = require(ReplicatedStorage.Mundos)
local Texturas = require(script.Parent.Texturas)
local Universo = require(script.Parent.Universo)

local Espaco = { pronto = false }
Espaco.escuro = 0 -- quanto do Sol já acabou (0 a 1): o dia vai virando noite

local rgb = Color3.fromRGB
local clamp, rad = math.clamp, math.rad

local pasta, astros, estrelas, cupula, pintarCupula
local corpos = {} -- [mundo] = { pecas = { { peca, tamanho, giro } }, halo }. A bola é a primeira peça
local daTerra = {} -- cenário em volta do mapa: { { peca, tamanho, pos } }
local nomes = {} -- [mundo] = o nome que flutua em cima dele

local function degrau(a, b, x)
	x = clamp((x - a) / (b - a), 0, 1)
	return x * x * (3 - 2 * x)
end

------------------------------------------------------------------ construção

-- roda f; se o jogo não deixar criar malhas e imagens, usa o plano B
local function tentar(nome, f, planoB)
	local ok, r = pcall(f)
	if ok then
		return r
	end
	warn("[Espaco] " .. nome .. " no modo simples: " .. tostring(r))
	return planoB and planoB()
end

local function peca(nome, tamanho, cor, material)
	local p = Instance.new("Part")
	p.Name = nome
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	p.Size, p.Color, p.Material = tamanho, cor, material or Enum.Material.Plastic
	return p
end

-- bola comum do Roblox. Acima de 2048 studs só esticando com SpecialMesh
local function bolaSimples(m)
	local d = m.raio * 2
	local p = peca(m.nome, Vector3.one * math.min(d, 2000), m.cor, if m == Mundos.sol then Enum.Material.Neon else nil)
	local s = Instance.new("SpecialMesh")
	s.MeshType = Enum.MeshType.Sphere
	s.Scale = Vector3.one * (d / p.Size.X)
	s.Parent = p
	return p
end

-- halo de luz em volta do Sol
local function halo(sol)
	local n = 96
	local buf = buffer.create(n * n * 4)
	for j = 0, n - 1 do
		for i = 0, n - 1 do
			local x, y = (i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1
			local k = math.max(1 - math.sqrt(x * x + y * y), 0)
			buffer.writeu32(buf, (j * n + i) * 4, 0x00FFFFFF + math.floor(255 * k ^ 2.6) * 0x1000000)
		end
	end
	local img = AssetService:CreateEditableImage({ Size = Vector2.new(n, n) })
	img:WritePixelsBuffer(Vector2.zero, Vector2.new(n, n), buf)
	local g = Instance.new("BillboardGui")
	g.Name = "Halo"
	g.Size = UDim2.fromScale(Mundos.sol.raio * 5.6, Mundos.sol.raio * 5.6)
	g.LightInfluence = 0
	g.Adornee = sol
	local l = Instance.new("ImageLabel")
	l.BackgroundTransparency = 1
	l.Size = UDim2.fromScale(1, 1)
	l.ImageContent = Content.fromObject(img)
	l.ImageColor3 = rgb(255, 176, 84)
	l.Parent = g
	g.Parent = sol
	return g
end

local function porAstro(m, bola, respirar)
	local p
	local c = { pecas = {} }
	local function guardar(x)
		x.Parent = astros
		table.insert(c.pecas, { peca = x, tamanho = x.Size, giro = x.CFrame.Rotation })
	end
	if m == Mundos.sol then
		p = tentar("Sol", function()
			local b
			b, c.forma = Malhas.bola(32, m.raio / 1000, Texturas.pintor("sol"))
			b.Size = Vector3.one * 2000
			b.Material = Enum.Material.Neon
			b.Color = Color3.new(1, 1, 1)
			return b
		end, function()
			return bolaSimples(m)
		end)
		p.Position = m.centro
		c.halo = tentar("halo do Sol", function()
			return halo(p)
		end)
	else
		p = if bola then bola:Clone() else bolaSimples(m)
		if bola then
			p.Size = Vector3.one * m.raio * 2
			p.Color = m.cor
		end
		if m == Mundos.terra then
			-- o Brasil fica virado para o lado por onde se sai
			p.CFrame = CFrame.new(m.centro) * CFrame.Angles(rad(-58), 0, 0) * CFrame.Angles(0, rad(52), 0)
		else
			p.Position = m.centro
		end
	end
	p.Name = m.nome
	guardar(p)
	corpos[m] = c
	if bola and m ~= Mundos.sol then
		tentar("pintura de " .. m.nome, function()
			p.TextureContent = Texturas.astro(m.id, if m == Mundos.terra then 224 else 128, respirar)
		end)
	end
	if m.id == "saturno" then
		tentar("anel de Saturno", function()
			local a = Malhas.anel(m.raio * 1.28, m.raio * 2.2)
			-- inclinado o bastante para aparecer no horizonte de quem pousa lá
			a.CFrame = CFrame.new(m.centro) * CFrame.Angles(rad(38), 0, 0)
			guardar(a)
		end)
	end
end

local function guardarDaTerra(p)
	p.Parent = pasta
	table.insert(daTerra, { peca = p, tamanho = p.Size, pos = p.Position })
end

-- Maquete da arena, escondida embaixo do chão. Lá do alto, quando a Roblox para de desenhar a arena,
-- é ela que aparece no lugar. { tamanho, posição, cor }
local MAQUETE = {
	{ Vector3.new(256, 1, 256), Vector3.new(0, -9, 0), rgb(255, 197, 49) },
	{ Vector3.new(247, 1, 247), Vector3.new(0, -7.5, 0), rgb(106, 143, 80) },
	{ Vector3.new(136, 1, 156), Vector3.new(-4, -6, 0), rgb(201, 197, 188) },
	{ Vector3.new(56, 1, 60), Vector3.new(0, -4.8, -76), rgb(226, 222, 214) },
	{ Vector3.new(38, 1, 247), Vector3.new(89, -6, 0), rgb(201, 197, 188) },
	{ Vector3.new(24, 1, 247), Vector3.new(88, -4.8, 0), rgb(66, 68, 75) },
}

-- fatia = quanto tempo por quadro a construção pode usar (segundos)
function Espaco.construir(fatia)
	local t = os.clock()
	local function respirar()
		if os.clock() - t > fatia then
			task.wait()
			t = os.clock()
		end
	end
	pasta = Instance.new("Folder")
	pasta.Name = "Cenario"
	pasta.Parent = workspace
	astros = Instance.new("Folder")
	astros.Name = "Astros"

	tentar("ilha", function()
		guardarDaTerra(Malhas.ilha(respirar))
	end, function()
		-- sem malhas: só o mar em volta da arena
		local mar = peca("Mar", Vector3.new(2048, 1, 2048), rgb(40, 108, 158))
		mar.Position = Vector3.new(0, Malhas.MAR - 4, 0)
		guardarDaTerra(mar)
	end)
	for _, x in MAQUETE do
		local p = peca("Maquete", x[1], x[3], Enum.Material.SmoothPlastic)
		p.Position = x[2]
		guardarDaTerra(p)
	end
	tentar("nuvens", function()
		guardarDaTerra(Malhas.nuvens(respirar))
	end)
	estrelas = tentar("estrelas", function()
		return Malhas.estrelas(respirar)
	end)
	if estrelas then
		estrelas.Transparency = 1
		estrelas.Parent = pasta
	end
	tentar("céu dos planetas", function()
		cupula, pintarCupula = Malhas.cupula()
		cupula.Transparency = 1
		cupula.Parent = pasta
	end)
	local bola = tentar("bolas", function()
		return Malhas.bola(20)
	end)
	porAstro(Mundos.terra, bola, respirar)
	for _, m in Mundos.lista do
		if m ~= Mundos.terra then
			porAstro(m, bola, respirar)
		end
	end
	Espaco.pronto = true
end

------------------------------------------------------------------ o céu de cada lugar

-- luz e ar no espaço
local VAZIO = {
	Ambient = rgb(50, 52, 64), OutdoorAmbient = rgb(50, 52, 64), Brightness = 3, EnvironmentDiffuseScale = 0, EnvironmentSpecularScale = 0,
	Density = 0, Offset = 0, Color = rgb(0, 0, 0), Decay = rgb(0, 0, 0), Glare = 0, Haze = 0,
	estrelas = 1,
}

-- a cor do céu no horizonte e no alto (nil = sem ar, só estrelas), e a luz da sombra.
-- fechado = as nuvens escondem o Sol e os outros astros
local function ceu(horizonte, alto, ambiente, brilho, fechado)
	local c = table.clone(VAZIO)
	c.Ambient, c.OutdoorAmbient, c.Brightness = ambiente, ambiente, brilho
	c.horizonte, c.alto, c.fechado = horizonte, alto, fechado
	return c
end

local CEUS = {
	mercurio = ceu(nil, nil, rgb(92, 86, 82), 3),
	lua = ceu(nil, nil, rgb(82, 84, 92), 3),
	venus = ceu(rgb(214, 156, 76), rgb(176, 104, 36), rgb(140, 112, 74), 2, true),
	marte = ceu(rgb(196, 138, 100), rgb(120, 74, 58), rgb(112, 92, 84), 2.6),
	jupiter = ceu(rgb(196, 152, 112), rgb(112, 66, 48), rgb(112, 98, 88), 2.4),
	saturno = ceu(rgb(206, 180, 128), rgb(126, 94, 60), rgb(114, 104, 88), 2.4),
	urano = ceu(rgb(134, 198, 206), rgb(48, 112, 140), rgb(88, 108, 116), 2.4),
	netuno = ceu(rgb(62, 100, 196), rgb(16, 30, 96), rgb(72, 88, 128), 2.4),
}

local terra -- a luz original do mapa, lida no começo
local ar, sky
local DA_LUZ = { "Ambient", "OutdoorAmbient", "Brightness", "EnvironmentDiffuseScale", "EnvironmentSpecularScale" }
local DO_AR = { "Density", "Offset", "Color", "Decay", "Glare", "Haze" }
local hora, latitude

function Espaco.lerLuz()
	ar = Lighting:FindFirstChildOfClass("Atmosphere")
	sky = Lighting:FindFirstChildOfClass("Sky")
	terra = { estrelas = 0 }
	for _, p in DA_LUZ do
		terra[p] = Lighting[p]
	end
	for _, p in DO_AR do
		terra[p] = ar[p]
	end
	hora, latitude = Lighting.ClockTime, Lighting.GeographicLatitude
end

local function por(o, p, valor)
	if o[p] ~= valor then
		o[p] = valor
	end
end

local function aplicar(a, b, k)
	for lista, o in { [DA_LUZ] = Lighting, [DO_AR] = ar } do
		for _, p in lista do
			local x, y = a[p], b[p]
			local v = if k <= 0 then x elseif k >= 1 then y elseif typeof(x) == "Color3" then x:Lerp(y, k) else x + (y - x) * k
			if Espaco.escuro > 0 and (p == "Brightness" or p == "Ambient" or p == "OutdoorAmbient") then
				local f = 1 - 0.3 * Espaco.escuro
				v = if typeof(v) == "Color3" then Color3.new(v.R * f, v.G * f, v.B * f) else v * f
			end
			por(o, p, v)
		end
	end
end

-- vira a luz do jogo para vir de uma direção
local apontado
local horaPosta
local ceuAtual
local function luzDe(d)
	if apontado and apontado:Dot(d) > 0.999998 then
		return
	end
	apontado = d
	Lighting.GeographicLatitude = 23.5 + math.deg(math.asin(clamp(d.Z, -1, 1)))
	Lighting.ClockTime = (math.atan2(d.X, -d.Y) % (2 * math.pi)) * 24 / (2 * math.pi)
end

------------------------------------------------------------------ espaço sem malhas

-- Quando o jogo não deixa criar malhas, o céu preto é o próprio céu da Roblox pintado de preto,
-- e as estrelas são bolinhas em volta da câmera
local LADOS = { "SkyboxBk", "SkyboxDn", "SkyboxFt", "SkyboxLf", "SkyboxRt", "SkyboxUp" }
local ceuDaTerra
local pontinhos, lugares, onde

local function ceuPreto(sim)
	if sim == (ceuDaTerra ~= nil) then
		return
	end
	if sim then
		ceuDaTerra = {}
		for _, l in LADOS do
			ceuDaTerra[l] = sky[l]
			sky[l] = "rbxasset://textures/blackBkg_square.png"
		end
		if not pontinhos then
			pontinhos, lugares, onde = {}, {}, {}
			local s = Random.new(7)
			for i = 1, 160 do
				local p = peca("Estrela", Vector3.one * s:NextNumber(0.5, 1.7), rgb(255, 255, 255):Lerp(if i % 3 == 0 then rgb(255, 190, 130) else rgb(150, 190, 255), s:NextNumber(0, 0.6)), Enum.Material.Neon)
				p.Shape = Enum.PartType.Ball
				pontinhos[i], lugares[i] = p, s:NextUnitVector() * 470
			end
		end
	else
		for l, x in ceuDaTerra do
			sky[l] = x
		end
		ceuDaTerra = nil
	end
	for _, p in pontinhos do
		p.Parent = if sim then pasta else nil
	end
end

local function moverPontinhos(cam)
	for i, v in lugares do
		onde[i] = CFrame.new(cam + v)
	end
	workspace:BulkMoveTo(pontinhos, onde, Enum.BulkMoveMode.FireCFrameChanged)
end

------------------------------------------------------------------ o que está longe
local ACHATAR = 0.12 -- quanto menor, mais juntos ficam os astros distantes
local ALTO = 900 -- acima desta altura o cenário da Terra começa a encolher

-- distância até a beirada da bola: com ela, quem está na frente continua na frente
-- Onde desenhar um astro. Quem está pousado num astro que o buraco negro tirou do lugar não sai de
-- onde está: para ele, são os outros que se mexem
local aqui, desvio = nil, Vector3.zero
local function lugarDe(m)
	if m == aqui then
		return m.casa, m.raioCheio
	end
	return m.centro - desvio, m.raio
end

local function bordaDe(centro, raio, cam)
	local d = (centro - cam).Magnitude
	return math.sqrt(math.max(d * d - raio * raio, 1)), d
end

local function borda(m, cam)
	local centro, raio = lugarDe(m)
	local b, d = bordaDe(centro, raio, cam)
	return b, d, raio
end

-- até que distância os astros ficam no lugar e no tamanho de verdade. Cresce perto de um astro,
-- para ele nunca ser desenhado colado na câmera, na frente do foguete
local function perto(mundo, cam)
	local p = 250
	for m in corpos do
		if not m.destruido then
			local b, d, raio = borda(m, cam)
			local s = math.min((if m == mundo then 450 else 300) / math.max(d - raio, 1), 1)
			p = math.max(p, (b * s / b ^ ACHATAR) ^ (1 / (1 - ACHATAR)))
		end
	end
	return p
end

local function encolher(b, p)
	return if b > p then p * (b / p) ^ ACHATAR / b else 1
end

-- põe as peças de um astro num lugar. k = tamanho, comparado com o de quando foi feito
local function colocar(c, pos, k, esconder)
	local cam = workspace.CurrentCamera.CFrame.Position
	for _, x in c.pecas do
		local t = x.tamanho * k
		if x.malha then
			-- bola que cresce mais que o limite de uma peça: o resto fica com a malha
			local d = math.max(t.X, 0.05)
			t = Vector3.one * math.min(d, 2000)
			por(x.malha, "Scale", Vector3.one * (d / t.X))
		elseif x.limite then
			t *= math.min(x.limite / t.X, 1)
		end
		if math.abs(x.peca.Size.X - t.X) > t.X * 0.0004 then
			x.peca.Size = t
		end
		if x.encara then
			-- disco sempre de frente para a câmera
			x.giro = CFrame.lookAt(Vector3.zero, cam - pos) * CFrame.Angles(math.pi / 2, 0, 0)
		end
		por(x.peca, "CFrame", x.giro + (if x.longe then pos + x.longe * k else pos))
		por(x.peca, "Transparency", math.max(esconder, x.alfa or 0))
		por(x.peca, "Parent", c.pai or astros)
	end
end

-- esconder = 0 (aparece) a 1 (as nuvens tapam)
local function desenhar(m, mundo, altura, cam, esconder, p)
	local c = corpos[m]
	if m.destruido then
		for _, x in c.pecas do
			por(x.peca, "Parent", nil)
		end
		return
	end
	local pos, raio = lugarDe(m)
	local s = encolher(bordaDe(pos, raio, cam), p)
	local extra = 1
	if m.pouso and m ~= Mundos.terra then
		-- de longe a bola pintada cobre a área de pouso; de perto ela encolhe e o chão aparece
		local q = if m == mundo then degrau(Mundos.TETO * 0.25, Mundos.TETO * 0.95, altura) else 1
		extra = 1 + 26 * q / m.raio
		pos -= Vector3.yAxis * (10 * (1 - q))
	end
	pos = cam + (pos - cam) * s
	colocar(c, pos, s * extra * raio / m.raioCheio, esconder)
	local h = c.halo
	if h then
		h.Size = UDim2.fromScale(raio * 5.6 * s, raio * 5.6 * s)
		por(h, "Enabled", esconder < 0.5)
	end
	if nomes[m] then
		nomes[m].StudsOffsetWorldSpace = Vector3.yAxis * (raio * 1.18 * s)
	end
end

------------------------------------------------------------------ buraco negro

-- anel de luz em volta da sombra do buraco
local function anelDeLuz(bola)
	local n = 160
	local buf = buffer.create(n * n * 4)
	for j = 0, n - 1 do
		for i = 0, n - 1 do
			local x, y = (i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1
			local q = math.sqrt(x * x + y * y) * 2.8 -- 1 = beirada do buraco
			local forte = if q < 1 then degrau(0.9, 1, q) else math.exp(-((q - 1) / 0.16)) + 0.3 * math.max(1 - (q - 1) / 1.8, 0) ^ 2
			forte = math.min(forte, 1)
			local b, g = math.floor(60 + 180 * forte ^ 3), math.floor(130 + 115 * forte)
			buffer.writeu32(buf, (j * n + i) * 4, math.floor(255 * forte) * 0x1000000 + b * 0x10000 + g * 0x100 + 255)
		end
	end
	local img = AssetService:CreateEditableImage({ Size = Vector2.new(n, n) })
	img:WritePixelsBuffer(Vector2.zero, Vector2.new(n, n), buf)
	local g = Instance.new("BillboardGui")
	g.Name = "Anel"
	g.LightInfluence = 0
	g.Adornee = bola
	local l = Instance.new("ImageLabel")
	l.BackgroundTransparency = 1
	l.Size = UDim2.fromScale(1, 1)
	l.ImageContent = Content.fromObject(img)
	l.Parent = g
	g.Parent = bola
	return g
end

local DIRECAO_NO_CEU = Vector3.new(0.35, 0.62, -1).Unit -- onde ele aparece para quem está na Terra
local function deitado(eixo)
	local x = eixo:Cross(Vector3.zAxis).Unit
	return CFrame.fromMatrix(Vector3.zero, x, eixo)
end
local GIRO = deitado(Mundos.EIXO)
local GIRO_NO_CEU = deitado((DIRECAO_NO_CEU * -0.28 + Vector3.new(-0.35, 1, 0.15).Unit * 0.9).Unit)

-- disco chapado; tamanho em raios do buraco
local function prato(nome, tamanho, cor)
	local d = peca(nome, Vector3.new(2000, if nome == "Disco" then 5 else 9, 2000), cor, Enum.Material.Neon)
	local f = Instance.new("CylinderMesh")
	f.Scale = Vector3.new(tamanho, 1, tamanho)
	f.Parent = d
	return d
end

function Espaco.abrirBuraco()	local m = Mundos.buraco
	if corpos[m] or not Espaco.pronto then
		return
	end
	local bola = peca("Buraco", Vector3.one * 2000, Color3.new(0, 0, 0), Enum.Material.Neon)
	local malha = Instance.new("SpecialMesh")
	malha.MeshType = Enum.MeshType.Sphere
	malha.Parent = bola
	local c = { pai = pasta, pecas = { { peca = bola, tamanho = bola.Size, giro = CFrame.identity, malha = malha } } }
	corpos[m] = c -- antes de criar o disco, que demora um pouco
	c.halo = tentar("luz do buraco", function()
		return anelDeLuz(bola)
	end)
	local disco = tentar("disco do buraco", function()
		return Malhas.disco(1350, 3900, 2.5)
	end, function()
		return prato("Disco", 2.5, rgb(206, 92, 24))
	end)
	if not disco:IsA("MeshPart") then
		-- sem malhas: mais um disco, e a luz em volta da sombra feita com discos virados para a câmera
		for _, x in { { prato("Dentro", 1.75, rgb(255, 176, 84)), 0.3, GIRO }, { prato("Luz", 1.1, rgb(255, 206, 140)), 0 }, { prato("Brilho", 1.35, rgb(230, 110, 30)), 0.65 } } do
			if corpos[m] == c then
				table.insert(c.pecas, { peca = x[1], tamanho = x[1].Size, giro = x[3] or CFrame.identity, alfa = x[2], encara = x[3] == nil, limite = 2048, gira = x[3] ~= nil })
			end
		end
	end
	if corpos[m] ~= c then
		return disco:Destroy()
	end
	c.disco = { peca = disco, tamanho = disco.Size, giro = GIRO, alfa = if disco:IsA("MeshPart") then 0.02 else 0.15, gira = true, limite = 2048 }
	table.insert(c.pecas, c.disco)
end

function Espaco.fecharBuraco()
	local c = corpos[Mundos.buraco]
	corpos[Mundos.buraco] = nil
	if c then
		for _, x in c.pecas do
			x.peca:Destroy()
		end
	end
end

-- quem está na Terra vê o buraco no céu, maior a cada vez que ele cresce
local function buracoNoCeu(cam)
	local c = corpos[Mundos.buraco]
	if c then
		local raio = Mundos.buraco.raio
		local r = math.min(raio / 260, 1) * 12 + raio / 1700 * 50
		colocar(c, cam + DIRECAO_NO_CEU * (330 + math.max(r - 200, 0)), r / 1000, 0)
		if c.halo then
			c.halo.Size = UDim2.fromScale(r * 5.6, r * 5.6)
			por(c.halo, "Enabled", true)
		end
	end
end

local function girarDisco(naTerra)
	local c = corpos[Mundos.buraco]
	for _, x in if c then c.pecas else {} do
		if x.gira then
			x.giro = (if naTerra then GIRO_NO_CEU else GIRO) * CFrame.Angles(0, os.clock() * -0.5, 0)
		end
	end
end

--[[
	Prepara um astro para perder pedaços: ganha uma malha só dele e um miolo quente, que aparece
	no fundo das crateras. Demora um pouco; devolve false se o jogo não deixar criar malhas.
]]
local ocupado = false
function Espaco.prepararQuebra(m)
	while ocupado do
		task.wait(0.1) -- uma malha nova de cada vez, por causa do limite de memória
	end
	local c = corpos[m]
	if not c then
		return false
	elseif c.quebra then
		return true
	end
	if not c.forma then
		ocupado = true
		tentar("crateras de " .. m.nome, function()
			local velha = c.pecas[1].peca
			local nova, forma = Malhas.bola(13)
			nova.Name, nova.Color, nova.Size, nova.CFrame = velha.Name, velha.Color, velha.Size, velha.CFrame
			nova.TextureContent = velha.TextureContent
			c.pecas[1].peca, c.forma, c.velha = nova, forma, velha
			velha.Parent = nil
		end)
		ocupado = false
	end
	c.quebra, c.inteiras = true, #c.pecas
	if not c.forma then
		return false
	end
	local miolo = bolaSimples({ raio = m.raioCheio * 0.84, nome = "Miolo", cor = if m == Mundos.sol then rgb(126, 52, 30) else rgb(200, 74, 20) })
	miolo.Material = Enum.Material.Neon
	table.insert(c.pecas, { peca = miolo, tamanho = miolo.Size, giro = CFrame.identity })
	return true
end

-- arranca um pedaço (dir em relação ao astro) e devolve para que lado ele fica no espaço
function Espaco.morder(m, dir, abertura, fundo)
	local c = corpos[m]
	if not c or not c.quebra then
		return
	elseif c.forma then
		return Malhas.mordida(c.forma, c.pecas[1].giro:VectorToObjectSpace(dir), abertura, fundo)
	elseif #c.pecas - c.inteiras < 24 then
		-- sem malhas: uma mancha de lava no lugar da cratera
		local n = #c.pecas - c.inteiras
		local r = m.raioCheio
		local lado = r * (abertura * 1.7 - n * 0.012)
		local p = peca("Ferida", Vector3.new(lado, lado * 0.9, r * 0.2), if n % 4 == 3 then rgb(40, 26, 22) else rgb(200, 74, 20), if n % 4 == 3 then Enum.Material.Slate else Enum.Material.Neon)
		local malha = Instance.new("SpecialMesh")
		malha.MeshType = Enum.MeshType.Sphere
		malha.Parent = p
		table.insert(c.pecas, { peca = p, tamanho = p.Size, giro = CFrame.lookAlong(Vector3.zero, dir) * CFrame.Angles(0, 0, n), longe = dir * (r * 0.945) })
	end
end

-- o astro volta a ser inteiro, e a malha que era só dele é jogada fora para liberar memória
function Espaco.inteiro(m)
	local c = corpos[m]
	if not c then
		return
	end
	if c.velha then
		c.pecas[1].peca:Destroy()
		c.forma.malha:Destroy()
		c.pecas[1].peca, c.velha, c.forma = c.velha, nil, nil
	elseif c.forma then
		Malhas.curar(c.forma)
	end
	if c.quebra then
		c.quebra = nil
		while #c.pecas > c.inteiras do
			table.remove(c.pecas).peca:Destroy()
		end
	end
end

-- onde e de que tamanho desenhar uma coisa solta no espaço (nil = não dá para ver daqui)
local camera, alcance
function Espaco.ver(pos, raio)
	if not camera then
		return nil
	end
	pos -= desvio
	local s = encolher(bordaDe(pos, raio, camera), alcance)
	return camera + (pos - camera) * s, s
end

local encolhida = 1
local function encolherTerra(cam)
	local s = if cam.Y > ALTO then math.max(ALTO * ALTO / cam.Y, 300) / cam.Y else 1
	if s == 1 and encolhida == 1 then
		return
	end
	encolhida = s
	for _, x in daTerra do
		x.peca.Size = x.tamanho * s
		x.peca.Position = if s == 1 then x.pos else cam + (x.pos - cam) * s
	end
end

--[[
	mundo = onde o jogador está (nil = espaço), altura acima do chão dele e posição.
	Chame a cada quadro, depois da câmera: as estrelas andam junto com ela.
]]
function Espaco.ambiente(mundo, altura, pos)
	local naTerra = mundo == Mundos.terra
	local cam = workspace.CurrentCamera.CFrame.Position
	local k, brilhoDoCeu, cor = nil, nil, 0
	-- no espaço profundo o sistema solar inteiro fica para trás, a `Universo.desvio()` de distância
	aqui, desvio = mundo, Mundos.desvio(mundo) + Universo.desvio()
	girarDisco(naTerra)
	if naTerra then
		encolherTerra(cam)
		local topo = Mundos.ALTURA_DO_ESPACO
		k = degrau(topo * 0.14, topo * 0.94, altura)
		brilhoDoCeu = degrau(topo * 0.42, topo * 0.94, altura)
		aplicar(terra, VAZIO, k)
		if apontado then
			apontado, horaPosta = nil, nil
			Lighting.GeographicLatitude = latitude
		end
		local h = hora + (18.5 - hora) * Espaco.escuro
		if horaPosta ~= h then
			horaPosta = h
			Lighting.ClockTime = h
		end
		buracoNoCeu(cam)
	else
		local c = mundo and CEUS[mundo.id]
		k = if c then degrau(Mundos.TETO * 0.2, Mundos.TETO * 0.95, altura) else 1
		brilhoDoCeu = 1
		aplicar(c or VAZIO, VAZIO, k)
		cor = if c and c.horizonte then 1 - k else 0
		if cor > 0 and cupula and ceuAtual ~= c then
			ceuAtual = c
			pintarCupula(c.horizonte, c.alto)
			cupula.Size = Vector3.one * (if c.fechado then 220 else 2048)
		end
		-- sem o Sol, a pouca luz que sobra vem do disco do buraco negro
		local d = (if Mundos.sol.destruido then Mundos.BURACO else Mundos.sol.centro) - desvio - pos
		luzDe(if d.Magnitude > 1 then d.Unit else Vector3.yAxis)
	end
	por(sky, "CelestialBodiesShown", brilhoDoCeu < 0.4)
	if estrelas then
		-- fora da Via Láctea quase não sobra estrela no céu
		por(estrelas, "Transparency", 1 - brilhoDoCeu * Universo.ceu())
		estrelas.CFrame = CFrame.new(cam)
	elseif Espaco.pronto then
		ceuPreto(brilhoDoCeu > 0.8)
		if ceuDaTerra then
			moverPontinhos(cam)
		end
	end
	if cupula then
		por(cupula, "Transparency", 1 - cor)
		cupula.CFrame = CFrame.new(cam)
	end
	camera = if naTerra then nil else cam
	-- da Terra não se enxerga o sistema solar, que fica acima do mapa
	if astros then
		por(astros, "Parent", if naTerra then nil else pasta)
		if not naTerra then
			local esconder = if mundo and CEUS[mundo.id].fechado then cor else 0
			local p = perto(mundo, cam)
			alcance = p
			for m in corpos do
				desenhar(m, mundo, altura, cam, if m == mundo then 0 else esconder, p)
			end
		end
	end
end

-- a bola de um mundo (nil se ainda não foi feita)
function Espaco.bolaDe(m)
	return corpos[m] and corpos[m].pecas[1].peca
end

-- deixa um BillboardGui flutuando logo acima de um mundo
function Espaco.pendurar(m, gui)
	nomes[m] = gui
end

return Espaco
