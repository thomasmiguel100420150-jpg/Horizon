-- ReplicatedStorage > Calculos
-- As contas do jogo. O servidor decide com elas e a tela só mostra.

local Config = require(script.Parent:WaitForChild("Config"))
local Mapa = require(script.Parent:WaitForChild("Mapa"))
local Calculos = {}

function Calculos.dano(e): number
	return 1.5 ^ (e.martelo - 1) * (if e.passes.MarteloDuplo then 2 else 1)
end

function Calculos.velocidade(nivel: number): number
	return 22 + 1.4 * nivel
end

function Calculos.vagas(e): number
	return math.min(Config.VagasIniciais + e.vagas - 1 + (if e.passes.Vagas then 3 else 0), Config.VagasMaximo)
end

function Calculos.precoMelhoria(tipo: string, nivel: number): number?
	local m = Config.Melhorias[tipo]
	if not m or nivel >= m.maximo then
		return nil
	end
	return math.floor(m.precoBase * m.cresce ^ (nivel - 1))
end

function Calculos.contar(lista): number
	local n = 0
	for _ in lista do
		n += 1
	end
	return n
end

function Calculos.multiplicador(e): number
	local bonus = 1 + Calculos.contar(e.descobertas) * Config.BonusPorDescoberta + e.renascimentos * Config.Renascimento.bonus
	return bonus * (if e.passes.DobroDinheiro then 2 else 1)
end

-- Renda por segundo de um bicho, sem os bônus do player
function Calculos.rendaBase(bicho): number
	local dados = Mapa.PorId[bicho.id]
	local mutacao = bicho.mut and Config.Mutacoes[bicho.mut]
	return dados.renda * (if mutacao then mutacao.renda else 1)
end

function Calculos.renda(e): number
	local total = 0
	for _, bicho in e.bichos do
		if not bicho.fora then
			total += Calculos.rendaBase(bicho)
		end
	end
	return total * Calculos.multiplicador(e)
end

function Calculos.precoVenda(bicho, e): number
	return math.floor(Calculos.rendaBase(bicho) * Calculos.multiplicador(e) * Config.Venda)
end

function Calculos.melhorZona(e): number
	local melhor = 1
	for numero, zona in Config.Zonas do
		if e.velocidade >= zona.velocidade then
			melhor = numero
		end
	end
	return melhor
end

function Calculos.escala(e): number
	return Config.Escala[Calculos.melhorZona(e)]
end

function Calculos.precoRenascer(e): number
	return Config.Renascimento.precoBase * Config.Renascimento.cresce ^ e.renascimentos
end

function Calculos.hoje(): number
	return os.time() // 86400
end

-- Dia 1 a 7 do prêmio de agora, e se já pode pegar
function Calculos.diario(e): (number, boolean)
	local passaram = Calculos.hoje() - e.diario.dia
	local seguidos = if passaram <= 1 then e.diario.seguidos else 0
	return seguidos % #Config.Diario + 1, passaram >= 1
end

function Calculos.segundosHoje(e): number
	return math.max(os.time() - e.relogio, 0)
end

function Calculos.presentePronto(e, numero: number): boolean
	local p = Config.Presentes[numero]
	return p ~= nil and not e.presentes.pegos[tostring(numero)] and Calculos.segundosHoje(e) >= p.minutos * 60
end

function Calculos.nomeDoBicho(bicho): string
	local mutacao = bicho.mut and Config.Mutacoes[bicho.mut]
	return bicho.id .. (if mutacao then " " .. mutacao.nome else "")
end

local SUFIXOS = { { 1e15, "Qa" }, { 1e12, "T" }, { 1e9, "B" }, { 1e6, "M" }, { 1e4, "K", 1e3 } }
function Calculos.dinheiro(valor: number): string
	valor = math.floor(valor)
	for _, f in SUFIXOS do
		if valor >= f[1] then
			local n = math.floor(valor / (f[3] or f[1]) * 10) / 10
			return "$" .. (string.gsub(string.format("%.1f", n), "%.0$", "")) .. f[2]
		end
	end
	return "$" .. tostring(valor)
end

return Calculos
