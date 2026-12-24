--!strict
-- Voo dado pelo Admin. O servidor liga o atributo AdminFly; quem move o corpo é o cliente do próprio
-- jogador, que é o dono da física do personagem. Frente = para onde a câmera olha.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local State = require(script.Parent.State)

local Fly = {}

local cleanup: (() -> ())? = nil

local function controls(): any
	local module = State.player:WaitForChild("PlayerScripts"):WaitForChild("PlayerModule")
	return (require :: any)(module):GetControls() -- vale para teclado, toque e controle
end

local function lift(character: Model)
	local root = character:WaitForChild("HumanoidRootPart", 10) :: BasePart?
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if not root or not humanoid or cleanup or State.player:GetAttribute("AdminFly") ~= true then
		return
	end
	local input = controls()
	local attachment = Instance.new("Attachment")
	attachment.Name = "FlyAttachment"
	attachment.Parent = root
	local velocity = Instance.new("LinearVelocity")
	velocity.Attachment0 = attachment
	velocity.MaxForce = math.huge
	velocity.VectorVelocity = Vector3.zero
	velocity.Parent = attachment
	local turn = Instance.new("AlignOrientation")
	turn.Mode = Enum.OrientationAlignmentMode.OneAttachment
	turn.Attachment0 = attachment
	turn.RigidityEnabled = true
	turn.Parent = attachment
	humanoid.PlatformStand = true

	local connection = RunService.RenderStepped:Connect(function()
		local camera = Workspace.CurrentCamera
		if camera then
			velocity.VectorVelocity = camera.CFrame:VectorToWorldSpace(input:GetMoveVector()) * Config.Admin.FlySpeed
			turn.CFrame = camera.CFrame.Rotation
		end
	end)
	cleanup = function()
		connection:Disconnect()
		attachment:Destroy()
		humanoid.PlatformStand = false
	end
end

local function drop()
	if cleanup then
		cleanup()
		cleanup = nil
	end
end

function Fly.start()
	State.player:GetAttributeChangedSignal("AdminFly"):Connect(function()
		local character = State.player.Character
		if State.player:GetAttribute("AdminFly") ~= true then
			drop()
		elseif character then
			lift(character)
		end
	end)
	State.player.CharacterAdded:Connect(function(character)
		drop()
		if State.player:GetAttribute("AdminFly") == true then
			lift(character)
		end
	end)
end

return Fly
