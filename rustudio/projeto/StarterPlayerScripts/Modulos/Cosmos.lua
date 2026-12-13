--[[
	COSMOS: monta por código o que se vê fora do sistema solar. Só visual, roda no cliente.

	- Cada galáxia, nebulosa ou aglomerado é UMA peça (EditableMesh): milhares de estrelinhas
	  (tetraedros) e nuvens de luz (discos com o meio colorido e a borda transparente).
	  Uma peça só pesa bem menos que centenas de bolinhas.
	- Faixas de poeira são nuvens escuras desenhadas depois das claras: tapam a luz de trás.
	- Planetas de outras estrelas usam a bola de Malhas com pintura de Texturas.
	- Tudo é feito em pedaços: de tempos em tempos chama respirar(), para o jogo não travar.
	- Dentro da malha tudo tem raio RAIO. Para desenhar com raio r: peca.Size = Vector3.one * Cosmos.tamanho(r).
	- Se o jogo não deixar criar malhas e imagens, quem chama recebe nil e usa bolinhas no lugar.
]]

local AssetService = game:GetService("AssetService")

local Malhas = require(script.Parent.Malhas)
local Texturas = require(script.Parent.Texturas)

local Cosmos = {}

local noise, sqrt, exp, abs, floor, min, max, clamp, cos, sin, log =
	math.noise, math.sqrt, math.exp, math.abs, math.floor, math.min, math.max, math.clamp, math.cos, math.sin, math.log
local PI = math.pi
local rgb = Color3.fromRGB
local X, Y, Z = Vector3.xAxis, Vector3.yAxis, Vector3.zAxis
local ZERO = Vector3.zero

local RAIO = 500 -- raio de tudo dentro da malha
local CAIXA = 520 -- cantos invisíveis: a peça fica centrada e com tamanho conhecido
local LIMITE = 19000 -- triângulos por malha (o Roblox aceita 20 mil)
Cosmos.RAIO = RAIO

-- tamanho da peça para desenhar com raio r
function Cosmos.tamanho(r)
	return 2 * CAIXA * r / RAIO
end

------------------------------------------------------------------ cores

-- O Neon clareia muito as cores (mesma curva de Malhas): que valor dar para aparecer x
local CURVA_NEON = { { 45, 0 }, { 56, 18 }, { 70, 52 }, { 84, 97 }, { 98, 147 }, { 112, 192 }, { 126, 225 }, { 140, 244 }, { 154, 252 }, { 168, 255 } }
local function neon(x)
	for i = 2, #CURVA_NEON do
		local a, b = CURVA_NEON[i - 1], CURVA_NEON[i]
		if x <= b[2] then
			return a[1] + (b[1] - a[1]) * max(x - a[2], 0) / (b[2] - a[2])
		end
	end
	return 168
end

-- cor para o Neon mostrar `c` (forca < 1 = mais apagada)
local function luz(c, forca)
	forca = forca or 1
	return rgb(neon(c.R * 255 * forca), neon(c.G * 255 * forca), neon(c.B * 255 * forca))
end
Cosmos.luz = luz

local NUCLEO = rgb(255, 214, 160)
local VELHA = rgb(255, 234, 204)
local JOVEM = rgb(160, 194, 255)
local ROSA = rgb(255, 120, 180)
local POEIRA = rgb(64, 44, 34)

------------------------------------------------------------------ montar uma malha

local T1, T2, T3, T4 = Vector3.new(1, 1, 1), Vector3.new(1, -1, -1), Vector3.new(-1, 1, -1), Vector3.new(-1, -1, 1)

-- nada passa da caixa: a peça tem que sair do tamanho dela, senão encolhe e sai do centro
local BEIRA = Vector3.one * (CAIXA - 0.5)
local function dentro(p)
	return p:Max(-BEIRA):Min(BEIRA)
end

local Montador = {}
Montador.__index = Montador

local function montador()
	return setmetatable({ malha = AssetService:CreateEditableMesh(), tris = 0 }, Montador)
end

function Montador:cheio(extra)
	return self.tris + (extra or 0) > LIMITE
end

-- estrelinha: tetraedro com as faces para fora (aparece de qualquer lado)
function Montador:estrela(p, t, cor, alfa)
	if self:cheio(4) then
		return
	end
	local m = self.malha
	local a, b, c, d = m:AddVertex(dentro(p + T1 * t)), m:AddVertex(dentro(p + T2 * t)), m:AddVertex(dentro(p + T3 * t)), m:AddVertex(dentro(p + T4 * t))
	local k = m:AddColor(cor, alfa or 1)
	local cores = { k, k, k }
	m:SetFaceColors(m:AddTriangle(a, b, c), cores)
	m:SetFaceColors(m:AddTriangle(a, d, b), cores)
	m:SetFaceColors(m:AddTriangle(a, c, d), cores)
	m:SetFaceColors(m:AddTriangle(b, d, c), cores)
	self.tris += 4
end

