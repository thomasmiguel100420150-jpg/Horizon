-- Quanto tempo leva pra comprar cada nave? Joga sozinho, comprando a melhoria mais barata primeiro.
-- Rode na pasta roblox-espaco:  lune run testes/economia
local fs, luau, roblox = require("@lune/fs"), require("@lune/luau"), require("@lune/roblox")
local prontos = {}
local function modulo(n)
	prontos[n] = prontos[n] or luau.load(fs.readFile(`src/comum/{n}.luau`), { environment = { Vector3 = roblox.Vector3, Color3 = roblox.Color3, Enum = roblox.Enum, CFrame = roblox.CFrame, require = modulo,
		script = { Parent = { WaitForChild = function(_, x) return x end } } } })()
	return prontos[n]
end
local Config, U, C = modulo("Config"), modulo("Universo"), modulo("Calculos")
local e = { dinheiro = 0, nave = "Pioneira", naves = {}, laser = 1, mochila = 1, passes = {}, descobertas = {}, visitados = {} }
local tempo, viagens = 0, 0
local ANDAR, IDA = 3.2, 45 -- segundos entre cristais; segundos de viagem, pouso e venda
local function lucro(p)
	local valor, vida, soma = 0, 0, 0
	for i, id in p.minerios do
		local peso = if p.pesos then p.pesos[i] else 1
		local m = Config.Minerios[id]
		valor += m.valor * peso
		vida += math.ceil(m.vida / C.dano(e)) * peso
		soma += peso
	end
	local n = C.capacidade(e)
	local t = IDA + n / 1.4 * ANDAR + n * vida / soma * Config.Mineracao.Intervalo
	return valor / soma * n * C.multiplicador(e), t
end
for _, nave in Config.Naves do
	if not nave.preco or nave.preco == 0 then continue end
	while e.dinheiro < nave.preco and tempo < 1e6 do
		local melhor, taxa
		for _, p in U.Planetas do
			if p.galaxia.salto <= U.NavePorId[e.nave].salto then
				local g, t = lucro(p)
				if not taxa or g / t > taxa then melhor, taxa = p, g / t end
			end
		end
		local g, t = lucro(melhor)
		if not e.visitados[melhor.id] then e.visitados[melhor.id] = true g += Config.BonusDescoberta[melhor.indiceGalaxia] end
		tempo += t viagens += 1 e.dinheiro += g
		for _, tipo in { "laser", "mochila" } do
			local preco = C.precoMelhoria(tipo, e[tipo])
			if preco and preco < e.dinheiro * 0.7 and preco < nave.preco * 0.5 then e.dinheiro -= preco e[tipo] += 1 end
		end
	end
	e.dinheiro -= nave.preco
	e.nave = nave.id
	print(string.format("%-14s %6.0f min   viagens %3d   laser %2d  mochila %2d", nave.nome, tempo / 60, viagens, e.laser, e.mochila))
end
