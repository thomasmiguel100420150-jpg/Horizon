--[[
	Jetpack  (LocalScript, em StarterPlayer > StarterPlayerScripts)

	Controles:
	  PC:            segure ESPAÇO no ar (ou E) pra voar  •  H volta pra estação
	  Celular/tablet: segure o botão 🚀  •  toque no 🏠 pra voltar pra estação
	O combustível recarrega quando você está no chão.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local jogador = Players.LocalPlayer

local FORCA = 90 -- aceleração pra cima
local VEL_MAX = 45 -- velocidade máxima subindo
local COMBUSTIVEL_MAX = 100
local GASTO = 25 -- por segundo voando
local RECARGA = 35 -- por segundo no chão

local combustivel = COMBUSTIVEL_MAX
local segurandoTecla = false
local toqueDoFoguete = nil -- dedo que está segurando o botão 🚀

------------------------------------------------------------
-- VOLTAR PRA ESTAÇÃO
------------------------------------------------------------
local function voltarPraEstacao()
	local personagem = jogador.Character
	local raiz = personagem and personagem:FindFirstChild("HumanoidRootPart")
	local universo = workspace:FindFirstChild("Universo")
	local estacao = universo and universo:FindFirstChild("EstacaoEspacial")
	local spawnDaEstacao = estacao and estacao:FindFirstChild("Spawn")
	if raiz and spawnDaEstacao then
		pcall(function()
			raiz.AssemblyLinearVelocity = Vector3.zero
		end)
		raiz.CFrame = CFrame.new(spawnDaEstacao.Position + Vector3.new(0, 5, 0))
	end
end

------------------------------------------------------------
-- INTERFACE
------------------------------------------------------------
local gui = Instance.new("ScreenGui")
gui.Name = "JetpackGui"
gui.ResetOnSpawn = false
gui.Parent = jogador:WaitForChild("PlayerGui")

local fundo = Instance.new("Frame")
fundo.Size = UDim2.new(0, 220, 0, 22)
fundo.Position = UDim2.new(0.5, -110, 1, -70)
fundo.BackgroundColor3 = Color3.fromRGB(20, 20, 40)
fundo.BorderSizePixel = 0
fundo.Parent = gui
Instance.new("UICorner", fundo).CornerRadius = UDim.new(0, 8)

local barra = Instance.new("Frame")
barra.Size = UDim2.new(1, 0, 1, 0)
barra.BackgroundColor3 = Color3.fromRGB(0, 200, 255)
barra.BorderSizePixel = 0
barra.Parent = fundo
Instance.new("UICorner", barra).CornerRadius = UDim.new(0, 8)

local texto = Instance.new("TextLabel")
texto.Size = UDim2.new(1, 0, 1, 0)
texto.BackgroundTransparency = 1
texto.Text = "🚀 JETPACK"
texto.Font = Enum.Font.GothamBold
texto.TextColor3 = Color3.new(1, 1, 1)
texto.TextScaled = true
texto.ZIndex = 2
texto.Parent = fundo

local function botaoRedondo(emoji, posicao, cor)
	local botao = Instance.new("TextButton")
	botao.Size = UDim2.new(0, 90, 0, 90)
	botao.Position = posicao
	botao.BackgroundColor3 = cor
	botao.BackgroundTransparency = 0.2
	botao.Text = emoji
	botao.TextScaled = true
	botao.AutoButtonColor = true
	botao.Parent = gui
	Instance.new("UICorner", botao).CornerRadius = UDim.new(1, 0)
	return botao
end

-- 🏠 aparece sempre; 🚀 só em tela de toque (fica acima do botão de pular)
local botaoCasa = botaoRedondo("🏠", UDim2.new(1, -250, 1, -290), Color3.fromRGB(60, 60, 90))
botaoCasa.Activated:Connect(voltarPraEstacao)

if UserInputService.TouchEnabled then
	local botaoFoguete = botaoRedondo("🚀", UDim2.new(1, -150, 1, -290), Color3.fromRGB(0, 140, 220))
	botaoFoguete.InputBegan:Connect(function(entrada)
		if entrada.UserInputType == Enum.UserInputType.Touch then
			toqueDoFoguete = entrada
		end
	end)
end

-- dica que some depois de um tempo
local dica = Instance.new("TextLabel")
dica.Size = UDim2.new(0.8, 0, 0, 36)
dica.Position = UDim2.new(0.1, 0, 0, 60)
dica.BackgroundColor3 = Color3.fromRGB(10, 10, 30)
dica.BackgroundTransparency = 0.3
dica.TextColor3 = Color3.new(1, 1, 1)
dica.TextScaled = true
dica.Font = Enum.Font.GothamBold
dica.Text = "⭐ Pegue as estrelas   🌀 Pise num portal pra viajar   🚀 Voe com o jetpack   🏠 Volte pra estação"
dica.Parent = gui
Instance.new("UICorner", dica).CornerRadius = UDim.new(0, 8)
task.delay(15, function()
	dica:Destroy()
end)

------------------------------------------------------------
-- TECLADO E TOQUE
------------------------------------------------------------
UserInputService.InputBegan:Connect(function(entrada, processado)
	if processado then
		return
	end
	if entrada.KeyCode == Enum.KeyCode.Space or entrada.KeyCode == Enum.KeyCode.E then
		segurandoTecla = true
	elseif entrada.KeyCode == Enum.KeyCode.H then
		voltarPraEstacao()
	end
end)

UserInputService.InputEnded:Connect(function(entrada)
	if entrada.KeyCode == Enum.KeyCode.Space or entrada.KeyCode == Enum.KeyCode.E then
		segurandoTecla = false
	end
	-- solta o foguete mesmo se o dedo escorregar pra fora do botão
	if entrada == toqueDoFoguete then
		toqueDoFoguete = nil
	end
end)

------------------------------------------------------------
-- FÍSICA DO JETPACK
------------------------------------------------------------
local fogo = nil -- fogo saindo das costas

local function prepararPersonagem(personagem)
	combustivel = COMBUSTIVEL_MAX
	fogo = nil
	local raiz = personagem:WaitForChild("HumanoidRootPart")
	pcall(function()
		local ponto = Instance.new("Attachment")
		ponto.Position = Vector3.new(0, -1, 0.8)
		ponto.Parent = raiz
		local emissor = Instance.new("ParticleEmitter")
		emissor.Texture = "rbxasset://textures/particles/fire_main.dds"
		emissor.Color = ColorSequence.new(Color3.fromRGB(0, 200, 255), Color3.fromRGB(255, 120, 0))
		emissor.Size = NumberSequence.new(1, 0)
		emissor.Lifetime = NumberRange.new(0.2, 0.4)
		emissor.Speed = NumberRange.new(10)
		emissor.EmissionDirection = Enum.NormalId.Bottom
		emissor.Rate = 80
		emissor.Enabled = false
		emissor.Parent = ponto
		fogo = emissor
	end)
end

if jogador.Character then
	task.spawn(prepararPersonagem, jogador.Character)
end
jogador.CharacterAdded:Connect(prepararPersonagem)

RunService.RenderStepped:Connect(function(dt)
	local personagem = jogador.Character
	local raiz = personagem and personagem:FindFirstChild("HumanoidRootPart")
	local humanoide = personagem and personagem:FindFirstChildOfClass("Humanoid")
	if not raiz or not humanoide or humanoide.Health <= 0 then
		return
	end

	local noChao = humanoide.FloorMaterial ~= Enum.Material.Air
	local segurando = segurandoTecla or toqueDoFoguete ~= nil
	local voando = segurando and combustivel > 0 and not noChao

	-- no celular, segurar o 🚀 no chão já dá o pulo pra decolar
	if toqueDoFoguete and noChao then
		humanoide.Jump = true
	end

	if voando then
		local v = raiz.AssemblyLinearVelocity
		local novoY = math.min(v.Y + (FORCA + workspace.Gravity) * dt, VEL_MAX)
		raiz.AssemblyLinearVelocity = Vector3.new(v.X, novoY, v.Z)
		combustivel = math.max(0, combustivel - GASTO * dt)
	elseif noChao then
		combustivel = math.min(COMBUSTIVEL_MAX, combustivel + RECARGA * dt)
	end

	if fogo then
		fogo.Enabled = voando
	end
	barra.Size = UDim2.new(combustivel / COMBUSTIVEL_MAX, 0, 1, 0)
	barra.BackgroundColor3 = combustivel < 25 and Color3.fromRGB(255, 80, 60) or Color3.fromRGB(0, 200, 255)
end)