-- disco de luz: meio colorido, borda transparente, visto dos dois lados. u e v = eixos com o raio
function Montador:brilho(centro, u, v, cor, alfa, lados)
	lados = lados or 8
	if self:cheio(lados * 2) then
		return
	end
	local m = self.malha
	local meio = m:AddVertex(dentro(centro))
	local cm, cb = m:AddColor(cor, alfa), m:AddColor(cor, 0)
	local anel = table.create(lados)
	for i = 1, lados do
		local g = i / lados * 2 * PI
		anel[i] = m:AddVertex(dentro(centro + u * cos(g) + v * sin(g)))
	end
	local cores = { cm, cb, cb }
	for i = 1, lados do
		local j = i % lados + 1
		m:SetFaceColors(m:AddTriangle(meio, anel[i], anel[j]), cores)
		m:SetFaceColors(m:AddTriangle(meio, anel[j], anel[i]), cores)
	end
	self.tris += lados * 2
end

-- nuvem redonda: três discos cruzados, então parece uma bola de luz de qualquer lado
function Montador:nuvem(centro, raio, cor, alfa, r, achatar)
	local a = r:NextUnitVector()
	local b = a:Cross(if abs(a.Y) < 0.9 then Y else X).Unit
	local c = a:Cross(b)
	local f = achatar or 1
	self:brilho(centro, a * raio, b * raio * f, cor, alfa)
	self:brilho(centro, b * raio * f, c * raio, cor, alfa)
	self:brilho(centro, c * raio, a * raio, cor, alfa)
end

-- dois triângulos invisíveis nos cantos: a peça nasce centrada e com o tamanho da CAIXA
function Montador:terminar()
	local m = self.malha
	local k = m:AddColor(Color3.new(), 0)
	local a, b = m:AddVertex(Vector3.one * -CAIXA), m:AddVertex(Vector3.one * CAIXA)
	local c, d = m:AddVertex(Vector3.new(CAIXA, -CAIXA, CAIXA)), m:AddVertex(Vector3.new(-CAIXA, CAIXA, -CAIXA))
	m:SetFaceColors(m:AddTriangle(a, b, c), { k, k, k })
	m:SetFaceColors(m:AddTriangle(a, d, b), { k, k, k })
	-- malha pronta não precisa mais crescer: a de tamanho fixo gasta menos memória
	local ok, fixa = pcall(function()
		return AssetService:CreateEditableMeshAsync(Content.fromObject(m), { FixedSize = true })
	end)
	if ok and fixa then
		m:Destroy()
		m = fixa
	end
	local peca = AssetService:CreateMeshPartAsync(Content.fromObject(m), { CollisionFidelity = Enum.CollisionFidelity.Box })
	peca.Anchored, peca.CanCollide, peca.CanQuery, peca.CanTouch, peca.CastShadow = true, false, false, false, false
	peca.Material = Enum.Material.Neon
	peca.Color = Color3.new(1, 1, 1)
	peca.Transparency = 0.02 -- liga a transparência de cada ponta
	return { peca = peca, malha = m }
end

-- número com distribuição normal (média 0, desvio 1, mais ou menos)
local function g(r)
	return r:NextNumber(-1, 1) + r:NextNumber(-1, 1) + r:NextNumber(-1, 1)
end

------------------------------------------------------------------ galáxias

local formas = {}

