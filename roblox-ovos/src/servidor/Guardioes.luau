-- ServerScriptService > Guardioes
-- Os guardiões acordam quando um ovo quebra e perseguem quem leva o bicho.
-- O servidor calcula só a posição; cada cliente desenha o movimento liso. Fica leve com 8 players.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Dados = require(script.Parent:WaitForChild("Dados"))
local Carga = require(script.Parent:WaitForChild("Carga"))

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local avisar = remotes:WaitForChild("Aviso") :: RemoteEvent
local efeito = remotes:WaitForChild("Efeito") :: RemoteEvent
local pasta = workspace:WaitForChild("Guardioes")

local PASSO = 0.1
local ALCANCE = 6.5
local Guardioes = {}
local lista = {}

for numero, zona in Config.Zonas do
	lista[numero] = {
		zona = zona,
		numero = numero,
		modelo = pasta:WaitForChild(zona.id),
		pos = Mapa.casaDoGuardiao(numero),
		casa = Mapa.casaDoGuardiao(numero),
		estado = "dormindo", -- dormindo, acordando, cacando, mirando, investida, tonto, voltando
		ate = 0,
		proximaInvestida = 0,
		rumo = Vector3.zero,
	}
end

local function mudar(g, estado: string, duracao: number?)
	g.estado = estado
	g.ate = os.clock() + (duracao or 0)
	g.modelo:SetAttribute("Estado", estado)
end

-- calma: na primeira fuga ele demora mais pra levantar
function Guardioes.acordar(numero: number, calma: boolean?)
	local g = lista[numero]
	if g.estado == "dormindo" or g.estado == "voltando" then
		mudar(g, "acordando", if calma then 4.5 else 1.2)
	end
end

local function alvoDe(g): (Player?, BasePart?, number)
	local melhor, corpo, menor = nil, nil, math.huge
	for player, c in Carga.Todos do
		local raiz = c.origem == "ninho" and c.zona == g.numero and Carga.raiz(player)
		if raiz and Mapa.zonaDe(raiz.Position) == g.numero then
			local distancia = ((raiz.Position - g.pos) * Vector3.new(1, 0, 1)).Magnitude
			if distancia < menor then
				melhor, corpo, menor = player, raiz, distancia
			end
		end
	end
	return melhor, corpo, menor
end

local function andar(g, rumo: Vector3, quanto: number)
	local p = g.pos + rumo * quanto
	local centro, meio = Mapa.centroDaZona(g.numero), Config.Mapa.FundoZona / 2 - 4
	local largo = Config.Mapa.MeiaLargura - 6
	g.pos = Vector3.new(math.clamp(p.X, -largo, largo), 0, math.clamp(p.Z, centro.Z - meio, centro.Z + meio))
	g.modelo:SetAttribute("Pos", g.pos)
end

local function pegou(g, player: Player, raiz: BasePart)
	local c = Carga.Todos[player]
	if c.escudo then
		c.escudo = false
		player:SetAttribute("Poder", nil)
		mudar(g, "tonto", 2.5)
		avisar:FireClient(player, "compra", `🛡️ {c.bicho.id} aguentou a pancada! Corre!`)
		return
	end
	Carga.tirar(player)
	local fora = (raiz.Position - g.pos) * Vector3.new(1, 0, 1)
	fora = if fora.Magnitude > 0.5 then fora.Unit else Vector3.zAxis
	efeito:FireClient(player, "empurrao", fora * 60 + Vector3.yAxis * 45)
	avisar:FireClient(player, "erro", `{g.zona.guardiao.nome} te pegou e o bicho fugiu!`)
	mudar(g, "voltando")
end

local function passo(g)
	if g.estado == "dormindo" then
		return
	end
	local agora = os.clock()
	local player, raiz, distancia = alvoDe(g)
	if g.estado == "acordando" or g.estado == "tonto" then
		if agora >= g.ate then
			g.proximaInvestida = agora + 1
			mudar(g, "cacando")
		end
		return
	end
	if not player or not raiz then
		-- ninguém fugindo: volta pra toca e dorme
		if g.estado ~= "voltando" then
			mudar(g, "voltando")
		end
		local falta = g.casa - g.pos
		if falta.Magnitude < 3 then
			mudar(g, "dormindo")
		else
			andar(g, falta.Unit, math.min(26 * PASSO, falta.Magnitude))
		end
		return
	end
	if g.estado == "voltando" then
		mudar(g, "acordando", 0.6)
		return
	end

	local ritmo = Calculos.velocidade(g.zona.velocidade)
	if Carga.Todos[player].poder == "fantasma" then
		ritmo *= 0.82
	end
	if Dados.pegar(player).tutorial <= 3 then
		ritmo *= 0.7 -- primeira fuga da vida é mais tranquila
	end
	local plano = (raiz.Position - g.pos) * Vector3.new(1, 0, 1)
	local rumo = if plano.Magnitude > 0.1 then plano.Unit else Vector3.zAxis
	local antes = g.pos
	if g.estado == "cacando" then
		if agora >= g.proximaInvestida and distancia < 55 then
			g.rumo = rumo -- a direção trava aqui: quem desviar pro lado escapa
			g.modelo:SetAttribute("Rumo", rumo)
			mudar(g, "mirando", 0.6)
			return
		end
		andar(g, rumo, math.min(ritmo * PASSO, distancia))
	elseif g.estado == "mirando" then
		if agora >= g.ate then
			mudar(g, "investida", 0.7)
		end
		return
	elseif g.estado == "investida" then
		andar(g, g.rumo, ritmo * 3.2 * PASSO)
		if agora >= g.ate then
			g.proximaInvestida = agora + 3
			mudar(g, "cacando")
		end
	end
	-- Na investida ele anda muito por passo: confere o caminho todo, não só onde parou
	local andou = g.pos - antes
	local ate = (raiz.Position - antes) * Vector3.new(1, 0, 1)
	local parte = if andou.Magnitude > 0 then math.clamp(ate:Dot(andou) / andou:Dot(andou), 0, 1) else 0
	if (ate - andou * parte).Magnitude < ALCANCE and raiz.Position.Y < 16 then
		pegou(g, player, raiz)
	end
end

function Guardioes.vigiar()
	while true do
		task.wait(PASSO)
		for _, g in lista do
			passo(g)
		end
	end
end

return Guardioes
