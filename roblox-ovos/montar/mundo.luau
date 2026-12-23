-- Monta rua, 8 bases e 6 zonas. Tudo ancorado, sem sombra e com poucas peças.
local roblox = require("@lune/roblox")
local Pecas = require("./pecas")
local CFrame, Vector3, Color3, Enum = roblox.CFrame, roblox.Vector3, roblox.Color3, roblox.Enum
local cor, M, V, peca, criar = Color3.fromRGB, Enum.Material, Vector3.new, Pecas.peca, Pecas.criar
local rad = math.rad
local ENFEITE = { CanCollide = false, CanTouch = false, CanQuery = false }
local DEITADO = CFrame.Angles(0, 0, rad(90))
local PERSISTENTE = Enum.ModelStreamingMode.Persistent

local semente = 11
local function sorte(a: number, b: number): number
	semente = (semente * 16807) % 2147483647
	return a + (b - a) * (semente / 2147483647)
end

local CORES_BASE = { cor(255, 96, 96), cor(80, 160, 255), cor(255, 190, 60), cor(120, 220, 110), cor(200, 120, 255), cor(255, 130, 200), cor(70, 220, 220), cor(255, 145, 70) }

local function base(pasta, Mapa, Config, numero: number)
	local lugar = Mapa.base(numero)
	local c = CORES_BASE[numero]
	local claro = c:Lerp(Color3.new(1, 1, 1), 0.55)
	local m = criar("Model", "Base" .. numero, pasta, { ModelStreamingMode = Enum.ModelStreamingMode.Atomic })
	local l = Config.Mapa.LadoBase
	m.PrimaryPart = peca(m, "Piso", "Bloco", V(l, 1, l), lugar * CFrame.new(0, 0, 0), claro)
	peca(m, "Corredor", "Bloco", V(12, 0.2, l - 8), lugar * CFrame.new(0, 0.6, 3), c, nil, ENFEITE)
	for _, lado in { -1, 1 } do
		peca(m, "Parede", "Bloco", V(1.5, 9, l), lugar * CFrame.new(lado * (l / 2 - 0.7), 5, 0), c)
		peca(m, "Topo", "Bloco", V(2.2, 1, l + 1), lugar * CFrame.new(lado * (l / 2 - 0.7), 9.8, 0), Color3.new(1, 1, 1), nil, ENFEITE)
		peca(m, "Frente", "Bloco", V(18, 9, 1.5), lugar * CFrame.new(lado * 16.5, 5, -l / 2 + 0.7), c)
		peca(m, "Poste", "Bloco", V(2.4, 14, 2.4), lugar * CFrame.new(lado * 8.4, 7, -l / 2), Color3.new(1, 1, 1))
	end
	peca(m, "Fundo", "Bloco", V(l, 14, 1.5), lugar * CFrame.new(0, 7.5, l / 2 - 0.7), c)
	local placa = peca(m, "Placa", "Bloco", V(20, 6, 1.6), lugar * CFrame.new(0, 16, -l / 2), cor(24, 28, 48))
	Pecas.placa(placa, "Front", "BASE LIVRE", Color3.new(1, 1, 1), cor(24, 28, 48), 20)
	for vaga = 1, Config.VagasMaximo do
		local v = Mapa.vaga(numero, vaga)
		local p = peca(m, "Vaga" .. vaga, "Bloco", V(6, 0.6, 6), v * CFrame.new(0, -0.4, 0), Color3.new(1, 1, 1))
		p:SetAttribute("Vaga", vaga)
	end
	local tapete = peca(m, "Tapete", "Bloco", V(11, 0.4, 7), CFrame.new(Mapa.tapete(numero)) * lugar.Rotation * CFrame.Angles(0, math.pi, 0), cor(60, 220, 110), M.Neon, { CanCollide = false })
	Pecas.placa(tapete, "Top", "$0", Color3.new(1, 1, 1), cor(38, 170, 84), 20)
	peca(m, "Pedestal", "Bloco", V(3, 2.6, 3), CFrame.new(Mapa.botao(numero) - V(0, 1.6, 0)) * lugar.Rotation, cor(70, 78, 100))
	local botao = peca(m, "Trancar", "Bloco", V(2.4, 0.8, 2.4), CFrame.new(Mapa.botao(numero)) * lugar.Rotation, cor(235, 50, 60), M.Neon)
	Pecas.prompt(botao, "Trancar", "Trancar base", "Escudo", "E", { MaxActivationDistance = 9 })
	peca(m, "Escudo", "Bloco", V(14.4, 13, 1), lugar * CFrame.new(0, 7, -l / 2), cor(90, 200, 255), M.ForceField, { Transparency = 1, CanCollide = false, CanQuery = false })
end

