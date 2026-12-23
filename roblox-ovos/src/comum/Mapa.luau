-- ReplicatedStorage > Mapa
-- Onde fica cada coisa: zonas, bases e vagas. Servidor, cliente e o montador usam o mesmo.

local Config = require(script.Parent:WaitForChild("Config"))
local M = Config.Mapa
local Mapa = {}

Mapa.Bichos = {} -- lista em ordem
Mapa.PorId = {}
for numero, zona in Config.Zonas do
	(zona :: any).numero = numero
	for raridade, bicho in zona.bichos do
		local item = table.clone(bicho) :: any
		item.zona = numero
		item.raridade = raridade
		item.ordem = #Mapa.Bichos + 1
		item.renda = zona.renda * Config.Raridades[raridade].renda
		table.insert(Mapa.Bichos, item)
		Mapa.PorId[item.id] = item
	end
end

function Mapa.centroDaZona(numero: number): Vector3
	return Vector3.new(0, 0, M.InicioZonas - (numero - 0.5) * M.FundoZona)
end

-- Número da zona em que o ponto está, ou nil (rua e bases)
function Mapa.zonaDe(p: Vector3): number?
	if p.Z > M.InicioZonas or math.abs(p.X) > M.MeiaLargura + 12 then
		return nil
	end
	local numero = math.floor((M.InicioZonas - p.Z) / M.FundoZona) + 1
	return if numero <= #Config.Zonas then numero else nil
end

-- Centro da base, com a frente (-Z local) virada pra rua
function Mapa.base(numero: number): CFrame
	local lado = if numero % 2 == 1 then -1 else 1
	local centro = Vector3.new(lado * M.DistBase, 0, 34 + ((numero - 1) // 2) * M.EntreBases)
	return CFrame.new(centro) * CFrame.Angles(0, math.rad(lado * 90), 0)
end

function Mapa.dentroDaBase(numero: number, p: Vector3): boolean
	local l = Mapa.base(numero):PointToObjectSpace(p)
	local meio = M.LadoBase / 2
	return math.abs(l.X) < meio and math.abs(l.Z) < meio and l.Y < 40 and l.Y > -10
end

-- Vaga 1 a 12, em duas fileiras, olhando pro corredor
function Mapa.vaga(numero: number, vaga: number): CFrame
	local lado = if vaga % 2 == 1 then -1 else 1
	return Mapa.base(numero) * CFrame.new(lado * 16, 1.2, -13 + ((vaga - 1) // 2) * 7) * CFrame.Angles(0, math.rad(lado * 90), 0)
end

function Mapa.ninhoDourado(numero: number): boolean
	return numero > 6 -- a fileira do fundo
end

-- Lugar do ninho 1 a 9 de uma zona
function Mapa.ninho(zona: number, numero: number): Vector3
	local coluna, linha = (numero - 1) % 3, (numero - 1) // 3
	local torto = math.sin(zona * 12.9 + numero * 7.7) * 9
	return Mapa.centroDaZona(zona) + Vector3.new((coluna - 1) * 50 + torto, 0, 28 - linha * 38 + torto * 0.5)
end

-- Fica entre a primeira e a segunda fileira: quem busca ovo no fundo tem que passar por ele
function Mapa.casaDoGuardiao(zona: number): Vector3
	return Mapa.centroDaZona(zona) + Vector3.new(if zona % 2 == 0 then -25 else 25, 0, 9)
end

function Mapa.tapete(numero: number): Vector3
	return (Mapa.base(numero) * CFrame.new(0, 0.5, -19)).Position
end

function Mapa.botao(numero: number): Vector3
	return (Mapa.base(numero) * CFrame.new(12, 3.4, -21)).Position
end

function Mapa.frente(numero: number): CFrame
	return Mapa.base(numero) * CFrame.new(0, 3.5, -8)
end

return Mapa
