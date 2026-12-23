-- ReplicatedStorage > Calculos
-- Contas de dinheiro usadas pelo servidor (que decide) e pela tela (que só mostra).

local Config = require(script.Parent:WaitForChild("Config"))
local Universo = require(script.Parent:WaitForChild("Universo"))

local Calculos = {}

function Calculos.dano(estado): number
	return 1.5 ^ (estado.laser - 1) * (if estado.passes.LaserTurbo then 2 else 1)
end

function Calculos.capacidade(estado): number
	return (10 + 10 * estado.mochila) * (if estado.passes.MochilaGigante then 3 else 1)
end

function Calculos.contar(lista): number
	local total = 0
	for _, quantidade in lista do
		total += quantidade
	end
	return total
end

function Calculos.precoMelhoria(tipo: string, nivel: number): number?
	local melhoria = Config.Melhorias[tipo]
	if not melhoria or nivel >= melhoria.maximo then
		return nil
	end
	return math.floor(melhoria.precoBase * melhoria.cresce ^ (nivel - 1))
end

function Calculos.multiplicador(estado): number
	local reliquias = 0
	for _ in estado.descobertas do
		reliquias += 1
	end
	local nave = Universo.NavePorId[estado.nave]
	local bonus = 1 + estado.renascimentos * Config.Renascimento.bonus + reliquias * Config.BonusPorReliquia + (if nave then nave.bonus else 0)
	return bonus * (if estado.passes.DobroDinheiro then 2 else 1)
end

function Calculos.valorDosMinerios(lista, estado): number
	local total = 0
	for id, quantidade in lista do
		local minerio = Config.Minerios[id]
		if minerio then
			total += minerio.valor * quantidade
		end
	end
	return math.floor(total * Calculos.multiplicador(estado) + 0.5)
end

function Calculos.temNave(estado, id: string): boolean
	local nave = Universo.NavePorId[id]
	return nave ~= nil and (nave.preco == 0 or estado.naves[id] == true or estado.passes[id] == true)
end

-- Prêmios acompanham o tamanho do progresso (a nave de maior salto que o player tem)
function Calculos.escala(estado): number
	local salto = 1
	for _, nave in Config.Naves do
		if nave.salto > salto and Calculos.temNave(estado, nave.id) then
			salto = nave.salto
		end
	end
	return Config.Escala[salto]
end

function Calculos.precoRenascer(estado): number
	return Config.Renascimento.precoBase * Config.Renascimento.cresce ^ estado.renascimentos
end

function Calculos.hoje(): number
	return os.time() // 86400
end

-- Dia 1 a 7 do prêmio que ele vai pegar agora, e se já pode pegar
function Calculos.diario(estado): (number, boolean)
	local passaram = Calculos.hoje() - estado.diario.dia
	local seguidos = if passaram <= 1 then estado.diario.seguidos else 0
	return seguidos % #Config.Diario + 1, passaram >= 1
end

function Calculos.segundosJogados(estado): number
	return math.max(os.time() - estado.relogio, 0)
end

function Calculos.presentePronto(estado, numero: number): boolean
	local presente = Config.Presentes[numero]
	return presente ~= nil and not estado.presentes.pegos[tostring(numero)] and Calculos.segundosJogados(estado) >= presente.minutos * 60
end

local SUFIXOS = { { 1e12, "T" }, { 1e9, "B" }, { 1e6, "M" }, { 1e4, "K", 1e3 } }
function Calculos.dinheiro(valor: number): string
	valor = math.floor(valor)
	for _, faixa in SUFIXOS do
		if valor >= faixa[1] then
			local numero = math.floor(valor / (faixa[3] or faixa[1]) * 10) / 10
			return "$" .. (string.gsub(string.format("%.1f", numero), "%.0$", "")) .. faixa[2]
		end
	end
	return "$" .. tostring(valor)
end

return Calculos
