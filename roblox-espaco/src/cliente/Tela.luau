-- Cliente > Tela
-- Dinheiro, mochila, menu, dicas do que fazer, avisos e efeito do hipersalto.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Sessao = require(script.Parent:WaitForChild("Sessao"))
local Visual = require(script.Parent:WaitForChild("Visual"))
local Janelas = require(script.Parent:WaitForChild("Janelas"))

local criar, texto, C = Visual.criar, Visual.texto, Visual.Cores
local dim = UDim2.fromOffset
local eu = Players.LocalPlayer
local Tela = {}

local gui: ScreenGui
local escalas: { UIScale } = {}
local avisoAtual: Frame? = nil

local function novaEscala(): UIScale
	local e = criar("UIScale", {})
	table.insert(escalas, e)
	return e
end

local function ajustar()
	local tamanho = workspace.CurrentCamera.ViewportSize
	local valor = math.clamp(math.min(tamanho.X / 1000, tamanho.Y / 560), 0.72, 1.25)
	for _, e in escalas do
		e.Scale = valor
	end
	Janelas.ajustarTamanho()
end

-- O que fazer agora? Guia quem acabou de entrar.
local function dica(): string
	local e = Sessao.estado
	if not e then
		return "Carregando o universo..."
	end
	local pilotando = eu:GetAttribute("Pilotando")
	local carga, maquina = Calculos.contar(e.carga), Calculos.contar(e.maquina)
	local cheia = carga >= Calculos.capacidade(e)
	if pilotando then
		if Sessao.planetaAtual and not cheia then
			return `Aperta POUSAR pra descer em {Sessao.planetaAtual.nome}`
		end
		return if next(e.visitados) == nil then "Abre o 🗺️ MAPA e viaja pra Lua" else "Abre o 🗺️ MAPA e escolhe um planeta"
	elseif maquina > 0 then
		return "Aperta o botão vermelho VENDER da máquina!"
	elseif cheia then
		return "Mochila cheia! Coloca os minérios na MÁQUINA da nave"
	elseif Sessao.planetaAtual then
		return if carga == 0 then "Pega o laser e clica nos cristais pra minerar" else "Continua minerando ou leva pra MÁQUINA da nave"
	end
	return "Entra na sua nave e senta no banco do piloto"
end

function Tela.aviso(tipo: string, frase: string)
	if avisoAtual then
		avisoAtual:Destroy()
	end
	local fundo = if tipo == "erro" or tipo == "cheia" then C.vermelho elseif tipo == "reliquia" or tipo == "descoberta" then C.roxo else C.verde
	local caixa = criar("Frame", {
		AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 60), Size = dim(420, 44), BackgroundColor3 = fundo, Parent = gui,
	}, {
		Visual.canto(14), Visual.traco(C.texto),
		texto({ Text = frase, TextSize = 19, Font = Enum.Font.FredokaOne, Position = dim(12, 4), Size = UDim2.new(1, -24, 1, -8) }),
		criar("UIScale", { Scale = escalas[1].Scale }),
	})
	avisoAtual = caixa
	task.delay(2.8, function()
		if avisoAtual == caixa then
			avisoAtual = nil
		end
		caixa:Destroy()
	end)
end

-- Texto que sobe e some no meio da tela
function Tela.subir(frase: string, c: Color3, tamanho: number)
	local t = texto({
		Text = frase, TextSize = tamanho, Font = Enum.Font.FredokaOne, TextColor3 = c, TextStrokeTransparency = 0.3,
		AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5 + (math.random() - 0.5) * 0.08, 0.42), Size = dim(420, tamanho + 16), Parent = gui,
	})
	Visual.animar(t, 1.1, { Position = UDim2.fromScale(0.5, 0.26), TextTransparency = 1, TextStrokeTransparency = 1 })
	task.delay(1.15, t.Destroy, t)
end

local salto: Frame? = nil
function Tela.hipersalto(destino: string?)
	if not destino then
		local antigo = salto
		salto = nil
		if antigo then
			Visual.animar(antigo, 0.4, { BackgroundTransparency = 1 })
			for _, filho in antigo:GetChildren() do
				filho:Destroy()
			end
			task.delay(0.45, antigo.Destroy, antigo)
		end
		return
	end
	Visual.som("salto")
	local fundo = criar("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(4, 6, 20), BackgroundTransparency = 1, ZIndex = 50, Parent = gui })
	salto = fundo
	Visual.animar(fundo, 0.35, { BackgroundTransparency = 0 })
	for i = 1, if Sessao.leve then 10 else 26 do
		local angulo = i * 2.4
		local risco = criar("Frame", {
			AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = dim(4, 3), Rotation = math.deg(angulo), ZIndex = 51,
			BackgroundColor3 = if i % 3 == 0 then C.traco else C.texto, Parent = fundo,
		})
		task.delay(i % 5 * 0.12, function()
			if risco.Parent then
				Visual.animar(risco, 1.1, { Position = UDim2.fromScale(0.5 + math.cos(angulo) * 0.75, 0.5 + math.sin(angulo) * 0.75), Size = dim(260, 4) }, Enum.EasingStyle.Quint)
			end
		end)
	end
	texto({ Text = "HIPERSALTO", TextSize = 46, Font = Enum.Font.FredokaOne, TextColor3 = C.traco, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.44), Size = dim(500, 56), ZIndex = 52, Parent = fundo })
	texto({ Text = "destino: " .. destino, TextSize = 22, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.56), Size = dim(500, 30), ZIndex = 52, Parent = fundo })
end

