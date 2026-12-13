-- RagdollServer (Script em ServerScriptService)
-- Ragdoll realista: troca os Motor6D por juntas com limites de articulação
-- (cotovelo e joelho só dobram pra um lado, pescoço/cintura pouco, ombro/quadril amplos).
-- Funciona com R15 e R6. Morreu = vira ragdoll. Tecla R / botão = ragdoll ligado/desligado.
-- As partes do ragdoll ganham DragDetector, então dá pra pegar e arrastar com o mouse/dedo.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local remote = ReplicatedStorage:FindFirstChild("RagdollEvent")
if not remote then
	remote = Instance.new("RemoteEvent")
	remote.Name = "RagdollEvent"
	remote.Parent = ReplicatedStorage
end

-- Limites por junta. kind = "hinge" (dobradiça) ou "ball" (bola e soquete).
-- ball: cone = quanto pode inclinar, twist = quanto pode girar no próprio eixo.
-- hinge: lo/hi em graus em volta do eixo X da junta.
local LIMITS = {
	-- R15
	Neck          = { kind = "ball",  cone = 35, twistLo = -45, twistHi = 45 },
	Waist         = { kind = "ball",  cone = 20, twistLo = -25, twistHi = 25 },
	Root          = { kind = "ball",  cone = 10, twistLo = -10, twistHi = 10 },
	LeftShoulder  = { kind = "ball",  cone = 95, twistLo = -70, twistHi = 70 },
	RightShoulder = { kind = "ball",  cone = 95, twistLo = -70, twistHi = 70 },
	LeftElbow     = { kind = "hinge", lo = -2,   hi = 135 },
	RightElbow    = { kind = "hinge", lo = -2,   hi = 135 },
	LeftWrist     = { kind = "ball",  cone = 35, twistLo = -20, twistHi = 20 },
	RightWrist    = { kind = "ball",  cone = 35, twistLo = -20, twistHi = 20 },
	LeftHip       = { kind = "ball",  cone = 70, twistLo = -25, twistHi = 25 },
	RightHip      = { kind = "ball",  cone = 70, twistLo = -25, twistHi = 25 },
	LeftKnee      = { kind = "hinge", lo = -135, hi = 2 },
	RightKnee     = { kind = "hinge", lo = -135, hi = 2 },
	LeftAnkle     = { kind = "ball",  cone = 25, twistLo = -10, twistHi = 10 },
	RightAnkle    = { kind = "ball",  cone = 25, twistLo = -10, twistHi = 10 },
	-- R6
	["Left Shoulder"]  = { kind = "ball", cone = 95, twistLo = -70, twistHi = 70 },
	["Right Shoulder"] = { kind = "ball", cone = 95, twistLo = -70, twistHi = 70 },
	["Left Hip"]       = { kind = "ball", cone = 70, twistLo = -25, twistHi = 25 },
	["Right Hip"]      = { kind = "ball", cone = 70, twistLo = -25, twistHi = 25 },
	RootJoint          = { kind = "ball", cone = 10, twistLo = -10, twistHi = 10 },
}
local DEFAULT = { kind = "ball", cone = 45, twistLo = -30, twistHi = 30 }

local RAGDOLL_TAG = "RagdollJoint"

local function isRagdolled(character)
	return character:GetAttribute("Ragdolled") == true
end

local function makeJoint(motor)
	local p0, p1 = motor.Part0, motor.Part1
	if not (p0 and p1) then return end
	local info = LIMITS[motor.Name] or DEFAULT

	local a0 = Instance.new("Attachment")
	a0.Name = RAGDOLL_TAG .. "A0"
	a0.CFrame = motor.C0
	a0.Parent = p0

	local a1 = Instance.new("Attachment")
	a1.Name = RAGDOLL_TAG .. "A1"
	a1.CFrame = motor.C1
	a1.Parent = p1

	local c
	if info.kind == "hinge" then
		c = Instance.new("HingeConstraint")
		c.LimitsEnabled = true
		c.LowerAngle = info.lo
		c.UpperAngle = info.hi
		c.Restitution = 0
	else
		c = Instance.new("BallSocketConstraint")
		c.LimitsEnabled = true
		c.UpperAngle = info.cone
		c.TwistLimitsEnabled = true
		c.TwistLowerAngle = info.twistLo
		c.TwistUpperAngle = info.twistHi
		c.Restitution = 0
		-- Um pouco de atrito na junta deixa o corpo "mole" mas sem tremer
		pcall(function()
			c.MaxFrictionTorque = 4
		end)
	end
	c.Name = RAGDOLL_TAG
	c.Attachment0 = a0
	c.Attachment1 = a1
	c.Parent = p1

	-- Partes ligadas não colidem entre si (evita explosão de física)
	local nc = Instance.new("NoCollisionConstraint")
	nc.Name = RAGDOLL_TAG .. "NC"
	nc.Part0 = p0
	nc.Part1 = p1
	nc.Parent = p1