local function enfeite(m, zona, p, t)
	local id = zona.id
	local giro = CFrame.Angles(0, sorte(0, 6), 0)
	local c = CFrame.new(p) * giro
	if id == "Floresta" then
		peca(m, "Tronco", "Bloco", V(2.4, 11, 2.4) * t, c * CFrame.new(0, 5 * t, 0), cor(120, 80, 52))
		peca(m, "Copa", "Bloco", V(10, 7, 10) * t, c * CFrame.new(0, 13 * t, 0), cor(64, 158, 72), nil, ENFEITE)
		peca(m, "Copa", "Bloco", V(6.5, 5, 6.5) * t, c * CFrame.new(0, 18 * t, 0) * CFrame.Angles(0, 0.7, 0), cor(96, 190, 84), nil, ENFEITE)
	elseif id == "Deserto" then
		peca(m, "Cacto", "Bloco", V(3, 12, 3) * t, c * CFrame.new(0, 6 * t, 0), cor(70, 160, 90))
		peca(m, "Braco", "Bloco", V(6, 2, 2) * t, c * CFrame.new(3 * t, 7 * t, 0), cor(70, 160, 90), nil, ENFEITE)
		peca(m, "Braco", "Bloco", V(2, 5, 2) * t, c * CFrame.new(6 * t, 9 * t, 0), cor(70, 160, 90), nil, ENFEITE)
	elseif id == "Gelo" then
		peca(m, "Gelo", "Bloco", V(6, 13, 5) * t, c * CFrame.new(0, 5 * t, 0) * CFrame.Angles(0.2, 0, 0.25), cor(150, 215, 255), nil, { Transparency = 0.15 })
		peca(m, "Gelo", "Bloco", V(4, 8, 4) * t, c * CFrame.new(4 * t, 3 * t, 1) * CFrame.Angles(-0.2, 0.5, -0.4), cor(205, 238, 255), nil, ENFEITE)
	elseif id == "Doce" then
		peca(m, "Palito", "Bloco", V(1.2, 12, 1.2) * t, c * CFrame.new(0, 6 * t, 0), Color3.new(1, 1, 1))
		peca(m, "Pirulito", "Cilindro", V(2, 10, 10) * t, c * CFrame.new(0, 15 * t, 0), if sorte(0, 1) > 0.5 then cor(255, 90, 140) else cor(140, 110, 255), nil, ENFEITE)
		peca(m, "Miolo", "Cilindro", V(2.4, 5, 5) * t, c * CFrame.new(0, 15 * t, 0), cor(255, 245, 200), nil, ENFEITE)
	elseif id == "Vulcao" then
		peca(m, "Rocha", "Bloco", V(9, 12, 8) * t, c * CFrame.new(0, 4 * t, 0) * CFrame.Angles(0.3, 0, 0.2), cor(62, 50, 58))
		peca(m, "Lava", "Bloco", V(2, 12.4, 8.4) * t, c * CFrame.new(0, 4 * t, 0) * CFrame.Angles(0.3, 0, 0.2), cor(255, 110, 40), M.Neon, ENFEITE)
	else
		peca(m, "Cristal", "Bloco", V(4, 14, 4) * t, c * CFrame.new(0, 6 * t, 0) * CFrame.Angles(0.25, 0.4, 0.2), cor(170, 110, 255), M.Neon)
		peca(m, "Cristal", "Bloco", V(2.6, 8, 2.6) * t, c * CFrame.new(3 * t, 3 * t, 1) * CFrame.Angles(-0.2, 0.2, -0.5), cor(90, 220, 255), M.Neon, ENFEITE)
	end
end

