--[[
	TEXTURAS: pinta os planetas por código, sem nenhuma imagem de fora.

	Cada astro é pintado em 6 quadros, como um cubo inflado até virar bola (a bola é feita em Malhas).
	Para cada pontinho eu calculo a direção no astro e escolho a cor dele.

	Usa EditableImage. Num jogo publicado é preciso ligar "Allow Mesh / Image APIs" nas
	configurações da experiência; sem isso os planetas aparecem lisos, só com a cor base.
]]

local AssetService = game:GetService("AssetService")

local FACES = require(script.Parent.Malhas).FACES

local Texturas = {}

local noise, sin, cos, abs, floor, clamp, sqrt, atan2, asin = math.noise, math.sin, math.cos, math.abs, math.floor, math.clamp, math.sqrt, math.atan2, math.asin
local max, min = math.max, math.min
local PI = math.pi

------------------------------------------------------------------ utilidades

local function cor(r, g, b)
	return Vector3.new(r, g, b)
end

-- soma de ruídos: manchas grandes com detalhe fino por cima (mais ou menos -1 a 1)
local function manchas(p, detalhes)
	local s, a = 0, 0.62
	for _ = 1, detalhes do
		s += noise(p.X, p.Y, p.Z) * a
		p = p * 2.07 + Vector3.new(3.1, 7.7, 1.3)
		a *= 0.52
	end
	return s * 1.5
end

-- degradê em 256 passos: rampa{ {0, cor}, {0.4, cor}, {1, cor} }
local function rampa(pontos)
	local t = table.create(256)
	local k = 1
	for i = 0, 255 do
		local x = i / 255
		while k < #pontos - 1 and x > pontos[k + 1][1] do
			k += 1
		end
		local p, q = pontos[k], pontos[k + 1]
		t[i + 1] = p[2]:Lerp(q[2], clamp((x - p[1]) / (q[1] - p[1]), 0, 1))
	end
	return function(x)
		return t[floor(clamp(x, 0, 1) * 255) + 1]
	end
end

local function degrau(a, b, x)
	x = clamp((x - a) / (b - a), 0, 1)
	return x * x * (3 - 2 * x)
end

-- longitude e latitude em graus -> direção (norte = +Y, longitude 0 = +Z, leste = +X)
function Texturas.direcao(lon, lat)
	lon, lat = math.rad(lon), math.rad(lat)
	return Vector3.new(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon))
end

local LADRILHO = 16 -- as crateras são separadas por quadradinhos, para não testar todas em cada ponto

