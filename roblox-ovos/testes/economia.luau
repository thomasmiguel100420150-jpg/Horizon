-- Simula o ritmo do jogo sem Robux: quanto tempo até cada zona. Rode: lune run testes/economia
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")
local prontos = {}
local function modulo(nome)
	prontos[nome] = prontos[nome] or luau.load(fs.readFile(`src/comum/{nome}.luau`), { debugName = nome, environment = {
		Vector3 = roblox.Vector3, Color3 = roblox.Color3, CFrame = roblox.CFrame, require = modulo,
		script = { Parent = { WaitForChild = function(_, n) return n end } },
	} })()
	return prontos[nome]
end
local Config, Mapa, Calc = modulo("Config"), modulo("Mapa"), modulo("Calculos")
local function partida()
	local e = { dinheiro = 0, martelo = 1, velocidade = 1, vagas = 1, bichos = {}, descobertas = {}, renascimentos = 0, passes = {} }
	local t, marcos, zonaMax, renasce = 0, { 0 }, 1, nil
	local function passa(s) t += s e.dinheiro += Calc.renda(e) * s end
	while t < 3600 * 12 and not (marcos[6] and renasce) do
		-- compra o que der: velocidade até liberar a próxima zona, martelo até quebrar em 14 batidas, e vaga
		local comprou = true
		while comprou do
			comprou = false
			local batidas = Config.Zonas[Calc.melhorZona(e)].vida / Calc.dano(e)
			for _, tipo in (if batidas > 14 then { "martelo", "vagas", "velocidade" } else { "vagas", "velocidade", "martelo" }) do
				local p = Calc.precoMelhoria(tipo, e[tipo])
				if p and e.dinheiro >= p then e.dinheiro -= p e[tipo] += 1 comprou = true break end
				if batidas > 14 and tipo == "martelo" then break end
			end
		end
		local z = Calc.melhorZona(e)
		if z > zonaMax then for i = zonaMax + 1, z do marcos[i] = t end zonaMax = z end
		if not renasce and e.dinheiro + Calc.renda(e) * 120 >= Calc.precoRenascer(e) then renasce = t end
		-- se a zona nova demora demais pra quebrar, caça na anterior
		while z > 1 and Config.Zonas[z].vida / Calc.dano(e) > 60 do z -= 1 end
		local dist = 60 + (z - 0.5) * Config.Mapa.FundoZona
		passa(math.ceil(Config.Zonas[z].vida / Calc.dano(e)) * Config.Martelo.Intervalo + 2 * dist / Calc.velocidade(e.velocidade) + 8)
		if math.random() < 0.2 then continue end -- às vezes o guardião pega
		local n, bicho = math.random() * 100, nil
		for r, d in Config.Raridades do n -= d.chance if n <= 0 then bicho = { id = Config.Zonas[z].bichos[r].id } break end end
		bicho = bicho or { id = Config.Zonas[z].bichos[1].id }
		for _, id in Config.OrdemMutacoes do if math.random() < Config.Mutacoes[id].chance then bicho.mut = id break end end
		e.descobertas[bicho.id] = true
		table.insert(e.bichos, bicho)
		if #e.bichos > Calc.vagas(e) then
			table.sort(e.bichos, function(a, b) return Calc.rendaBase(a) > Calc.rendaBase(b) end)
			e.dinheiro += Calc.precoVenda(table.remove(e.bichos), e)
		end
	end
	marcos[7] = renasce
	return marcos
end
local tudo = {}
for i = 1, 40 do tudo[i] = partida() end
for i = 1, 7 do
	local v = {}
	for _, m in tudo do table.insert(v, m[i] or 3600 * 12) end
	table.sort(v)
	print(string.format("%-22s %5.0f min (de %.0f a %.0f)", if i == 7 then "Primeiro renascimento" else Config.Zonas[i].nome, v[20] / 60, v[4] / 60, v[36] / 60))
end
