-- Monta os 10 modelos de nave. Frente = -Z. O chão da nave (Raiz) fica em Y = 0 e o solo em Y = -4.6.
local roblox = require("@lune/roblox")
local Pecas = require("./pecas")
local Instance, CFrame, Vector3, Color3, Enum = roblox.Instance, roblox.CFrame, roblox.Vector3, roblox.Color3, roblox.Enum
local cor, M, V, peca = Color3.fromRGB, Enum.Material, Vector3.new, Pecas.peca
local rad = math.rad

local ESTILOS = {
	Pioneira = { corpo = cor(178, 172, 160), detalhe = cor(196, 106, 48), neon = cor(255, 170, 70), asa = "curta", motores = 1, barbatanas = 1, nariz = 6 },
	Cometa = { corpo = cor(232, 238, 246), detalhe = cor(40, 120, 230), neon = cor(80, 200, 255), asa = "delta", motores = 2, barbatanas = 1, nariz = 9 },
	Falcao = { corpo = cor(70, 78, 96), detalhe = cor(240, 200, 70), neon = cor(255, 230, 110), asa = "x", motores = 2, barbatanas = 0, nariz = 10 },
	Nebulosa = { corpo = cor(92, 60, 150), detalhe = cor(230, 120, 220), neon = cor(255, 130, 240), asa = "anel", motores = 2, barbatanas = 1, nariz = 8 },
	Tita = { corpo = cor(70, 84, 74), detalhe = cor(214, 120, 40), neon = cor(255, 140, 40), asa = "pesada", motores = 4, barbatanas = 2, nariz = 7 },
	Singularidade = { corpo = cor(20, 20, 32), detalhe = cor(130, 90, 255), neon = cor(150, 110, 255), asa = "anelduplo", motores = 4, barbatanas = 2, nariz = 11 },
	Relampago = { corpo = cor(250, 214, 40), detalhe = cor(30, 30, 40), neon = cor(255, 255, 140), asa = "raio", motores = 2, barbatanas = 2, nariz = 13 },
	Dragao = { corpo = cor(150, 24, 34), detalhe = cor(255, 180, 50), neon = cor(255, 100, 30), asa = "dragao", motores = 2, barbatanas = 0, nariz = 9 },
	Fantasma = { corpo = cor(34, 44, 58), detalhe = cor(120, 255, 220), neon = cor(120, 255, 220), asa = "furtiva", motores = 2, barbatanas = 2, nariz = 12 },
	Leviata = { corpo = cor(16, 60, 84), detalhe = cor(255, 214, 110), neon = cor(60, 255, 230), asa = "leviata", motores = 4, barbatanas = 1, nariz = 12 },
}

local ENFEITE = { CanCollide = false, CanTouch = false, CanQuery = false }

