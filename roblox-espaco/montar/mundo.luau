-- Monta estrelas, planetas, anéis, buraco negro e a estação. Poucas peças por astro pra rodar em celular fraco.
local roblox = require("@lune/roblox")
local Pecas = require("./pecas")
local Instance, CFrame, Vector3, Color3, Enum = roblox.Instance, roblox.CFrame, roblox.Vector3, roblox.Color3, roblox.Enum
local cor, M, V, peca, criar = Color3.fromRGB, Enum.Material, Vector3.new, Pecas.peca, Pecas.criar
local rad = math.rad
local ENFEITE = { CanCollide = false, CanTouch = false, CanQuery = false }
local PERSISTENTE = Enum.ModelStreamingMode.Persistent

-- sorteio que dá sempre o mesmo resultado
local semente = 7
local function sorte(a: number, b: number): number
	semente = (semente * 16807) % 2147483647
	return a + (b - a) * (semente / 2147483647)
end

local function comTransparencia(t: number)
	local p = table.clone(ENFEITE) :: any
	p.Transparency = t
	return p
end

local function planeta(pasta, p)
	local m = criar("Model", p.id, pasta, { ModelStreamingMode = PERSISTENTE })
	local c, r = p.centro, p.raio
	local bola = peca(m, "Bola", "Bola", V(r * 2, r * 2, r * 2), CFrame.new(c), p.cor, M.SmoothPlastic)
	m.PrimaryPart = bola
	if p.faixas then
		-- faixas de gigante gasoso
		for _, latitude in { -0.62, -0.36, -0.1, 0.16, 0.42 } do
			local y = r * latitude
			local alto = r * 0.085
			local fora = math.sqrt(r * r - (math.abs(y) - alto / 2) ^ 2) + 1
			peca(m, "Faixa", "Cilindro", V(alto, fora * 2, fora * 2), CFrame.new(c + V(0, y, 0)) * CFrame.Angles(0, 0, rad(90)), p.cor2, M.SmoothPlastic, ENFEITE)
		end
	else
		-- continentes e crateras: bolas menores que furam a superfície
		for i = 1, 7 do
			local y = sorte(-0.85, 0.5)
			local a = i * 2.4 + sorte(-0.5, 0.5)
			local h = math.sqrt(1 - y * y)
			local direcao = V(math.cos(a) * h, y, math.sin(a) * h)
			local menor = r * sorte(0.35, 0.62)
			peca(m, "Mancha", "Bola", V(menor * 2, menor * 2, menor * 2), CFrame.new(c + direcao * (r - menor + r * 0.022)), p.cor2, M.SmoothPlastic, ENFEITE)
		end
	end
	if p.ceu then
		peca(m, "Atmosfera", "Bola", V(r * 2.16, r * 2.16, r * 2.16), CFrame.new(c), p.ceu, M.SmoothPlastic, comTransparencia(0.86))
	end
	if p.aneis then
		local inclina = CFrame.new(c) * CFrame.Angles(rad(14), 0, rad(90 + 10))
		for i, raio in { 1.5, 1.85, 2.2 } do
			raio = math.min(raio * r, 1020)
			peca(m, "Anel", "Cilindro", V(6 - i * 1.6, raio * 2, raio * 2), inclina, if i == 2 then p.cor2 else p.aneis, M.SmoothPlastic, comTransparencia(0.45 + i * 0.12))
		end
	end
	m:SetAttribute("Nome", p.nome)
end

