-- Cliente > Visual
-- Cores, sons e ajudantes pra montar a tela.

local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")

local cor = Color3.fromRGB
local Visual = { mudo = false }

Visual.Cores = {
	fundo = cor(34, 26, 58),
	cartao = cor(56, 44, 92),
	cartaoClaro = cor(84, 68, 132),
	traco = cor(255, 214, 90),
	contorno = cor(28, 18, 46),
	texto = cor(240, 246, 255),
	fraco = cor(206, 194, 236),
	dinheiro = cor(255, 214, 90),
	verde = cor(40, 178, 92),
	robux = cor(225, 120, 20),
	rosa = cor(236, 84, 150),
	azul = cor(36, 110, 220),
	cinza = cor(110, 100, 140),
	vermelho = cor(210, 50, 66),
	roxo = cor(130, 70, 220),
}

function Visual.criar(classe: string, props: { [string]: any }, filhos: { Instance }?): any
	local item = Instance.new(classe) :: any
	if item:IsA("GuiObject") then
		item.BorderSizePixel = 0
	end
	if item:IsA("GuiButton") then
		item.AutoButtonColor = true
	end
	if item:IsA("TextLabel") or item:IsA("TextButton") then
		item.Font = Enum.Font.GothamBold
		item.TextColor3 = Visual.Cores.texto
		item.TextSize = 16
	end
	for chave, valor in props do
		if chave ~= "Parent" then
			item[chave] = valor
		end
	end
	for _, filho in filhos or {} do
		filho.Parent = item
	end
	if props.Parent then
		item.Parent = props.Parent
	end
	return item
end
local criar = Visual.criar

function Visual.canto(raio: number)
	return criar("UICorner", { CornerRadius = UDim.new(0, raio) })
end

function Visual.traco(c: Color3, grossura: number?)
	return criar("UIStroke", { Color = c, Thickness = grossura or 2, ApplyStrokeMode = Enum.ApplyStrokeMode.Border })
end

-- Contorno escuro nas letras, pra ler em cima de qualquer cenário
function Visual.contorno(grossura: number?)
	return criar("UIStroke", { Color = Visual.Cores.contorno, Thickness = grossura or 2, ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual })
end

-- Texto que encolhe sozinho se não couber
function Visual.texto(props: { [string]: any }, grossura: number?): TextLabel
	local maximo = props.TextSize or 16
	props.TextSize = nil
	props.BackgroundTransparency = props.BackgroundTransparency or 1
	props.TextScaled = true
	props.TextWrapped = true
	local t = criar("TextLabel", props, { criar("UITextSizeConstraint", { MaxTextSize = maximo, MinTextSize = 8 }) })
	if grossura then
		Visual.contorno(grossura).Parent = t
	end
	return t
end

function Visual.botao(props: { [string]: any }, aoTocar: () -> ()): TextButton
	local maximo = props.TextSize or 16
	props.TextSize = nil
	props.TextScaled = true
	props.TextWrapped = true
	local botao = criar("TextButton", props, {
		Visual.canto(10),
		criar("UITextSizeConstraint", { MaxTextSize = maximo, MinTextSize = 8 }),
		criar("UIPadding", { PaddingLeft = UDim.new(0, 6), PaddingRight = UDim.new(0, 6), PaddingTop = UDim.new(0, 3), PaddingBottom = UDim.new(0, 3) }),
	})
	botao.Activated:Connect(function()
		Visual.som("clique")
		aoTocar()
	end)
	return botao
end

-- Botão em forma de ovo: a marca do jogo. Devolve a caixa, com a bolinha de aviso em .Aviso
function Visual.ovo(props: { [string]: any }, icone: string, nome: string, c: Color3, aoTocar: () -> ()): any
	props.BackgroundTransparency = 1
	props.Size = props.Size or UDim2.fromOffset(74, 92)
	local caixa = criar("Frame", props)
	local b = criar("TextButton", {
		Name = "Botao", Text = "", BackgroundColor3 = Color3.new(1, 1, 1), AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 2),
		Size = UDim2.new(1, -12, 1, -22), Parent = caixa,
	}, {
		criar("UICorner", { CornerRadius = UDim.new(0.5, 0) }),
		criar("UIGradient", { Color = ColorSequence.new(c:Lerp(Color3.new(1, 1, 1), 0.28), c), Rotation = 90 }),
		Visual.traco(Visual.Cores.contorno, 3),
	})
	criar("Frame", { BackgroundColor3 = Color3.new(1, 1, 1), BackgroundTransparency = 0.55, Position = UDim2.fromScale(0.2, 0.09), Size = UDim2.fromScale(0.26, 0.13), Rotation = -28, Parent = b }, { criar("UICorner", { CornerRadius = UDim.new(1, 0) }) })
	Visual.texto({ Name = "Icone", Text = icone, TextSize = 40, AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.54), Size = UDim2.fromScale(0.74, 0.66), Parent = b })
	Visual.texto({ Name = "Nome", Text = nome, TextSize = 15, Font = Enum.Font.FredokaOne, Position = UDim2.new(0, -4, 1, -24), Size = UDim2.new(1, 8, 0, 22), ZIndex = 3, Parent = caixa }, 2)
	criar("TextLabel", {
		Name = "Aviso", Text = "!", Font = Enum.Font.FredokaOne, TextSize = 18, BackgroundColor3 = Visual.Cores.vermelho, Position = UDim2.new(1, -24, 0, 0),
		Size = UDim2.fromOffset(24, 24), Visible = false, ZIndex = 4, Parent = caixa,
	}, { criar("UICorner", { CornerRadius = UDim.new(1, 0) }), Visual.traco(Color3.new(1, 1, 1), 2) })
	b.Activated:Connect(function()
		Visual.som("clique")
		b.Size = UDim2.new(1, -20, 1, -30)
		Visual.animar(b, 0.18, { Size = UDim2.new(1, -12, 1, -22) }, Enum.EasingStyle.Back)
		aoTocar()
	end)
	return caixa
end

function Visual.animar(item: Instance, tempo: number, alvo: { [string]: any }, estilo: Enum.EasingStyle?)
	local animacao = TweenService:Create(item, TweenInfo.new(tempo, estilo or Enum.EasingStyle.Quad), alvo)
	animacao:Play()
	return animacao
end

-- Sons que já vêm dentro do Roblox (não precisam de ID)
local SONS = {
	clique = { "clickfast.wav", 0.4, 1 },
	bater = { "snap.wav", 0.35, 1.2 },
	quebra = { "collide.wav", 0.7, 0.8 },
	caixa = { "electronicpingshort.wav", 0.5, 1.2 },
	venda = { "victory.wav", 0.5, 1 },
	erro = { "bass.wav", 0.5, 1 },
	alarme = { "bass.wav", 1, 1.4 },
}
local prontos: { [string]: Sound } = {}
function Visual.som(nome: string)
	local dados = SONS[nome]
	if not dados or Visual.mudo then
		return
	end
	local som = prontos[nome]
	if not som then
		som = Instance.new("Sound")
		som.SoundId = "rbxasset://sounds/" .. dados[1]
		som.Volume = dados[2]
		som.PlaybackSpeed = dados[3]
		som.Parent = SoundService
		prontos[nome] = som
	end
	som:Play()
end

return Visual