local function asas(m, e)
	local a = e.asa
	for _, lado in { -1, 1 } do
		local function placa(nome, x, y, z, sx, sy, sz, giroY, giroZ, c, mat)
			peca(m, nome, "Bloco", V(sx, sy, sz), CFrame.new(x * lado, y, z) * CFrame.Angles(0, rad((giroY or 0) * lado), rad((giroZ or 0) * lado)), c or e.corpo, mat, ENFEITE)
		end
		-- cunha deitada: a ponta fina aponta pra fora
		local function ponta(nome, x, y, z, comprimento, grossura, fundo, giroY, c, mat)
			peca(m, nome, "Cunha", V(grossura, fundo, comprimento), CFrame.new(x * lado, y, z) * CFrame.Angles(0, rad(-90 * lado + (giroY or 0) * lado), 0) * CFrame.Angles(0, 0, rad(90 * lado)), c or e.corpo, mat, ENFEITE)
		end
		if a == "curta" then
			placa("Asa", 11, 2, 4, 8, 0.8, 9, 0, 0)
			placa("Ponta", 15.2, 2, 4, 1, 3, 10, 0, 0, e.detalhe)
		elseif a == "delta" then
			ponta("Asa", 15, 2, 4, 15, 0.8, 16, 0)
			ponta("Faixa", 15, 2.2, 7, 14, 0.8, 4, 0, e.neon, M.Neon)
		elseif a == "x" then
			for _, giro in { 18, -18 } do
				local s = math.sign(giro)
				placa("Asa", 14, 4.5 + s * 3, 6, 15, 0.7, 7, 0, giro)
				placa("Canhao", 21.4, 4.5 + s * 5.2, 2, 1, 1, 14, 0, 0, e.detalhe)
			end
		elseif a == "anel" or a == "anelduplo" then
			placa("Asa", 10, 4.5, 4, 6, 1, 6, 0, 0, e.detalhe)
			for volta = 0, (if a == "anelduplo" then 1 else 0) do
				for i = 0, 5 do
					local ang = rad(-75 + i * 30)
					local raio = 13 + volta * 4
					local p = CFrame.new(0, 4.5, 4 - volta * 9) * CFrame.Angles(0, 0, ang * lado)
						* CFrame.new(raio * lado, 0, 0)
					peca(m, "Anel", "Bloco", V(1, raio * 0.55, 3 - volta), p, if (i + volta) % 2 == 0 then e.corpo else e.neon, if (i + volta) % 2 == 0 then nil else M.Neon, ENFEITE)
				end
			end
		elseif a == "pesada" then
			placa("Asa", 13, 3, 5, 12, 2.4, 14)
			placa("Carga", 17, 3, 3, 6, 6, 18, 0, 0, e.detalhe)
			placa("Luz", 20.1, 3, 3, 0.4, 1, 16, 0, 0, e.neon, M.Neon)
		elseif a == "raio" then
			placa("Asa", 12, 3, 5, 12, 0.7, 6, -30)
			placa("Asa", 19, 3, 5, 12, 0.7, 4, 35, 0, e.detalhe)
			placa("Faixa", 24, 3, 6, 8, 0.8, 1.6, -30, 0, e.neon, M.Neon)
		elseif a == "dragao" then
			ponta("Asa", 17, 6, 3, 20, 0.8, 13, 12)
			ponta("Garra", 14, 6.3, -2, 14, 1, 3, 18, e.detalhe)
			ponta("Garra", 15, 6.3, 8, 15, 1, 3, 26, e.neon, M.Neon)
			placa("Chifre", 5, 10.5, -11, 1, 1, 9, 14, 0, e.detalhe)
		elseif a == "furtiva" then
			ponta("Asa", 18, 1.5, 6, 22, 0.8, 20, 10)
			ponta("Fio", 17, 1.8, 12, 18, 0.8, 3, 10, e.neon, M.Neon)
		elseif a == "leviata" then
			ponta("Asa", 18, 3, 6, 22, 1.2, 16, 14)
			ponta("Barbatana", 13, 8, 9, 13, 0.8, 9, 24, e.detalhe)
			ponta("Luz", 18, 3.5, 11, 20, 1, 2, 14, e.neon, M.Neon)
			placa("Presa", 5.5, 1, -20, 1.2, 1.2, 12, 8, 0, e.detalhe)
		end
	end
end