return function(Config, Mapa, Bichos, workspace)
	local medidas = Config.Mapa
	local largura, fundo, inicio = medidas.MeiaLargura * 2 + 8, medidas.FundoZona, medidas.InicioZonas
	local comprimento = 4 * medidas.EntreBases + 32

	-- Rua e gramado das bases
	local rua = criar("Model", "Rua", workspace, { ModelStreamingMode = PERSISTENTE })
	rua.PrimaryPart = peca(rua, "Gramado", "Bloco", V(largura + 60, 4, comprimento), CFrame.new(0, -2.4, inicio + comprimento / 2), cor(126, 206, 104))
	peca(rua, "Asfalto", "Bloco", V(44, 0.4, comprimento), CFrame.new(0, -0.3, inicio + comprimento / 2), cor(96, 104, 128))
	for i = 0, 9 do
		peca(rua, "Faixa", "Bloco", V(2, 0.1, 12), CFrame.new(0, -0.05, inicio + 16 + i * 27), cor(255, 226, 120), nil, ENFEITE)
	end
	for _, lado in { -1, 1 } do
		peca(rua, "Muro", "Bloco", V(3, 16, comprimento), CFrame.new(lado * (largura / 2 + 28), 6, inicio + comprimento / 2), cor(92, 176, 90))
	end
	peca(rua, "MuroFim", "Bloco", V(largura + 60, 16, 3), CFrame.new(0, 6, inicio + comprimento), cor(92, 176, 90))
	criar("SpawnLocation", "Nascer", rua, {
		Size = V(12, 0.4, 12), CFrame = CFrame.new(0, 0.1, 4), Anchored = true, Neutral = true, Duration = 0, Color = cor(255, 226, 120), CastShadow = false,
		Material = M.SmoothPlastic, TopSurface = Enum.SurfaceType.Smooth, BottomSurface = Enum.SurfaceType.Smooth,
	})
	-- Portal com o nome do jogo
	for _, x in { -26, 26 } do
		peca(rua, "Pilar", "Bloco", V(5, 26, 5), CFrame.new(x, 13, inicio + 3), cor(255, 150, 60))
	end
	local letreiro = peca(rua, "Letreiro", "Bloco", V(60, 11, 4), CFrame.new(0, 29, inicio + 3), cor(255, 190, 60))
	Pecas.placa(letreiro, "Back", string.upper(Config.NomeDoJogo), Color3.new(1, 1, 1), cor(235, 80, 90), 16)
	for i, x in { -34, 34 } do
		peca(rua, "OvoGigante", "Bola", V(14, 14, 14), CFrame.new(x, 6, inicio + 4), if i == 1 then cor(255, 140, 190) else cor(130, 210, 255))
	end

	local bases = criar("Folder", "Bases", workspace)
	for numero = 1, medidas.Bases do
		base(bases, Mapa, Config, numero)
	end

	local zonas = criar("Folder", "Zonas", workspace)
	local guardioes = criar("Folder", "Guardioes", workspace)
	for numero, zona in Config.Zonas do
		local centro = Mapa.centroDaZona(numero)
		local m = criar("Model", zona.id, zonas, { ModelStreamingMode = Enum.ModelStreamingMode.Default })
		m.PrimaryPart = peca(m, "Chao", "Bloco", V(largura + 24, 4, fundo), CFrame.new(centro - V(0, 2, 0)), zona.chao)
		for _ = 1, 5 do
			local d = sorte(18, 40)
			peca(m, "Mancha", "Cilindro", V(0.3, d, d), CFrame.new(centro + V(sorte(-62, 62), 0.02, sorte(-52, 52))) * DEITADO, zona.chao2, nil, ENFEITE)
		end
		for _, lado in { -1, 1 } do
			peca(m, "Muro", "Bloco", V(14, 26, fundo), CFrame.new(centro + V(lado * (largura / 2 + 6), 9, 0)), zona.chao2)
			peca(m, "MuroTopo", "Bloco", V(20, 16, fundo * 0.55), CFrame.new(centro + V(lado * (largura / 2 + 12), 22, sorte(-20, 20))), zona.chao, nil, ENFEITE)
		end
		for i = 1, 8 do
			local lado = if i % 2 == 0 then 1 else -1
			enfeite(m, zona, centro + V(lado * sorte(68, 78), 0, -62 + i * 15), sorte(0.8, 1.25))
		end
		for i = 1, Config.OvosPorZona do
			local p = Mapa.ninho(numero, i)
			peca(m, "Ninho", "Cilindro", V(1, 9, 9), CFrame.new(p + V(0, 0.4, 0)) * DEITADO, if Mapa.ninhoDourado(i) then cor(255, 190, 40) else cor(150, 108, 66), if Mapa.ninhoDourado(i) then M.Neon else nil, { CanCollide = false })
			peca(m, "NinhoDentro", "Cilindro", V(1.1, 6.5, 6.5), CFrame.new(p + V(0, 0.4, 0)) * DEITADO, if Mapa.ninhoDourado(i) then cor(255, 240, 150) else cor(214, 176, 110), nil, ENFEITE)
		end
		-- Portão com nome e velocidade mínima
		local z = centro.Z + fundo / 2
		peca(m, "Linha", "Bloco", V(largura, 0.3, 2), CFrame.new(0, 0.1, z), Color3.new(1, 1, 1), M.Neon, ENFEITE)
		if numero > 1 then
			for _, x in { -30, 30 } do
				peca(m, "Pilar", "Bloco", V(4, 22, 4), CFrame.new(x, 11, z), zona.chao2)
			end
			local placa = peca(m, "Portao", "Bloco", V(64, 8, 3), CFrame.new(0, 24, z), zona.pinta)
			Pecas.placa(placa, "Back", `{zona.icone} {string.upper(zona.nome)}   👟 {zona.velocidade}`, Color3.new(1, 1, 1), cor(24, 28, 48), 14)
		end
		local casa = Mapa.casaDoGuardiao(numero)
		peca(m, "Toca", "Cilindro", V(0.4, 20, 20), CFrame.new(casa + V(0, 0.1, 0)) * DEITADO, zona.chao2:Lerp(Color3.new(0, 0, 0), 0.35), nil, ENFEITE)
		local g = Bichos.guardiao(zona)
		g.Name = zona.id
		g.ModelStreamingMode = PERSISTENTE
		g:PivotTo(CFrame.new(casa) * CFrame.Angles(0, math.pi, 0) * CFrame.new(0, g.PrimaryPart.CFrame.Position.Y, 0))
		g.Parent = guardioes
	end
	local ultimo = Mapa.centroDaZona(#Config.Zonas)
	peca(zonas, "FimDoMundo", "Bloco", V(largura + 30, 40, 6), CFrame.new(ultimo + V(0, 16, -fundo / 2 - 3)), cor(40, 30, 90))
end
