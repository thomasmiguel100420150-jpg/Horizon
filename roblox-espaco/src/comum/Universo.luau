-- ReplicatedStorage > Universo
-- Transforma o Config em listas prontas pra usar e faz as contas de terreno. Servidor e cliente usam o mesmo.

local Config = require(script.Parent:WaitForChild("Config"))

local Universo = {}

Universo.Planetas = {} -- lista em ordem
Universo.PorId = {}
Universo.Estrelas = {}
Universo.NavePorId = {}
Universo.PassePorId = {}
Universo.PacotePorId = {}
Universo.OrdemMinerios = {}

local ANGULO_DOURADO = math.rad(137.5)

for indiceGalaxia, galaxia in Config.Galaxias do
	for _, sistema in galaxia.sistemas do
		table.insert(Universo.Estrelas, {
			nome = sistema.estrela.nome,
			centro = sistema.centro,
			raio = sistema.estrela.raio,
			cor = sistema.estrela.cor,
		})
		local distancia = 0
		for i, planeta in sistema.planetas do
			local giro = i * ANGULO_DOURADO + indiceGalaxia
			local ocupa = planeta.raio * (if planeta.aneis then 2.3 else 1)
			distancia = math.max(distancia + 300, sistema.estrela.raio + ocupa + 420)
			local item = table.clone(planeta) :: any
			item.galaxia = galaxia
			item.indiceGalaxia = indiceGalaxia
			item.sistema = sistema
			item.ordem = #Universo.Planetas + 1
			item.centro = sistema.centro
				+ Vector3.new(math.cos(giro) * distancia, math.sin(i * 2.1) * 160, math.sin(giro) * distancia)
			item.areaUtil = math.clamp(planeta.raio * 0.5, 130, 170)
			item.polo = item.centro + Vector3.new(0, planeta.raio + 2, 0)
			table.insert(Universo.Planetas, item)
			Universo.PorId[planeta.id] = item
		end
	end
end

for ordem, nave in Config.Naves do
	(nave :: any).ordem = ordem
	Universo.NavePorId[nave.id] = nave
end
for _, passe in Config.Passes do
	Universo.PassePorId[passe.id] = passe
end
for _, pacote in Config.PacotesDeDinheiro do
	Universo.PacotePorId[pacote.id] = pacote
end
for id in Config.Minerios do
	table.insert(Universo.OrdemMinerios, id)
end
table.sort(Universo.OrdemMinerios, function(a, b)
	return Config.Minerios[a].ordem < Config.Minerios[b].ordem
end)

-- Altura do chão (Y do mundo) num ponto a dx, dz do polo. Fora da área devolve nil.
-- O meio é plano pra pousar e a borda é um anel de montanhas, pra ninguém escorregar do planeta.
function Universo.altura(planeta, dx: number, dz: number): number?
	local d = math.sqrt(dx * dx + dz * dz)
	local area = planeta.areaUtil
	if d > area then
		return nil
	end
	local semente = planeta.ordem * 7.31
	local ondas = math.noise(dx / 42, dz / 42, semente) * 7 + math.noise(dx / 15, dz / 15, semente + 50) * 1.6
	local altura = ondas * math.clamp((d - 42) / 25, 0, 1)
	local borda = math.clamp((d - area * 0.74) / (area * 0.26), 0, 1)
	altura += math.sin(borda * math.pi) * (24 + 14 * math.noise(dx / 24, dz / 24, semente + 9))
	return planeta.polo.Y + altura
end

-- Parte de cima da bola do planeta naquele ponto
function Universo.alturaDaBola(planeta, dx: number, dz: number): number
	return planeta.centro.Y + math.sqrt(math.max(planeta.raio ^ 2 - dx * dx - dz * dz, 0))
end

function Universo.maisPerto(posicao: Vector3): (any, number)
	local melhor, menor = nil, math.huge
	for _, planeta in Universo.Planetas do
		local distancia = (planeta.centro - posicao).Magnitude - planeta.raio
		if distancia < menor then
			melhor, menor = planeta, distancia
		end
	end
	return melhor, menor
end

return Universo
