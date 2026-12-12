--[[
	UNIVERSO - Jetpack do jogador
	Onde colocar: StarterPlayer > StarterPlayerScripts  (tipo: LocalScript)

	Controles:
	  PC:      segure ESPAÇO no ar (ou E) pra voar com o jetpack
	  Celular: segure o botão 🚀 no canto da tela
	O combustível recarrega quando você está no chão.
]]

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")

local player = Players.LocalPlayer

local FORCA = 90          -- aceleração pra cima
local VEL_MAX = 45        -- velocidade máxima subindo
local COMBUSTIVEL_MAX = 100
local GASTO = 25          -- por segundo
local RECARGA = 35        -- por segundo no chão

local combustivel = COMBUSTIVEL_MAX
local segurando = false

------------------------------------------------------------
-- INTERFACE
------------------------------------------------------------
local gui = Instance.new("ScreenGui")
gui.Name = "JetpackGui"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local fundo = Instance.new("Frame")
fundo.Size = UDim2.fromOffset(220, 22)
fundo.Position = UDim2.new(0.5, -110, 1, -70)
fundo.BackgroundColor3 = Color3.fromRGB(20, 20, 40)
fundo.BorderSizePixel = 0
fundo.Parent = gui
Instance.new("UICorner", fundo).CornerRadius = UDim.new(0, 8)

local barra = Instance.new("Frame")
barra.Size = UDim2.fromScale(1, 1)
barra.BackgroundColor3 = Color3.fromRGB(0, 200, 255)
barra.BorderSizePixel = 0
barra.Parent = fundo
Instance.new("UICorner", barra).CornerRadius = UDim.new(0, 8)

local texto = Instance.new("TextLabel")
texto.Size = UDim2.fromScale(1, 1)
texto.BackgroundTransparency = 1
texto.Text = "🚀 JETPACK"
texto.Font = Enum.Font.GothamBold
texto.TextColor3 = Color3.new(1, 1, 1)
texto.TextScaled = true
texto.ZIndex = 2
texto.Parent = fundo

if UserInputService.TouchEnabled then
	local botao = Instance.new("TextButton")
	botao.Size = UDim2.fromOffset(80, 80)
	botao.Position = UDim2.new(1, -190, 1, -190)
	botao.BackgroundColor3 = Color3.fromRGB(0, 140, 220)
	botao.Text = "🚀"
	botao.TextScaled = true
	botao.Parent = gui
	Instance.new("UICorner", botao).CornerRadius = UDim.new(1, 0)
	botao.InputBegan:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch then segurando = true end
	end)
	botao.InputEnded:Connect(function(input)
		if input.UserInputType == Enum.UserInputType.Touch then segurando = false end
	end)
end

------------------------------------------------------------
-- TECLADO
------------------------------------------------------------
UserInputService.InputBegan:Connect(function(input, processado)
	if processado then return end
	if input.KeyCode == Enum.KeyCode.Space or input.KeyCode == Enum.KeyCode.E then
		segurando = true
	end
end)
UserInputService.InputEnded:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.Space or input.KeyCode == Enum.KeyCode.E then
		segurando = false
	end
end)

------------------------------------------------------------
-- FÍSICA
------------------------------------------------------------
local fogo -- efeito de fogo nas costas

local function prepararPersonagem(char)
	local root = char:WaitForChild("HumanoidRootPart")
	local att = Instance.new("Attachment")
	att.Position = Vector3.new(0, -1, 0.8)
	att.Parent = root
	fogo = Instance.new("ParticleEmitter")
	fogo.Texture = "rbxasset://textures/particles/fire_main.dds"
	fogo.Color = ColorSequence.new(Color3.fromRGB(0, 200, 255), Color3.fromRGB(255, 120, 0))
	fogo.Size = NumberSequence.new(1, 0)
	fogo.Lifetime = NumberRange.new(0.2, 0.4)
	fogo.Speed = NumberRange.new(10)
	fogo.EmissionDirection = Enum.NormalId.Bottom
	fogo.Rate = 80
	fogo.Enabled = false
	fogo.Parent = att
	combustivel = COMBUSTIVEL_MAX
end

if player.Character then prepararPersonagem(player.Character) end
player.CharacterAdded:Connect(prepararPersonagem)

RunService.RenderStepped:Connect(function(dt)
	local char = player.Character
	local root = char and char:FindFirstChild("HumanoidRootPart")
	local humanoid = char and char:FindFirstChildOfClass("Humanoid")
	if not root or not humanoid or humanoid.Health <= 0 then return end

	local noChao = humanoid.FloorMaterial ~= Enum.Material.Air
	local voando = segurando and combustivel > 0 and not noChao

	if voando then
		local v = root.AssemblyLinearVelocity
		local novoY = math.min(v.Y + (FORCA + workspace.Gravity) * dt, VEL_MAX)
		root.AssemblyLinearVelocity = Vector3.new(v.X, novoY, v.Z)
		combustivel = math.max(0, combustivel - GASTO * dt)
	elseif noChao then
		combustivel = math.min(COMBUSTIVEL_MAX, combustivel + RECARGA * dt)
	end

	if fogo then fogo.Enabled = voando end
	barra.Size = UDim2.fromScale(combustivel / COMBUSTIVEL_MAX, 1)
	barra.BackgroundColor3 = combustivel < 25 and Color3.fromRGB(255, 80, 60) or Color3.fromRGB(0, 200, 255)
end)
