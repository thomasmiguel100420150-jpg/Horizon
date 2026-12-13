--[[
	UNIVERSO: tudo que fica fora do sistema solar. Roda no cliente.

	- A parede no fim do sistema solar (Mundos.LIMITE) é a porta: passou dela pilotando, você entra no
	  espaço profundo. O foguete de verdade fica parado lá na beirada e quem anda é o universo:
	  (ox, oy, oz) guarda o quanto você já viajou, em números de precisão dupla.
	- O mapa (estrelas famosas, nebulosas, buracos negros, galáxias) vem de ReplicatedStorage.Galaxia.
	  No caminho aparecem estrelas geradas por semente, em setores de 8 anos-luz em volta da câmera.
	- Só existe o que está perto ou grande na tela:
	    estrela longe = pontinho; mais perto = bolinha com brilho; bem perto = planetas pintados.
	    galáxia ou nebulosa pequena na tela = mancha de luz; grande = uma peça com milhares de estrelas.
	  Bolinhas e brilhos vêm de reservas e são reaproveitados. As peças grandes são feitas aos poucos
	  por um ajudante que respeita um tempo por quadro, e jogadas fora quando somem da tela.
	- O detalhe se ajusta sozinho: se o jogo ficar lento, desenha menos.
	- Igual ao Espaco, o que está longe é desenhado perto e menor na mesma proporção.
	- Passageiros viajam junto com o piloto; os outros jogadores aparecem como pontos com nome.
	- Teste no Studio: atributo "UniversoTeste" do jogador ("ir:andromeda", "ir:sirius:3",
	  "auto:sirius", "casa"). O estado aparece no atributo "UniversoEstado".
]]

local Lighting = game:GetService("Lighting")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Cosmos = require(script.Parent.Cosmos)
local Efeitos = require(script.Parent.Efeitos)
local Interface = require(script.Parent.Interface)
local PainelUniverso = require(script.Parent.PainelUniverso)
local Galaxia = require(ReplicatedStorage:WaitForChild("Galaxia"))
local Mundos = require(ReplicatedStorage.Mundos)

local Universo = {}
Universo.aoChegar = function(_titulo, _subtitulo) end -- título grande na tela (PainelDeVoo.titulo)
Universo.aoClarao = function(_cor) end -- clarão na tela (PainelDeVoo.clarao)

local eu = Players.LocalPlayer
local sqrt, exp, abs, floor, min, max, clamp, cos, sin, log, log10 =
	math.sqrt, math.exp, math.abs, math.floor, math.min, math.max, math.clamp, math.cos, math.sin, math.log, math.log10
local rgb = Color3.fromRGB
local ZERO = Vector3.zero

local AL, RSOL = Galaxia.AL, Galaxia.RSOL
local LIMITE = Mundos.LIMITE
local SOL = Mundos.sol.casa
local SETOR = 8 * AL
local VMAX = 2e17 -- studs/s (uns 4 bilhões de anos-luz por segundo)
local TURBO_MAX = 5000 -- segurando para frente a velocidade cresce até isso vezes a "de passeio"

-- desenho: até PERTO studs fica no lugar de verdade; mais longe vai sendo puxado até LONGE.
-- A Roblox no gráfico mais baixo só desenha uns 500 studs em volta da câmera
local PERTO, LONGE = 250, 488
local ALCANCE = 2400 -- coisa grande: o lado de trás fica a no máximo isso da câmera
local MAIOR = 980 -- maior raio desenhado de uma peça grande (peça de até 2048)

-- detalhe por nível (1 = celular fraco, 3 = máximo)
local NIVEIS = {
	{ bolas = 260, brilhos = 8, malhas = 3, detalhe = 0.45, riscos = 22, setores = 1 },
	{ bolas = 460, brilhos = 16, malhas = 5, detalhe = 0.7, riscos = 38, setores = 2 },
	{ bolas = 650, brilhos = 26, malhas = 7, detalhe = 1, riscos = 56, setores = 2 },
}
local nivel = 2
local N = NIVEIS[nivel]

local CATALOGO = Galaxia.CATALOGO
local SOL_ITEM = Galaxia.SOL
local VIA_LACTEA = Galaxia.VIA_LACTEA

------------------------------------------------------------------ estado da viagem

local ox, oy, oz = 0, 0, 0 -- quanto o universo andou (studs)
local vx, vy, vz = 0, 0, 0 -- velocidade no universo (studs/s)
local fora = false -- no espaço profundo
local carona = nil -- piloto com quem viajo (sou passageiro)
local saiuDoSistema = false
local turbo = 1
local destino, distanciaInicial = nil, 1
local viagem = nil -- plano do piloto automático: { o, t, T, d0, fim, rx, ry, rz }
local soltouAuto = false
local tPiloto = -1
local maisPerto, maisPertoDist = nil, math.huge
local teste = nil -- só no Studio
local relogio = 0
local remoto -- ReplicatedStorage.Remotes.Universo

local function pilotando()
	return os.clock() - tPiloto < 0.4
end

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

local function avisarServidor(...)
	if remoto then
		remoto:FireServer(...)
	end
end

function Universo.entrar(vel)
	if fora then
		return
	end
	fora, saiuDoSistema, carona = true, false, nil
	ox, oy, oz = 0, 0, 0
	vx, vy, vz = vel.X, vel.Y, vel.Z
	turbo = 1
	Efeitos.tocar("portal")
	Universo.aoClarao(rgb(170, 200, 255))
	Universo.aoChegar("Espaço profundo", "Você saiu do sistema solar  ·  U abre o mapa do universo")
end

local function sair()
	if fora and not carona then
		avisarServidor("saiu")
	end
	fora, saiuDoSistema, destino, carona, viagem = false, false, nil, nil, nil
	ox, oy, oz, vx, vy, vz = 0, 0, 0, 0, 0, 0
	turbo = 1
end

------------------------------------------------------------------ orientação das coisas

-- eixo Y local = `normal`
local function deitado(normal)
	local x = normal:Cross(if abs(normal.Y) < 0.9 then Vector3.yAxis else Vector3.xAxis).Unit
	return CFrame.fromMatrix(ZERO, x, normal)
end

local EXTENSOS = {} -- galáxias, nebulosas e aglomerados (têm peça própria)
local BURACOS = {}
local ESTRELAS = { SOL_ITEM }
for _, o in CATALOGO do
	local r = Random.new(o.semente)
	if o.forma then
		table.insert(EXTENSOS, o)
		local normal = o.normal
		if not normal and o.inclinacao then
			-- inclinada para quem olha do Sol (0 = de frente, 90 = de lado), como no céu de verdade
			local para = -Vector3.new(o.x, o.y, o.z).Unit
			local lado = para:Cross(r:NextUnitVector()).Unit
			local i = math.rad(o.inclinacao)
			normal = para * cos(i) + lado * sin(i)
		end
		o.giro = deitado(normal or r:NextUnitVector())
	elseif o.tipo == "buraco" then
		table.insert(BURACOS, o)
	else
		table.insert(ESTRELAS, o)
	end
	if o.tipo == "buraco" or o.dupla then
		o.giroDisco = deitado(r:NextUnitVector())
	end
end

------------------------------------------------------------------ estrelas geradas