--[[
	Pinta os 6 quadros numa folha de 3 x 2. pintor.cor(d) devolve a cor (0 a 255).
	`respirar` é chamado de vez em quando, para a pintura não travar o jogo.
]]
local function esfera(n, pintor, respirar)
	local folha = AssetService:CreateEditableImage({ Size = Vector2.new(n * 3, n * 2) })
	for k, face in FACES do
		local direcao = face.direcao
		local buf = buffer.create(n * n * 4)
		for tj = 0, n - 1, LADRILHO do
			for ti = 0, n - 1, LADRILHO do
				if pintor.preparar then
					local meio = direcao(2 * (ti + LADRILHO / 2) / n - 1, 1 - 2 * (tj + LADRILHO / 2) / n).Unit
					pintor.preparar(meio, 1.5 * LADRILHO / n)
				end
				for j = tj, min(tj + LADRILHO, n) - 1 do
					local b = 1 - 2 * (j + 0.5) / n
					local pos = (j * n + ti) * 4
					for i = ti, min(ti + LADRILHO, n) - 1 do
						local c = pintor.cor(direcao(2 * (i + 0.5) / n - 1, b).Unit)
						c = c:Max(Vector3.zero):Min(Vector3.one * 255)
						buffer.writeu32(buf, pos, floor(c.X) + floor(c.Y) * 256 + floor(c.Z) * 65536 + 4278190080)
						pos += 4
					end
				end
				respirar()
			end
		end
		folha:WritePixelsBuffer(Vector2.new((k - 1) % 3 * n, (k - 1) // 3 * n), Vector2.new(n, n), buf)
	end
	return Content.fromObject(folha)
end

------------------------------------------------------------------ crateras

local LUZ = Vector3.new(0.5, 0.75, 0.4).Unit -- de onde vem a luz pintada nas bordas

-- devolve preparar() e relevo(d): quanto clarear ou escurecer o ponto
local function crateras(semente, quantas, menor, maior)
	local r = Random.new(semente)
	local todas = {}
	for i = 1, quantas do
		local k = r:NextNumber()
		local raio = menor + (maior - menor) * k * k * k
		todas[i] = { c = r:NextUnitVector(), raio = raio, raios = raio > maior * 0.35 and r:NextNumber() < 0.5 }
	end
	local perto = {}
	local function preparar(meio, abertura)
		table.clear(perto)
		for _, x in todas do
			local alcance = x.raio * (if x.raios then 3.2 else 1.5) + abertura
			if x.c:Dot(meio) > cos(min(alcance, PI)) then
				table.insert(perto, x)
			end
		end
	end
	local function relevo(d)
		local s = 0
		for _, x in perto do
			local v = d - x.c
			local q = v.Magnitude / x.raio
			if q < 1.5 then
				-- fundo escuro, parede iluminada de um lado e borda clara
				local parede = v:Dot(LUZ) / x.raio
				local dentro = 1 - degrau(0.86, 1.02, q)
				s += dentro * (-0.11 - parede * 0.3 * degrau(0.35, 0.95, q))
				s += degrau(0.84, 1, q) * (1 - degrau(1, 1.45, q)) * (0.13 + parede * 0.12)
			end
			if x.raios and q < 3.2 and q > 1 then
				local a = noise(v.X * 9 / x.raio, v.Y * 9 / x.raio, v.Z * 9 / x.raio)
				s += max(a, 0) * 0.28 * (1 - degrau(1, 3.2, q))
			end
		end
		return s
	end
	return preparar, relevo
end

------------------------------------------------------------------ os astros

local pintores = {}

function pintores.sol()
	local t = rampa({ { 0, cor(206, 78, 8) }, { 0.4, cor(250, 138, 22) }, { 0.7, cor(255, 184, 48) }, { 1, cor(255, 238, 150) } })
	return {
		cor = function(d)
			local w = manchas(d * 3.2, 3)
			return t(0.5 + manchas(d * 9 + Vector3.one * w * 1.6, 3) * 0.55 + w * 0.25)
		end,
	}
end

function pintores.mercurio()
	local preparar, relevo = crateras(11, 260, 0.018, 0.17)
	local t = rampa({ { 0, cor(82, 74, 68) }, { 0.5, cor(138, 126, 115) }, { 1, cor(186, 173, 158) } })
	return {
		preparar = preparar,
		cor = function(d)
			return t(0.5 + manchas(d * 2.4, 4) * 0.42) * (1 + relevo(d) * 1.5)
		end,
	}
end

function pintores.venus()
	local t = rampa({ { 0, cor(150, 96, 44) }, { 0.35, cor(206, 152, 82) }, { 0.65, cor(234, 194, 124) }, { 1, cor(252, 232, 184) } })
	return {
		cor = function(d)
			-- nuvens esticadas, em forma de V
			local giro = atan2(d.X, d.Z)
			local y = d.Y * 2.6 + abs(sin(giro * 0.5 + 0.6)) * 0.9
			local w = manchas(Vector3.new(d.X * 1.6, d.Y * 3.4, d.Z * 1.6), 3)
			return t(0.5 + noise(y * 1.5 + w * 0.9, 4.2, 0.5) * 0.75 + manchas(Vector3.new(d.X * 3, d.Y * 9, d.Z * 3) + Vector3.one * w, 2) * 0.22)
		end,
	}
end

function pintores.terra()
	local mundo = require(script.Parent.MapaMundi)
	local L, A = mundo.largura, mundo.altura
	local grade = table.create(A)
	for j, linha in mundo.linhas do
		local g = table.create(L)
		for k = 1, #linha do
			local v = tonumber(linha:sub(k, k), 16)
			for b = 3, 0, -1 do
				table.insert(g, bit32.extract(v, b))
			end
		end
		grade[j] = g
	end
	-- quanto de terra há em volta do ponto (0 = mar, 1 = terra firme)
	local function solo(lon, lat)
		local x, y = (lon + 180) / 360 * L - 0.5, (90 - lat) / 180 * A - 0.5
		local i, j = floor(x), floor(y)
		local fx, fy = x - i, y - j
		local l0, l1 = grade[clamp(j, 0, A - 1) + 1], grade[clamp(j + 1, 0, A - 1) + 1]
		local a, b = i % L + 1, (i + 1) % L + 1
		return (l0[a] * (1 - fx) + l0[b] * fx) * (1 - fy) + (l1[a] * (1 - fx) + l1[b] * fx) * fy
	end
	-- desertos: { longitude, latitude, largura, altura } em graus
	local SECOS = {
		{ 8, 23, 26, 10 }, { 46, 23, 12, 9 }, { 60, 36, 15, 8 }, { 95, 42, 20, 7 }, { 133, -25, 15, 9 },
		{ 20, -24, 8, 7 }, { -69, -23, 4, 9 }, { -69, -45, 5, 8 }, { -110, 33, 9, 8 },
	}
	local mar = rampa({ { 0, cor(9, 38, 92) }, { 0.55, cor(18, 74, 138) }, { 1, cor(58, 150, 178) } })
	local FLORESTA, MATA, CAMPO, AREIA, TUNDRA, NEVE = cor(33, 92, 44), cor(58, 118, 52), cor(122, 142, 74), cor(214, 182, 122), cor(128, 124, 104), cor(240, 245, 250)
	local function chao(d)
		local lat, lon = math.deg(asin(d.Y)), math.deg(atan2(d.X, d.Z))
		local n = manchas(d * 7, 3)
		local s = solo(lon, lat) + manchas(d * 16, 3) * 0.3
		local frio = abs(lat) + n * 7
		if s < 0.5 then
			local c = mar(0.28 + n * 0.22 + degrau(0.18, 0.5, s) * 0.75)
			-- gelo no mar dos polos
			return c:Lerp(NEVE, degrau(76, 81, frio))
		end
		local seco = 0
		for _, x in SECOS do
			local a, b = (lon - x[1]) / x[3], (lat - x[2]) / x[4]
			seco = max(seco, 1.5 - sqrt(a * a + b * b))
		end
		local c = FLORESTA:Lerp(MATA, degrau(12, 34, frio)):Lerp(CAMPO, clamp(0.35 + n * 1.2, 0, 0.8) * degrau(8, 20, frio))
		c = c:Lerp(TUNDRA, degrau(52, 64, frio)):Lerp(AREIA, degrau(0.2, 0.75, seco + n * 0.3))
		local polo = if lat < 0 then degrau(60, 66, frio) else degrau(70, 76, frio)
		if lon < -15 and lon > -75 and lat > 59 and lat < 84 then
			polo = max(polo, degrau(0.5, 0.75, s)) -- Groenlândia
		end
		return (c * (0.9 + n * 0.28)):Lerp(NEVE, polo)
	end
	return {
		cor = function(d)
			-- nuvens por cima, com uma sombrinha embaixo
			local w = manchas(d * 2.2, 3)
			local s = manchas(Vector3.new(d.X * 3.2, d.Y * 5.5, d.Z * 3.2) + Vector3.new(w, w * 0.5, -w) * 1.5, 4)
			local nuvem = degrau(0.1, 0.62, s) * 0.86
			return (chao(d) * (1 - 0.18 * degrau(0, 0.2, s))):Lerp(cor(255, 255, 255), nuvem)
		end,
	}
end

function pintores.lua()
	local preparar, relevo = crateras(5, 230, 0.02, 0.19)
	local t = rampa({ { 0, cor(84, 86, 94) }, { 0.42, cor(120, 121, 126) }, { 0.56, cor(172, 172, 170) }, { 1, cor(208, 206, 200) } })
	return {
		preparar = preparar,
		cor = function(d)
			return t(0.56 + manchas(d * 1.7 + Vector3.new(4, 1, 2), 4) * 0.5) * (1 + relevo(d) * 1.35)
		end,
	}
end

function pintores.marte()
	local preparar, relevo = crateras(21, 90, 0.015, 0.11)
	local t = rampa({ { 0, cor(98, 50, 36) }, { 0.35, cor(150, 78, 48) }, { 0.6, cor(198, 108, 64) }, { 1, cor(230, 160, 108) } })
	local a, b = Texturas.direcao(-95, -6), Texturas.direcao(-40, -13)
	return {
		preparar = preparar,
		cor = function(d)
			local w = manchas(d * 1.9 + Vector3.new(9, 2, 5), 4)
			local c = t(0.55 + w * 0.52) * (1 + relevo(d) * 0.9)
			-- Valles Marineris, o rasgão perto do equador
			local k = clamp((d - a):Dot(b - a) / (b - a):Dot(b - a), 0, 1)
			local longe = (d - a:Lerp(b, k).Unit).Magnitude + manchas(d * 14, 2) * 0.035
			c *= 1 - 0.5 * (1 - degrau(0.015, 0.06, longe)) * sin(PI * clamp(k, 0.04, 0.96))
			-- calotas de gelo
			local frio = abs(math.deg(asin(d.Y))) + manchas(d * 8, 2) * 7
			return c:Lerp(cor(243, 240, 236), if d.Y > 0 then degrau(76, 80, frio) else degrau(80, 84, frio))
		end,
	}
end

function pintores.jupiter()
	local t = rampa({
		{ 0, cor(136, 84, 58) }, { 0.25, cor(184, 124, 84) }, { 0.45, cor(222, 182, 138) }, { 0.65, cor(240, 220, 190) }, { 0.85, cor(214, 170, 124) }, { 1, cor(250, 240, 220) },
	})
	return {
		cor = function(d)
			local w = manchas(Vector3.new(d.X * 3, d.Y * 8, d.Z * 3), 4)
			local y = d.Y + w * 0.055 * (1 - d.Y * d.Y)
			local c = t(0.5 + noise(y * 5.6, 1.7, 0.2) * 0.95 + noise(y * 17, 5.1, 0.9) * 0.35 + w * 0.16)
			-- a Grande Mancha Vermelha
			local lon = math.deg(atan2(d.X, d.Z)) - 20
			local lat = math.deg(asin(d.Y)) + 21
			local q = sqrt((lon / 17) ^ 2 + (lat / 9) ^ 2) + w * 0.12
			if q < 1.5 then
				c = c:Lerp(cor(246, 226, 200), (1 - degrau(1, 1.5, q)) * 0.8)
				c = c:Lerp(cor(196, 78, 48):Lerp(cor(222, 120, 80), degrau(0.2, 0.9, q) * 0.6), 1 - degrau(0.85, 1.05, q))
			end
			return c * (0.82 + 0.18 * sqrt(1 - d.Y * d.Y))
		end,
	}
end

function pintores.saturno()
	local t = rampa({ { 0, cor(176, 138, 92) }, { 0.35, cor(212, 178, 124) }, { 0.65, cor(236, 212, 160) }, { 1, cor(250, 238, 206) } })
	return {
		cor = function(d)
			local w = manchas(Vector3.new(d.X * 2, d.Y * 7, d.Z * 2), 3)
			return t(0.55 + noise(d.Y * 6.5 + w * 0.2, 2.6, 0.1) * 0.75 + noise(d.Y * 21, 8.2, 0.4) * 0.2 + w * 0.05)
		end,
	}
end

function pintores.urano()
	local t = rampa({ { 0, cor(112, 188, 204) }, { 0.5, cor(158, 220, 226) }, { 1, cor(214, 246, 244) } })
	return {
		cor = function(d)
			local w = manchas(Vector3.new(d.X * 1.6, d.Y * 5, d.Z * 1.6), 3)
			return t(0.42 + d.Y * 0.28 + noise(d.Y * 6 + w * 0.3, 7.3, 0.2) * 0.22 + w * 0.07)
		end,
	}
end

function pintores.netuno()
	local t = rampa({ { 0, cor(18, 40, 128) }, { 0.45, cor(38, 84, 196) }, { 0.8, cor(72, 130, 228) }, { 1, cor(130, 180, 246) } })
	return {
		cor = function(d)
			local w = manchas(Vector3.new(d.X * 2.4, d.Y * 7, d.Z * 2.4), 4)
			local c = t(0.46 + noise(d.Y * 4.6 + w * 0.28, 3.9, 0.7) * 0.55 + w * 0.16)
			-- mancha escura e fiapos de nuvem branca
			local lon, lat = math.deg(atan2(d.X, d.Z)) + 15, math.deg(asin(d.Y)) + 20
			c *= 1 - 0.5 * (1 - degrau(0.6, 1.15, sqrt((lon / 15) ^ 2 + (lat / 8) ^ 2) + w * 0.15))
			local fiapo = manchas(Vector3.new(d.X * 3.5, d.Y * 22, d.Z * 3.5) + Vector3.one * w, 3)
			return c:Lerp(cor(232, 242, 255), degrau(0.42, 0.85, fiapo) * 0.75)
		end,
	}
end

------------------------------------------------------------------ uso

-- pinta um astro. Devolve a folha que serve na bola de Malhas.bola()
function Texturas.astro(nome, tamanho, respirar)
	return esfera(tamanho, pintores[nome](), respirar)
end

-- pinta com um pintor de fora ({ cor = function(d) ... end }): planetas de outras estrelas
function Texturas.pintar(pintor, tamanho, respirar)
	return esfera(tamanho, pintor, respirar)
end

-- só a conta da cor de um astro, para quem pinta ponto por ponto (o Sol)
function Texturas.pintor(nome)
	return pintores[nome]().cor
end

return Texturas