--!strict
-- ÚNICO lugar que escreve na câmera durante o jogo.
-- Strip (antes da câmera do Roblox) desfaz o quadro anterior; Apply (depois) põe o balanço por cima.
-- Sem o Strip, a mira iria entortando sozinha, porque o Roblox lê a CFrame da câmera de volta.
local ContextActionService = game:GetService("ContextActionService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local CameraMotion = require(Shared.Core.CameraMotion)
local Sounds = require(script.Parent.Sounds)

local C = Config.Camera
local LEGS = { "LeftUpperLeg", "LeftLowerLeg", "LeftFoot", "RightUpperLeg", "RightLowerLeg", "RightFoot", "Left Leg", "Right Leg" }

local CameraRig = {
	Scale = 1, -- 1 = normal, 0.5 = suave, 0 = sem balanço
	Stamina = 1,
	Suspended = false,
	Locked = false, -- pernas presas (acordando)
	Extra = CFrame.identity, -- camada da animação de acordar
}
local player = Players.LocalPlayer
local state = CameraMotion.new()
local clean: CFrame? = nil
local written: CFrame? = nil
local wantSprint, sprint, lastYaw = false, 0, 0
local exhausted = false

local function strip()
	local cam = Workspace.CurrentCamera
	if cam and clean and written and cam.CFrame == written then
		cam.CFrame = clean
	end
	clean, written = nil, nil
end

local function apply(dt: number)
	local cam = Workspace.CurrentCamera
	if not cam or CameraRig.Suspended or cam.CameraType ~= Enum.CameraType.Custom then
		return
	end
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if not char or not hum or not root or not root:IsA("BasePart") or hum.Health <= 0 then
		return
	end

	local base = cam.CFrame
	local vel = root.AssemblyLinearVelocity
	local flat = Vector3.new(vel.X, 0, vel.Z)
	local speed = flat.Magnitude
	local st = hum:GetState()
	local grounded = st == Enum.HumanoidStateType.Running or st == Enum.HumanoidStateType.RunningNoPhysics or st == Enum.HumanoidStateType.Landed

	-- corrida com fôlego
	local running = wantSprint and not exhausted and speed > 3 and hum.MoveDirection.Magnitude > 0.1
	if running then
		CameraRig.Stamina = math.max(0, CameraRig.Stamina - dt / Config.Move.StaminaSeconds)
		exhausted = CameraRig.Stamina <= 0
	else
		CameraRig.Stamina = math.min(1, CameraRig.Stamina + dt / Config.Move.RecoverSeconds)
		if CameraRig.Stamina > 0.35 then
			exhausted = false
		end
	end
	sprint += ((if running then 1 else 0) - sprint) * (1 - math.exp(-5 * dt))
	hum.WalkSpeed = if CameraRig.Locked then 0 else Config.Move.Walk + (Config.Move.Sprint - Config.Move.Walk) * sprint
	hum.JumpHeight = if CameraRig.Locked then 0 else 5

	local _, yaw = base:ToOrientation()
	local turn = ((yaw - lastYaw + math.pi) % (2 * math.pi) - math.pi) / math.max(dt, 1e-3)
	lastYaw = yaw
	local strafe = if speed > 0.5 then math.clamp(flat:Dot(base.RightVector) / Config.Move.Walk, -1, 1) else 0

	local pose = CameraMotion.update(state, {
		dt = dt,
		speed = speed,
		grounded = grounded,
		strafe = strafe,
		turn = turn,
		fallSpeed = -vel.Y,
		sprint = sprint,
		scale = CameraRig.Scale,
	}, C)
	if pose.step > 0 then
		Sounds.step(hum.FloorMaterial, pose.step, sprint)
	end

	clean = base
	cam.CFrame = base * CFrame.new(pose.x, pose.y, 0) * CFrame.Angles(pose.pitch, pose.yaw, pose.roll) * CameraRig.Extra
	written = cam.CFrame -- lido de volta: a câmera guarda em precisão simples
	cam.FieldOfView = C.BaseFov + (C.SprintFov - C.BaseFov) * sprint

	-- olhar para baixo mostra as próprias pernas
	for _, name in LEGS do
		local leg = char:FindFirstChild(name)
		if leg and leg:IsA("BasePart") then
			leg.LocalTransparencyModifier = 0
		end
	end
end

function CameraRig.sprintAmount(): number
	return sprint
end

function CameraRig.start()
	RunService:BindToRenderStep("L94.Strip", Enum.RenderPriority.Camera.Value - 1, strip)
	RunService:BindToRenderStep("L94.Apply", Enum.RenderPriority.Camera.Value + 1, apply)
	ContextActionService:BindAction("Correr", function(_, input)
		wantSprint = input == Enum.UserInputState.Begin
		return Enum.ContextActionResult.Pass
	end, true, Enum.KeyCode.LeftShift, Enum.KeyCode.ButtonL3)
	ContextActionService:SetTitle("Correr", "Correr")
	ContextActionService:SetPosition("Correr", UDim2.new(1, -160, 1, -80))
	player.CharacterAdded:Connect(function()
		state = CameraMotion.new()
		CameraRig.Stamina, exhausted, sprint = 1, false, 0
	end)
	UserInputService.WindowFocusReleased:Connect(function()
		wantSprint = false
	end)
end

return CameraRig