local TIPOS = {
	{ w = 56, nome = "Anã vermelha", r = { 0.12, 0.5 }, cor = Galaxia.COR.M, luz = 0.3 },
	{ w = 14, nome = "Anã laranja", r = { 0.6, 0.9 }, cor = Galaxia.COR.K, luz = 0.6 },
	{ w = 9, nome = "Estrela amarela", r = { 0.9, 1.3 }, cor = Galaxia.COR.G, luz = 1 },
	{ w = 6, nome = "Estrela branca", r = { 1.4, 2.5 }, cor = Galaxia.COR.A, luz = 2 },
	{ w = 2.5, nome = "Estrela azul", r = { 3, 8 }, cor = Galaxia.COR.B, luz = 4 },
	{ w = 2.5, nome = "Gigante vermelha", r = { 15, 90 }, cor = Galaxia.COR.M, luz = 0.3 },
	{ w = 5, nome = "Anã branca", r = { 0.012, 0.02 }, cor = Galaxia.COR.A, luz = 2 },
	{ w = 0.4, nome = "Buraco negro", r = { 0.02, 0.03 }, cor = Galaxia.COR.BURACO, buraco = true },
}
local PESO = 0
for _, t in TIPOS do
	PESO += t.w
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
	local n = min(floor(Galaxia.densidade(cx, cy, cz) * 1.6 + r:NextNumber()), 7)
	local lista = {}
	for _ = 1, n do
		local x, y, z = cx + r:NextNumber(-0.5, 0.5) * SETOR, cy + r:NextNumber(-0.5, 0.5) * SETOR, cz + r:NextNumber(-0.5, 0.5) * SETOR
		local sorteio, tipo = r:NextNumber() * PESO, TIPOS[1]
		for _, t in TIPOS do
			sorteio -= t.w
			if sorteio <= 0 then
				tipo = t
				break
			end
		end
		local semente = r:NextInteger(1, 2 ^ 30)
		local raio = r:NextNumber(tipo.r[1], tipo.r[2]) * RSOL
		-- longe do Sol, para não aparecer nada dentro do sistema solar
		if x * x + y * y + z * z > (0.8 * AL) ^ 2 then
			table.insert(lista, {
				nome = string.format("%s HD %d", tipo.nome, semente % 900000 + 1000),
				sub = tipo.nome,
				tipo = if tipo.buraco then "buraco" else "estrela",
				x = x, y = y, z = z,
				raio = raio,
				cor = tipo.cor,
				luz = tipo.luz,
				disco = if tipo.buraco then raio * 14 else nil,
				giroDisco = if tipo.buraco then deitado(r:NextUnitVector()) else nil,
				semente = semente,
				gerada = true,
			})
		end
	end
	return lista
end

local function carregar(x, y, z)
	local si, sj, sk = floor(x / SETOR), floor(y / SETOR), floor(z / SETOR)
	local chave = si .. "," .. sj .. "," .. sk .. "," .. N.setores
	if chave == setorAtual then
		return
	end
	setorAtual = chave
	local R = N.setores
	local quer = {}
	for i = si - R, si + R do
		for j = sj - R, sj + R do
			for k = sk - R, sk + R do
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

------------------------------------------------------------------ distâncias

-- ponto de chegada do piloto automático (distância do centro)
local function chegadaDe(o)
	if o.sol then
		return LIMITE * 0.75
	end
	return Galaxia.chegada(o)
end

local function distancia(o, x, y, z)
	local dx, dy, dz = o.x - x, o.y - y, o.z - z
	return sqrt(dx * dx + dy * dy + dz * dz)
end

--[[
	Quanto falta para bater em algo e em quê. "adiante" decide a velocidade de quem pilota:
	o que fica para trás (dir = para onde vai) conta como mais longe, senão sair de perto de uma
	estrela seria sempre devagar.
]]
local function medirPerto(x, y, z, dir)
	local melhor, coisa, adiante = math.huge, nil, math.huge
	local function ver(o)
		local dx, dy, dz = o.x - x, o.y - y, o.z - z
		local d = sqrt(dx * dx + dy * dy + dz * dz)
		local s
		if o.tipo == "galaxia" or o.tipo == "quasar" then
			s = if d < o.raio then math.huge else d - o.raio
		elseif o.tipo == "nebulosa" or o.tipo == "aglomerado" then
			s = if d < o.raio then o.raio * 0.4 else d - o.raio
		else
			s = d - o.raio
		end
		if s < melhor then
			melhor, coisa = s, o
		end
		if dir and d > 0 then
			s /= max(0.5 + 0.5 * (dx * dir.X + dy * dir.Y + dz * dir.Z) / d, 0.2)
		end
		if s < adiante then
			adiante = s
		end
	end
	ver(SOL_ITEM)
	for _, o in CATALOGO do
		ver(o)
	end
	for _, lista in setores do
		for _, o in lista do
			ver(o)
		end
	end
	return max(melhor, 0), coisa, max(adiante, 0)
end

------------------------------------------------------------------ descobertas e chegadas

local descobertas, nDescobertas = {}, 0

local function marcarDescoberta(id)
	if descobertas[id] then
		return false
	end
	descobertas[id] = true
	nDescobertas += 1
	PainelUniverso.descobriu(id)
	return true
end

-- mostra o lugar: título, som, clarão e o cartão
local function anunciar(o, novo)
	Efeitos.tocar(if novo then "conquista" else "surgir")
	Universo.aoClarao(if novo then rgb(255, 236, 190) else rgb(220, 230, 255))
	local sub = o.sub or ""
	if novo then
		sub = "Nova descoberta! " .. nDescobertas .. " de " .. Galaxia.TOTAL .. "  ·  " .. sub
	elseif not o.sol then
		sub ..= "  ·  " .. Galaxia.distancia(distancia(o, 0, 0, 0)) .. " do Sol"
	end
	Universo.aoChegar(o.nome, sub)
	PainelUniverso.cartao(o)
end

local function descobrir(o)
	if not o or not o.id or o.sol then
		return
	end
	if marcarDescoberta(o.id) then
		avisarServidor("chegou", o.id)
		anunciar(o, true)
	end
end

------------------------------------------------------------------ voo pelo universo

local function seguir(x, alvo, rapidez, dt)
	return x + (alvo - x) * (1 - exp(-rapidez * dt))
end

--[[
	Piloto automático: cada viagem é planejada. A distância até o alvo encolhe "em vezes" (como um zoom),
	com começo e fim suaves: o alvo cresce na tela num ritmo gostoso e a chegada é macia.
	Leva de 4 a 9 segundos, seja até a estrela do lado ou até um quasar a bilhões de anos-luz.
]]
local function duracaoDaViagem(falta)
	return clamp(4 + 0.5 * log10(1 + falta / AL), 4, 9)
end

-- quanto da viagem já foi (0 a 1, em "vezes") e quantos segundos faltam
local function andamento()
	if not viagem then
		return nil, nil
	end
	local u = min(viagem.t / viagem.T, 1)
	return u * u * (3 - 2 * u), viagem.T - viagem.t
end

local planetasAtuais = {} -- { x, y, z, raio } dos planetas desenhados agora (para não atravessar)

local function chegou(o)
	destino, viagem = nil, nil
	vx, vy, vz = 0, 0, 0
	if o.sol then
		saiuDoSistema = true -- volta para dentro no mesmo passo
		return
	end
	if o.id and not descobertas[o.id] then
		descobrir(o)
	else
		anunciar(o, false)
	end
end

