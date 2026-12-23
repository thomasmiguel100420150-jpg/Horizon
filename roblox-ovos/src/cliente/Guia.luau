-- Cliente > Guia
-- Diz o que fazer agora e desenha a trilha de setas até lá.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))

local eu = Players.LocalPlayer
local Guia = {}
local SETAS, ESPACO = 9, 5
local LONGE = CFrame.new(0, -500, 0)

local function minhaPosicao(): Vector3?
	local raiz = eu.Character and eu.Character:FindFirstChild("HumanoidRootPart") :: BasePart?
	return raiz and raiz.Position
end

local function ovoPerto(de: Vector3): Vector3
	local melhor, menor = Mapa.ninho(1, 2), math.huge
	local ovos = workspace:FindFirstChild("Ovos")
	for _, ovo in if ovos then ovos:GetChildren() else {} do
		if ovo:GetAttribute("Zona") == 1 then
			local p = (ovo :: Model):GetPivot().Position
			if (p - de).Magnitude < menor then
				melhor, menor = p, (p - de).Magnitude
			end
		end
	end
	return melhor
end

-- Devolve: frase, passo do tutorial (ou nil), ponto das setas (ou nil), botão do menu que deve piscar (ou nil), urgente
function Guia.objetivo(): (string, number?, Vector3?, string?, boolean)
	local e = Sessao.estado
	local numero = eu:GetAttribute("Base")
	local de = minhaPosicao()
	if not e or not numero or not de then
		return "Chocando o jogo...", nil, nil, nil, false
	end
	local carregando = eu:GetAttribute("Carregando")
	local passo = if e.tutorial <= #Config.Tutorial then e.tutorial else nil
	local casa = Mapa.tapete(numero)
	if carregando then
		return if passo == 3 then Config.Tutorial[3] else `FOGE! Leve {carregando} pra sua base`, passo, casa, nil, true
	end
	if passo then
		local frase = Config.Tutorial[passo]
		if passo == 3 then
			return "Ele escapou! Quebre outro ovo e fuja", passo, ovoPerto(de), nil, false
		elseif passo == 1 or passo == 2 or passo == 6 then
			return frase, passo, ovoPerto(de), nil, false
		elseif passo == 4 then
			return frase, passo, casa, nil, false
		elseif passo == 5 or passo == 7 then
			local tipo = if passo == 5 then "martelo" else "velocidade"
			local preco = Calculos.precoMelhoria(tipo, e[tipo]) or 0
			if e.dinheiro < preco then
				return `Junte {Calculos.dinheiro(preco)} no tapete verde da sua base`, passo, casa, nil, false
			end
			return frase, passo, nil, "Melhorias", false
		end
		return frase, passo, Mapa.botao(numero), nil, false
	end
	for _, bicho in e.bichos do
		if bicho.fora then
			return `Estão levando {bicho.id}! Bate no ladrão!`, nil, nil, nil, true
		end
	end
	local proxima = Config.Zonas[Calculos.melhorZona(e) + 1]
	if proxima then
		return `{proxima.icone} Velocidade {proxima.velocidade} libera {proxima.nome}`, nil, nil, nil, false
	end
	return "Cace os Lendários e complete a coleção!", nil, nil, nil, false
end

local alvo: Vector3? = nil
function Guia.apontar(ponto: Vector3?)
	alvo = ponto
end

function Guia.iniciar()
	local pasta = Instance.new("Folder")
	pasta.Name = "Setas"
	pasta.Parent = workspace
	local pecas: { BasePart } = {}
	for i = 1, SETAS * 2 do
		local p = Instance.new("Part")
		p.Size = Vector3.new(0.7, 0.2, 2.2)
		p.Color = Color3.fromRGB(255, 214, 70)
		p.Material = Enum.Material.Neon
		p.Anchored = true
		p.CanCollide = false
		p.CanQuery = false
		p.CanTouch = false
		p.CastShadow = false
		p.CFrame = LONGE
		p.Parent = pasta
		pecas[i] = p
	end
	local lugares = table.create(#pecas, LONGE)
	local escondidas = true
	RunService.Heartbeat:Connect(function()
		local de = alvo and minhaPosicao()
		local plano = if de and alvo then (alvo - de) * Vector3.new(1, 0, 1) else Vector3.zero
		local distancia = plano.Magnitude
		if distancia < 7 then
			if not escondidas then
				escondidas = true
				for i in lugares do
					lugares[i] = LONGE
				end
				workspace:BulkMoveTo(pecas, lugares, Enum.BulkMoveMode.FireCFrameChanged)
			end
			return
		end
		escondidas = false
		local rumo = plano.Unit
		local inicio = Vector3.new((de :: Vector3).X, 0.9, (de :: Vector3).Z)
		local anda = os.clock() * 7 % ESPACO
		for i = 1, SETAS do
			local d = 2 + (i - 1) * ESPACO + anda
			local meio = if d < distancia - 2 then CFrame.lookAt(inicio + rumo * d, inicio + rumo * (d + 1)) else LONGE
			-- duas tábuas em V fazem a seta
			lugares[i * 2 - 1] = meio * CFrame.new(-0.65, 0, 0) * CFrame.Angles(0, -0.75, 0)
			lugares[i * 2] = meio * CFrame.new(0.65, 0, 0) * CFrame.Angles(0, 0.75, 0)
		end
		workspace:BulkMoveTo(pecas, lugares, Enum.BulkMoveMode.FireCFrameChanged)
	end)
end

return Guia
