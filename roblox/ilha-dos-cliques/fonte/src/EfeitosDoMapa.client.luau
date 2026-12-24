-- StarterPlayer/StarterPlayerScripts/EfeitosDoMapa (LocalScript)
-- Só visual, roda em cada aparelho: água caindo, moedas girando, cristal flutuando e botão afundando.
local CollectionService = game:GetService("CollectionService")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")

workspace:WaitForChild("Mapa")
local QUADROS_POR_SEGUNDO = 30 -- baixe para 15 se quiser aliviar ainda mais

type Espuma = { peca: BasePart, inicio: CFrame, topo: number, altura: number, fase: number }
type Movel = { modelo: Model, inicio: CFrame, gira: number, sobe: number, fase: number }
local espumas: { Espuma } = {}
local moveis: { Movel } = {}

for _, peca in CollectionService:GetTagged("Espuma") do
	local topo, base = peca:GetAttribute("Topo"), peca:GetAttribute("Base")
	local meia = peca.Size.Y / 2
	table.insert(espumas, {
		peca = peca,
		inicio = peca.CFrame,
		topo = topo - meia,
		altura = math.max(1, topo - base - peca.Size.Y),
		fase = topo - meia - peca.Position.Y,
	})
end

local function movel(etiqueta: string, gira: number, sobe: number)
	for i, modelo in CollectionService:GetTagged(etiqueta) do
		table.insert(moveis, { modelo = modelo, inicio = modelo:GetPivot(), gira = gira, sobe = sobe, fase = i * 0.7 })
	end
end
movel("Girar", 1.8, 0.25)
movel("Flutuar", 0, 0.7)
movel("GirarDevagar", 0.6, 0.8)

local acumulado, tempo = 0, 0
RunService.Heartbeat:Connect(function(dt)
	acumulado += dt
	if acumulado < 1 / QUADROS_POR_SEGUNDO then
		return
	end
	tempo += acumulado
	acumulado = 0
	for _, e in espumas do
		local y = e.topo - (e.fase + tempo * 14) % e.altura
		e.peca.CFrame = e.inicio + Vector3.new(0, y - e.inicio.Position.Y, 0)
	end
	for _, m in moveis do
		local altura = math.sin(tempo * 2 + m.fase) * m.sobe
		m.modelo:PivotTo((m.inicio + Vector3.new(0, altura, 0)) * CFrame.Angles(0, tempo * m.gira + m.fase * math.sign(m.gira), 0))
	end
end)

local AFUNDAR = TweenInfo.new(0.06, Enum.EasingStyle.Quad, Enum.EasingDirection.Out, 0, true)
for _, botao in CollectionService:GetTagged("BotaoTreino") do
	local detector = botao:WaitForChild("ClickDetector")
	local solto = botao.CFrame
	detector.MouseClick:Connect(function()
		botao.CFrame = solto
		TweenService:Create(botao, AFUNDAR, { CFrame = solto - Vector3.new(0, 0.5, 0) }):Play()
	end)
end