--[[
	Um passo do voo no espaço profundo. dir = para onde o jogador quer ir (nil = soltou).
	pos = onde o foguete está de verdade. Devolve um Vector3 quando chegou de volta ao sistema solar:
	é quanto o foguete tem que andar para aparecer lá.
]]
function Universo.voar(dt, dir, pos)
	tPiloto = os.clock()
	if carona then
		return nil
	end
	local rx, ry, rz = pos.X - SOL.X + ox, pos.Y - SOL.Y + oy, pos.Z - SOL.Z + oz
	local perto, coisa, adiante = medirPerto(rx, ry, rz, dir)
	maisPerto, maisPertoDist = coisa, perto

	if destino then
		soltouAuto = soltouAuto or not dir
		if dir and soltouAuto then
			destino, viagem = nil, nil
			Interface.avisar("Piloto automático desligado.")
		end
	end
	if destino then
		turbo = 1
		local fim = chegadaDe(destino)
		local px, py, pz = rx - destino.x, ry - destino.y, rz - destino.z
		local d = sqrt(px * px + py * py + pz * pz)
		if not viagem or viagem.o ~= destino then
			-- começa: guarda o embalo de antes para fazer uma curva suave em vez de virar de uma vez
			viagem = { o = destino, t = 0, T = duracaoDaViagem(max(d - fim, 0)), d0 = d, fim = fim, rx = vx, ry = vy, rz = vz }
		end
		if d <= fim * 1.02 + 300 and viagem.t == 0 then
			chegou(destino) -- já estava lá
		else
			viagem.t += dt
			local s = andamento()
			local quer = exp(log(viagem.d0) + (log(viagem.fim) - log(viagem.d0)) * s)
			local r = sqrt(viagem.rx * viagem.rx + viagem.ry * viagem.ry + viagem.rz * viagem.rz) * dt
			if r > 0 then
				local f = min(r, quer * 0.03) / r * dt
				px += viagem.rx * f
				py += viagem.ry * f
				pz += viagem.rz * f
				local amortece = exp(-3 * dt)
				viagem.rx *= amortece
				viagem.ry *= amortece
				viagem.rz *= amortece
			end
			local m = max(sqrt(px * px + py * py + pz * pz), 1e-9)
			local nx, ny, nz = destino.x + px / m * quer - rx, destino.y + py / m * quer - ry, destino.z + pz / m * quer - rz
			ox += nx
			oy += ny
			oz += nz
			vx, vy, vz = nx / dt, ny / dt, nz / dt
			if viagem.t >= viagem.T then
				chegou(destino)
			end
		end
	else
		-- pilotando na mão: a velocidade "de passeio" depende do que está por perto à frente
		-- (nunca atravessa nada de uma vez) e cresce enquanto segura para frente
		local ax, ay, az = 0, 0, 0
		if dir then
			turbo = min(turbo * exp(0.7 * dt), TURBO_MAX)
			local v = min(max(adiante * 0.3, 2500) * turbo, VMAX)
			ax, ay, az = dir.X * v, dir.Y * v, dir.Z * v
		else
			turbo = 1
		end
		local k = if dir then 2.4 else 3
		vx, vy, vz = seguir(vx, ax, k, dt), seguir(vy, ay, k, dt), seguir(vz, az, k, dt)
		ox += vx * dt
		oy += vy * dt
		oz += vz * dt
	end

	-- não deixa entrar numa estrela, num buraco negro ou num planeta
	local function empurrar(cx, cy, cz, minimo)
		local px, py, pz = pos.X - SOL.X + ox - cx, pos.Y - SOL.Y + oy - cy, pos.Z - SOL.Z + oz - cz
		local d = sqrt(px * px + py * py + pz * pz)
		if d < minimo and d > 0 then
			local f = (minimo - d) / d
			ox += px * f
			oy += py * f
			oz += pz * f
			local para = (vx * px + vy * py + vz * pz) / d
			if para < 0 then
				vx, vy, vz = vx - px / d * para, vy - py / d * para, vz - pz / d * para
			end
		end
	end
	if coisa and (coisa.tipo == "estrela" or coisa.tipo == "buraco") and not coisa.sol then
		empurrar(coisa.x, coisa.y, coisa.z, coisa.raio * (if coisa.tipo == "buraco" then 6 else 1.5) + 300)
	end
	for _, p in planetasAtuais do
		empurrar(p.x, p.y, p.z, p.raio * 1.3 + 40)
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
		Efeitos.tocar("portal")
		Universo.aoClarao(rgb(255, 220, 160))
		Universo.aoChegar("Sistema solar", "Bem-vindo de volta!")
		return volta
	end
	return nil
end

-- para onde o foguete aponta no espaço profundo
function Universo.direcao()
	local v = Vector3.new(vx, vy, vz)
	return if v.Magnitude > 1 then v.Unit else nil
end

function Universo.recado()
	if carona then
		return "De carona"
	elseif destino then
		return "Indo para " .. destino.nome
	elseif turbo > 3 then
		return "Turbo x" .. Galaxia.milhar(turbo)
	end
	return "Segure para frente: quanto mais tempo, mais rápido"
end

function Universo.irPara(o)
	if not o then
		return
	end
	if carona then
		Interface.avisar("Quem escolhe o destino é o piloto.")
		return
	end
	if not pilotando() and not teste then
		Interface.avisar("Pilote um foguete no espaço para viajar pelo universo.")
		return
	end
	if not fora then
		if o.sol then
			Interface.avisar("Você já está no sistema solar.")
			return
		end
		Universo.entrar(ZERO) -- salto: entra no espaço profundo daqui mesmo
	end
	local cam = workspace.CurrentCamera.CFrame.Position
	destino, soltouAuto, turbo, viagem = o, false, 1, nil
	distanciaInicial = max(distancia(o, cam.X - SOL.X + ox, cam.Y - SOL.Y + oy, cam.Z - SOL.Z + oz) - chegadaDe(o), 1)
	Efeitos.tocar("clique")
	Interface.avisar("Piloto automático: " .. o.nome)
end

-- acha um lugar do catálogo pelo id ou pelo nome
function Universo.achar(chave)
	if chave == "sol" or chave == "Sol" then
		return SOL_ITEM
	end
	if Galaxia.porId[chave] then
		return Galaxia.porId[chave]
	end
	for _, o in CATALOGO do
		if o.nome == chave then
			return o
		end
	end
	return nil
end

------------------------------------------------------------------ desenho: projeção

local cam = ZERO -- posição de verdade da câmera
local ux, uy, uz = 0, 0, 0 -- posição da câmera no universo

-- distância desenhada para uma distância de verdade
local function encolher(d)
	return if d <= PERTO then d else LONGE - (LONGE - PERTO) * (PERTO / d) ^ 0.25
end

-- onde desenhar (relativo à câmera) e quanto encolher algo em (x, y, z) do universo
local function projetar(x, y, z)
	local dx, dy, dz = x - ux, y - uy, z - uz
	local d = sqrt(dx * dx + dy * dy + dz * dz)
	if d < 0.01 then
		return nil
	end
	local D = encolher(d)
	local s = D / d
	return dx * s, dy * s, dz * s, s, d, D
end

-- escala de algo grande (raio R a d de distância): o lado da frente na ordem certa, o de trás no alcance
local function escalaGrande(d, R)
	local frente = max(d - R, PERTO * 0.5)
	return min(encolher(frente) / frente, ALCANCE / (d + R), MAIOR / R)
end

------------------------------------------------------------------ desenho: bolinhas

local pasta = Instance.new("Folder")
pasta.Name = "Universo"

local reserva = {} -- { peca, tamanho, cor, alfa, material }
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

-- põe uma bolinha já projetada: (px, py, pz) a partir da câmera, raio r desenhado
local function bolaEm(px, py, pz, r, cor, alfa, material)
	if usadas >= N.bolas then
		return false
	end
	usadas += 1
	local b = reserva[usadas]
	if not b then
		b = novaBola()
		reserva[usadas] = b
	end
	local t = min(r * 2, 2048)
	if abs(b.tamanho - t) > t * 0.01 then
		b.tamanho = t
		b.peca.Size = Vector3.one * t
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
	return true
end

-- bolinha em (x, y, z) do universo. raio = de verdade; minimo = raio mínimo em radianos (pontinho de luz)
local function bola(x, y, z, raio, cor, alfa, minimo, material)
	if usadas >= N.bolas then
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
	bolaEm(px, py, pz, r, cor, alfa, material)
	return d, r, D
end

------------------------------------------------------------------ desenho: brilhos (imagens viradas para a câmera)

local IMAGENS = {}
local brilhos = {}
local brilhosUsados = 0
local ancoras, ondeAncoras = {}, {}

local function novoBrilho()
	local a = Instance.new("Part")
	a.Name = "Brilho"
	a.Anchored, a.CanCollide, a.CanQuery, a.CanTouch, a.CastShadow = true, false, false, false, false
	a.Transparency, a.Size = 1, Vector3.one * 0.2
	a.Parent = pasta
	local g = Instance.new("BillboardGui")
	g.LightInfluence = 0
	g.Brightness = 1.6
	g.Adornee = a
	g.Enabled = false
	local l = Instance.new("ImageLabel")
	l.BackgroundTransparency = 1
	l.Size = UDim2.fromScale(1, 1)
	l.Parent = g
	g.Parent = a
	return { ancora = a, gui = g, imagem = l, qual = nil, tamanho = 0, cor = nil, alfa = -1, ligado = false }
end