function Tela.iniciar()
	gui = criar("ScreenGui", { Name = "Horizonte", ResetOnSpawn = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling, Parent = eu:WaitForChild("PlayerGui") })
	Janelas.iniciar(gui)

	local canto = criar("Frame", { Name = "Canto", Position = dim(10, 8), Size = dim(216, 250), BackgroundTransparency = 1, Parent = gui }, { novaEscala() })
	local dinheiro = texto({ TextSize = 26, Font = Enum.Font.FredokaOne, TextColor3 = C.dinheiro, TextXAlignment = Enum.TextXAlignment.Left, Position = dim(12, 4), Size = UDim2.new(1, -20, 1, -8) })
	criar("Frame", { Name = "Dinheiro", Size = dim(208, 42), BackgroundColor3 = C.fundo, BackgroundTransparency = 0.15, Parent = canto }, { Visual.canto(12), Visual.traco(C.dinheiro), dinheiro })
	local barra = criar("Frame", { Size = UDim2.fromScale(0, 1), BackgroundColor3 = C.azul }, { Visual.canto(10) })
	local mochila = texto({ TextSize = 16, Size = UDim2.fromScale(1, 1), ZIndex = 2 })
	criar("Frame", { Name = "Mochila", Position = dim(0, 50), Size = dim(208, 28), BackgroundColor3 = C.fundo, BackgroundTransparency = 0.15, Parent = canto }, { Visual.canto(10), Visual.traco(C.traco), barra, mochila })

	local menu = {
		{ "🗺️", "MAPA", C.roxo, "Mapa" },
		{ "🚀", "NAVES", C.azul, "Naves" },
		{ "💎", "ROBUX", C.robux, "Robux" },
		{ "🏺", "RELÍQUIAS", C.roxo, "Reliquias" },
		{ "🔧", "MELHORAR", C.verde, "Melhorias" },
		{ "🛸", "IR PRA NAVE", C.cinza, "VoltarPraNave" },
	}
	for i, item in menu do
		local b = Visual.botao({ Name = item[4], Text = "", BackgroundColor3 = item[3], Position = dim((i - 1) % 3 * 71, 88 + math.floor((i - 1) / 3) * 71), Size = dim(66, 66), Parent = canto }, function()
			if item[4] == "VoltarPraNave" then
				Sessao.pedir("VoltarPraNave")
			else
				Janelas.abrir(item[4])
			end
		end)
		texto({ Text = item[1], TextSize = 32, Position = dim(0, 2), Size = UDim2.new(1, 0, 0, 38), Parent = b })
		texto({ Text = item[2], TextSize = 11, Position = UDim2.new(0, -4, 1, -20), Size = UDim2.new(1, 8, 0, 18), Parent = b })
	end
	local leve = Visual.botao({ Name = "Leve", TextSize = 12, BackgroundColor3 = C.fundo, BackgroundTransparency = 0.2, Position = dim(0, 234), Size = dim(137, 24), Parent = canto }, function()
		Sessao.leve = not Sessao.leve
		Sessao.emitir("leve")
	end)
	local function mostrarLeve()
		leve.Text = if Sessao.leve then "⚡ Modo leve: LIGADO" else "⚡ Modo leve: desligado"
	end
	Sessao.ouvir("leve", mostrarLeve)
	mostrarLeve()

	local guia = texto({ TextSize = 17, Position = dim(12, 3), Size = UDim2.new(1, -24, 1, -6) })
	local caixaDica = criar("Frame", { Name = "Dica", AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 8), Size = dim(420, 38), BackgroundColor3 = C.fundo, BackgroundTransparency = 0.2, Parent = gui }, { Visual.canto(12), Visual.traco(C.traco), guia, novaEscala() })

	-- Com uma loja aberta, o resto da tela some pra não atrapalhar
	Sessao.ouvir("janela", function(aberta: string?)
		canto.Visible = aberta == nil
		caixaDica.Visible = aberta == nil
	end)

	local anterior = 0
	Sessao.ouvir("estado", function()
		local e = Sessao.estado
		dinheiro.Text = "💰 " .. Calculos.dinheiro(e.dinheiro)
		if e.dinheiro > anterior and anterior > 0 then
			dinheiro.TextColor3 = C.texto
			Visual.animar(dinheiro, 0.6, { TextColor3 = C.dinheiro })
		end
		anterior = e.dinheiro
		local tem, cabe = Calculos.contar(e.carga), Calculos.capacidade(e)
		mochila.Text = `🎒 {tem} / {cabe}`
		barra.Size = UDim2.fromScale(math.clamp(tem / cabe, 0, 1), 1)
		barra.BackgroundColor3 = if tem >= cabe then C.vermelho else C.azul
	end)

	ajustar()
	workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(ajustar)

	local remotes = ReplicatedStorage:WaitForChild("Remotes");
	(remotes:WaitForChild("Aviso") :: RemoteEvent).OnClientEvent:Connect(function(tipo: string, frase: string, extra: string?)
		if tipo == "minerio" then
			Visual.som("minerio")
			local dados = extra and Config.Minerios[extra]
			Tela.subir(frase, if dados then dados.cor else C.texto, 24)
		elseif tipo == "venda" then
			Visual.som("venda")
			Tela.subir(frase, C.dinheiro, 54)
		else
			Visual.som(if tipo == "erro" or tipo == "cheia" then "erro" elseif tipo == "deposito" then "deposito" else "venda")
			Tela.aviso(tipo, frase)
		end
	end);
	(remotes:WaitForChild("Viagem") :: RemoteEvent).OnClientEvent:Connect(Tela.hipersalto)

	task.spawn(function()
		while true do
			guia.Text = dica()
			task.wait(0.4)
		end
	end)
	return gui, novaEscala
end

return Tela