local function montar(dados, e)
	local m = Instance.new("Model")
	m.Name = dados.id
	local raiz = peca(m, "Raiz", "Bloco", V(14, 1, 26), CFrame.new(0, 0, 0), cor(52, 58, 72), M.Metal)
	m.PrimaryPart = raiz

	-- Casco com salão por dentro
	for _, lado in { -1, 1 } do
		peca(m, "Parede", "Bloco", V(1, 4, 26), CFrame.new(7 * lado, 2.5, 0), e.corpo)
		peca(m, "Janela", "Bloco", V(0.6, 2.5, 22), CFrame.new(7 * lado, 5.75, 0), cor(150, 215, 255), M.SmoothPlastic, { Transparency = 0.55 })
		peca(m, "Parede", "Bloco", V(1, 2.5, 26), CFrame.new(7 * lado, 8.25, 0), e.corpo)
		peca(m, "Coluna", "Bloco", V(1, 2.5, 2), CFrame.new(7 * lado, 5.75, 12), e.corpo)
		peca(m, "Coluna", "Bloco", V(1, 2.5, 2), CFrame.new(7 * lado, 5.75, -12), e.corpo)
		peca(m, "Listra", "Bloco", V(0.3, 0.6, 26.2), CFrame.new(7.55 * lado, 3.6, 0), e.neon, M.Neon, ENFEITE)
		peca(m, "Perna", "Bloco", V(1.4, 4.2, 3), CFrame.new(5.5 * lado, -2.5, -7), e.detalhe, nil, ENFEITE)
		peca(m, "Perna", "Bloco", V(1.4, 4.2, 3), CFrame.new(5.5 * lado, -2.5, 8), e.detalhe, nil, ENFEITE)
	end
	peca(m, "Teto", "Bloco", V(15, 1, 26), CFrame.new(0, 10, 0), e.corpo)
	peca(m, "TetoFaixa", "Bloco", V(5, 0.6, 26.4), CFrame.new(0, 10.6, 0), e.detalhe, nil, ENFEITE)
	peca(m, "LuzTeto", "Bloco", V(1, 0.2, 20), CFrame.new(0, 9.45, 0), cor(235, 245, 255), M.Neon, ENFEITE)
	-- Vidro da cabine e bico
	peca(m, "Vidro", "Cunha", V(13, 6, e.nariz), CFrame.new(0, 6.56, -13 - e.nariz / 2), cor(120, 205, 255), M.SmoothPlastic, { Transparency = 0.45 })
	peca(m, "Bico", "Bloco", V(13.6, 3.5, e.nariz), CFrame.new(0, 1.75, -13 - e.nariz / 2), e.corpo)
	peca(m, "Ponta", "Cunha", V(13.6, 3.5, e.nariz * 0.7), CFrame.new(0, 1.75, -13 - e.nariz * 1.35), e.detalhe)
	-- Rampa de trás
	peca(m, "Rampa", "Bloco", V(9, 0.6, 11), CFrame.new(0, -2.05, 17.9) * CFrame.Angles(rad(24.5), 0, 0), cor(90, 98, 114), M.Metal)

	-- Assento do piloto e painel
	local assento = Pecas.criar("Seat", "Assento", m, {
		Size = V(3, 0.8, 3), CFrame = CFrame.new(0, 1.8, -8.5), Color = e.detalhe, Anchored = true, CanTouch = false, CastShadow = false,
		TopSurface = Enum.SurfaceType.Smooth, BottomSurface = Enum.SurfaceType.Smooth,
	})
	peca(m, "Encosto", "Bloco", V(3, 3.5, 0.6), CFrame.new(0, 3.6, -6.8), e.detalhe, nil, ENFEITE)
	peca(m, "Painel", "Bloco", V(8, 2.4, 1.6), CFrame.new(0, 1.7, -12), cor(28, 32, 46))
	peca(m, "PainelLuz", "Bloco", V(7, 0.3, 1.2), CFrame.new(0, 3, -12), e.neon, M.Neon, ENFEITE)
	Pecas.prompt(assento, "Pilotar", "Pilotar", "Nave", "E", { MaxActivationDistance = 8 })

	-- Assentos de carona (lado direito)
	for i = 0, 1 do
		Pecas.criar("Seat", "Carona", m, {
			Size = V(2.4, 0.8, 2.4), CFrame = CFrame.new(5, 1.4, -2 + i * 4) * CFrame.Angles(0, rad(90), 0), Color = cor(70, 78, 96), Anchored = true, CastShadow = false,
			TopSurface = Enum.SurfaceType.Smooth, BottomSurface = Enum.SurfaceType.Smooth,
		})
	end

	-- MÁQUINA DE VENDER (lado esquerdo)
	local maquina = peca(m, "Maquina", "Bloco", V(2.6, 3, 5), CFrame.new(-5.2, 2, 0), cor(44, 52, 70), M.Metal)
	peca(m, "Funil", "Bloco", V(2.2, 0.4, 4.4), CFrame.new(-5.2, 3.6, 0), cor(255, 196, 60), M.Neon, ENFEITE)
	Pecas.prompt(maquina, "Depositar", "Colocar minérios", "Máquina", "E", { MaxActivationDistance = 7 })
	local tela = peca(m, "Tela", "Bloco", V(0.4, 3.4, 5.6), CFrame.new(-6.2, 6, 0), cor(8, 12, 28), nil, ENFEITE)
	Pecas.placa(tela, "Right", "MÁQUINA VAZIA", cor(110, 255, 170), cor(8, 16, 26))
	peca(m, "Pedestal", "Bloco", V(2.2, 2.6, 2.6), CFrame.new(-5.2, 1.8, 5.6), cor(230, 190, 50))
	local botao = peca(m, "Botao", "Bloco", V(2, 0.6, 2.4), CFrame.new(-5.2, 3.3, 5.6), cor(230, 40, 50), M.Neon, { CanCollide = false })
	Pecas.placa(botao, "Top", "VENDER", cor(255, 255, 255), cor(210, 30, 40), 60)
	Pecas.criar("ClickDetector", "Clique", botao, { MaxActivationDistance = 14 })
	Pecas.prompt(botao, "Vender", "VENDER", "Minérios da máquina", "F", { MaxActivationDistance = 7 })
	local placaVender = peca(m, "PlacaVender", "Bloco", V(0.4, 2, 4), CFrame.new(-6.2, 6, 5.6), cor(210, 30, 40), nil, ENFEITE)
	Pecas.placa(placaVender, "Right", "VENDER", cor(255, 255, 255), cor(210, 30, 40))

	-- Motores
	local posicoes = if e.motores == 1 then { V(0, 12, 10) }
		elseif e.motores == 2 then { V(-9.3, 4, 10), V(9.3, 4, 10) }
		else { V(-9.3, 2.5, 10), V(9.3, 2.5, 10), V(-9.3, 7.5, 10), V(9.3, 7.5, 10) }
	for _, p in posicoes do
		local deitado = CFrame.Angles(0, rad(90), 0)
		peca(m, "Motor", "Cilindro", V(9, 4, 4), CFrame.new(p) * deitado, e.detalhe, nil, ENFEITE)
		peca(m, "Fogo", "Cilindro", V(0.8, 3.2, 3.2), CFrame.new(p + V(0, 0, 4.7)) * deitado, e.neon, M.Neon, ENFEITE)
	end
	for i = 1, e.barbatanas do
		local x = if e.barbatanas == 1 then 0 else (i * 2 - 3) * 5.5
		if not (e.motores == 1 and x == 0) then
			peca(m, "Barbatana", "Cunha", V(0.8, 7, 9), CFrame.new(x, 14, 8), e.detalhe, nil, ENFEITE)
		else
			peca(m, "Antena", "Bloco", V(0.4, 6, 0.4), CFrame.new(-4, 13, -4), e.detalhe, nil, ENFEITE)
		end
	end
	asas(m, e)

	-- Física do voo: desligada até alguém pilotar
	local ponto = Pecas.criar("Attachment", "PontoDeVoo", raiz, {})
	local empurrao = Pecas.criar("LinearVelocity", "Empurrao", raiz, {
		RelativeTo = Enum.ActuatorRelativeTo.World, ForceLimitsEnabled = false, Enabled = false,
	})
	empurrao.Attachment0 = ponto
	local giro = Pecas.criar("AlignOrientation", "Giro", raiz, {
		Mode = Enum.OrientationAlignmentMode.OneAttachment, MaxTorque = 1e9, Responsiveness = 14, Enabled = false,
	})
	giro.Attachment0 = ponto

	for _, p in m:GetDescendants() do
		if p:IsA("BasePart") then
			p.CollisionGroup = "Naves"
			if p ~= raiz then
				p.Massless = true
			end
		end
	end
	m.ModelStreamingMode = Enum.ModelStreamingMode.PersistentPerPlayer
	return m
end

return function(Config, pasta)
	for _, dados in Config.Naves do
		montar(dados, assert(ESTILOS[dados.id], "sem estilo: " .. dados.id)).Parent = pasta
	end
end