-- imagem `qual` ("estrela", "nuvem", "anel") de `t` studs de largura, em (px, py, pz) a partir da câmera
local function brilhoEm(qual, px, py, pz, t, cor, transparencia)
	local img = IMAGENS[qual]
	if not img or brilhosUsados >= 64 then
		return
	end
	brilhosUsados += 1
	local b = brilhos[brilhosUsados]
	if not b then
		b = novoBrilho()
		brilhos[brilhosUsados] = b
	end
	if b.qual ~= qual then
		b.qual = qual
		b.imagem.ImageContent = img
	end
	if abs(b.tamanho - t) > t * 0.01 then
		b.tamanho = t
		b.gui.Size = UDim2.fromScale(t, t)
	end
	if b.cor ~= cor then
		b.cor = cor
		b.imagem.ImageColor3 = cor
	end
	transparencia = transparencia or 0
	if abs(b.alfa - transparencia) > 0.01 then
		b.alfa = transparencia
		b.imagem.ImageTransparency = transparencia
	end
	if not b.ligado then
		b.ligado = true
		b.gui.Enabled = true
	end
	ancoras[brilhosUsados] = b.ancora
	ondeAncoras[brilhosUsados] = CFrame.new(cam.X + px, cam.Y + py, cam.Z + pz)
end

-- imagem em (x, y, z) do universo com `angulo` de raio (radianos) na tela
local function brilho(qual, x, y, z, angulo, cor, transparencia, minimo)
	local px, py, pz, _, _, D = projetar(x, y, z)
	if px then
		brilhoEm(qual, px, py, pz, max(angulo * D * 2, minimo or 0), cor, transparencia)
	end
end

------------------------------------------------------------------ desenho: peças grandes (galáxias, nebulosas, discos)

local malhas = {} -- [objeto] = { peca, malha, tamanho, visto } (ou { fazendo } / { falhou })
local pedidos = {} -- [objeto] = prioridade (tamanho na tela)
local contaMalhas = 0
local discos = {} -- [buraco] = { peca, base, tamanho } ou false
local mostradas = {} -- peças que apareceram neste quadro

local function largarMalha(o)
	local m = malhas[o]
	if m and m.peca then
		m.peca:Destroy()
		if m.malha then
			m.malha:Destroy()
		end
		contaMalhas -= 1
	end
	malhas[o] = nil
end

-- devolve uma função que pausa quando o quadro já gastou `limite` segundos
local function respirarCom(limite)
	local t = os.clock()
	return function()
		if os.clock() - t > limite then
			task.wait()
			t = os.clock()
		end
	end
end

-- o ajudante: faz as peças pedidas, uma de cada vez, a que aparece maior primeiro
local function ajudante()
	local respirar = respirarCom(0.004)
	while true do
		local melhor, prioridade = nil, 0
		for o, p in pedidos do
			if p > prioridade and not malhas[o] then
				melhor, prioridade = o, p
			end
		end
		table.clear(pedidos)
		if melhor and contaMalhas >= N.malhas then
			-- não cabe mais uma: joga fora a que está esquecida há mais tempo
			local pior, visto = nil, math.huge
			for o, m in malhas do
				if m.peca and m.visto < visto then
					pior, visto = o, m.visto
				end
			end
			if pior and relogio - visto > 0.5 then
				largarMalha(pior)
			end
		end
		if melhor and contaMalhas < N.malhas then
			malhas[melhor] = { fazendo = true, visto = relogio }
			local r = Cosmos.montar(melhor, N.detalhe, respirar)
			local ainda = malhas[melhor]
			if r and ainda and ainda.fazendo then
				r.peca.Parent = nil
				malhas[melhor] = { peca = r.peca, malha = r.malha, tamanho = 0, visto = relogio }
				contaMalhas += 1
			elseif r then
				r.peca:Destroy()
				r.malha:Destroy()
			else
				malhas[melhor] = { falhou = true, visto = math.huge }
			end
		end
		task.wait(0.1)
	end
end

-- põe uma peça de raio de verdade R em (x, y, z), virada por `giro`. Devolve a escala usada
local function colocarMalha(m, x, y, z, R, giro, transparencia)
	local dx, dy, dz = x - ux, y - uy, z - uz
	local d = sqrt(dx * dx + dy * dy + dz * dz)
	local s = escalaGrande(d, R)
	local t = Cosmos.tamanho(R * s)
	if abs(m.tamanho - t) > t * 0.004 then
		m.tamanho = t
		m.peca.Size = Vector3.one * t
	end
	m.peca.CFrame = CFrame.new(cam.X + dx * s, cam.Y + dy * s, cam.Z + dz * s) * giro
	local alfa = 0.02 + 0.98 * (transparencia or 0)
	if abs(m.peca.Transparency - alfa) > 0.005 then
		m.peca.Transparency = alfa
	end
	if m.peca.Parent ~= pasta then
		m.peca.Parent = pasta
	end
	mostradas[m.peca] = true
	return s
end

------------------------------------------------------------------ desenho: nomes flutuando

local rotulos = {}
local candidatos = {}

local function criarRotulo()
	local a = Instance.new("Part")
	a.Name = "Nome"
	a.Anchored, a.CanCollide, a.CanQuery, a.CanTouch, a.CastShadow = true, false, false, false, false
	a.Transparency, a.Size = 1, Vector3.one * 0.2
	a.Parent = pasta
	local g = Instance.new("BillboardGui")
	g.AlwaysOnTop = true
	g.LightInfluence = 0
	g.Size = UDim2.fromOffset(300, 40)
	g.Adornee = a
	g.Enabled = false
	local t = Instance.new("TextLabel")
	t.BackgroundTransparency = 1
	t.Size = UDim2.fromScale(1, 1)
	t.Font = Interface.NEGRITO
	t.TextSize = 15
	t.TextColor3 = Interface.COR.texto
	t.TextStrokeTransparency = 0.4
	t.RichText = true
	t.Text = ""
	t.Parent = g
	g.Parent = a
	return { ancora = a, gui = g, texto = t }
end

-- candidato a nome: d = distância de verdade; r e D = raio e distância desenhados
local function marcar(nome, d, r, D, x, y, z)
	table.insert(candidatos, { nome = nome, d = d, tela = r / D, r = r, D = D, x = x, y = y, z = z })
end

------------------------------------------------------------------ estrelas

local function luzDa(o)
	return (o.raio / RSOL) ^ 2 * (o.luz or (if o.cor == Galaxia.COR.B or o.cor == Galaxia.COR.O then 4 elseif o.cor == Galaxia.COR.A or o.cor == Galaxia.COR.F then 2 elseif o.cor == Galaxia.COR.M then 0.3 elseif o.cor == Galaxia.COR.K then 0.6 else 1))
end

local estrelasDoQuadro = {}

local function desenharEstrela(x, y, z, raio, cor, luz, nome)
	local d, r, D = bola(x, y, z, raio, cor, 0, 0.0007 + 0.0005 * clamp(log10(luz + 1), 0, 4))
	if not d then
		return
	end
	table.insert(estrelasDoQuadro, { x = x, y = y, z = z, cor = cor, b = luz / max((d / AL) ^ 2, 1e-14), r = r, D = D })
	if nome then
		marcar(nome, d, r, D, x, y, z)
	end
end

-- a companheira da estrela dupla (ou do buraco negro), girando em volta
local function posicaoDupla(o)
	local a = relogio * 0.05 + o.semente % 7
	local v = o.giroDisco:VectorToWorldSpace(Vector3.new(cos(a), 0, sin(a)) * o.dupla.separacao)
	return o.x + v.X, o.y + v.Y, o.z + v.Z
end

local function desenharDupla(o)
	local x, y, z = posicaoDupla(o)
	local raio = o.dupla.raio * RSOL
	desenharEstrela(x, y, z, raio, o.dupla.cor, luzDa({ raio = raio, cor = o.dupla.cor }), nil)
end

------------------------------------------------------------------ buracos negros

local ANEL = rgb(255, 255, 255)

