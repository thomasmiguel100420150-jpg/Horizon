-- Minimal playback for clips built by to_roblox.py. LocalScript in StarterPlayerScripts, R6, tool-less test rig.
-- Left click = combo. Studio only as written (RegisterKeyframeSequence); for live, set IDS[name] = "rbxassetid://..." after publishing.
local Players = game:GetService("Players")
local UIS = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local KSP = game:GetService("KeyframeSequenceProvider")
local RS = game:GetService("ReplicatedStorage")

local CHAIN = { "MyMove" }           -- clip names in ReplicatedStorage.CombatClips, combo order
local IDS = {}                       -- [name] = published animation id
local HIT_PAUSE, SHAKE, STRIDE = 0.1, 0.5, 2.4   -- light hit. Finisher: 0.18, 1, 3.5

local player = Players.LocalPlayer
local busy, queued, index, last = false, false, 1, 0

local function shake(power)
	local t0 = os.clock()
	local conn
	conn = RunService.RenderStepped:Connect(function()
		local k = 1 - (os.clock() - t0) / 0.25
		if k <= 0 then conn:Disconnect() return end
		local cam = workspace.CurrentCamera
		cam.CFrame *= CFrame.Angles(math.rad((math.random() - 0.5) * 3 * power * k), math.rad((math.random() - 0.5) * 3 * power * k), 0)
	end)
end

local function step(root, stride) -- one step forward along the flat look direction, stopped by walls
	local look = Vector3.new(root.CFrame.LookVector.X, 0, root.CFrame.LookVector.Z).Unit
	local params = RaycastParams.new()
	params.FilterDescendantsInstances = { root.Parent }
	if workspace:Raycast(root.Position, look * 3, params) then return end
	local moved, t = 0, 0
	while t < 0.16 do
		t += RunService.Heartbeat:Wait()
		local d = stride * math.min(t / 0.16, 1) - moved
		moved += d
		root.CFrame += look * d
	end
end

local function swing()
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local animator = hum and hum:FindFirstChildOfClass("Animator")
	if not animator then return end
	if busy then queued = true return end
	busy = true
	if os.clock() - last > 1 then index = 1 end
	local name = CHAIN[index]
	index = index % #CHAIN + 1
	local clip = RS.CombatClips[name]
	local anim = Instance.new("Animation")
	anim.AnimationId = IDS[name] or KSP:RegisterKeyframeSequence(clip)
	local track = animator:LoadAnimation(anim)
	track.Priority = Enum.AnimationPriority.Action
	track:Play(0.06)
	local hit = clip:GetAttribute("HitTime") or 0.25
	local cancel = clip:GetAttribute("CancelTime") or hit + 0.25
	task.delay(math.max(hit - 0.1, 0), step, char.HumanoidRootPart, STRIDE)
	while track.IsPlaying and track.TimePosition < hit do RunService.Heartbeat:Wait() end
	-- tell the server here (it must re-check range and cooldown itself; never trust the client's damage)
	track:AdjustSpeed(0)             -- hit pause: the weight. Only when something was struck, in a real game
	shake(SHAKE)
	task.wait(HIT_PAUSE)
	track:AdjustSpeed(1)
	while track.IsPlaying and track.TimePosition < cancel do RunService.Heartbeat:Wait() end
	last, busy = os.clock(), false
	if queued then queued = false swing() end
end

UIS.InputBegan:Connect(function(input, processed)
	if not processed and input.UserInputType == Enum.UserInputType.MouseButton1 then task.spawn(swing) end
end)
