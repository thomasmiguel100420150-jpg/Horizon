-- Cliente > Visual
-- Cores, sons e ajudantes pra montar a tela.

local SoundService = game:GetService("SoundService")
local TweenService = game:GetService("TweenService")

local cor = Color3.fromRGB
local Visual = {}

Visual.Cores = {
	fundo = cor(12, 16, 36),
	cartao = cor(26, 33, 64),
	cartaoClaro = cor(40, 50, 92),
	traco = cor(84, 196, 255),
	texto = cor(240, 246, 255),
	fraco = cor(160, 176, 214),
	dinheiro = cor(255, 214, 90),
	verde = cor(38, 160, 88),
	robux = cor(200, 120, 20),
	azul = cor(36, 110, 220),
	cinza = cor(70, 80, 110),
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

function Visual.margem(n: number)
	local u = UDim.new(0, n)
	return criar("UIPadding", { PaddingTop = u, PaddingBottom = u, PaddingLeft = u, PaddingRight = u })
end

-- Texto que encolhe sozinho se não couber
function Visual.texto(props: { [string]: any }): TextLabel
	local maximo = props.TextSize or 16
	props.TextSize = nil
	props.BackgroundTransparency = props.BackgroundTransparency or 1
	props.TextScaled = true
	props.TextWrapped = true
	return criar("TextLabel", props, { criar("UITextSizeConstraint", { MaxTextSize = maximo, MinTextSize = 8 }) })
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

function Visual.animar(item: Instance, tempo: number, alvo: { [string]: any }, estilo: Enum.EasingStyle?)
	local animacao = TweenService:Create(item, TweenInfo.new(tempo, estilo or Enum.EasingStyle.Quad), alvo)
	animacao:Play()
	return animacao
end

-- Sons que já vêm dentro do Roblox (não precisam de ID)
local SONS = {
	clique = { "clickfast.wav", 0.4, 1 },
	laser = { "electronicpingshort.wav", 0.16, 1.7 },
	minerio = { "electronicpingshort.wav", 0.5, 0.9 },
	venda = { "victory.wav", 0.5, 1 },
	erro = { "bass.wav", 0.5, 1 },
	salto = { "Rocket whoosh 01.wav", 0.6, 0.8 },
	deposito = { "snap.wav", 0.6, 0.8 },
}
local prontos: { [string]: Sound } = {}
function Visual.som(nome: string)
	local dados = SONS[nome]
	if not dados then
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