local function desenharBuraco(o)
	local dx, dy, dz = o.x - ux, o.y - uy, o.z - uz
	local d = sqrt(dx * dx + dy * dy + dz * dz)
	local disco = o.disco or o.raio * 14
	local sombra = o.raio * 2.6
	local tela = disco / d
	-- sombra, anel de luz e disco usam a mesma escala: um fica certinho na frente do outro
	local s = escalaGrande(d, disco)
	local px, py, pz = dx * s, dy * s, dz * s
	local D = d * s
	if tela > 0.004 then
		local x = discos[o]
		if x == nil then
			local p = Cosmos.disco()
			x = if p then { peca = p, base = p.Size, tamanho = 0 } else false
			discos[o] = x
		end
		if x then
			local t = disco * s / (x.base.X / 2)
			if abs(x.tamanho - t) > t * 0.004 then
				x.tamanho = t
				x.peca.Size = x.base * t
			end
			x.peca.CFrame = CFrame.new(cam.X + px, cam.Y + py, cam.Z + pz) * o.giroDisco * CFrame.Angles(0, relogio * -0.35, 0)
			x.peca.Parent = pasta
			mostradas[x.peca] = true
		end
		if sombra * s > D * 0.0006 then
			bolaEm(px, py, pz, sombra * s, rgb(0, 0, 0), 0, Enum.Material.SmoothPlastic)
		end
		brilhoEm("anel", px, py, pz, sombra * s * 2.8 * 2, ANEL, 0)
	elseif tela > 0.00015 then
		-- de longe: só o brilho alaranjado do gás
		bolaEm(px, py, pz, max(disco * s * 0.6, D * 0.0006), rgb(255, 150, 60), 0.25, Enum.Material.Neon)
		brilhoEm("nuvem", px, py, pz, max(disco * s * 3, D * 0.008), rgb(255, 160, 80), 0.35)
	end
	if o.id then
		marcar(o.nome, d, max(disco * s, D * 0.004), D, o.x, o.y, o.z)
	end
end

------------------------------------------------------------------ galáxias, nebulosas e aglomerados

local function desenharExtenso(o, foraVia)
	local d = distancia(o, ux, uy, uz)
	local transparencia = 0
	if o == VIA_LACTEA then
		-- de dentro, a Via Láctea é a faixa pintada no céu; de fora, aparece a peça
		if foraVia < 0.05 then
			return
		end
		transparencia = 1 - foraVia
	elseif o.forma == "bojo" and (foraVia > 0.6 or not fora) then
		return
	end
	local tela = o.raio / max(d, 1)
	local m = malhas[o]
	local querMalha = fora and tela > 0.012
	local temMalha = m and m.peca
	if querMalha then
		if temMalha then
			colocarMalha(m, o.x, o.y, o.z, o.raio, o.giro, transparencia)
			m.visto = relogio
		else
			pedidos[o] = tela
		end
	end
	if not (temMalha and querMalha) and tela > 0.0006 then
		-- mancha de luz enquanto a peça não existe (ou quando é pequena demais para ter peça)
		local cor = if o.cores then o.cores[1] elseif o.forma == "espiral" or o.forma == "barrada" or o.forma == "irregular" then rgb(214, 220, 255) else rgb(255, 226, 180)
		local galaxia = o.tipo == "galaxia" or o.tipo == "quasar"
		local apagada = if galaxia and not fora then 0.6 else 0.15
		brilho("nuvem", o.x, o.y, o.z, tela * 0.9, cor, apagada + (1 - apagada) * transparencia)
		if o.tipo == "quasar" then
			brilho("estrela", o.x, o.y, o.z, max(tela * 0.4, 0.004), rgb(220, 230, 255), 0)
		end
	end
	if transparencia < 0.5 then
		local _, _, _, _, dd, D = projetar(o.x, o.y, o.z)
		if dd then
			marcar(o.nome, dd, D * min(tela, 0.4), D, o.x, o.y, o.z)
		end
	end
end

------------------------------------------------------------------ planetas da estrela em que se está

local sistema -- estrela cujos planetas estão aparecendo
local planetas = {}

local function largarPlanetas()
	for _, p in planetas do
		if p.peca then
			p.peca:Destroy()
		end
		if p.anel then
			p.anel.peca:Destroy()
			p.anel.malha:Destroy()
		end
	end
	table.clear(planetas)
	table.clear(planetasAtuais)
	sistema = nil
end

local LETRAS = { "b", "c", "d", "e", "f", "g", "h", "i" }

local function criarPlanetas(o)
	largarPlanetas()
	sistema = o
	local r = Random.new(o.semente + 17)
	local n = o.planetas or r:NextInteger(0, 8)
	local lista = {}
	for i = 1, n do
		local orbita = o.raio * (2.6 + i * 2.3 + r:NextNumber(0, 1.4))
		local zona = (i - 1) / max(n - 1, 1) -- 0 = perto da estrela, 1 = longe
		local tipo
		if o.rochosos then
			tipo = if i <= 2 then "lava" elseif i <= 5 and r:NextNumber() < 0.6 then "oceano" else "rochoso"
		elseif zona < 0.2 then
			tipo = if r:NextNumber() < 0.5 then "lava" else "deserto"
		elseif zona < 0.45 then
			tipo = if r:NextNumber() < 0.45 then "oceano" else "rochoso"
		else
			tipo = if r:NextNumber() < 0.65 then "gasoso" else "gelo"
		end
		local grande = tipo == "gasoso" or tipo == "gelo"
		local raio = o.raio * (if o.rochosos then r:NextNumber(0.06, 0.09) elseif grande then r:NextNumber(0.22, 0.5) else r:NextNumber(0.06, 0.16))
		lista[i] = {
			nome = o.nome .. " " .. LETRAS[i],
			tipo = tipo,
			raio = raio,
			orbita = orbita,
			fase = r:NextNumber() * 2 * math.pi,
			giro = 0.25 / (orbita / o.raio) ^ 1.5,
			cor = Color3.fromHSV(r:NextNumber(), r:NextNumber(0.2, 0.6), r:NextNumber(0.55, 0.9)),
			semente = r:NextInteger(1, 2 ^ 30),
			comAnel = tipo == "gasoso" and r:NextNumber() < 0.4,
			inclinacao = CFrame.Angles(math.rad(r:NextNumber(-30, 30)), 0, math.rad(r:NextNumber(-30, 30))),
		}
	end
	planetas = lista
	o.giroPlanetas = o.giroPlanetas or deitado(r:NextUnitVector())
	-- pinta os planetas aos poucos; se a estrela mudar no meio, o que sobrou vai embora
	task.spawn(function()
		local respirar = respirarCom(0.004)
		for _, p in lista do
			if sistema ~= o then
				return
			end
			local peca = Cosmos.planeta(p.tipo, p.semente, respirar)
			local anel = if p.comAnel then Cosmos.anel(p.cor, p.semente) else nil
			if sistema ~= o or planetas ~= lista then
				if peca then
					peca:Destroy()
				end
				if anel then
					anel.peca:Destroy()
					anel.malha:Destroy()
				end
				return
			end
			p.peca = peca
			if anel then
				anel.tamanho = 0
				p.anel = anel
			end
		end
	end)
end

local function desenharPlanetas()
	table.clear(planetasAtuais)
	local o = sistema
	if not o then
		return
	end
	for _, p in planetas do
		local a = p.fase + relogio * p.giro
		local v = o.giroPlanetas:VectorToWorldSpace(Vector3.new(cos(a), 0, sin(a)) * p.orbita)
		local x, y, z = o.x + v.X, o.y + v.Y, o.z + v.Z
		table.insert(planetasAtuais, { x = x, y = y, z = z, raio = p.raio })
		local px, py, pz, s, d, D = projetar(x, y, z)
		if px then
			local r = p.raio * s
			if p.peca and r > D * 0.002 then
				local t = min(r * 2, 2040)
				if abs(p.peca.Size.X - t) > t * 0.004 then
					p.peca.Size = Vector3.one * t
				end
				p.peca.CFrame = CFrame.new(cam.X + px, cam.Y + py, cam.Z + pz) * CFrame.Angles(0, relogio * 0.08, 0)
				p.peca.Parent = pasta
				mostradas[p.peca] = true
				if p.anel then
					local ta = Cosmos.tamanho(min(r * 2.3, MAIOR))
					if abs(p.anel.tamanho - ta) > ta * 0.004 then
						p.anel.tamanho = ta
						p.anel.peca.Size = Vector3.one * ta
					end
					p.anel.peca.CFrame = CFrame.new(cam.X + px, cam.Y + py, cam.Z + pz) * o.giroPlanetas * p.inclinacao
					p.anel.peca.Parent = pasta
					mostradas[p.anel.peca] = true
				end
			else
				bolaEm(px, py, pz, max(r, D * 0.0005), p.cor, 0, Enum.Material.SmoothPlastic)
			end
			if r > D * 0.001 or d < o.raio * 30 then
				marcar(p.nome, d, max(r, D * 0.003), D, x, y, z)
			end
		end
	end