function formas.espiral(b, o, r, detalhe, respirar)
	local bracos = o.bracos or 2
	local barrada = o.forma == "barrada"
	local r0 = if barrada then 0.2 else 0.08
	local giro = (if bracos >= 4 then 2.3 else 3.1) * PI
	-- luz do disco e do bojo
	b:brilho(ZERO, X * RAIO * 0.95, Z * RAIO * 0.95, luz(VELHA, 0.5), 0.14, 16)
	b:brilho(ZERO, X * RAIO * 0.5, Z * RAIO * 0.5, luz(NUCLEO, 0.6), 0.16, 12)
	b:nuvem(ZERO, RAIO * 0.22, luz(NUCLEO, 0.85), 0.45, r, 0.55)
	b:nuvem(ZERO, RAIO * 0.08, luz(VELHA), 0.85, r)
	if barrada then
		b:brilho(ZERO, X * RAIO * 0.34, Z * RAIO * 0.07, luz(NUCLEO, 0.85), 0.55, 10)
		b:brilho(ZERO, X * RAIO * 0.34, Y * RAIO * 0.05, luz(NUCLEO, 0.85), 0.55, 10)
	end
	respirar()
	-- braços: luz azulada ao longo de cada um, e poeira escura do lado de dentro
	for _, poeira in { false, true } do
		for k = 0, bracos - 1 do
			local t = 0.03
			while t < 1 do
				local rr = r0 + (1 - r0) * t - (if poeira then 0.035 else 0)
				local a = k * 2 * PI / bracos + t * giro + (if poeira then -0.05 else 0)
				local fora, lado = Vector3.new(cos(a), 0, sin(a)), Vector3.new(-sin(a), 0, cos(a))
				local tam = (0.055 + 0.05 * t) * RAIO
				if poeira then
					if t < 0.85 then
						b:brilho(fora * rr * RAIO, lado * tam * 1.6, fora * tam * 0.3, POEIRA, 0.32 * (1 - t * 0.6), 8)
					end
				else
					local cor = JOVEM:Lerp(VELHA, 0.35 * (1 - t))
					b:brilho(fora * rr * RAIO, lado * tam * 1.8, fora * tam, luz(cor, 0.75), 0.22 * (1 - t * 0.5), 8)
					if r:NextNumber() < 0.35 then
						-- berçário de estrelas: manchinha rosa
						b:brilho(fora * (rr + g(r) * 0.02) * RAIO, lado * tam * 0.3, fora * tam * 0.3, luz(ROSA, 0.9), 0.5, 6)
					end
				end
				t += 0.045
			end
		end
		respirar()
	end
	-- estrelas
	local N = floor(2800 * detalhe)
	for i = 1, N do
		if b:cheio(4) then
			break
		end
		local q = r:NextNumber()
		local p, cor
		if q < 0.2 then
			p = Vector3.new(g(r) * 0.07, g(r) * 0.045, g(r) * 0.07) * RAIO
			cor = NUCLEO
		elseif barrada and q < 0.3 then
			p = Vector3.new(r:NextNumber(-0.32, 0.32), g(r) * 0.015, g(r) * 0.03) * RAIO
			cor = NUCLEO
		elseif q < 0.84 then
			local k = r:NextInteger(0, bracos - 1)
			local t = r:NextNumber() ^ 0.75
			local rr = r0 + (1 - r0) * t + g(r) * 0.022
			local a = k * 2 * PI / bracos + t * giro + g(r) * 0.1
			p = Vector3.new(cos(a) * rr, g(r) * 0.01, sin(a) * rr) * RAIO
			local s = r:NextNumber()
			cor = if s < 0.07 then ROSA elseif s < 0.62 then JOVEM else VELHA
		else
			local rr = -log(1 - r:NextNumber() * 0.95) * 0.3
			local a = r:NextNumber() * 2 * PI
			p = Vector3.new(cos(a) * rr, g(r) * 0.018, sin(a) * rr) * RAIO
			cor = VELHA
		end
		b:estrela(p, r:NextNumber(1.1, 2.5), luz(cor, r:NextNumber(0.7, 1)))
		if i % 250 == 0 then
			respirar()
		end
	end
	if o.companheira then
		-- a galáxia pequena que o Redemoinho está puxando
		local c = Vector3.new(0.95, 0.05, 0.35) * RAIO
		b:nuvem(c, RAIO * 0.16, luz(NUCLEO, 0.8), 0.45, r)
		b:nuvem(c, RAIO * 0.06, luz(VELHA), 0.8, r)
		for _ = 1, 160 do
			b:estrela(c + Vector3.new(g(r), g(r) * 0.7, g(r)) * RAIO * 0.05, r:NextNumber(1, 2), luz(NUCLEO))
		end
		-- a ponte de estrelas entre as duas
		for i = 1, 14 do
			local t = i / 15
			b:brilho(Vector3.new(0.55 + 0.4 * t, 0, 0.1 + 0.25 * t) * RAIO, X * RAIO * 0.05, Z * RAIO * 0.03, luz(JOVEM, 0.6), 0.25, 6)
		end
	end
end
formas.barrada = formas.espiral

function formas.eliptica(b, o, r, detalhe, respirar)
	b:nuvem(ZERO, RAIO * 0.8, luz(NUCLEO, 0.45), 0.18, r, 0.8)
	b:nuvem(ZERO, RAIO * 0.42, luz(NUCLEO, 0.7), 0.35, r, 0.8)
	b:nuvem(ZERO, RAIO * 0.14, luz(VELHA), 0.85, r)
	respirar()
	local N = floor(2300 * detalhe)
	for i = 1, N do
		if b:cheio(4) then
			break
		end
		local k = r:NextNumber() ^ 1.6
		local d = r:NextUnitVector()
		b:estrela(Vector3.new(d.X * 0.75, d.Y * 0.6, d.Z * 0.68) * k * RAIO, r:NextNumber(1.1, 2.4), luz(if r:NextNumber() < 0.8 then NUCLEO else VELHA, r:NextNumber(0.7, 1)))
		if i % 250 == 0 then
			respirar()
		end
	end
	if o.jato then
		-- o jato que sai do buraco negro do centro
		for i = 1, 16 do
			local t = i / 16
			b:nuvem(X * (0.04 + t * 0.9) * RAIO, RAIO * (0.018 + 0.03 * t), luz(rgb(170, 205, 255), 0.9), 0.55 * (1 - t * 0.7), r, 0.6)
		end
	end
end

