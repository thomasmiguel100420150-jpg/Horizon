--!strict
-- Lanterna que segue a câmera com atraso, como um braço de verdade.
local ContextActionService = game:GetService("ContextActionService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")
local Net = require(game:GetService("ReplicatedStorage"):WaitForChild("Shared").Net)
local Sounds = require(script.Parent.Sounds)

local Flashlight = { On = false }
local part = Instance.new("Part")
part.Name = "Lanterna"
part.Size = Vector3.new(0.2, 0.2, 0.2)
part.Transparency, part.Anchored = 1, true
part.CanCollide, part.CanQuery, part.CanTouch, part.CastShadow = false, false, false, false
local function beam(angle: number, brightness: number, range: number): SpotLight
	local l = Instance.new("SpotLight")
	l.Face = Enum.NormalId.Front
	l.Angle, l.Brightness, l.Range = angle, brightness, range
	l.Color = Color3.fromRGB(255, 236, 204)
	l.Shadows = true
	l.Enabled = false
	l.Parent = part
	return l
end
local lights = { beam(38, 5, 60), beam(78, 1.1, 38) }

function Flashlight.set(on: boolean)
	if Flashlight.On == on then
		return
	end
	Flashlight.On = on
	for _, l in lights do
		l.Enabled = on
	end
	Sounds.play("Clique", 0.35, if on then 1 else 0.85)
	Net.get("Flashlight"):FireServer(on)
end

-- luz simples na lanterna dos outros jogadores
local function other(p: Player)
	if p == Players.LocalPlayer then
		return
	end
	p:GetAttributeChangedSignal("Lanterna"):Connect(function()
		local head = p.Character and p.Character:FindFirstChild("Head")
		if head then
			local l = head:FindFirstChild("LuzLanterna")
			if not l then
				local n = Instance.new("SpotLight")
				n.Name, n.Angle, n.Brightness, n.Range = "LuzLanterna", 45, 3, 50
				n.Parent = head
				l = n
			end
			(l :: SpotLight).Enabled = p:GetAttribute("Lanterna") == true
		end
	end)
end

function Flashlight.start()
	part.Parent = Workspace
	local held: CFrame? = nil
	RunService:BindToRenderStep("L94.Lanterna", Enum.RenderPriority.Camera.Value + 2, function(dt)
		local cam = Workspace.CurrentCamera
		if not cam then
			return
		end
		local goal = cam.CFrame.Rotation
		local h = if held then held:Lerp(goal, 1 - math.exp(-9 * dt)) else goal
		held = h
		part.CFrame = h + (cam.CFrame * Vector3.new(0.7, -0.6, -0.3))
	end)
	ContextActionService:BindAction("Lanterna", function(_, st)
		if st == Enum.UserInputState.Begin then
			Flashlight.set(not Flashlight.On)
		end
		return Enum.ContextActionResult.Pass
	end, true, Enum.KeyCode.F, Enum.KeyCode.ButtonY)
	ContextActionService:SetTitle("Lanterna", "Luz")
	ContextActionService:SetPosition("Lanterna", UDim2.new(1, -90, 1, -150))
	for _, p in Players:GetPlayers() do
		other(p)
	end
	Players.PlayerAdded:Connect(other)
end

return Flashlight