end

------------------------------------------------------------------ outros jogadores

local escondidos = {} -- [modelo] = true: escondido só para mim

local function esconderModelo(modelo, sim)
	if not sim and not escondidos[modelo] then
		return
	end
	escondidos[modelo] = if sim then true else nil
	for _, p in modelo:GetDescendants() do
		if p:IsA("BasePart") or p:IsA("Decal") then
			p.LocalTransparencyModifier = if sim then 1 else 0
		elseif p:IsA("Humanoid") then
			p.DisplayDistanceType = if sim then Enum.HumanoidDisplayDistanceType.None else Enum.HumanoidDisplayDistanceType.Viewer
		end
	end
	if modelo:IsDescendantOf(workspace.Foguetes) then
		modelo:SetAttribute("EscondidoAqui", sim or nil)
	end
end

-- o Voo pergunta isto para não acender o fogo de um foguete escondido
function Universo.escondido(f)
	return f:GetAttribute("EscondidoAqui") == true
end

-- onde um jogador está no universo (adivinhando pelo último aviso e a velocidade)
--[[
	O desvio de outro jogador agora: o último que ele mandou, adiantado pelo tempo que passou.
	No piloto automático a distância até o alvo encolhe "em vezes", então adianta assim: fica
	certinho e nunca passa do ponto. (bx, by, bz) = onde o foguete dele está, em relação ao Sol.
]]
local function offsetDe(p, bx, by, bz)
	local x = p:GetAttribute("UniX")
	if type(x) ~= "number" then
		return nil
	end
	local y, z = p:GetAttribute("UniY") or 0, p:GetAttribute("UniZ") or 0
	local wx, wy, wz = p:GetAttribute("UniVX") or 0, p:GetAttribute("UniVY") or 0, p:GetAttribute("UniVZ") or 0
	local t = clamp(workspace:GetServerTimeNow() - (p:GetAttribute("UniT") or 0), 0, 1)
	local fim = p:GetAttribute("UniFim")
	if bx and type(fim) == "number" and fim > 0 then
		local px = bx + x - (p:GetAttribute("UniCX") or 0)
		local py = by + y - (p:GetAttribute("UniCY") or 0)
		local pz = bz + z - (p:GetAttribute("UniCZ") or 0)
		local d = sqrt(px * px + py * py + pz * pz)
		local chega = -(wx * px + wy * py + wz * pz) / max(d, 1e-9) -- quanto se aproxima por segundo
		if d > fim * 1.0001 and chega > 0 then
			local g = log(d / fim)
			local f = fim * exp(g * exp(-chega / d / g * t)) / d - 1
			return x + px * f, y + py * f, z + pz * f
		end
	end
	return x + wx * t, y + wy * t, z + wz * t
end

local tOutros = 0
local function outros(meuFoguete)
	local agora = os.clock()
	local refazer = agora > tOutros
	if refazer then
		tOutros = agora + 0.5
	end
	for _, p in Players:GetPlayers() do
		if p ~= eu then
			local char = p.Character
			local raiz = char and char:FindFirstChild("HumanoidRootPart")
			local hum = char and char:FindFirstChildOfClass("Humanoid")
			local foguete = hum and hum.SeatPart and hum.SeatPart.Parent
			if foguete and not foguete:IsDescendantOf(workspace.Foguetes) then
				foguete = nil
			end
			local juntos = foguete ~= nil and foguete == meuFoguete
			local base = raiz and raiz.Position - SOL
			local x, y, z = offsetDe(p, base and base.X, base and base.Y, base and base.Z)
			if not x and foguete then
				-- passageiro de alguém: está onde o piloto está
				local piloto = Players:GetPlayerByUserId(foguete:GetAttribute("Piloto") or 0)
				if piloto and piloto ~= eu then
					x, y, z = offsetDe(piloto, base and base.X, base and base.Y, base and base.Z)
				end
			end
			local esconder = raiz ~= nil and not juntos and (fora or x ~= nil)
			if refazer and char then
				esconderModelo(char, esconder)
				if foguete then
					esconderModelo(foguete, esconder)
				end
			end
			if esconder and raiz then
				local q = raiz.Position
				local px, py, pz = q.X - SOL.X + (x or 0), q.Y - SOL.Y + (y or 0), q.Z - SOL.Z + (z or 0)
				local d, r, D = bola(px, py, pz, 3, rgb(255, 214, 90), 0, 0.0025)
				if d then
					marcar('<font color="#FFC531">' .. p.DisplayName .. "</font>", d, max(r, D * 0.02), D, px, py, pz)
				end
			end
		end
	end
	if refazer then
		for modelo in escondidos do
			if not modelo.Parent then
				escondidos[modelo] = nil
			end
		end
	end
end

local function mostrarTodos()
	for modelo in escondidos do
		if modelo.Parent then
			esconderModelo(modelo, false)
		end
	end
	table.clear(escondidos)
end

------------------------------------------------------------------ dobra espacial: riscos, campo de visão e cor

local riscos = {}
local pecasRiscos, ondeRiscos = {}, {}
local dobra = 0
local fovBase
local correcao
local sorte = Random.new()
local zuniu = false

local function novoRisco()
	local p = Instance.new("Part")
	p.Name = "Risco"
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Material = Enum.Material.Neon
	p.Color = Cosmos.luz(rgb(190, 214, 255))
	p.Size = Vector3.new(0.14, 0.14, 4)
	p.Transparency = 1
	p.Parent = pasta
	return { peca = p, rel = nil }
end

local function voltarCamera()
	if fovBase then
		workspace.CurrentCamera.FieldOfView = fovBase
		fovBase = nil
	end
	if correcao then
		correcao.Enabled = false
	end
end

local function moverRiscos(dt, camCF)
	local rapidez = sqrt(vx * vx + vy * vy + vz * vz)
	local alvo = if fora and rapidez > 1 then clamp((log10(rapidez) - 6.8) / 3.5, 0, 1) else 0
	dobra = seguir(dobra, alvo, 2.5, dt)
	local camera = workspace.CurrentCamera
	if dobra > 0.01 then
		fovBase = fovBase or camera.FieldOfView
		camera.FieldOfView = fovBase + 24 * dobra
		if not correcao then
			correcao = Instance.new("ColorCorrectionEffect")
			correcao.Name = "Dobra"
			correcao.Parent = Lighting
		end
		correcao.Enabled = true
		correcao.TintColor = Color3.new(1, 1, 1):Lerp(rgb(200, 222, 255), dobra)
		correcao.Saturation = 0.15 * dobra
		correcao.Contrast = 0.12 * dobra
		Efeitos.tremer(cam, dt * 0.5 * dobra, 10)
	else
		voltarCamera()
	end
	if dobra > 0.35 and not zuniu then
		zuniu = true
		Efeitos.tocar("sopro", nil, 1.2, 0.7)
	elseif dobra < 0.1 then
		zuniu = false
	end
	local quantos = if dobra > 0.02 then N.riscos else 0
	local dir = if rapidez > 1 then Vector3.new(vx, vy, vz) / rapidez else camCF.LookVector
	local veloz = 250 + 2600 * dobra
	local comprimento = 3 + 90 * dobra
	local alfa = 1 - 0.85 * dobra
	for i = 1, quantos do
		local r = riscos[i]
		if not r then
			r = novoRisco()
			riscos[i] = r
		end
		if not r.rel or r.rel:Dot(dir) < -40 then
			-- nasce lá na frente, em volta do caminho
			local lado = dir:Cross(sorte:NextUnitVector())
			if lado.Magnitude < 0.1 then
				lado = dir:Cross(Vector3.xAxis)
			end
			r.rel = dir * sorte:NextNumber(60, 650) + lado.Unit * sorte:NextNumber(12, 140)
		end
		r.rel -= dir * veloz * dt
		pecasRiscos[i] = r.peca
		ondeRiscos[i] = CFrame.lookAlong(cam + r.rel, dir)
		if abs(r.peca.Transparency - alfa) > 0.02 then
			r.peca.Transparency = alfa
		end
		if abs(r.peca.Size.Z - comprimento) > 1 then
			r.peca.Size = Vector3.new(0.14, 0.14, comprimento)
		end
	end
	for i = quantos + 1, #riscos do
		local r = riscos[i]
		if r.peca.Transparency ~= 1 then
			r.peca.Transparency = 1
		end
		r.rel = nil
	end
	for i = quantos + 1, #pecasRiscos do
		pecasRiscos[i], ondeRiscos[i] = nil, nil
	end
	if quantos > 0 then
		workspace:BulkMoveTo(pecasRiscos, ondeRiscos, Enum.BulkMoveMode.FireCFrameChanged)
	end