function formas.sombrero(b, o, r, detalhe, respirar)
	b:brilho(ZERO, X * RAIO * 0.95, Z * RAIO * 0.95, luz(VELHA, 0.5), 0.18, 16)
	b:nuvem(ZERO, RAIO * 0.46, luz(NUCLEO, 0.75), 0.4, r, 0.75)
	b:nuvem(ZERO, RAIO * 0.16, luz(VELHA), 0.85, r)
	respirar()
	local N = floor(2200 * detalhe)
	for i = 1, N do
		local p
		if i % 3 == 0 then
			local a, rr = r:NextNumber() * 2 * PI, r:NextNumber(0.55, 0.95)
			p = Vector3.new(cos(a) * rr, g(r) * 0.012, sin(a) * rr)
		else
			p = Vector3.new(g(r) * 0.15, g(r) * 0.11, g(r) * 0.15)
		end
		b:estrela(p * RAIO, r:NextNumber(1.1, 2.3), luz(NUCLEO, r:NextNumber(0.7, 1)))
		if i % 250 == 0 then
			respirar()
		end
	end
	-- a faixa de poeira na borda: discos escuros de pé e deitados em volta
	for k = 0, 47 do
		local a = k / 48 * 2 * PI
		local fora, lado = Vector3.new(cos(a), 0, sin(a)), Vector3.new(-sin(a), 0, cos(a))
		b:brilho(fora * RAIO * 0.74, lado * RAIO * 0.07, Y * RAIO * 0.018, POEIRA, 0.7, 8)
		b:brilho(fora * RAIO * 0.74, lado * RAIO * 0.07, fora * RAIO * 0.03, POEIRA, 0.5, 8)
	end
end