local function estacao(pasta, centro, Config)
	local m = criar("Model", "Estacao", pasta, { ModelStreamingMode = PERSISTENTE })
	local base = CFrame.new(centro)
	local claro, escuro, azul = cor(206, 214, 228), cor(56, 64, 84), cor(70, 200, 255)
	local deitado = CFrame.Angles(0, 0, rad(90))
	m.PrimaryPart = peca(m, "Chao", "Cilindro", V(6, 270, 270), base * CFrame.new(0, -3, 0) * deitado, cor(120, 130, 150), M.Metal)
	peca(m, "Piso", "Cilindro", V(0.4, 116, 116), base * CFrame.new(0, 0.1, 0) * deitado, claro)
	peca(m, "AroLuz", "Cilindro", V(5, 274, 274), base * CFrame.new(0, -3.2, 0) * deitado, azul, M.Neon, ENFEITE)
	peca(m, "Casco", "Cilindro", V(30, 120, 120), base * CFrame.new(0, -20, 0) * deitado, escuro, M.Metal, ENFEITE)
	peca(m, "Nucleo", "Cilindro", V(60, 30, 30), base * CFrame.new(0, -60, 0) * deitado, azul, M.Neon, ENFEITE)

	criar("SpawnLocation", "Nascer", m, {
		Size = V(16, 0.6, 16), CFrame = base * CFrame.new(0, 0.5, 16), Anchored = true, Neutral = true, Duration = 0, Color = azul,
		Material = M.SmoothPlastic, CastShadow = false, TopSurface = Enum.SurfaceType.Smooth, BottomSurface = Enum.SurfaceType.Smooth,
	})
	-- Portal central com o nome do jogo
	for _, x in { -17, 17 } do
		peca(m, "Pilar", "Bloco", V(3, 24, 3), base * CFrame.new(x, 12, -4), escuro)
		peca(m, "PilarLuz", "Bloco", V(0.6, 22, 3.2), base * CFrame.new(x, 12, -4), azul, M.Neon, ENFEITE)
	end
	local letreiro = peca(m, "Letreiro", "Bloco", V(44, 8, 3.6), base * CFrame.new(0, 24, -4), escuro)
	Pecas.placa(letreiro, "Back", string.upper(Config.NomeDoJogo), azul, cor(10, 14, 30), 20)
	Pecas.placa(letreiro, "Front", string.upper(Config.NomeDoJogo), azul, cor(10, 14, 30), 20)

	-- Quiosques que abrem as lojas
	local quiosques = {
		{ "Naves", "🚀 NAVES", "Loja de Naves", cor(60, 150, 255) },
		{ "Robux", "💎 PASSES E ROBUX", "Loja Robux", cor(255, 190, 50) },
		{ "Reliquias", "🏺 RELÍQUIAS", "Colecionador", cor(200, 110, 255) },
		{ "Melhorias", "🔧 MELHORIAS", "Oficina", cor(80, 230, 140) },
	}
	for i, q in quiosques do
		local lugar = base * CFrame.Angles(0, rad(45 + (i - 1) * 90), 0) * CFrame.new(0, 0, -44)
		peca(m, "Tablado", "Bloco", V(20, 1, 12), lugar * CFrame.new(0, 0.5, 0), escuro)
		local balcao = peca(m, "Balcao", "Bloco", V(16, 4, 3), lugar * CFrame.new(0, 3, 1), claro)
		peca(m, "BalcaoLuz", "Bloco", V(16.4, 0.4, 3.4), lugar * CFrame.new(0, 5, 1), q[4], M.Neon, ENFEITE)
		local fundo = peca(m, "Fundo", "Bloco", V(20, 13, 1), lugar * CFrame.new(0, 7.5, -4), cor(16, 20, 38))
		Pecas.placa(fundo, "Back", q[2], q[4], cor(12, 16, 32), 20)
		peca(m, "Teto", "Bloco", V(21, 0.8, 9), lugar * CFrame.new(0, 14.2, -0.5), q[4])
		local p = Pecas.prompt(balcao, "Abrir", "Abrir", q[3], "E", { MaxActivationDistance = 14 })
		p:SetAttribute("Janela", q[1])
	end

	-- 8 vagas de pouso
	local vagas = criar("Folder", "Vagas", m)
	for i = 0, 7 do
		local lugar = base * CFrame.Angles(0, rad(22.5 + i * 45), 0) * CFrame.new(0, 0.1, -98)
		local vaga = peca(vagas, "Vaga" .. (i + 1), "Cilindro", V(0.4, 48, 48), lugar * deitado, cor(40, 46, 62))
		vaga:SetAttribute("Giro", 22.5 + i * 45)
		peca(vagas, "Marca", "Cilindro", V(0.36, 51, 51), lugar * deitado, cor(255, 200, 60), M.Neon, ENFEITE)
	end
	-- Mureta em volta
	for i = 0, 23 do
		local lugar = base * CFrame.Angles(0, rad(i * 15), 0) * CFrame.new(0, 1.5, -133)
		peca(m, "Mureta", "Bloco", V(35, 3, 1), lugar, if i % 3 == 0 then azul else claro, if i % 3 == 0 then M.Neon else nil)
	end