end

------------------------------------------------------------------ detalhe automático

local media = 1 / 60
local tNivel = 0
local function medirQuadro(dt)
	media += (min(dt, 0.25) - media) * 0.05
	local agora = os.clock()
	if agora < tNivel then
		return
	end
	if media > 1 / 40 and nivel > 1 then
		nivel -= 1
		tNivel = agora + 3
	elseif media < 1 / 57 and nivel < 3 then
		nivel += 1
		tNivel = agora + 6
	else
		return
	end
	N = NIVEIS[nivel]
end

------------------------------------------------------------------ a cada quadro

local escondido = true
local function esconderTudo()
	if escondido then
		return
	end
	escondido = true
	pasta.Parent = nil
	PainelUniverso.mostrar(false)
	ceuGalaxia = 1
	mostrarTodos()
	if sistema then
		largarPlanetas()
	end
	dobra = 0
	voltarCamera()
end

local tEnviar = 0
local function sincronizar(pilotoAgora)
	if not remoto or carona or not fora or not pilotoAgora then
		return
	end
	local agora = os.clock()
	if agora > tEnviar then
		tEnviar = agora + 0.25
		if destino then
			remoto:FireServer("pos", ox, oy, oz, vx, vy, vz, destino.x, destino.y, destino.z, chegadaDe(destino))
		else
			remoto:FireServer("pos", ox, oy, oz, vx, vy, vz)
		end
	end
end

-- passageiro: viaja junto com o piloto do foguete
local function verCarona(hum)
	local banco = hum.SeatPart
	local f = banco and banco.Parent
	if not (f and banco.Name ~= "Piloto" and f:IsDescendantOf(workspace.Foguetes)) then
		if carona then
			sair()
		end
		return
	end
	local piloto = Players:GetPlayerByUserId(f:GetAttribute("Piloto") or 0)
	local x, y, z
	if piloto and piloto ~= eu then
		local q = banco.Position - SOL
		x, y, z = offsetDe(piloto, q.X, q.Y, q.Z)
	end
	if x then
		if not carona then
			fora, carona, saiuDoSistema, destino, viagem = true, piloto, true, nil, nil
			Efeitos.tocar("portal")
			Universo.aoChegar("Espaço profundo", "De carona com " .. piloto.DisplayName)
		end
		ox, oy, oz = x, y, z
		vx, vy, vz = piloto:GetAttribute("UniVX") or 0, piloto:GetAttribute("UniVY") or 0, piloto:GetAttribute("UniVZ") or 0
	elseif carona then
		sair()
	end
end

local tDescobrir, tEstado = 0, 0
local ultimoTexto = {}