end

local function addDrag(part)
	if part:FindFirstChild("RagdollDrag") then return end
	local ok, dd = pcall(Instance.new, "DragDetector")
	if not ok then return end
	dd.Name = "RagdollDrag"
	pcall(function()
		dd.ResponseStyle = Enum.DragDetectorResponseStyle.Physical
		dd.DragStyle = Enum.DragDetectorDragStyle.TranslateViewPlane
		dd.MaxForce = 40000
		dd.Responsiveness = 25
		dd.MaxActivationDistance = 60
	end)
	dd.Parent = part
end

local function ragdoll(character)
	if isRagdolled(character) then return end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	local root = character:FindFirstChild("HumanoidRootPart")
	if not humanoid then return end
	character:SetAttribute("Ragdolled", true)

	for _, d in ipairs(character:GetDescendants()) do
		if d:IsA("Motor6D") and d.Part0 and d.Part1 then
			-- Não solta o HumanoidRootPart: ele vira um "fantasma" sem colisão grudado no tronco
			local touchesRoot = (d.Part0 == root or d.Part1 == root)
			if not touchesRoot then
				makeJoint(d)
				d.Enabled = false
			end
		end
	end

	-- Só as partes do corpo (filhos diretos do personagem); acessórios ficam como estão
	for _, p in ipairs(character:GetChildren()) do
		if p:IsA("BasePart") then
			if p == root then
				p.CanCollide = false
				p.Massless = true
			else
				p.CanCollide = true -- membros batem no chão enquanto ragdoll
				addDrag(p)
			end
		end
	end

	humanoid.AutoRotate = false
	humanoid.PlatformStand = true

	local player = Players:GetPlayerFromCharacter(character)
	if player then
		remote:FireClient(player, true)
	else
		-- NPC: servidor controla a física
		humanoid:ChangeState(Enum.HumanoidStateType.Physical)
	end
end

local function unragdoll(character)
	if not isRagdolled(character) then return end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if not humanoid or humanoid.Health <= 0 then return end
	character:SetAttribute("Ragdolled", false)

	for _, d in ipairs(character:GetDescendants()) do
		if d.Name:sub(1, #RAGDOLL_TAG) == RAGDOLL_TAG or d.Name == "RagdollDrag" then
			d:Destroy()
		elseif d:IsA("Motor6D") then
			d.Enabled = true
		end
	end
	for _, p in ipairs(character:GetChildren()) do
		if p:IsA("BasePart") and p.Name ~= "HumanoidRootPart" then
			p.CanCollide = false
		end
	end
	humanoid.PlatformStand = false
	humanoid.AutoRotate = true

	local player = Players:GetPlayerFromCharacter(character)
	if player then
		remote:FireClient(player, false)
	else
		humanoid:ChangeState(Enum.HumanoidStateType.GettingUp)
	end
end

local function setupCharacter(character)
	local humanoid = character:WaitForChild("Humanoid", 10)
	if not humanoid then return end
	humanoid.BreakJointsOnDeath = false
	humanoid.RequiresNeck = false
	humanoid.Died:Connect(function()
		ragdoll(character)
	end)
end

-- Pancada forte (queda/batida) também derruba
local function setupFallRagdoll(character)
	local root = character:WaitForChild("HumanoidRootPart", 10)
	if not root then return end
	local last = Vector3.zero
	task.spawn(function()
		while character.Parent do
			local v = root.AssemblyLinearVelocity
			if (last - v).Magnitude > 85 and not isRagdolled(character) then
				ragdoll(character)
				task.delay(3, function()
					if character.Parent then unragdoll(character) end
				end)
			end
			last = v
			task.wait(0.1)
		end
	end)
end

Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function(character)
		setupCharacter(character)
		setupFallRagdoll(character)
	end)
end)
for _, player in ipairs(Players:GetPlayers()) do
	if player.Character then
		task.spawn(setupCharacter, player.Character)
		task.spawn(setupFallRagdoll, player.Character)
	end
end

remote.OnServerEvent:Connect(function(player, action)
	local character = player.Character
	if not character then return end
	if action == "toggle" then
		if isRagdolled(character) then unragdoll(character) else ragdoll(character) end
	end
end)

-- NPCs: qualquer Model com Humanoid colocado na pasta workspace.Bonecos vira ragdoll ao morrer
local folder = workspace:FindFirstChild("Bonecos")
if folder then
	local function hook(m)
		if m:IsA("Model") and m:FindFirstChildOfClass("Humanoid") then
			task.spawn(setupCharacter, m)
		end
	end
	for _, m in ipairs(folder:GetChildren()) do hook(m) end
	folder.ChildAdded:Connect(hook)
end

_G.Ragdoll = ragdoll
_G.Unragdoll = unragdoll