end

return function(Config, Universo, workspace)
	local planetas = criar("Folder", "Planetas", workspace)
	for _, p in Universo.Planetas do
		planeta(planetas, p)
	end

	local astros = criar("Model", "Astros", workspace, { ModelStreamingMode = PERSISTENTE })
	for _, e in Universo.Estrelas do
		local d = e.raio * 2
		peca(astros, e.nome, "Bola", V(d, d, d), CFrame.new(e.centro), e.cor, M.Neon)
		peca(astros, "Brilho", "Bola", V(d * 1.18, d * 1.18, d * 1.18), CFrame.new(e.centro), e.cor, M.SmoothPlastic, comTransparencia(0.75))
	end
	for _, galaxia in Config.Galaxias do
		if galaxia.buracoNegro then
			local c = galaxia.buracoNegro
			peca(astros, "BuracoNegro", "Bola", V(500, 500, 500), CFrame.new(c), cor(0, 0, 0), M.SmoothPlastic, ENFEITE)
			for i, faixa in { { 1500, cor(120, 40, 200), 0.6 }, { 1180, cor(255, 120, 50), 0.35 }, { 860, cor(255, 225, 160), 0.1 } } do
				peca(astros, "Disco", "Cilindro", V(4 + i * 5, faixa[1], faixa[1]), CFrame.new(c) * CFrame.Angles(rad(22), 0, rad(100)), faixa[2], M.Neon, comTransparencia(faixa[3]))
			end
			peca(astros, "Lente", "Bola", V(560, 560, 560), CFrame.new(c), cor(255, 200, 140), M.Neon, comTransparencia(0.88))
		end
	end

	-- Enfeites de longe: braços espirais de estrelas e cinturão de asteroides. O modo leve do celular apaga isto.
	local enfeites = criar("Model", "Enfeites", workspace, { ModelStreamingMode = PERSISTENTE })
	for g, galaxia in Config.Galaxias do
		local meio = V(0, 0, 0)
		for _, s in galaxia.sistemas do
			meio += s.centro / #galaxia.sistemas
		end
		for i = 1, 26 do
			local giro = i * 0.32 + (i % 2) * math.pi + g
			local longe = 1200 + i * 190
			local t = sorte(26, 74)
			peca(enfeites, "Estrela", "Bola", V(t, t, t),
				CFrame.new(meio + V(math.cos(giro) * longe, -1900 + sorte(-160, 160), math.sin(giro) * longe)),
				if i % 3 == 0 then cor(255, 255, 255) else galaxia.cor, M.Neon, ENFEITE)
		end
	end
	local sol = Config.Galaxias[1].sistemas[1].centro
	for i = 1, 36 do
		local a = i / 36 * math.pi * 2
		local longe = 2350 + sorte(-90, 90)
		local t = sorte(14, 46)
		peca(enfeites, "Asteroide", "Bloco", V(t, t * 0.8, t * 1.2),
			CFrame.new(sol + V(math.cos(a) * longe, 420 + sorte(-60, 60), math.sin(a) * longe)) * CFrame.Angles(sorte(0, 6), sorte(0, 6), sorte(0, 6)),
			cor(120, 108, 98), M.Slate, ENFEITE)
	end

	estacao(workspace, Config.Estacao, Config)
end
