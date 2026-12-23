-- ReplicatedStorage > Bichos
-- Monta bichos e guardiões com poucas peças (leve pro celular). Frente = -Z, pés em Y = 0.

local Config = require(script.Parent:WaitForChild("Config"))
local Mapa = require(script.Parent:WaitForChild("Mapa"))
local Bichos = {}

local PRETO = Color3.fromRGB(24, 24, 32)
local BOLA, BLOCO = Enum.PartType.Ball, Enum.PartType.Block
local V = Vector3.new

local function montar(nome: string, partes: { string }, cor: Color3, cor2: Color3, t: number, mutacao: string?): Model
	local m = Instance.new("Model")
	m.Name = nome
	local numero = 0
	local function peca(forma: Enum.PartType, tamanho: Vector3, onde: CFrame, c: Color3): Part
		numero += 1
		local p = Instance.new("Part")
		p.Shape = forma
		p.Size = tamanho * t
		p.CFrame = CFrame.new(onde.Position * t) * onde.Rotation
		p.Color = if mutacao == "ArcoIris" and c ~= PRETO then Color3.fromHSV(numero * 0.13 % 1, 0.65, 1)
			elseif mutacao and c ~= PRETO then (if c == cor then Config.Mutacoes[mutacao].cor else Config.Mutacoes[mutacao].cor:Lerp(Color3.new(1, 1, 1), 0.45))
			else c
		p.Material = if mutacao and c == cor then Enum.Material.Neon else Enum.Material.SmoothPlastic
		p.Anchored = true
		p.CanCollide = false
		p.CanTouch = false
		p.CanQuery = false
		p.CastShadow = false
		p.Massless = true
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		p.Parent = m
		return p
	end
	local corpo = peca(BLOCO, V(2.6, 2.2, 2.8), CFrame.new(0, 1.7, 0.4), cor)
	corpo.Name = "Corpo"
	m.PrimaryPart = corpo
	peca(BLOCO, V(2.8, 0.7, 3), CFrame.new(0, 0.35, 0.4), cor2) -- patinhas
	peca(BLOCO, V(3, 2.6, 2.6), CFrame.new(0, 3.7, -0.7), cor) -- cabeça
	peca(BLOCO, V(1.6, 0.9, 0.4), CFrame.new(0, 3.1, -2.1), cor2) -- focinho
	peca(BLOCO, V(0.5, 0.8, 0.2), CFrame.new(-0.85, 4.1, -2.02), PRETO)
	peca(BLOCO, V(0.5, 0.8, 0.2), CFrame.new(0.85, 4.1, -2.02), PRETO)
	for _, parte in partes do
		for _, lado in { -1, 1 } do
			if parte == "orelhas" then
				peca(BLOCO, V(0.9, 1.1, 0.5), CFrame.new(lado * 1.1, 5.4, -0.7), cor2)
			elseif parte == "orelhonas" then
				peca(BLOCO, V(0.7, 2.6, 0.5), CFrame.new(lado * 0.8, 6.1, -0.5) * CFrame.Angles(0, 0, -lado * 0.15), cor2)
			elseif parte == "chifres" then
				peca(BLOCO, V(0.45, 1.9, 0.45), CFrame.new(lado * 1.4, 5.6, -0.7) * CFrame.Angles(0, 0, -lado * 0.5), cor2)
			elseif parte == "asas" then
				peca(BLOCO, V(2.4, 1.8, 0.3), CFrame.new(lado * 2.3, 2.9, 0.9) * CFrame.Angles(0, -lado * 0.4, lado * 0.4), cor2)
			elseif parte == "antenas" then
				peca(BLOCO, V(0.2, 1.4, 0.2), CFrame.new(lado * 0.8, 5.6, -0.7), PRETO)
				peca(BOLA, V(0.8, 0.8, 0.8), CFrame.new(lado * 0.8, 6.5, -0.7), cor2)
			end
		end
		if parte == "cauda" then
			peca(BLOCO, V(0.9, 0.9, 2.2), CFrame.new(0, 2.4, 2.6) * CFrame.Angles(0.6, 0, 0), cor2)
		elseif parte == "chifre" then
			peca(BLOCO, V(0.6, 1.8, 0.6), CFrame.new(0, 5.8, -1.2) * CFrame.Angles(-0.3, 0.8, 0), cor2)
		elseif parte == "casco" then
			peca(BOLA, V(3.4, 3.4, 3.4), CFrame.new(0, 2.6, 1.2), cor2)
		elseif parte == "espinhos" then
			for i = 0, 2 do
				peca(BLOCO, V(0.4, 1, 0.8), CFrame.new(0, 3.2 - i * 0.1, 0.9 + i * 0.7) * CFrame.Angles(0.7, 0, 0), cor2)
			end
		elseif parte == "bico" then
			peca(BLOCO, V(0.9, 0.5, 1), CFrame.new(0, 3.3, -2.5), Color3.fromRGB(255, 170, 40))
		elseif parte == "coroa" then
			peca(BLOCO, V(2, 0.6, 2), CFrame.new(0, 5.3, -0.7), Color3.fromRGB(255, 205, 70))
			peca(BLOCO, V(0.5, 1, 0.5), CFrame.new(0, 5.8, -1.5), Color3.fromRGB(255, 205, 70))
		elseif parte == "tromba" then
			peca(BLOCO, V(0.8, 2.2, 0.8), CFrame.new(0, 2.5, -2.5) * CFrame.Angles(0.3, 0, 0), cor)
		elseif parte == "juba" then
			peca(BLOCO, V(4, 3.6, 1), CFrame.new(0, 3.7, 0.5), cor2)
		end
	end
	return m
end

function Bichos.criar(id: string, mutacao: string?): Model
	local b = Mapa.PorId[id]
	return montar(id, b.partes, b.cor, b.cor2, 0.72 * Config.Raridades[b.raridade].tamanho, mutacao)
end

function Bichos.guardiao(zona): Model
	local g = zona.guardiao
	return montar(g.nome, g.partes, g.cor, g.cor2, 2.7, nil)
end

return Bichos
