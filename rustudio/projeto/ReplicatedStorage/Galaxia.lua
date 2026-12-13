--[[
	GALÁXIA: o mapa do universo fora do sistema solar. Servidor e cliente usam esta tabela.

	- Escala: 1 ano-luz = AL studs. As contas são feitas a partir do Sol do jogo (Mundos.sol.casa).
	- Os lugares famosos estão onde estão no céu de verdade: coordenadas galácticas (l, b) e distância.
	- O plano da galáxia é o mesmo da faixa da Via Láctea pintada no céu (Malhas.estrelas).
	- densidade() diz quantas estrelas existem em cada lugar da Via Láctea: disco, braços e bojo.
	- Números grandes (posições) ficam em números comuns do Luau, que têm precisão dupla.
	  Vector3 só guarda 7 dígitos, então só serve para direções.
]]

local Galaxia = {}

local sqrt, exp, abs, min, max, clamp, rad, cos, sin, atan2, log = math.sqrt, math.exp, math.abs, math.min, math.max, math.clamp, math.rad, math.cos, math.sin, math.atan2, math.log
local rgb = Color3.fromRGB

local AL = 5e7 -- studs em 1 ano-luz (o sistema solar do jogo vai até uns 37 mil)
local RSOL = 1700 -- raio do Sol do jogo: as outras estrelas usam isso como medida
Galaxia.AL, Galaxia.RSOL = AL, RSOL

------------------------------------------------------------------ o plano da galáxia

local GZ = Vector3.new(0.35, 0.55, 0.76).Unit -- o polo da faixa pintada no céu
local GX = (Vector3.new(-0.7, 0.1, 0.2) - GZ * Vector3.new(-0.7, 0.1, 0.2):Dot(GZ)).Unit -- rumo ao centro
local GY = GZ:Cross(GX)
Galaxia.GX, Galaxia.GY, Galaxia.GZ = GX, GY, GZ

-- direção no céu (l, b em graus) e distância em anos-luz -> studs a partir do Sol
local function galactico(l, b, al)
	l, b = rad(l), rad(b)
	local v = GX * (cos(b) * cos(l)) + GY * (cos(b) * sin(l)) + GZ * sin(b)
	local d = al * AL
	return v.X * d, v.Y * d, v.Z * d
end
Galaxia.galactico = galactico

local CX, CY, CZ = galactico(0, 0, 26000) -- centro da Via Láctea
Galaxia.CX, Galaxia.CY, Galaxia.CZ = CX, CY, CZ

local function degrau(a, b, x)
	x = clamp((x - a) / (b - a), 0, 1)
	return x * x * (3 - 2 * x)
end
Galaxia.degrau = degrau

-- distância do centro no plano (r) e altura (h), em anos-luz, e o ângulo no plano
function Galaxia.naGalaxia(x, y, z)
	local dx, dy, dz = x - CX, y - CY, z - CZ
	local h = dx * GZ.X + dy * GZ.Y + dz * GZ.Z
	local px, py, pz = dx - GZ.X * h, dy - GZ.Y * h, dz - GZ.Z * h
	local a = atan2(px * GY.X + py * GY.Y + pz * GY.Z, px * GX.X + py * GX.Y + pz * GX.Z)
	return sqrt(px * px + py * py + pz * pz) / AL, abs(h) / AL, a
end

-- estrelas por setor de 8 anos-luz ali (1 = como em volta do Sol)
function Galaxia.densidade(x, y, z)
	local r, h, a = Galaxia.naGalaxia(x, y, z)
	if r > 62000 or h > 9000 then
		return 0
	end
	-- 4 braços em espiral e uma barra no meio, como a Via Láctea de verdade
	local bracos = 0.5 + 0.5 * cos(4 * a - log(r + 1) * 4.2)
	local barra = exp(-((r * sin(a - 0.5)) / 1600) ^ 2) * degrau(16000, 2000, r)
	local disco = exp(-(r - 26000) / 11000) * exp(-h / 1000) * (0.3 + 0.7 * bracos)
	local bojo = exp(-sqrt(r * r + (h * 1.6) ^ 2) / 2500) * 30 + barra * 6 * exp(-h / 900)
	return min(disco + bojo, 25) * (1 - degrau(48000, 62000, r))
