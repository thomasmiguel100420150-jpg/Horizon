-- RagdollClient (LocalScript em StarterPlayer > StarterPlayerScripts)
-- O estado do Humanoid é do cliente, então quem liga a física é aqui.
-- Tecla R ou botão na tela = ragdoll.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local player = Players.LocalPlayer
local remote = ReplicatedStorage:WaitForChild("RagdollEvent")

remote.OnClientEvent:Connect(function(on)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if not humanoid then return end
	if on then
		humanoid:SetStateEnabled(Enum.HumanoidStateType.GettingUp, false)
		humanoid:ChangeState(Enum.HumanoidStateType.Physical)
		-- Mantém o embalo: o corpo continua com a velocidade que tinha
		local root = character:FindFirstChild("HumanoidRootPart")
		local torso = character:FindFirstChild("UpperTorso") or character:FindFirstChild("Torso")
		if root and torso then
			torso.AssemblyLinearVelocity = root.AssemblyLinearVelocity
		end
		workspace.CurrentCamera.CameraSubject = character:FindFirstChild("Head") or humanoid
	else
		humanoid:SetStateEnabled(Enum.HumanoidStateType.GettingUp, true)
		humanoid:ChangeState(Enum.HumanoidStateType.GettingUp)
		workspace.CurrentCamera.CameraSubject = humanoid
	end
end)

local function toggle()
	remote:FireServer("toggle")
end

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then return end
	if input.KeyCode == Enum.KeyCode.R then
		toggle()
	end
end)

-- Botão pra celular
local gui = Instance.new("ScreenGui")
gui.Name = "RagdollGui"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local btn = Instance.new("TextButton")
btn.Size = UDim2.fromOffset(110, 44)
btn.Position = UDim2.new(1, -125, 1, -230)
btn.BackgroundColor3 = Color3.fromRGB(30, 30, 40)
btn.BackgroundTransparency = 0.2
btn.TextColor3 = Color3.new(1, 1, 1)
btn.Font = Enum.Font.GothamBold
btn.TextSize = 16
btn.Text = "Ragdoll (R)"
btn.Parent = gui
local corner = Instance.new("UICorner")
corner.CornerRadius = UDim.new(0, 10)
corner.Parent = btn
btn.Activated:Connect(toggle)
