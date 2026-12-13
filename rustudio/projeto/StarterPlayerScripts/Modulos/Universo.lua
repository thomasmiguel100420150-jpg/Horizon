--[[
	UNIVERSO: tudo que fica fora do sistema solar. Só visual, roda no cliente.

	- A parede no fim do sistema solar (Mundos.LIMITE) virou a porta: passou dela de foguete, você entra
	  no espaço profundo. O foguete de verdade fica parado lá na beirada e quem anda é o universo:
	  `desvio` guarda o quanto você já viajou (em studs, com números de precisão dupla).
	- Escala: 1 ano-luz = AL studs. Estrelas vizinhas de verdade, nebulosas, a Via Láctea, Andrômeda e
	  outras galáxias ficam nos lugares do céu de verdade (coordenadas galácticas).
	- No caminho aparecem estrelas geradas por semente, em setores. Só existem os setores em volta de
	  você; os outros são apagados. Voltar num lugar mostra as mesmas estrelas.
	- Nada é criado ou destruído a cada quadro: as bolinhas vêm de uma reserva e são reaproveitadas,
	  e cada coisa usa menos bolinhas quanto menor ela aparece na tela (galáxia longe = 1 pontinho).
	- Igual ao Espaco, o que está longe é desenhado perto e menor na mesma proporção.
	- Voando de volta para o Sol, ao entrar no sistema solar o foguete aparece lá de verdade.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Interface = require(script.Parent.Interface)
local Mundos = require(ReplicatedStorage.Mundos)

local Universo = {}

local eu = Players.LocalPlayer
local sqrt, exp, abs, floor, min, max, clamp, rad, cos, sin, atan2, log =
	math.sqrt, math.exp, math.abs, math.floor, math.min, math.max, math.clamp, math.rad, math.cos, math.sin, math.atan2, math.log
local rgb = Color3.fromRGB
local COR, novo, canto, borda = Interface.COR, Interface.novo, Interface.canto, Interface.borda
local GROSSA, NEGRITO = Interface.GROSSA, Interface.NEGRITO

------------------------------------------------------------------ escala e lugares

local AL = 5e7 -- studs em 1 ano-luz (o sistema solar do jogo vai até uns 37 mil)
local RSOL = 1700 -- raio do Sol do jogo: as outras estrelas usam isso como medida
local LIMITE = Mundos.LIMITE
local SOL = Mundos.sol.casa

local SETOR = 8 * AL -- tamanho de um setor de estrelas geradas
local RAIO_SETORES = 2 -- setores carregados em volta (5 x 5 x 5)
local MAX_BOLAS = 650 -- teto de bolinhas na tela

-- desenho: até PERTO studs fica no lugar de verdade; mais longe vai sendo puxado até no máximo LONGE.
-- A Roblox no gráfico mais baixo só desenha uns 500 studs em volta da câmera
local PERTO, LONGE = 250, 488

-- O plano da galáxia: o mesmo "polo" da faixa da Via Láctea pintada no céu (Malhas.estrelas)
local GZ = Vector3.new(0.35, 0.55, 0.76).Unit
local GX = (Vector3.new(-0.7, 0.1, 0.2) - GZ * Vector3.new(-0.7, 0.1, 0.2):Dot(GZ)).Unit -- rumo ao centro
local GY = GZ:Cross(GX)

-- direção (l, b em graus, coordenadas galácticas) e distância em anos-luz → studs a partir do Sol
local function galactico(l, b, al)
	l, b = rad(l), rad(b)
	local v = GX * (cos(b) * cos(l)) + GY * (cos(b) * sin(l)) + GZ * sin(b)
	local d = al * AL
	return v.X * d, v.Y * d, v.Z * d
end

local CX, CY, CZ = galactico(0, 0, 26000) -- centro da Via Láctea

local function degrau(a, b, x)
	x = clamp((x - a) / (b - a), 0, 1)
	return x * x * (3 - 2 * x)
end

-- r no plano e altura h em relação ao centro da galáxia (anos-luz), e o ângulo no plano
local function naGalaxia(x, y, z)
	local dx, dy, dz = x - CX, y - CY, z - CZ
	local h = dx * GZ.X + dy * GZ.Y + dz * GZ.Z
	local px, py, pz = dx - GZ.X * h, dy - GZ.Y * h, dz - GZ.Z * h
	local a = atan2(px * GY.X + py * GY.Y + pz * GY.Z, px * GX.X + py * GX.Y + pz * GX.Z)
	return sqrt(px * px + py * py + pz * pz) / AL, abs(h) / AL, a
end

-- quantas estrelas por setor ali (1 = como em volta do Sol)
local function densidade(x, y, z)
	local r, h, a = naGalaxia(x, y, z)
	if r > 62000 or h > 9000 then
		return 0
	end
	local bracos = 0.5 + 0.5 * cos(2 * a - log(r + 1) * 4.2)
	local disco = exp(-(r - 26000) / 11000) * exp(-h / 1000) * (0.35 + 0.65 * bracos)
	local bojo = exp(-sqrt(r * r + (h * 1.6) ^ 2) / 2500) * 30
	return min(disco + bojo, 25) * (1 - degrau(48000, 62000, r))
end

-- 0 = dentro da galáxia, 1 = vendo ela de fora
local function foraDaGalaxia(x, y, z)
	local r, h = naGalaxia(x, y, z)
	return max(degrau(46000, 62000, r), degrau(2500, 7000, h))
end

------------------------------------------------------------------ catálogo

-- tipo: estrela, buraco, nebulosa, aglomerado, galaxia.  raio em studs
local CATALOGO = {}
local function estrela(nome, l, b, al, raioSol, cor, extra)
	local x, y, z = galactico(l, b, al)
	local o = { nome = nome, tipo = "estrela", x = x, y = y, z = z, raio = raioSol * RSOL, cor = cor, semente = #CATALOGO + 101 }
	for k, v in extra or {} do
		o[k] = v
	end
	table.insert(CATALOGO, o)
	return o
end
local function nuvem(nome, tipo, l, b, al, tamanhoAl, cores, extra)
	local x, y, z = galactico(l, b, al)
	local o = { nome = nome, tipo = tipo, x = x, y = y, z = z, raio = tamanhoAl / 2 * AL, cores = cores, semente = #CATALOGO + 101 }
	for k, v in extra or {} do
		o[k] = v
	end
	table.insert(CATALOGO, o)
	return o
end

local AMARELA, LARANJA, VERMELHA = rgb(255, 228, 150), rgb(255, 172, 100), rgb(255, 118, 72)
local BRANCA, AZUL = rgb(236, 242, 255), rgb(150, 182, 255)

local SOL_ITEM = { nome = "Sol", tipo = "estrela", x = 0, y = 0, z = 0, raio = RSOL, cor = AMARELA, sol = true }

-- estrelas vizinhas e famosas (distância e lugar no céu de verdade; tamanho em raios do Sol)
estrela("Próxima Centauri", 313.9, -1.9, 4.24, 0.15, VERMELHA)
estrela("Alfa Centauri", 315.7, -0.7, 4.37, 1.22, AMARELA)
estrela("Estrela de Barnard", 31.0, 14.1, 5.96, 0.2, VERMELHA)
estrela("Sirius", 227.2, -8.9, 8.6, 1.7, BRANCA)
estrela("Epsilon Eridani", 195.8, -48.1, 10.5, 0.74, LARANJA)
estrela("Procyon", 213.7, 13.0, 11.5, 2.0, rgb(250, 244, 220))
estrela("Vega", 67.4, 19.2, 25, 2.4, rgb(210, 226, 255))
estrela("Arcturus", 15.1, 69.1, 36.7, 25, LARANJA)
estrela("Aldebaran", 181.0, -20.2, 65, 44, LARANJA)
estrela("Polaris", 123.3, 26.5, 433, 37, AMARELA)
estrela("Betelgeuse", 199.8, -9.0, 548, 760, VERMELHA)
estrela("Antares", 351.9, 15.1, 550, 680, VERMELHA)
estrela("Rigel", 209.2, -25.2, 860, 79, AZUL)
estrela("Deneb", 84.3, 2.0, 2600, 200, rgb(226, 236, 255))
estrela("UY Scuti", 19.8, -0.4, 5900, 1700, VERMELHA)
estrela("Cygnus X-1", 71.3, 3.1, 7200, 0.004, rgb(0, 0, 0), { tipo = "buraco", disco = 900 })
estrela("Sagitário A*", 0, 0, 26000, 0.05, rgb(0, 0, 0), { tipo = "buraco", disco = 40000, longe = 40000 })

nuvem("Plêiades", "aglomerado", 166.6, -23.5, 444, 15, { rgb(170, 200, 255), rgb(220, 232, 255) })
nuvem("Nebulosa da Hélice", "nebulosa", 36.2, -57.1, 650, 2.9, { rgb(80, 170, 255), rgb(255, 90, 80), rgb(255, 200, 120) })
nuvem("Nebulosa de Órion", "nebulosa", 209.0, -19.4, 1344, 24, { rgb(255, 110, 170), rgb(150, 110, 255), rgb(255, 190, 150) })
nuvem("Nebulosa do Anel", "nebulosa", 63.2, 13.97, 2300, 1.3, { rgb(110, 220, 255), rgb(255, 120, 80) })
nuvem("Nebulosa do Caranguejo", "nebulosa", 184.6, -5.8, 6500, 11, { rgb(110, 170, 255), rgb(255, 150, 80), rgb(240, 240, 255) })
nuvem("Pilares da Criação", "nebulosa", 17.0, 0.8, 7000, 70, { rgb(70, 200, 180), rgb(255, 160, 80), rgb(120, 90, 70) })
nuvem("Nebulosa de Carina", "nebulosa", 287.6, -0.6, 8500, 230, { rgb(255, 120, 90), rgb(120, 170, 255), rgb(255, 210, 150) })
nuvem("Centro da Via Láctea", "nebulosa", 0, 0, 26000, 6000, { rgb(255, 222, 160), rgb(255, 190, 120) }, { bojo = true })

local VIA_LACTEA = nuvem("Via Láctea", "galaxia", 0, 0, 26000, 100000, nil, { forma = "espiral", bracos = 4, normal = GZ, casa = true })
nuvem("Grande Nuvem de Magalhães", "galaxia", 280.5, -32.9, 163000, 14000, nil, { forma = "irregular" })
nuvem("Pequena Nuvem de Magalhães", "galaxia", 302.8, -44.3, 200000, 7000, nil, { forma = "irregular" })
nuvem("Andrômeda", "galaxia", 121.2, -21.6, 2.5e6, 220000, nil, { forma = "espiral", bracos = 2 })
nuvem("Galáxia do Triângulo", "galaxia", 133.6, -31.3, 2.73e6, 60000, nil, { forma = "espiral", bracos = 2 })
nuvem("Galáxia Cata-vento", "galaxia", 102.0, 59.8, 2.1e7, 170000, nil, { forma = "espiral", bracos = 4 })
nuvem("Galáxia do Redemoinho", "galaxia", 104.9, 68.6, 2.3e7, 76000, nil, { forma = "espiral", bracos = 2 })
nuvem("Galáxia Sombrero", "galaxia", 298.5, 51.1, 3.1e7, 50000, nil, { forma = "sombrero" })
nuvem("M87", "galaxia", 283.8, 74.5, 5.3e7, 120000, nil, { forma = "eliptica" })
nuvem("Aglomerado de Coma", "galaxia", 58.1, 88.0, 3.2e8, 2e7, nil, { forma = "aglomerado" })

-- formas: pontinhos (posição dentro da galáxia, raio 1) e cores. A ordem é sorteada, então
-- desenhar só os primeiros N já dá uma galáxia inteira, só com menos detalhe
local NUCLEO, BRACO, ROSA = rgb(255, 226, 172), rgb(176, 198, 255), rgb(255, 150, 196)
local function formaDe(o)
	local r = Random.new(o.semente * 977)
	local function g()
		return r:NextNumber(-1, 1) + r:NextNumber(-1, 1) + r:NextNumber(-1, 1)
	end
	local pts = {}
	local N = if o.tipo == "galaxia" then 240 else 44
	for i = 1, N do
		local x, y, z, cor, peso = 0, 0, 0, NUCLEO, 1
		if o.tipo == "nebulosa" then
			if o.bojo then
				x, y, z = g() * 0.35, g() * 0.12, g() * 0.35
			else
				local a = r:NextNumber(0, 2 * math.pi)
				local d = r:NextNumber(0.15, 1) ^ 0.7
				x, y, z = cos(a) * d + g() * 0.15, g() * 0.25, sin(a) * d + g() * 0.15
			end
			cor = o.cores[r:NextInteger(1, #o.cores)]
			peso = r:NextNumber(0.25, 0.55)
		elseif o.tipo == "aglomerado" then
			x, y, z = g() * 0.3, g() * 0.3, g() * 0.3
			cor = o.cores[r:NextInteger(1, #o.cores)]
			peso = 0.05
		elseif o.forma == "espiral" then
			if r:NextNumber() < 0.28 then
				x, y, z = g() * 0.07, g() * 0.03, g() * 0.07
				peso = 0.14
			else
				local t = r:NextNumber() ^ 0.8
				local braco = r:NextInteger(0, o.bracos - 1)
				local a = braco * 2 * math.pi / o.bracos + t * 3.4 * math.pi + g() * 0.12
				local d = 0.1 + 0.9 * t
				x, y, z = cos(a) * d, g() * 0.012, sin(a) * d
				cor = if r:NextNumber() < 0.12 then ROSA else NUCLEO:Lerp(BRACO, clamp(t * 1.6, 0, 1))
				peso = 0.08
			end
		elseif o.forma == "sombrero" then
			if r:NextNumber() < 0.4 then
				x, y, z = g() * 0.12, g() * 0.09, g() * 0.12
				peso = 0.2
			else
				local a, d = r:NextNumber(0, 2 * math.pi), r:NextNumber(0.5, 1)
				x, y, z = cos(a) * d, g() * 0.01, sin(a) * d
				cor = if r:NextNumber() < 0.3 then rgb(90, 70, 60) else NUCLEO
				peso = 0.07
			end
		elseif o.forma == "eliptica" then
			x, y, z = g() * 0.3, g() * 0.22, g() * 0.26
			peso = 0.18
		elseif o.forma == "aglomerado" then
			x, y, z = g() * 0.33, g() * 0.33, g() * 0.33
			cor = if r:NextNumber() < 0.5 then NUCLEO else BRACO
			peso = 0.015
		else -- irregular
			local c = r:NextInteger(1, 4)
			x, y, z = g() * 0.2 + (c - 2.5) * 0.25, g() * 0.15, g() * 0.2 + ((c * 7) % 3 - 1) * 0.2
			cor = if r:NextNumber() < 0.3 then ROSA else BRACO
			peso = 0.1
		end
		pts[i] = { x = x, y = y, z = z, cor = cor, peso = peso }
	end
	-- girada no espaço (a Via Láctea fica deitada no plano dela)
	local n = o.normal or r:NextUnitVector()
	local a = (if abs(n.Y) < 0.9 then Vector3.yAxis else Vector3.xAxis):Cross(n).Unit
	local b = n:Cross(a)
	for _, p in pts do
		local v = a * p.x + n * p.y + b * p.z
		p.x, p.y, p.z = v.X, v.Y, v.Z
	end
	o.pontos = pts
end
for _, o in CATALOGO do
	if o.tipo ~= "estrela" and o.tipo ~= "buraco" then
		formaDe(o)
	end
end

------------------------------------------------------------------ estrelas geradas

local TIPOS = {
	{ w = 56, nome = "Anã vermelha", r = { 0.12, 0.5 }, cor = VERMELHA },
	{ w = 14, nome = "Anã laranja", r = { 0.6, 0.9 }, cor = LARANJA },
	{ w = 9, nome = "Estrela amarela", r = { 0.9, 1.3 }, cor = AMARELA },
	{ w = 6, nome = "Estrela branca", r = { 1.4, 2.5 }, cor = BRANCA },
	{ w = 2.5, nome = "Estrela azul", r = { 3, 8 }, cor = AZUL },
	{ w = 2.5, nome = "Gigante vermelha", r = { 15, 90 }, cor = rgb(255, 128, 64) },
	{ w = 5, nome = "Anã branca", r = { 0.012, 0.02 }, cor = rgb(214, 228, 255) },
	{ w = 0.4, nome = "Buraco negro", r = { 0.004, 0.006 }, cor = rgb(0, 0, 0), buraco = true },
}
local PESO_TOTAL = 0
for _, t in TIPOS do
	PESO_TOTAL += t.w
end

local function hash(i, j, k)
	local M = 4294967296
	return bit32.bxor((i * 73856093) % M, (j * 19349663) % M, (k * 83492791) % M, 0x5bd1e995) % 2147483646 + 1
end

local setores = {} -- ["i,j,k"] = { estrelas }
local setorAtual

local function gerarSetor(i, j, k)
	local r = Random.new(hash(i, j, k))
	local cx, cy, cz = (i + 0.5) * SETOR, (j + 0.5) * SETOR, (k + 0.5) * SETOR
	local n = min(floor(densidade(cx, cy, cz) * 1.6 + r:NextNumber()), 7)
	local lista = {}
	for e = 1, n do
		local x, y, z = cx + r:NextNumber(-0.5, 0.5) * SETOR, cy + r:NextNumber(-0.5, 0.5) * SETOR, cz + r:NextNumber(-0.5, 0.5) * SETOR
		local sorteio, tipo = r:NextNumber() * PESO_TOTAL, TIPOS[1]
		for _, t in TIPOS do
			sorteio -= t.w
			if sorteio <= 0 then
				tipo = t
				break
			end
		end
		-- longe do Sol, para não aparecer nada dentro do sistema solar
		if x * x + y * y + z * z > (0.8 * AL) ^ 2 then
			table.insert(lista, {
				nome = string.format("%s HD-%d", tipo.nome, hash(i, j, k) % 90000 + e * 7),
				tipo = if tipo.buraco then "buraco" else "estrela",
				x = x, y = y, z = z,
				raio = r:NextNumber(tipo.r[1], tipo.r[2]) * RSOL,
				cor = tipo.cor,
				disco = if tipo.buraco then 700 else nil,
				semente = r:NextInteger(1, 2 ^ 30),
				gerada = true,
			})
		end
	end
	return lista
end

-- carrega os setores em volta de (x, y, z) e apaga os que ficaram longe
local function carregar(x, y, z)
	local si, sj, sk = floor(x / SETOR), floor(y / SETOR), floor(z / SETOR)
	local chave = si .. "," .. sj .. "," .. sk
	if chave == setorAtual then
		return
	end
	setorAtual = chave
	local quer = {}
	for i = si - RAIO_SETORES, si + RAIO_SETORES do
		for j = sj - RAIO_SETORES, sj + RAIO_SETORES do
			for k = sk - RAIO_SETORES, sk + RAIO_SETORES do
				local c = i .. "," .. j .. "," .. k
				quer[c] = true
				if not setores[c] then
					setores[c] = gerarSetor(i, j, k)
				end
			end
		end
	end
	for c in setores do
		if not quer[c] then
			setores[c] = nil
		end
	end
end

------------------------------------------------------------------ estado da viagem

local ox, oy, oz = 0, 0, 0 -- quanto o universo andou (studs)
local fora = false -- no espaço profundo
local saiuDoSistema = false
local vx, vy, vz = 0, 0, 0 -- velocidade no universo (studs/s)
local turbo = 1
local destino = nil
local tPiloto = -1
local maisPertoNome, maisPertoDist = nil, math.huge

function Universo.longe()
	return fora
end

function Universo.desvio()
	return Vector3.new(ox, oy, oz)
end

function Universo.destino()
	return destino
end

local ceuGalaxia = 1
-- quanto do céu de estrelas pintado aparece (fora da galáxia ele quase some)
function Universo.ceu()
	return ceuGalaxia
end

-- chamado pelo Voo a cada passo de quem pilota no espaço
function Universo.pilotou()
	tPiloto = os.clock()
end

local function pilotando()
	return os.clock() - tPiloto < 0.4
end

function Universo.entrar(vel)
	if fora then
		return
	end
	fora, saiuDoSistema = true, false
	ox, oy, oz = 0, 0, 0
	vx, vy, vz = vel.X, vel.Y, vel.Z
	turbo = 1
	Interface.avisar("Você saiu do sistema solar. Bem-vindo ao universo!")
end

local function sair()
	fora, saiuDoSistema, destino = false, false, nil
	ox, oy, oz, vx, vy, vz = 0, 0, 0, 0, 0, 0
	turbo = 1
end

------------------------------------------------------------------ voo pelo universo

local function seguir(x, alvo, rapidez, dt)
	return x + (alvo - x) * (1 - exp(-rapidez * dt))
end

-- ponto onde o piloto automático para
local function chegadaDe(o)
	if o.sol then
		return LIMITE * 0.75
	elseif o.tipo == "galaxia" then
		return o.raio * 1.4
	elseif o.tipo == "nebulosa" or o.tipo == "aglomerado" then
		return o.raio * 0.9
	elseif o.tipo == "buraco" then
		return max(o.raio * 40, (o.disco or 0) * 2.2)
	end
	return o.raio * 9 + 3000
end

-- coisas de tamanho conhecido para medir "quanto falta para bater em algo" (decide a velocidade)
local function cadaCoisa(f)
	f(SOL_ITEM)
	for _, o in CATALOGO do
		f(o)
	end
	for _, lista in setores do
		for _, o in lista do
			f(o)
		end
	end
end

local function medirPerto(x, y, z)
	local melhor, nome, coisa = math.huge, nil, nil
	cadaCoisa(function(o)
		local dx, dy, dz = o.x - x, o.y - y, o.z - z
		local d = sqrt(dx * dx + dy * dy + dz * dz)
		local s
		if o.tipo == "galaxia" then
			-- dentro da galáxia ela não atrapalha
			s = if d < o.raio then math.huge else d - o.raio
		elseif o.tipo == "nebulosa" or o.tipo == "aglomerado" then
			s = if d < o.raio then o.raio * 0.5 else d - o.raio
		else
			s = d - o.raio
		end
		if s < melhor then
			melhor, nome, coisa = s, o.nome, o
		end
	end)
	return max(melhor, 0), nome, coisa
end

--[[
	Um passo do voo no espaço profundo. dir = para onde o jogador quer ir (nil = soltou).
	pos = onde o foguete está de verdade. Devolve um Vector3 quando chegou de volta ao sistema solar:
	é quanto o foguete tem que andar para aparecer lá.
]]
function Universo.voar(dt, dir, pos)
	tPiloto = os.clock()
	local rx, ry, rz = pos.X - SOL.X + ox, pos.Y - SOL.Y + oy, pos.Z - SOL.Z + oz
	local perto, nome, coisa = medirPerto(rx, ry, rz)
	maisPertoNome, maisPertoDist = nome, perto

	local ax, ay, az = 0, 0, 0 -- velocidade que se quer
	if dir and destino then
		destino = nil
		Interface.avisar("Piloto automático desligado.")
	end
	if destino then
		local dx, dy, dz = destino.x - rx, destino.y - ry, destino.z - rz
		local d = sqrt(dx * dx + dy * dy + dz * dz)
		local falta = d - chegadaDe(destino)
		if falta < max(chegadaDe(destino) * 0.03, 400) then
			local nomeDestino, eraSol = destino.nome, destino.sol
			destino = nil
			vx, vy, vz = 0, 0, 0
			if eraSol then
				saiuDoSistema = true
			else
				Interface.avisar("Você chegou: " .. nomeDestino)
			end
		else
			local atual = sqrt(vx * vx + vy * vy + vz * vz)
			local v = min(max(falta * 1.6, 2500), atual * exp(3 * dt) + 4000)
			ax, ay, az = dx / d * v, dy / d * v, dz / d * v
		end
		turbo = 1
	elseif dir then
		turbo = min(turbo * (1 + 2.2 * dt), 1e5)
		local v = min(max(perto * 0.9, 2500) * turbo, 1e15)
		ax, ay, az = dir.X * v, dir.Y * v, dir.Z * v
	else
		turbo = 1
	end
	local k = if destino then 6 elseif dir then 2.4 else 1.2
	vx, vy, vz = seguir(vx, ax, k, dt), seguir(vy, ay, k, dt), seguir(vz, az, k, dt)
	ox += vx * dt
	oy += vy * dt
	oz += vz * dt

	-- não deixa entrar dentro de uma estrela
	if coisa and (coisa.tipo == "estrela" or coisa.tipo == "buraco") then
		local dx, dy, dz = rx + vx * dt - coisa.x, ry + vy * dt - coisa.y, rz + vz * dt - coisa.z
		local d = sqrt(dx * dx + dy * dy + dz * dz)
		local minimo = coisa.raio * 1.6 + 300
		if d < minimo and d > 0 then
			local f = (minimo - d) / d
			ox += dx * f
			oy += dy * f
			oz += dz * f
			local para = (vx * dx + vy * dy + vz * dz) / d
			if para < 0 then
				vx, vy, vz = vx - dx / d * para, vy - dy / d * para, vz - dz / d * para
			end
		end
	end

	-- de volta ao sistema solar
	rx, ry, rz = pos.X - SOL.X + ox, pos.Y - SOL.Y + oy, pos.Z - SOL.Z + oz
	local doSol = sqrt(rx * rx + ry * ry + rz * rz)
	if doSol > LIMITE * 1.05 then
		saiuDoSistema = true
	end
	if saiuDoSistema and doSol < LIMITE * 0.9 then
		local volta = Vector3.new(ox, oy, oz)
		sair()
		Interface.avisar("De volta ao sistema solar!")
		return volta
	end
	return nil
end

-- para onde o foguete aponta no espaço profundo
function Universo.direcao()
	local v = Vector3.new(vx, vy, vz)
	return if v.Magnitude > 1 then v.Unit else nil
end

------------------------------------------------------------------ textos

local function virgula(s)
	return (s:gsub("%.", ","))
end

local function anosLuz(studs)
	local al = studs / AL
	if al < 0.02 then
		return virgula(string.format("%.0f UA", studs / 870))
	elseif al < 100 then
		return virgula(string.format("%.2f al", al))
	elseif al < 1e6 then
		return (string.format("%.0f al", al):gsub("(%d)(%d%d%d) al", "%1.%2 al"))
	elseif al < 1e9 then
		return virgula(string.format("%.1f milhões de al", al / 1e6))
	end
	return virgula(string.format("%.1f bilhões de al", al / 1e9))
end
Universo.anosLuz = anosLuz

function Universo.recado()
	if destino then
		return "Universo: indo para " .. destino.nome
	elseif turbo > 3 then
		return virgula(string.format("Turbo x%d", floor(turbo)))
	end
	return "Segure pra frente: quanto mais tempo, mais rápido"
end

------------------------------------------------------------------ desenho

local pasta = Instance.new("Folder")
pasta.Name = "Universo"

local reserva = {} -- { peca, tamanho, cor, alfa }
local usadas = 0
local pecas, lugares = {}, {}

local function novaBola()
	local p = Instance.new("Part")
	p.Name = "Ponto"
	p.Shape = Enum.PartType.Ball
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Material = Enum.Material.Neon
	p.Size = Vector3.one
	p.Transparency = 1
	p.Parent = pasta
	return { peca = p, tamanho = 1, cor = nil, alfa = 1, material = Enum.Material.Neon }
end

local cam -- posição de verdade da câmera
local ux, uy, uz = 0, 0, 0 -- posição da câmera no universo

-- onde desenhar e quanto encolher algo que está em (x, y, z) do universo
local function projetar(x, y, z)
	local dx, dy, dz = x - ux, y - uy, z - uz
	local d = sqrt(dx * dx + dy * dy + dz * dz)
	if d < 0.01 then
		return nil
	end
	local D = if d <= PERTO then d else LONGE - (LONGE - PERTO) * (PERTO / d) ^ 0.25
	local s = D / d
	return dx * s, dy * s, dz * s, s, d, D
end

-- põe uma bolinha. raio = de verdade (studs); minimo = raio mínimo em radianos (pontinho de luz)
local function bola(x, y, z, raio, cor, alfa, minimo, material)
	if usadas >= MAX_BOLAS then
		return nil
	end
	local px, py, pz, s, d, D = projetar(x, y, z)
	if not px then
		return nil
	end
	local r = max(raio * s, D * (minimo or 0))
	if r < D * 0.0004 then
		return nil -- pequeno demais para ver
	end
	usadas += 1
	local b = reserva[usadas]
	if not b then
		b = novaBola()
		reserva[usadas] = b
	end
	local t = r * 2
	if abs(b.tamanho - t) > t * 0.01 then
		b.tamanho = t
		b.peca.Size = Vector3.one * min(t, 2048)
	end
	if b.cor ~= cor then
		b.cor = cor
		b.peca.Color = cor
	end
	if b.alfa ~= alfa then
		b.alfa = alfa
		b.peca.Transparency = alfa
	end
	local mat = material or Enum.Material.Neon
	if b.material ~= mat then
		b.material = mat
		b.peca.Material = mat
	end
	pecas[usadas] = b.peca
	lugares[usadas] = CFrame.new(cam.X + px, cam.Y + py, cam.Z + pz)
	return d, r, D
end

-- nomes flutuando
local rotulos = {}
local candidatos = {}
local function criarRotulo(i)
	local ancora = Instance.new("Part")
	ancora.Name = "Rotulo"
	ancora.Anchored, ancora.CanCollide, ancora.CanQuery, ancora.CanTouch = true, false, false, false
	ancora.Transparency, ancora.Size = 1, Vector3.one
	ancora.Parent = pasta
	local g = novo("BillboardGui", { Name = "Nome", AlwaysOnTop = true, LightInfluence = 0, Size = UDim2.fromOffset(240, 40), Adornee = ancora, Enabled = false, Parent = ancora })
	local t = novo("TextLabel", {
		BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1), Font = NEGRITO, TextSize = 15, TextColor3 = COR.texto,
		TextStrokeTransparency = 0.4, Text = "", RichText = true, Parent = g,
	})
	rotulos[i] = { ancora = ancora, gui = g, texto = t }
end

local function marcar(o, d, r, D)
	if d and not o.gerada then
		table.insert(candidatos, { o = o, d = d, tela = r / D, r = r })
	end
end

local relogio = 0

local function desenharEstrela(o, perto)
	if o.tipo == "buraco" then
		local d, r, D = bola(o.x, o.y, o.z, o.raio * 4, rgb(0, 0, 0), 0, 0.0009, Enum.Material.SmoothPlastic)
		-- disco de luz em volta (anel de bolinhas que gira)
		local n = if perto then 18 else 6
		local raio = (o.disco or 700)
		for k = 1, n do
			local a = k / n * 2 * math.pi + relogio * 0.4
			local v = GX * (cos(a) * raio) + GY * (sin(a) * raio)
			bola(o.x + v.X, o.y + v.Y, o.z + v.Z, raio * 0.16, rgb(255, 160, 70), 0.35, 0.0006)
		end
		marcar(o, d, r, D)
		return
	end
	local brilho = clamp((o.raio / RSOL) ^ 0.3, 0.6, 3)
	local d, r, D = bola(o.x, o.y, o.z, o.raio, o.cor, 0, 0.0011 * brilho)
	marcar(o, d, r, D)
	-- planetas: só da estrela em que você está bem perto
	if perto and o.semente then
		local rp = Random.new(o.semente)
		local n = rp:NextInteger(0, 8)
		for i = 1, n do
			local orbita = o.raio * (2.6 + i * 2.3 + rp:NextNumber(0, 1.5))
			local tamanho = o.raio * (if rp:NextNumber() < 0.35 then rp:NextNumber(0.3, 0.55) else rp:NextNumber(0.1, 0.28))
			local cor = Color3.fromHSV(rp:NextNumber(), rp:NextNumber(0.2, 0.7), rp:NextNumber(0.55, 0.95))
			local a = rp:NextNumber(0, 2 * math.pi) + relogio * 8 / (orbita / o.raio) ^ 1.5 * 0.05
			local v = GX * (cos(a) * orbita) + GY * (sin(a) * orbita)
			bola(o.x + v.X, o.y + v.Y, o.z + v.Z, tamanho, cor, 0, 0.0005, Enum.Material.SmoothPlastic)
		end
	end
end

local function desenharNuvem(o, transparencia)
	local px, _, _, s, d, D = projetar(o.x, o.y, o.z)
	if not px then
		return
	end
	local tela = o.raio * s / D -- tamanho na tela (radianos)
	if tela < 0.0012 then
		return
	end
	local pts = o.pontos
	local n
	if o.tipo == "galaxia" then
		n = clamp(floor(tela * 900), 1, #pts)
	else
		n = clamp(floor(tela * 300), 5, #pts)
	end
	if n == 1 then
		-- só um borrão de luz
		local dd, r, DD = bola(o.x, o.y, o.z, o.raio * 0.35, NUCLEO, max(0.35, transparencia), 0.0008)
		marcar(o, dd, r, DD)
		return
	end
	for i = 1, n do
		local p = pts[i]
		local tam = o.raio * p.peso * (if o.tipo == "galaxia" then 1.5 / sqrt(n / 30) else 1)
		local alfa = if o.tipo == "nebulosa" then 0.72 elseif o.tipo == "aglomerado" then 0 else 0.45
		bola(o.x + p.x * o.raio, o.y + p.y * o.raio, o.z + p.z * o.raio, tam, p.cor, max(alfa, transparencia), if o.tipo == "aglomerado" then 0.0009 else 0)
	end
	marcar(o, d, o.raio * s, D)
end

------------------------------------------------------------------ tela

local tela, caixa, linha1, linha2, botao, lista, itens
local listaAberta = false

local function irPara(o)
	if not pilotando() then
		Interface.avisar("Pilote um foguete no espaço para viajar pelo universo.")
		return
	end
	if not fora then
		if o.sol then
			Interface.avisar("Você já está no sistema solar.")
			return
		end
		-- salto: entra no espaço profundo daqui mesmo
		Universo.entrar(Vector3.zero)
	end
	destino = o
	turbo = 1
	Interface.avisar("Piloto automático: " .. o.nome)
end

Universo.irPara = irPara

-- acha um lugar do catálogo pelo nome ("Sol", "Andrômeda"...)
function Universo.achar(nome)
	if nome == "Sol" then
		return SOL_ITEM
	end
	for _, o in CATALOGO do
		if o.nome == nome then
			return o
		end
	end
	return nil
end

local function criarTela()
	local gui = eu:WaitForChild("PlayerGui")
	tela = novo("ScreenGui", { Name = "Universo", ResetOnSpawn = false, DisplayOrder = 4, Enabled = false, Parent = gui })
	caixa = novo("Frame", {
		AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 8), Size = UDim2.fromOffset(420, 52),
		BackgroundColor3 = COR.fundo, BackgroundTransparency = 0.2, Visible = false, Parent = tela,
	}, { canto(12), borda(Color3.new(1, 1, 1), 0.88) })
	linha1 = novo("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 4), Size = UDim2.new(1, 0, 0, 24), Font = GROSSA, TextSize = 19, TextColor3 = COR.amarelo, Text = "", Parent = caixa })
	linha2 = novo("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(0, 27), Size = UDim2.new(1, 0, 0, 20), Font = NEGRITO, TextSize = 15, TextColor3 = COR.fraco, Text = "", Parent = caixa })

	botao = novo("TextButton", {
		AnchorPoint = Vector2.new(0, 0), Position = UDim2.fromOffset(12, 64), Size = UDim2.fromOffset(150, 40),
		BackgroundColor3 = COR.fundo, BackgroundTransparency = 0.15, Font = GROSSA, TextSize = 17, TextColor3 = COR.texto, Text = "Universo", Parent = tela,
	}, { canto(10), borda(COR.amarelo, 0.5) })

	lista = novo("ScrollingFrame", {
		Position = UDim2.fromOffset(12, 110), Size = UDim2.fromOffset(300, 360), CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y,
		ScrollBarThickness = 6, BackgroundColor3 = COR.fundo, BackgroundTransparency = 0.12, Visible = false, Parent = tela,
	}, { canto(10), novo("UIListLayout", { Padding = UDim.new(0, 4), SortOrder = Enum.SortOrder.LayoutOrder }), novo("UIPadding", { PaddingTop = UDim.new(0, 6), PaddingLeft = UDim.new(0, 6), PaddingRight = UDim.new(0, 10), PaddingBottom = UDim.new(0, 6) }) })

	itens = {}
	local NOMES_TIPO = { estrela = "Estrela", buraco = "Buraco negro", nebulosa = "Nebulosa", aglomerado = "Aglomerado", galaxia = "Galáxia" }
	local todos = { SOL_ITEM }
	for _, o in CATALOGO do
		table.insert(todos, o)
	end
	for i, o in todos do
		local b = novo("TextButton", {
			LayoutOrder = i, Size = UDim2.new(1, 0, 0, 44), BackgroundColor3 = COR.claro, BackgroundTransparency = 0.2, AutoButtonColor = true, Text = "", Parent = lista,
		}, { canto(8) })
		novo("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(10, 3), Size = UDim2.new(1, -20, 0, 22), Font = NEGRITO, TextSize = 16, TextColor3 = COR.texto, TextXAlignment = Enum.TextXAlignment.Left, Text = if o.sol then "Sol (voltar pra casa)" else o.nome, Parent = b })
		local sub = novo("TextLabel", { BackgroundTransparency = 1, Position = UDim2.fromOffset(10, 23), Size = UDim2.new(1, -20, 0, 18), Font = NEGRITO, TextSize = 13, TextColor3 = COR.fraco, TextXAlignment = Enum.TextXAlignment.Left, Text = NOMES_TIPO[o.tipo], Parent = b })
		b.Activated:Connect(function()
			irPara(o)
			listaAberta = false
			lista.Visible = false
		end)
		itens[i] = { o = o, sub = sub, tipo = NOMES_TIPO[o.tipo] }
	end
	botao.Activated:Connect(function()
		listaAberta = not listaAberta
		lista.Visible = listaAberta
	end)

	local escala = novo("UIScale", { Parent = tela })
	local function ajustar()
		local v = workspace.CurrentCamera.ViewportSize
		escala.Scale = clamp(min(v.Y / 720, v.X / 1080), 0.6, 1.2)
	end
	workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(ajustar)
	ajustar()

	for i = 1, 8 do
		criarRotulo(i)
	end
end

local tTexto = 0
local function atualizarTela(rx, ry, rz)
	if os.clock() < tTexto then
		return
	end
	tTexto = os.clock() + 0.25
	caixa.Visible = fora
	if fora then
		local doSol = sqrt(rx * rx + ry * ry + rz * rz)
		local v = sqrt(vx * vx + vy * vy + vz * vz)
		local onde
		if foraDaGalaxia(rx, ry, rz) > 0.5 then
			onde = "Espaço intergaláctico"
		elseif maisPertoNome and maisPertoDist < 60 * AL then
			onde = "Perto de " .. maisPertoNome
		else
			onde = "Espaço profundo"
		end
		linha1.Text = onde
		linha2.Text = anosLuz(doSol) .. " do Sol  ·  " .. anosLuz(v) .. "/s"
	end
	if listaAberta then
		for _, it in itens do
			local dx, dy, dz = it.o.x - rx, it.o.y - ry, it.o.z - rz
			it.sub.Text = it.tipo .. "  ·  " .. anosLuz(sqrt(dx * dx + dy * dy + dz * dz))
		end
	end
end

------------------------------------------------------------------ a cada quadro

local escondido = true
local function esconderTudo()
	if escondido then
		return
	end
	escondido = true
	pasta.Parent = nil
	tela.Enabled = false
	ceuGalaxia = 1
end

local function quadro(dt)
	relogio += dt
	local char = eu.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local raiz = hum and hum.RootPart
	if not raiz then
		esconderTudo()
		return
	end
	local mundo = Mundos.em(raiz.Position)
	if mundo then
		-- pousou ou voltou pra Terra (morreu, apertou T...): o universo volta pro lugar
		if fora then
			sair()
		end
		esconderTudo()
		return
	end
	if escondido then
		escondido = false
		pasta.Parent = workspace
		tela.Enabled = true
	end
	botao.Visible = pilotando() or fora
	if not botao.Visible and listaAberta then
		listaAberta = false
		lista.Visible = false
	end

	cam = workspace.CurrentCamera.CFrame.Position
	ux, uy, uz = cam.X - SOL.X + ox, cam.Y - SOL.Y + oy, cam.Z - SOL.Z + oz
	carregar(ux, uy, uz)
	ceuGalaxia = 1 - 0.85 * foraDaGalaxia(ux, uy, uz)
	if not fora then
		maisPertoNome, maisPertoDist = nil, math.huge
	end

	usadas = 0
	table.clear(candidatos)

	-- estrela de que se está bem perto ganha planetas
	local _, _, maisPerto = medirPerto(ux, uy, uz)

	-- 1. nebulosas, aglomerados e galáxias
	local foraVia = foraDaGalaxia(ux, uy, uz)
	for _, o in CATALOGO do
		if o.pontos then
			if o == VIA_LACTEA then
				if foraVia > 0.05 then
					desenharNuvem(o, 1 - foraVia)
				end
			elseif not (o.bojo and foraVia > 0.6) then
				desenharNuvem(o, 0)
			end
		end
	end

	-- 2. estrelas e buracos do catálogo e as geradas
	for _, o in CATALOGO do
		if o.tipo == "estrela" or o.tipo == "buraco" then
			local dx, dy, dz = o.x - ux, o.y - uy, o.z - uz
			local d2 = dx * dx + dy * dy + dz * dz
			-- as famosas aparecem de mais longe; as gigantes mais ainda
			local alcance = (o.longe or 900 + (o.raio / RSOL) * 8) * AL
			if d2 < alcance * alcance then
				desenharEstrela(o, maisPerto == o and d2 < (o.raio * 60) ^ 2)
			end
		end
	end
	for _, lista_ in setores do
		for _, o in lista_ do
			local dx, dy, dz = o.x - ux, o.y - uy, o.z - uz
			desenharEstrela(o, maisPerto == o and dx * dx + dy * dy + dz * dz < (o.raio * 60) ^ 2)
		end
	end

	-- some com as bolinhas que sobraram
	for i = usadas + 1, #reserva do
		local b = reserva[i]
		if b.alfa ~= 1 then
			b.alfa = 1
			b.peca.Transparency = 1
		end
	end
	for i = usadas + 1, #pecas do
		pecas[i], lugares[i] = nil, nil
	end
	if usadas > 0 then
		workspace:BulkMoveTo(pecas, lugares, Enum.BulkMoveMode.FireCFrameChanged)
	end

	-- 3. nomes: os 8 maiores na tela
	table.sort(candidatos, function(a, b)
		return a.tela > b.tela
	end)
	for i, r in rotulos do
		local c = candidatos[i]
		if c and (fora or listaAberta) and (c.tela > 0.002 or c.d < 80 * AL) then
			local o = c.o
			local px, py, pz, _, _, D = projetar(o.x, o.y, o.z)
			r.ancora.CFrame = CFrame.new(cam.X + px, cam.Y + py, cam.Z + pz)
			r.gui.StudsOffsetWorldSpace = Vector3.yAxis * min(c.r + D * 0.012, D * 0.4)
			r.texto.Text = o.nome .. '  <font color="#A6A8B0">' .. anosLuz(c.d) .. "</font>"
			r.gui.Enabled = true
		else
			r.gui.Enabled = false
		end
	end

	atualizarTela(ux, uy, uz)
end

function Universo.iniciar()
	criarTela()
	eu.CharacterAdded:Connect(function()
		sair()
	end)
	-- depois do céu (Viagem, Camera + 2) e antes do buraco negro
	RunService:BindToRenderStep("Universo", Enum.RenderPriority.Camera.Value + 2, quadro)
end

return Universo