local function quadro(dt)
	relogio += dt
	medirQuadro(dt)
	local char = eu.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local raiz = hum and hum.RootPart
	if not raiz then
		esconderTudo()
		return
	end
	verCarona(hum)
	local mundo = Mundos.em(raiz.Position)
	if mundo and not teste then
		-- pousou ou voltou para a Terra (morreu, apertou T...): o universo volta para o lugar
		if fora then
			sair()
		end
		esconderTudo()
		return
	end
	if escondido then
		escondido = false
		pasta.Parent = workspace
		PainelUniverso.mostrar(true)
	end
	local pilotoAgora = pilotando()
	PainelUniverso.botao(pilotoAgora or fora or teste ~= nil)

	if teste and teste.auto and fora then
		local volta = Universo.voar(dt, nil, raiz.Position)
		if volta then
			teste = nil
		end
	end

	local camCF = workspace.CurrentCamera.CFrame
	cam = camCF.Position
	ux, uy, uz = cam.X - SOL.X + ox, cam.Y - SOL.Y + oy, cam.Z - SOL.Z + oz
	carregar(ux, uy, uz)
	local foraVia = Galaxia.fora(ux, uy, uz)
	ceuGalaxia = 1 - 0.88 * foraVia
	local _, pertoAgora = medirPerto(ux, uy, uz)
	if not fora then
		maisPerto, maisPertoDist = nil, math.huge
	elseif carona or not pilotoAgora then
		maisPerto, maisPertoDist = pertoAgora, 0
		if pertoAgora then
			local d = distancia(pertoAgora, ux, uy, uz)
			maisPertoDist = max(d - pertoAgora.raio, 0)
		end
	end

	usadas, brilhosUsados = 0, 0
	table.clear(candidatos)
	table.clear(estrelasDoQuadro)
	table.clear(mostradas)

	-- 1. galáxias, nebulosas e aglomerados
	for _, o in EXTENSOS do
		desenharExtenso(o, foraVia)
	end

	-- 2. a estrela em que se está ganha planetas
	if fora and pertoAgora and pertoAgora.tipo == "estrela" and not pertoAgora.sol and sistema ~= pertoAgora then
		if distancia(pertoAgora, ux, uy, uz) < pertoAgora.raio * 70 then
			criarPlanetas(pertoAgora)
		end
	end
	if sistema and (not fora or distancia(sistema, ux, uy, uz) > sistema.raio * 95) then
		largarPlanetas()
	end
	desenharPlanetas()

	-- 3. buracos negros
	for _, o in BURACOS do
		if distancia(o, ux, uy, uz) < (o.longe or 9000) * AL then
			desenharBuraco(o)
			if o.dupla then
				desenharDupla(o)
			end
		end
	end

	-- 4. estrelas: as do catálogo e as geradas (correndo muito, as geradas dão lugar aos riscos)
	for _, o in ESTRELAS do
		local d = distancia(o, ux, uy, uz)
		-- o Sol de perto é do Espaco; daqui ele só aparece de longe, como uma estrela
		local pular = o.sol and (not fora or d < 1e6)
		if not pular and d < (o.longe or 900 + (o.raio / RSOL) * 8) * AL then
			desenharEstrela(o.x, o.y, o.z, o.raio, o.cor, luzDa(o), o.nome)
			if o.dupla then
				desenharDupla(o)
			end
		end
	end
	if dobra < 0.7 then
		for _, lista in setores do
			for _, o in lista do
				if o.tipo == "buraco" then
					desenharBuraco(o)
				else
					desenharEstrela(o.x, o.y, o.z, o.raio, o.cor, luzDa(o), nil)
				end
			end
		end
	end
	-- os brilhos ficam com as estrelas que mais aparecem
	table.sort(estrelasDoQuadro, function(a, b)
		return a.b > b.b
	end)
	for i = 1, min(#estrelasDoQuadro, N.brilhos) do
		local e = estrelasDoQuadro[i]
		local angulo = clamp(0.0022 * (e.b * 1e4) ^ 0.18, 0.0018, 0.2)
		brilho("estrela", e.x, e.y, e.z, angulo, e.cor, 0, e.r * 5)
	end

	-- 5. os outros jogadores
	outros(hum.SeatPart and hum.SeatPart.Parent)

	-- some com o que sobrou das reservas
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
	for i = brilhosUsados + 1, #brilhos do
		local b = brilhos[i]
		if b.ligado then
			b.ligado = false
			b.gui.Enabled = false
		end
	end
	for i = brilhosUsados + 1, #ancoras do
		ancoras[i], ondeAncoras[i] = nil, nil
	end
	if brilhosUsados > 0 then
		workspace:BulkMoveTo(ancoras, ondeAncoras, Enum.BulkMoveMode.FireCFrameChanged)
	end
	-- peças que não apareceram saem da tela; as esquecidas há muito tempo vão embora
	for o, m in malhas do
		if m.peca and not mostradas[m.peca] then
			if m.peca.Parent then
				m.peca.Parent = nil
			end
			if relogio - m.visto > 8 or (contaMalhas > N.malhas and relogio - m.visto > 1) then
				largarMalha(o)
			end
		end
	end
	for o, x in discos do
		if x and not mostradas[x.peca] then
			x.peca.Parent = nil
			if distancia(o, ux, uy, uz) > (o.disco or o.raio * 14) * 600 then
				x.peca:Destroy()
				discos[o] = nil
			end
		end
	end

	-- 6. dobra espacial
	moverRiscos(dt, camCF)

	-- 7. nomes: os maiores na tela
	table.sort(candidatos, function(a, b)
		return a.tela > b.tela
	end)
	local mostrarNomes = fora or PainelUniverso.aberto() or teste ~= nil
	for i = 1, 10 do
		local r = rotulos[i]
		if not r then
			r = criarRotulo()
			rotulos[i] = r
		end
		local c = candidatos[i]
		local ver = c ~= nil and mostrarNomes and dobra < 0.5 and (c.tela > 0.002 or c.d < 80 * AL)
		if ver then
			local px, py, pz = projetar(c.x, c.y, c.z)
			if px then
				r.ancora.CFrame = CFrame.new(cam.X + px, cam.Y + py, cam.Z + pz)
				r.gui.StudsOffsetWorldSpace = camCF.UpVector * min(c.r * 1.15 + c.D * 0.012, c.D * 0.45)
				local t = c.nome .. '  <font color="#A6A8B0">' .. Galaxia.distancia(c.d) .. "</font>"
				if ultimoTexto[i] ~= t then
					ultimoTexto[i] = t
					r.texto.Text = t
				end
			else
				ver = false
			end
		end
		if r.gui.Enabled ~= ver then
			r.gui.Enabled = ver
		end
	end

	-- 8. descobertas de quem chega perto (também de carona ou voando sem o piloto automático)
	if fora and relogio > tDescobrir then
		tDescobrir = relogio + 0.5
		for _, o in CATALOGO do
			if not descobertas[o.id] and o ~= destino and distancia(o, ux, uy, uz) < Galaxia.chegada(o) * 1.05 and (not o.casa or foraVia > 0.6) then
				descobrir(o)
				break
			end
		end
	end

	-- 9. painel
	local onde
	if foraVia > 0.5 then
		onde = if distancia(VIA_LACTEA, ux, uy, uz) > 1.2e6 * AL then "Espaço intergaláctico" else "Fora da Via Láctea"
	elseif sistema then
		onde = "Sistema de " .. sistema.nome
	elseif maisPerto and maisPertoDist < 60 * AL and maisPerto.nome then
		onde = "Perto de " .. maisPerto.nome
	else
		onde = "Espaço profundo"
	end
	local falta, progresso, segundos
	if destino then
		local f = max(distancia(destino, ux, uy, uz) - chegadaDe(destino), 0)
		falta = Galaxia.distancia(f)
		progresso, segundos = andamento()
		progresso = progresso or 1 - log(1 + f) / log(1 + max(distanciaInicial, f))
	end
	PainelUniverso.hud({
		fora = fora,
		onde = onde,
		doSol = Galaxia.distancia(sqrt(ux * ux + uy * uy + uz * uz)),
		velocidade = Galaxia.velocidade(sqrt(vx * vx + vy * vy + vz * vz)),
		destino = destino and destino.nome,
		falta = falta,
		progresso = progresso,
		segundos = segundos,
		carona = carona and carona.DisplayName,
	})
	PainelUniverso.posicao(ux, uy, uz, false, destino)

	sincronizar(pilotoAgora)

	if teste and relogio > tEstado then
		tEstado = relogio + 0.5
		eu:SetAttribute("UniversoEstado", string.format(
			"fora=%s piloto=%s destino=%s doSol=%s v=%.3g dobra=%.2f nivel=%d fps=%d bolas=%d brilhos=%d malhas=%d planetas=%d onde=%s",
			tostring(fora), tostring(pilotoAgora), destino and destino.id or "-", Galaxia.distancia(sqrt(ux * ux + uy * uy + uz * uz)),
			sqrt(vx * vx + vy * vy + vz * vz), dobra, nivel, floor(1 / media), usadas, brilhosUsados, contaMalhas, #planetas, onde
		))
	end
end

------------------------------------------------------------------ teste (só no Studio)

local function comandoDeTeste()
	local c = eu:GetAttribute("UniversoTeste")
	if type(c) ~= "string" or c == "" then
		return
	end
	local acao, id, vezes = c:match("^(%a+):?([%w_]*):?([%d%.]*)$")
	if acao == "casa" then
		teste = nil
		sair()
		return
	end
	local o = id and Universo.achar(id)
	if not o then
		return
	end
	teste = teste or {}
	if acao == "ir" then
		-- aparece na frente do lugar, olhando para ele
		local camCF = workspace.CurrentCamera.CFrame
		local k = tonumber(vezes) or 1
		local alvo = -camCF.LookVector * chegadaDe(o) * k
		local q = camCF.Position
		fora, saiuDoSistema, carona = true, true, nil
		ox, oy, oz = o.x + alvo.X - (q.X - SOL.X), o.y + alvo.Y - (q.Y - SOL.Y), o.z + alvo.Z - (q.Z - SOL.Z)
		vx, vy, vz = 0, 0, 0
		destino = nil
		teste.auto = false
	elseif acao == "auto" then
		if not fora then
			fora, saiuDoSistema, ox, oy, oz = true, false, 0, 0, 0
		end
		local q = workspace.CurrentCamera.CFrame.Position
		destino, soltouAuto, turbo, viagem = o, false, 1, nil
		distanciaInicial = max(distancia(o, q.X - SOL.X + ox, q.Y - SOL.Y + oy, q.Z - SOL.Z + oz) - chegadaDe(o), 1)
		teste.auto = true
	end
end

------------------------------------------------------------------ início

function Universo.alternarPainel()
	PainelUniverso.alternar()
end

function Universo.iniciar()
	IMAGENS.estrela = Cosmos.imagemEstrela()
	IMAGENS.nuvem = Cosmos.imagemNuvem()
	IMAGENS.anel = Cosmos.imagemAnel()
	PainelUniverso.criar(Universo.irPara)
	-- descobertas que o servidor já conhece (as de antes de morrer, por exemplo)
	for id in Galaxia.porId do
		if eu:GetAttribute("Descobriu_" .. id) then
			marcarDescoberta(id)
		end
	end
	eu.AttributeChanged:Connect(function(nome)
		local id = nome:match("^Descobriu_(.+)$")
		if id and eu:GetAttribute(nome) then
			marcarDescoberta(id)
		end
	end)
	eu.CharacterAdded:Connect(function()
		sair()
	end)
	task.spawn(function()
		remoto = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Universo", 60)
	end)
	task.spawn(ajudante)
	if RunService:IsStudio() then
		eu:GetAttributeChangedSignal("UniversoTeste"):Connect(comandoDeTeste)
	end
	-- depois da câmera
	RunService:BindToRenderStep("Universo", Enum.RenderPriority.Camera.Value + 2, quadro)
end

return Universo