end

-- 0 = dentro da galáxia, 1 = vendo ela de fora
function Galaxia.fora(x, y, z)
	local r, h = Galaxia.naGalaxia(x, y, z)
	return max(degrau(46000, 62000, r), degrau(2500, 7000, h))
end

------------------------------------------------------------------ cores

local COR = {
	M = rgb(255, 132, 84), -- vermelha
	K = rgb(255, 184, 120), -- laranja
	G = rgb(255, 232, 168), -- amarela
	F = rgb(255, 246, 226), -- branco-amarelada
	A = rgb(226, 236, 255), -- branca
	B = rgb(166, 194, 255), -- azul
	O = rgb(140, 170, 255), -- azul forte
	BURACO = rgb(0, 0, 0),
}
Galaxia.COR = COR

------------------------------------------------------------------ catálogo

--[[
	tipo: estrela, buraco, nebulosa, aglomerado, galaxia, quasar.
	raio em studs. forma (nuvens e galáxias): espiral, barrada, eliptica, sombrero, irregular,
	grupo, emissao, planetaria, remanescente, pilares, aberto, globular, bojo.
]]
local CATALOGO = {}
Galaxia.CATALOGO = CATALOGO
Galaxia.porId = {}

local function juntar(o, extra)
	for k, v in extra or {} do
		o[k] = v
	end
	o.semente = o.semente or (#CATALOGO + 1) * 7919
	table.insert(CATALOGO, o)
	Galaxia.porId[o.id] = o
	return o
end

local function estrela(id, nome, sub, l, b, al, raioSol, cor, fato, extra)
	local x, y, z = galactico(l, b, al)
	return juntar({ id = id, nome = nome, tipo = "estrela", sub = sub, x = x, y = y, z = z, raio = raioSol * RSOL, cor = cor, fato = fato, al = al }, extra)
end

local function nuvem(id, nome, tipo, sub, l, b, al, tamanhoAl, forma, fato, extra)
	local x, y, z = galactico(l, b, al)
	return juntar({ id = id, nome = nome, tipo = tipo, sub = sub, x = x, y = y, z = z, raio = tamanhoAl / 2 * AL, forma = forma, fato = fato, al = al }, extra)
end

Galaxia.SOL = { id = "sol", nome = "Sol", tipo = "estrela", sub = "Nossa estrela", x = 0, y = 0, z = 0, raio = RSOL, cor = COR.G, sol = true, al = 0,
	fato = "A nossa estrela. Dentro dela caberiam 1,3 milhão de Terras." }
Galaxia.porId.sol = Galaxia.SOL

-- estrelas (distância em anos-luz, tamanho em raios do Sol)
estrela("proxima", "Próxima Centauri", "Anã vermelha", 313.9, -1.9, 4.24, 0.15, COR.M,
	"A estrela mais perto do Sol. Tem um planeta parecido com a Terra, Próxima b.", { planetas = 3 })
estrela("alfacen", "Alfa Centauri", "Estrela dupla", 315.7, -0.7, 4.37, 1.22, COR.G,
	"Na verdade são duas estrelas parecidas com o Sol, girando uma em volta da outra.", { dupla = { raio = 0.86, cor = COR.K, separacao = 20000 } })
estrela("barnard", "Estrela de Barnard", "Anã vermelha", 31.0, 14.1, 5.96, 0.2, COR.M,
	"É a estrela que anda mais rápido no nosso céu.")
estrela("sirius", "Sirius", "Estrela branca", 227.2, -8.9, 8.6, 1.7, COR.A,
	"A estrela mais brilhante do céu à noite. Tem uma anã branca de companheira, Sirius B.", { dupla = { raio = 0.008, cor = COR.A, separacao = 17000 } })
estrela("trappist", "TRAPPIST-1", "Anã vermelha", 69.7, -56.6, 40, 0.12, COR.M,
	"Tem 7 planetas do tamanho da Terra. Alguns podem ter água líquida.", { planetas = 7, rochosos = true })
estrela("epseri", "Epsilon Eridani", "Estrela laranja", 195.8, -48.1, 10.5, 0.74, COR.K,
	"Uma estrela jovem cercada de poeira, como era o sistema solar bebê.")
estrela("procyon", "Procyon", "Estrela branca", 213.7, 13.0, 11.5, 2.0, COR.F,
	"Uma das estrelas mais brilhantes do céu, com uma anã branca de companheira.")
estrela("vega", "Vega", "Estrela branca", 67.4, 19.2, 25, 2.4, COR.A,
	"Gira tão rápido que é achatada. Daqui a uns 12 mil anos vai ser a estrela polar.")
estrela("arcturus", "Arcturus", "Gigante laranja", 15.1, 69.1, 36.7, 25, COR.K,
	"Gigante laranja 25 vezes maior que o Sol.")
estrela("aldebaran", "Aldebaran", "Gigante vermelha", 181.0, -20.2, 65, 44, COR.K,
	"O olho do Touro: uma gigante 44 vezes maior que o Sol.")
estrela("polaris", "Polaris", "Supergigante amarela", 123.3, 26.5, 433, 37, COR.F,
	"A Estrela Polar: fica quase em cima do polo norte da Terra e mostra onde é o norte.")
estrela("betelgeuse", "Betelgeuse", "Supergigante vermelha", 199.8, -9.0, 548, 760, COR.M,
	"No lugar do Sol, engoliria Mercúrio, Vênus, a Terra e Marte. Um dia vai explodir como supernova.")
estrela("antares", "Antares", "Supergigante vermelha", 351.9, 15.1, 550, 680, COR.M,
	"O coração do Escorpião: quase 700 vezes maior que o Sol.")
estrela("rigel", "Rigel", "Supergigante azul", 209.2, -25.2, 860, 79, COR.B,
	"Brilha como 120 mil Sóis juntos.")
estrela("deneb", "Deneb", "Supergigante branca", 84.3, 2.0, 2600, 200, COR.A,
	"Uma das estrelas mais luminosas que se conhece: dá para ver da Terra mesmo a 2.600 anos-luz.")
estrela("uyscuti", "UY Scuti", "Hipergigante vermelha", 19.8, -0.4, 5900, 1700, COR.M,
	"Uma das maiores estrelas conhecidas: 1.700 vezes o raio do Sol.")
estrela("cygx1", "Cygnus X-1", "Buraco negro", 71.3, 3.1, 7200, 0.02, COR.BURACO,
	"O primeiro buraco negro descoberto. Está engolindo gás de uma estrela azul gigante do lado.", { tipo = "buraco", disco = 480, dupla = { raio = 20, cor = COR.B, separacao = 90000 } })
estrela("sgra", "Sagitário A*", "Buraco negro supermassivo", 0, 0, 26000, 0.05, COR.BURACO,
	"O buraco negro gigante no centro da Via Láctea: 4 milhões de vezes a massa do Sol.", { tipo = "buraco", disco = 1200, longe = 40000 })

-- nebulosas e aglomerados (tamanho em anos-luz)
nuvem("pleiades", "Plêiades", "aglomerado", "Aglomerado aberto", 166.6, -23.5, 444, 15, "aberto",
	"As Sete Irmãs: estrelas azuis jovens que dá para ver a olho nu.", { cores = { rgb(150, 186, 255), rgb(210, 226, 255) } })
nuvem("helice", "Nebulosa da Hélice", "nebulosa", "Nebulosa planetária", 36.2, -57.1, 650, 2.9, "planetaria",
	"O que sobra quando uma estrela como o Sol morre. Apelidada de Olho de Deus.", { cores = { rgb(80, 200, 255), rgb(255, 90, 70), rgb(255, 200, 120) } })
nuvem("orion", "Nebulosa de Órion", "nebulosa", "Berçário de estrelas", 209.0, -19.4, 1344, 24, "emissao",
	"Aqui estão nascendo estrelas agora mesmo. Dá para ver da Terra, na espada de Órion.", { cores = { rgb(255, 100, 160), rgb(150, 110, 255), rgb(255, 180, 140) } })
nuvem("anel", "Nebulosa do Anel", "nebulosa", "Nebulosa planetária", 63.2, 14.0, 2300, 1.3, "planetaria",
	"Uma estrela que morreu soprou esta bolha em forma de anel.", { cores = { rgb(110, 230, 255), rgb(255, 120, 80), rgb(255, 230, 160) } })
nuvem("caranguejo", "Nebulosa do Caranguejo", "nebulosa", "Restos de supernova", 184.6, -5.8, 6500, 11, "remanescente",
	"Restos de uma estrela que explodiu e foi vista da Terra no ano 1054. No meio gira um pulsar, 30 vezes por segundo.", { cores = { rgb(255, 140, 70), rgb(255, 90, 60), rgb(120, 170, 255) } })
nuvem("pilares", "Pilares da Criação", "nebulosa", "Nebulosa da Águia", 17.0, 0.8, 7000, 70, "pilares",
	"Colunas de gás e poeira com anos-luz de altura, onde estrelas novas estão nascendo.", { cores = { rgb(60, 200, 190), rgb(255, 160, 80), rgb(140, 90, 60) } })
nuvem("carina", "Nebulosa de Carina", "nebulosa", "Nebulosa gigante", 287.6, -0.6, 8500, 230, "emissao",
	"Uma das maiores nebulosas da galáxia. Esconde Eta Carinae, uma estrela que pode explodir a qualquer hora.", { cores = { rgb(255, 120, 90), rgb(120, 170, 255), rgb(255, 210, 150) } })
nuvem("omegacen", "Ômega Centauri", "aglomerado", "Aglomerado globular", 309.1, 15.0, 17000, 150, "globular",
	"Uma bola com 10 milhões de estrelas velhas, a maior da Via Láctea.", { cores = { rgb(255, 222, 170), rgb(255, 196, 140) } })
nuvem("centro", "Centro da Via Láctea", "nebulosa", "Bojo da galáxia", 0, 0, 26000, 7000, "bojo",
	"Bilhões de estrelas amontoadas em volta de um buraco negro gigante.", { cores = { rgb(255, 222, 160), rgb(255, 190, 120) } })

-- galáxias
Galaxia.VIA_LACTEA = nuvem("vialactea", "Via Láctea", "galaxia", "Galáxia espiral barrada", 0, 0, 26000, 100000, "barrada",
	"A nossa galáxia: de 100 a 400 bilhões de estrelas, numa espiral com uma barra no meio.", { casa = true, bracos = 4, normal = GZ })
nuvem("gnm", "Grande Nuvem de Magalhães", "galaxia", "Galáxia anã", 280.5, -32.9, 163000, 14000, "irregular",
	"Uma galáxia pequena que gira em volta da nossa. Dá para ver a olho nu do Brasil.")
nuvem("pnm", "Pequena Nuvem de Magalhães", "galaxia", "Galáxia anã", 302.8, -44.3, 200000, 7000, "irregular",
	"A irmã menor da Grande Nuvem, também visível do Brasil em céu escuro.")
nuvem("andromeda", "Andrômeda", "galaxia", "Galáxia espiral", 121.2, -21.6, 2.5e6, 220000, "espiral",
	"A galáxia grande mais perto da nossa. Daqui a uns 4,5 bilhões de anos vai bater na Via Láctea.", { bracos = 2, inclinacao = 77 })
nuvem("triangulo", "Galáxia do Triângulo", "galaxia", "Galáxia espiral", 133.6, -31.3, 2.73e6, 60000, "espiral",
	"A terceira maior galáxia do nosso Grupo Local, com uns 40 bilhões de estrelas.", { bracos = 2, inclinacao = 54 })
nuvem("catavento", "Galáxia Cata-vento", "galaxia", "Galáxia espiral", 102.0, 59.8, 2.1e7, 170000, "espiral",
	"Uma espiral quase duas vezes maior que a Via Láctea, vista bem de frente.", { bracos = 4, inclinacao = 10 })
nuvem("redemoinho", "Galáxia do Redemoinho", "galaxia", "Galáxias se juntando", 104.9, 68.6, 2.3e7, 76000, "espiral",
	"Uma espiral puxando uma galáxia menor: as duas estão se fundindo.", { bracos = 2, inclinacao = 20, companheira = true })
nuvem("sombrero", "Galáxia Sombrero", "galaxia", "Galáxia espiral", 298.5, 51.1, 3.1e7, 50000, "sombrero",
	"Parece um chapéu: um caroço enorme e uma faixa escura de poeira na borda.", { inclinacao = 84 })
nuvem("m87", "M87", "galaxia", "Galáxia elíptica gigante", 283.8, 74.5, 5.3e7, 120000, "eliptica",
	"O buraco negro do centro dela foi o primeiro a ser fotografado, em 2019.", { jato = true })
nuvem("coma", "Aglomerado de Coma", "galaxia", "Aglomerado de galáxias", 58.1, 88.0, 3.2e8, 2e7, "grupo",
	"Mais de mil galáxias juntas, a 320 milhões de anos-luz.")
nuvem("quasar", "Quasar 3C 273", "quasar", "Quasar", 289.95, 64.36, 2.4e9, 300000, "quasar",
	"Um buraco negro devorando tanto gás que brilha mais que 4 trilhões de Sóis.", { jato = true })

-- o buraco do centro de M87 (dentro da galáxia)
do
	local m87 = Galaxia.porId.m87
	juntar({ id = "m87bn", nome = "M87*", tipo = "buraco", sub = "Buraco negro supermassivo", x = m87.x, y = m87.y, z = m87.z, raio = 111000, cor = COR.BURACO, disco = 600000, longe = 1e6, jato = true,
		fato = "6,5 bilhões de vezes a massa do Sol. A primeira foto de um buraco negro foi dele.", al = m87.al })
end

-- nome por tipo, para listas e títulos
Galaxia.NOMES_TIPO = { estrela = "Estrelas", buraco = "Buracos negros", nebulosa = "Nebulosas", aglomerado = "Aglomerados", galaxia = "Galáxias", quasar = "Galáxias" }
Galaxia.TOTAL = #CATALOGO -- lugares para descobrir (o Sol não conta)

-- a que distância do centro de um lugar se chega nele (studs). O Sol fica com quem conhece o sistema solar
function Galaxia.chegada(o)
	if o.tipo == "galaxia" or o.tipo == "quasar" then
		return o.raio * 1.5
	elseif o.tipo == "nebulosa" or o.tipo == "aglomerado" then
		return o.raio * 1.1
	elseif o.tipo == "buraco" then
		return max(o.raio * 40, (o.disco or 0) * 2.6)
	end
	return o.raio * 12 + 4000
end

------------------------------------------------------------------ números

local function virgula(s)
	return (s:gsub("%.", ","))
end

local function milhar(n)
	local s = string.format("%.0f", n)
	local r = s:reverse():gsub("(%d%d%d)", "%1."):reverse()
	return (r:gsub("^%.", ""))
end
Galaxia.milhar = milhar

-- distância em studs -> texto ("4,37 anos-luz")
function Galaxia.distancia(studs)
	local al = studs / AL
	if al < 0.02 then
		local ua = studs / 870
		return if ua < 2 then milhar(studs) .. " studs" else milhar(ua) .. " UA"
	elseif al < 100 then
		return virgula(string.format("%.2f", al)) .. " anos-luz"
	elseif al < 1e6 then
		return milhar(al) .. " anos-luz"
	elseif al < 1e9 then
		return virgula(string.format("%.1f", al / 1e6)) .. " milhões de anos-luz"
	end
	return virgula(string.format("%.1f", al / 1e9)) .. " bilhões de anos-luz"
end

-- velocidade em studs/s -> quantas vezes a da luz (1 ano-luz por ano)
function Galaxia.velocidade(studsPorSegundo)
	local c = studsPorSegundo / AL * 31557600
	if c < 1 then
		return "parado"
	elseif c < 1000 then
		return string.format("%d vezes a luz", math.floor(c))
	elseif c < 1e6 then
		return milhar(c / 1000) .. " mil vezes a luz"
	elseif c < 1e9 then
		return virgula(string.format("%.1f", c / 1e6)) .. " milhões de vezes a luz"
	elseif c < 1e12 then
		return virgula(string.format("%.1f", c / 1e9)) .. " bilhões de vezes a luz"
	end
	return virgula(string.format("%.1f", c / 1e12)) .. " trilhões de vezes a luz"
end

return Galaxia