function formas.irregular(b, o, r, detalhe, respirar)
	local centros = {}
	for i = 1, 6 do
		centros[i] = Vector3.new(g(r) * 0.25, g(r) * 0.1, g(r) * 0.25) * RAIO
	end
	-- uma barra torta, como a da Grande Nuvem
	b:brilho(ZERO, Vector3.new(0.9, 0, 0.3).Unit * RAIO * 0.45, Z * RAIO * 0.1, luz(VELHA, 0.7), 0.35, 10)
	for _, c in centros do
		b:nuvem(c, RAIO * r:NextNumber(0.12, 0.24), luz(JOVEM, 0.7), 0.25, r)
		if r:NextNumber() < 0.6 then
			b:nuvem(c + Vector3.new(g(r), 0, g(r)) * RAIO * 0.05, RAIO * 0.05, luz(ROSA), 0.5, r)
		end
	end
	respirar()
	local N = floor(2000 * detalhe)
	for i = 1, N do
		local c = centros[r:NextInteger(1, #centros)]
		local p = c + Vector3.new(g(r), g(r) * 0.5, g(r)) * RAIO * 0.09
		b:estrela(p, r:NextNumber(1, 2.2), luz(if r:NextNumber() < 0.7 then JOVEM else VELHA, r:NextNumber(0.7, 1)))
		if i % 250 == 0 then
			respirar()
		end
	end
end

-- aglomerado de galáxias: centenas de galaxiazinhas, as maiores no meio
function formas.grupo(b, o, r, detalhe, respirar)
	b:nuvem(ZERO, RAIO * 0.55, luz(NUCLEO, 0.4), 0.06, r)
	for i = 1, floor(170 * detalhe) do
		local gigante = i <= 2
		local p = if gigante then Vector3.new(g(r), g(r), g(r)) * RAIO * 0.04 else Vector3.new(g(r), g(r), g(r)) * RAIO * 0.3
		local tam = if gigante then 0.09 else r:NextNumber(0.012, 0.035)
		local espiral = not gigante and r:NextNumber() < 0.3
		b:nuvem(p, RAIO * tam, luz(if espiral then JOVEM else NUCLEO, 0.85), if gigante then 0.7 else 0.6, r, if espiral then 0.3 else 0.8)
		if i % 20 == 0 then
			respirar()
		end
	end
end

function formas.quasar(b, o, r, detalhe, respirar)
	b:nuvem(ZERO, RAIO * 0.4, luz(NUCLEO, 0.55), 0.22, r)
	for i = 1, floor(700 * detalhe) do
		b:estrela(Vector3.new(g(r), g(r) * 0.7, g(r)) * RAIO * 0.12, r:NextNumber(1, 2), luz(NUCLEO))
		if i % 250 == 0 then
			respirar()
		end
	end
	-- jatos para os dois lados
	for _, lado in { 1, -1 } do
		for i = 1, 22 do
			local t = i / 22
			b:nuvem(Y * lado * (0.03 + t) * RAIO, RAIO * (0.012 + 0.04 * t), luz(rgb(160, 200, 255)), 0.6 * (1 - t * 0.75), r, 0.5)
		end
	end
	-- o ponto mais brilhante do universo
	b:nuvem(ZERO, RAIO * 0.12, luz(rgb(200, 220, 255)), 0.8, r)
	b:nuvem(ZERO, RAIO * 0.04, luz(rgb(255, 255, 255)), 1, r)
end

------------------------------------------------------------------ nebulosas e aglomerados

function formas.emissao(b, o, r, detalhe, respirar)
	local cores = o.cores
	local s = o.semente % 1000 / 7
	b:nuvem(ZERO, RAIO * 0.85, luz(cores[1], 0.45), 0.07, r)
	local feitas, alvo, tentativas = 0, floor(240 * detalhe), 0
	while feitas < alvo and tentativas < alvo * 14 and not b:cheio(48) do
		tentativas += 1
		local p = r:NextUnitVector() * r:NextNumber() ^ 0.55 * 0.92
		local n = noise(p.X * 2.3 + s, p.Y * 2.3, p.Z * 2.3) + 0.5 * noise(p.X * 5.1, p.Y * 5.1 + s, p.Z * 5.1)
		if n > 0.04 then
			local k = clamp(n * 1.7, 0, 1)
			local q = (noise(p.X * 1.4, p.Y * 1.4, p.Z * 1.4 + s) + 1) * 0.5
			local cor = cores[clamp(floor(q * #cores) + 1, 1, #cores)]
			b:nuvem(p * RAIO, RAIO * r:NextNumber(0.05, 0.15), luz(cor, 0.55 + 0.45 * k), 0.08 + 0.22 * k, r)
			feitas += 1
		end
		if tentativas % 40 == 0 then
			respirar()
		end
	end
	-- estrelas novas dentro da nuvem, e o aglomerado do meio que acende tudo
	for _ = 1, floor(160 * detalhe) do
		b:estrela(r:NextUnitVector() * r:NextNumber() * 0.8 * RAIO, r:NextNumber(1.2, 2.6), luz(if r:NextNumber() < 0.6 then JOVEM else VELHA))
	end
	for _ = 1, 5 do
		b:estrela(Vector3.new(g(r), g(r), g(r)) * RAIO * 0.02, 5, luz(rgb(225, 235, 255)))
	end
	b:nuvem(ZERO, RAIO * 0.09, luz(rgb(235, 240, 255)), 0.7, r)
end

function formas.planetaria(b, o, r, detalhe, respirar)
	local cores = o.cores
	local achatado = if o.id == "anel" then 0.78 else 1
	b:brilho(ZERO, X * RAIO * 0.55, Z * RAIO * 0.55 * achatado, luz(cores[1], 0.8), 0.3, 16)
	b:brilho(ZERO, X * RAIO * 0.55, Y * RAIO * 0.5, luz(cores[1], 0.8), 0.15, 16)
	b:brilho(ZERO, Z * RAIO * 0.55 * achatado, Y * RAIO * 0.5, luz(cores[1], 0.8), 0.15, 16)
	respirar()
	for i = 1, floor(190 * detalhe) do
		local a = r:NextNumber() * 2 * PI
		local rr = 0.66 + g(r) * 0.05
		local p = Vector3.new(cos(a) * rr, g(r) * 0.07, sin(a) * rr * achatado)
		local cor = cores[1]:Lerp(cores[2], clamp((rr - 0.56) / 0.2, 0, 1))
		b:nuvem(p * RAIO, RAIO * r:NextNumber(0.06, 0.11), luz(cor, 0.9), 0.24, r)
		if i % 40 == 0 then
			respirar()
		end
	end
	-- casca de fora, bem fraquinha
	for _ = 1, 40 do
		local a = r:NextNumber() * 2 * PI
		b:nuvem(Vector3.new(cos(a), g(r) * 0.08, sin(a) * achatado) * RAIO * 0.92, RAIO * 0.1, luz(cores[2], 0.6), 0.07, r)
	end
	-- gotas de gás apontando para fora (os "cometinhas" da Hélice)
	for _ = 1, 90 do
		local a = r:NextNumber() * 2 * PI
		local rr = r:NextNumber(0.42, 0.6)
		b:estrela(Vector3.new(cos(a) * rr, g(r) * 0.04, sin(a) * rr * achatado) * RAIO, 1.6, luz(cores[3] or cores[2]))
	end
	-- a anã branca do meio
	b:estrela(ZERO, 5, luz(rgb(255, 255, 255)))
	b:nuvem(ZERO, RAIO * 0.05, luz(rgb(240, 248, 255)), 0.9, r)
end

function formas.remanescente(b, o, r, detalhe, respirar)
	local cores = o.cores
	-- luz azul de dentro (elétrons girando no campo do pulsar)
	b:nuvem(ZERO, RAIO * 0.55, luz(cores[3], 0.8), 0.2, r, 0.8)
	b:nuvem(ZERO, RAIO * 0.3, luz(cores[3], 0.9), 0.3, r)
	respirar()
	-- filamentos: arcos na casca, cada um uma fileira de nuvenzinhas compridas
	for _ = 1, floor(46 * detalhe) do
		local eixo = r:NextUnitVector()
		local a = eixo:Cross(if abs(eixo.Y) < 0.9 then Y else X).Unit
		local c = eixo:Cross(a)
		local inicio, tamanho = r:NextNumber() * 2 * PI, r:NextNumber(0.6, 1.6)
		local cor = cores[r:NextInteger(1, 2)]
		for k = 0, 10 do
			local t = inicio + tamanho * k / 10
			local d = a * cos(t) + c * sin(t)
			local p = Vector3.new(d.X * 0.78, d.Y * 0.58, d.Z * 0.64) * RAIO * r:NextNumber(0.9, 1.05)
			local dir = (-a * sin(t) + c * cos(t)) * RAIO * 0.06
			b:brilho(p, dir, d:Cross(dir).Unit * RAIO * 0.015, luz(cor, 0.95), 0.45, 6)
		end
		respirar()
	end
	b:estrela(ZERO, 4, luz(rgb(255, 255, 255)))
end

function formas.pilares(b, o, r, detalhe, respirar)
	local cores = o.cores
	-- o fundo brilhante
	for _ = 1, floor(110 * detalhe) do
		local p = Vector3.new(g(r) * 0.4, g(r) * 0.4, g(r) * 0.15)
		b:nuvem(p * RAIO, RAIO * r:NextNumber(0.1, 0.22), luz(cores[r:NextInteger(1, 2)], 0.8), 0.12, r)
	end
	respirar()
	-- três colunas de poeira escura, com a ponta acesa
	for _, coluna in { { -0.36, 0.55, 0.15 }, { 0, 0.25, 0.11 }, { 0.32, 0.05, 0.09 } } do
		local x, topo, largura = coluna[1], coluna[2], coluna[3]
		for y = -0.9, topo, 0.045 do
			local k = (y + 0.9) / (topo + 0.9)
			local p = Vector3.new(x + g(r) * 0.01 + k * 0.05, y, 0.12)
			b:nuvem(p * RAIO, RAIO * largura * (1.1 - k * 0.5), POEIRA, 0.62, r)
		end
		for _ = 1, 8 do
			b:nuvem(Vector3.new(x + 0.05 + g(r) * 0.02, topo + 0.02, 0.14) * RAIO, RAIO * 0.04, luz(rgb(255, 176, 96)), 0.45, r)
		end
		respirar()
	end
	for _ = 1, floor(120 * detalhe) do
		b:estrela(Vector3.new(g(r) * 0.4, g(r) * 0.4, g(r) * 0.15) * RAIO, r:NextNumber(1, 2.2), luz(VELHA))
	end
end

function formas.aberto(b, o, r, detalhe, respirar)
	local cores = o.cores
	for _ = 1, 9 do
		local p = Vector3.new(g(r), g(r), g(r)) * RAIO * 0.14
		b:estrela(p, r:NextNumber(5, 8), luz(cores[2]))
		b:nuvem(p, RAIO * 0.07, luz(cores[1], 0.9), 0.3, r)
		-- a poeira em volta reflete o azul
		b:brilho(p + Vector3.new(g(r), g(r), g(r)) * RAIO * 0.03, Vector3.new(1, 0.2, 0.3).Unit * RAIO * 0.12, Vector3.new(-0.2, 1, 0.1).Unit * RAIO * 0.02, luz(cores[1], 0.7), 0.12, 8)
	end
	respirar()
	for _ = 1, floor(260 * detalhe) do
		b:estrela(Vector3.new(g(r), g(r), g(r)) * RAIO * 0.22, r:NextNumber(1, 2.5), luz(cores[r:NextInteger(1, 2)], r:NextNumber(0.7, 1)))
	end
end

function formas.globular(b, o, r, detalhe, respirar)
	b:nuvem(ZERO, RAIO * 0.5, luz(NUCLEO, 0.5), 0.12, r)
	b:nuvem(ZERO, RAIO * 0.22, luz(NUCLEO, 0.8), 0.3, r)
	b:nuvem(ZERO, RAIO * 0.08, luz(VELHA), 0.7, r)
	respirar()
	for i = 1, floor(3800 * detalhe) do
		if b:cheio(4) then
			break
		end
		local d = r:NextUnitVector() * (r:NextNumber() ^ 2.2) * 0.75
		local s = r:NextNumber()
		b:estrela(d * RAIO, r:NextNumber(1, 2.2), luz(if s < 0.05 then JOVEM elseif s < 0.5 then NUCLEO else VELHA, r:NextNumber(0.75, 1)))
		if i % 300 == 0 then
			respirar()
		end
	end
end

function formas.bojo(b, o, r, detalhe, respirar)
	b:nuvem(ZERO, RAIO * 0.8, luz(NUCLEO, 0.45), 0.1, r, 0.45)
	b:nuvem(ZERO, RAIO * 0.4, luz(NUCLEO, 0.7), 0.22, r, 0.5)
	b:nuvem(ZERO, RAIO * 0.12, luz(VELHA), 0.6, r)
	respirar()
	for i = 1, floor(2600 * detalhe) do
		if b:cheio(40) then
			break
		end
		b:estrela(Vector3.new(g(r) * 0.28, g(r) * 0.1, g(r) * 0.28) * RAIO, r:NextNumber(1, 2.2), luz(NUCLEO, r:NextNumber(0.7, 1)))
		if i % 300 == 0 then
			respirar()
		end
	end
	-- a faixa escura de poeira bem no plano da galáxia
	for k = -6, 6 do
		b:brilho(X * k * RAIO * 0.12, X * RAIO * 0.14, Z * RAIO * 0.6, POEIRA, 0.45, 8)
		b:brilho(X * k * RAIO * 0.12, X * RAIO * 0.14, Y * RAIO * 0.025, POEIRA, 0.6, 8)
	end
end

--[[
	Monta a peça de uma galáxia, nebulosa ou aglomerado. detalhe de 0,3 a 1.
	Demora (chama respirar() no caminho); devolve { peca, malha } ou nil se não der.
]]
function Cosmos.montar(o, detalhe, respirar)
	local f = formas[o.forma]
	if not f then
		return nil
	end
	local ok, r = pcall(function()
		local b = montador()
		f(b, o, Random.new(o.semente), detalhe, respirar)
		return b:terminar()
	end)
	if not ok then
		warn("[Cosmos] " .. o.nome .. ": " .. tostring(r))
		return nil
	end
	r.peca.Name = o.nome
	return r
end

------------------------------------------------------------------ imagens

local function imagem(n, pixel)
	local buf = buffer.create(n * n * 4)
	for j = 0, n - 1 do
		for i = 0, n - 1 do
			local x, y = (i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1
			local r, gg, bb, a = pixel(x, y)
			buffer.writeu32(buf, (j * n + i) * 4, floor(clamp(a, 0, 1) * 255) * 0x1000000 + floor(bb) * 0x10000 + floor(gg) * 0x100 + floor(r))
		end
	end
	local img = AssetService:CreateEditableImage({ Size = Vector2.new(n, n) })
	img:WritePixelsBuffer(Vector2.zero, Vector2.new(n, n), buf)
	return Content.fromObject(img)
end

-- brilho de estrela: miolo, halo e quatro raios (pintado de branco; a cor vem do ImageColor3)
function Cosmos.imagemEstrela()
	local ok, c = pcall(imagem, 128, function(x, y)
		local r = sqrt(x * x + y * y)
		local miolo = exp(-(r / 0.06) ^ 2)
		local halo = exp(-(r / 0.25) ^ 2) * 0.4 + exp(-r / 0.16) * 0.25
		local raios = (exp(-abs(x) / 0.012) * max(1 - abs(y), 0) ^ 3 + exp(-abs(y) / 0.012) * max(1 - abs(x), 0) ^ 3) * 0.55
		local a = min(miolo + halo + raios, 1) * (1 - clamp((r - 0.85) / 0.15, 0, 1))
		return 255, 255, 255, a
	end)
	return if ok then c else nil
end

-- mancha de luz macia (galáxia ou nebulosa vista de longe)
function Cosmos.imagemNuvem()
	local ok, c = pcall(imagem, 64, function(x, y)
		local r = sqrt(x * x + y * y)
		local a = (exp(-(r / 0.42) ^ 2) * 0.85 + exp(-(r / 0.12) ^ 2) * 0.4) * (1 - clamp((r - 0.8) / 0.2, 0, 1))
		return 255, 255, 255, min(a, 1)
	end)
	return if ok then c else nil
end

-- anel de luz em volta da sombra do buraco negro (como o do evento do buraco do jogo)
function Cosmos.imagemAnel()
	local ok, c = pcall(imagem, 160, function(x, y)
		local q = sqrt(x * x + y * y) * 2.8 -- 1 = beirada da sombra
		local forte
		if q < 1 then
			forte = clamp((q - 0.9) / 0.1, 0, 1) ^ 2
		else
			forte = exp(-((q - 1) / 0.16)) + 0.3 * max(1 - (q - 1) / 1.8, 0) ^ 2
		end
		forte = min(forte, 1)
		return 255, 130 + 115 * forte, 60 + 180 * forte ^ 3, forte
	end)
	return if ok then c else nil
end

------------------------------------------------------------------ buracos negros

-- disco de gás em volta (o mesmo do evento do buraco negro). raio de fora = RAIO dentro da peça
function Cosmos.disco()
	local ok, p = pcall(Malhas.disco, RAIO * 0.3, RAIO, 1)
	return if ok then p else nil
end

------------------------------------------------------------------ planetas

local function manchas(p, detalhes)
	local s, a = 0, 0.62
	for _ = 1, detalhes do
		s += noise(p.X, p.Y, p.Z) * a
		p = p * 2.07 + Vector3.new(3.1, 7.7, 1.3)
		a *= 0.52
	end
	return s * 1.5
end

local function v3(c)
	return Vector3.new(c.R, c.G, c.B) * 255
end

-- tipos de planeta e a pintura de cada um. q = número da sorte do planeta (0 a 1)
local PLANETAS = {
	rochoso = function(r)
		local a, b = Color3.fromHSV(r:NextNumber(0.02, 0.12), r:NextNumber(0.2, 0.5), r:NextNumber(0.45, 0.7)), Color3.fromHSV(r:NextNumber(0, 0.1), r:NextNumber(0.1, 0.4), r:NextNumber(0.25, 0.45))
		local s = r:NextNumber(0, 100)
		return function(d)
			local w = manchas(d * 2.2 + Vector3.one * s, 4)
			return v3(a):Lerp(v3(b), clamp(w * 0.8 + 0.45, 0, 1)) * (0.85 + 0.15 * noise(d.X * 9 + s, d.Y * 9, d.Z * 9))
		end
	end,
	oceano = function(r)
		local s = r:NextNumber(0, 100)
		local terra = Color3.fromHSV(r:NextNumber(0.08, 0.3), r:NextNumber(0.35, 0.6), r:NextNumber(0.35, 0.55))
		return function(d)
			local w = manchas(d * 1.8 + Vector3.one * s, 5)
			local c = if w > 0.15 then v3(terra) * (0.85 + w * 0.3) else Vector3.new(20, 70, 160):Lerp(Vector3.new(40, 120, 200), clamp(w + 0.7, 0, 1))
			if abs(d.Y) > 0.86 then
				c = Vector3.new(235, 245, 255)
			end
			local nuvem = manchas(Vector3.new(d.X * 2.5, d.Y * 5, d.Z * 2.5) + Vector3.one * (s + 40), 4)
			return c:Lerp(Vector3.new(250, 252, 255), clamp((nuvem - 0.15) * 2.2, 0, 0.9))
		end
	end,
	gasoso = function(r)
		local h = r:NextNumber()
		local a, b = Color3.fromHSV(h, r:NextNumber(0.25, 0.55), 0.9), Color3.fromHSV((h + r:NextNumber(-0.08, 0.08)) % 1, r:NextNumber(0.3, 0.6), 0.6)
		local s = r:NextNumber(0, 100)
		return function(d)
			local w = manchas(Vector3.new(d.X * 3, d.Y * 8, d.Z * 3) + Vector3.one * s, 4)
			local y = d.Y + w * 0.05
			return v3(a):Lerp(v3(b), clamp(0.5 + noise(y * 6, s, 0.3) * 0.9 + noise(y * 17, s, 2) * 0.3, 0, 1))
		end
	end,
	gelo = function(r)
		local s = r:NextNumber(0, 100)
		local a = Color3.fromHSV(r:NextNumber(0.48, 0.62), r:NextNumber(0.2, 0.45), 0.92)
		return function(d)
			local w = manchas(Vector3.new(d.X * 2, d.Y * 6, d.Z * 2) + Vector3.one * s, 3)
			return v3(a) * (0.85 + 0.15 * noise(d.Y * 7 + w * 0.3, s, 1))
		end
	end,
	lava = function(r)
		local s = r:NextNumber(0, 100)
		return function(d)
			local w = manchas(d * 2.6 + Vector3.one * s, 4)
			local racha = 1 - clamp(abs(noise(d.X * 4 + s, d.Y * 4, d.Z * 4)) * 9, 0, 1)
			return Vector3.new(46, 34, 32):Lerp(Vector3.new(255, 120, 30), racha * (0.6 + w * 0.3))
		end
	end,
	deserto = function(r)
		local s = r:NextNumber(0, 100)
		local a = Color3.fromHSV(r:NextNumber(0.06, 0.11), r:NextNumber(0.35, 0.6), r:NextNumber(0.7, 0.9))
		return function(d)
			local w = manchas(d * 2 + Vector3.one * s, 4)
			local duna = sin((d.X + d.Z) * 40 + w * 6) * 0.06
			return v3(a) * (0.82 + w * 0.15 + duna)
		end
	end,
}
Cosmos.TIPOS_PLANETA = { "rochoso", "oceano", "gasoso", "gelo", "lava", "deserto" }

local modeloBola
-- planeta pintado: devolve a peça (bola de raio 500) ou nil
function Cosmos.planeta(tipo, semente, respirar)
	local ok, p = pcall(function()
		if not modeloBola then
			modeloBola = Malhas.bola(10)
		end
		local bola = modeloBola:Clone()
		local r = Random.new(semente)
		local pintor = { cor = PLANETAS[tipo](r) }
		bola.TextureContent = Texturas.pintar(pintor, 64, respirar)
		return bola
	end)
	if not ok then
		warn("[Cosmos] planeta: " .. tostring(p))
		return nil
	end
	return p
end

-- anel de planeta: faixas claras e escuras, dos dois lados. Raio de fora = RAIO
function Cosmos.anel(cor, semente)
	local ok, r = pcall(function()
		local b = montador()
		local m = b.malha
		local rnd = Random.new(semente)
		local S = 64
		local N = 14
		for i = 0, N - 1 do
			local a, c = RAIO * (0.55 + 0.45 * i / N), RAIO * (0.55 + 0.45 * (i + 1) / N)
			local alfa = clamp(0.35 + noise(i * 0.7, semente % 97, 0.3) * 0.6 + rnd:NextNumber(-0.1, 0.1), 0.05, 0.85)
			local k = m:AddColor(luz(cor, rnd:NextNumber(0.6, 0.9)), alfa)
			local va, vb = {}, {}
			for s = 0, S - 1 do
				local gr = s / S * 2 * PI
				va[s] = m:AddVertex(Vector3.new(cos(gr) * a, 0, sin(gr) * a))
				vb[s] = m:AddVertex(Vector3.new(cos(gr) * c, 0, sin(gr) * c))
			end
			for s = 0, S - 1 do
				local q = (s + 1) % S
				for _, t in { { va[s], vb[s], vb[q] }, { va[s], vb[q], va[q] } } do
					m:SetFaceColors(m:AddTriangle(t[1], t[2], t[3]), { k, k, k })
					m:SetFaceColors(m:AddTriangle(t[1], t[3], t[2]), { k, k, k })
				end
			end
			b.tris += S * 4
		end
		return b:terminar()
	end)
	return if ok then r else nil
end

return Cosmos
