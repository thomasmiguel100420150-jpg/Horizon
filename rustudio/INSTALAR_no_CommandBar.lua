-- INSTALADOR: cola tudo isso no Command Bar do Rustudio (View > Command Bar) e aperta Enter.
-- Cria os scripts do ragdoll e do universo nos lugares certos. Pode rodar de novo que ele substitui.
local SSS = game:GetService("ServerScriptService")
local SPS = game:GetService("StarterPlayer"):WaitForChild("StarterPlayerScripts")
local where = { ServerScriptService = SSS, StarterPlayerScripts = SPS }
local function put(name, class, parentName, src)
	local parent = where[parentName]
	local old = parent:FindFirstChild(name)
	if old then old:Destroy() end
	local s = Instance.new(class)
	s.Name = name
	s.Source = src
	s.Parent = parent
end
workspace.StreamingEnabled = true
pcall(function() workspace.StreamingTargetRadius = 1024 end)

put("RagdollServer", "Script", "ServerScriptService", [====[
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
]====])

put("RagdollClient", "LocalScript", "StarterPlayerScripts", [====[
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
]====])

put("Universo", "LocalScript", "StarterPlayerScripts", [====[
-- Universo (LocalScript em StarterPlayer > StarterPlayerScripts)
-- Universo procedural infinito dividido em setores. Só existe o que tá perto de você:
--   * setores no raio VIEW_RADIUS: só a estrela (bola neon barata, LOD longe)
--   * setores no raio DETAIL_RADIUS: sistema completo (planetas, luas, anéis, asteroides, órbitas)
-- Quando você sai de perto, o setor é destruído. Tudo é gerado por semente,
-- então quando você volta o mesmo sistema aparece igualzinho.
-- Gerado só no cliente: zero replicação, zero lag no servidor.
-- Voar: F (ou botão). Shift = turbo. Q/E = diminui/aumenta velocidade.

local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Lighting = game:GetService("Lighting")

local player = Players.LocalPlayer
local camera = workspace.CurrentCamera

----------------------------------------------------------------- config
local SEED = 1337
local SECTOR = 1500          -- tamanho do setor em studs
local VIEW_RADIUS = 3        -- setores visíveis (só estrela)
local DETAIL_RADIUS = 1      -- setores com sistema completo
local BUILD_BUDGET = 0.004   -- segundos por frame gastos criando coisa (evita travadinha)
local SYSTEM_CHANCE = 0.55   -- chance base de ter estrela no setor
local CENTER = Vector3.new(0, 0, 0) -- o universo nasce em volta da origem

----------------------------------------------------------------- céu
Lighting.ClockTime = 0
Lighting.Brightness = 1
Lighting.Ambient = Color3.fromRGB(25, 25, 35)
Lighting.OutdoorAmbient = Color3.fromRGB(20, 20, 30)
Lighting.FogEnd = SECTOR * (VIEW_RADIUS + 0.5)
Lighting.FogColor = Color3.new(0, 0, 0)
pcall(function()
	Lighting.GlobalShadows = false -- sombra no espaço gigante pesa muito
end)
local sky = Lighting:FindFirstChildOfClass("Sky") or Instance.new("Sky")
sky.StarCount = 3000
pcall(function() sky.CelestialBodiesShown = false end)
sky.Parent = Lighting

local root = Instance.new("Folder")
root.Name = "Universo"
root.Parent = workspace

----------------------------------------------------------------- utilidades
local function hash(x, y, z)
	-- hash inteiro determinístico por setor
	local M = 4294967296
	local h = bit32.bxor((x * 73856093) % M, (y * 19349663) % M, (z * 83492791) % M, (SEED * 2654435761) % M)
	return h % 2147483646 + 1
end

local function key(x, y, z)
	return x .. "," .. y .. "," .. z
end

-- Densidade em formato de galáxia espiral (braços no plano XZ, disco fino em Y)
local function galaxyDensity(pos)
	local p = pos - CENTER
	local r = Vector2.new(p.X, p.Z).Magnitude / SECTOR
	local angle = math.atan2(p.Z, p.X)
	local arms = 0.5 + 0.5 * math.cos(2 * angle - r * 0.35) -- 2 braços
	local disk = math.exp(-math.abs(p.Y / SECTOR) / 2.5)
	local core = math.exp(-r / 12)
	return math.clamp((0.35 + 0.65 * arms) * disk + core, 0.08, 1)
end

local STAR_TYPES = {
	{ name = "Anã vermelha", color = Color3.fromRGB(255, 110, 70),  size = { 30, 60 },   w = 40 },
	{ name = "Amarela",      color = Color3.fromRGB(255, 225, 120), size = { 60, 110 },  w = 30 },
	{ name = "Branca",       color = Color3.fromRGB(235, 240, 255), size = { 70, 130 },  w = 15 },
	{ name = "Azul",         color = Color3.fromRGB(120, 170, 255), size = { 110, 200 }, w = 8 },
	{ name = "Gigante",      color = Color3.fromRGB(255, 150, 60),  size = { 200, 320 }, w = 5 },
	{ name = "Buraco negro", color = Color3.fromRGB(0, 0, 0),       size = { 60, 100 },  w = 2 },
}

local PLANET_LOOKS = {
	{ mat = Enum.Material.Rock,       colors = { Color3.fromRGB(140, 110, 90), Color3.fromRGB(110, 100, 95) } },
	{ mat = Enum.Material.Sand,       colors = { Color3.fromRGB(210, 160, 100), Color3.fromRGB(190, 120, 70) } },
	{ mat = Enum.Material.Grass,      colors = { Color3.fromRGB(70, 140, 80), Color3.fromRGB(60, 120, 160) } },
	{ mat = Enum.Material.Ice,        colors = { Color3.fromRGB(190, 225, 255), Color3.fromRGB(230, 240, 255) } },
	{ mat = Enum.Material.Basalt,     colors = { Color3.fromRGB(60, 40, 40), Color3.fromRGB(40, 35, 45) } },
	{ mat = Enum.Material.CrackedLava,colors = { Color3.fromRGB(255, 90, 30), Color3.fromRGB(200, 60, 20) } },
	{ mat = Enum.Material.SmoothPlastic, colors = { Color3.fromRGB(220, 190, 140), Color3.fromRGB(170, 140, 200), Color3.fromRGB(120, 160, 220) } }, -- gasosos
	{ mat = Enum.Material.Glacier,    colors = { Color3.fromRGB(150, 210, 230) } },
}

local function pickWeighted(rng, list)
	local total = 0
	for _, v in ipairs(list) do total += v.w end
	local n = rng:NextNumber() * total
	for _, v in ipairs(list) do
		n -= v.w
		if n <= 0 then return v end
	end
	return list[#list]
end

local function ball(size, color, mat, pos, parent)
	local p = Instance.new("Part")
	p.Shape = Enum.PartType.Ball
	p.Size = Vector3.new(size, size, size)
	p.Color = color
	p.Material = mat
	p.Anchored = true
	p.CanCollide = true
	p.CanTouch = false
	p.CanQuery = true
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Position = pos
	p.Parent = parent
	return p
end

----------------------------------------------------------------- dados de um setor
-- Retorna a "receita" do setor (sem criar nada). Barato.
local function sectorRecipe(x, y, z)
	if x == 0 and y == 0 and z == 0 then
		return nil -- setor do spawn fica livre
	end
	local rng = Random.new(hash(x, y, z))
	local origin = Vector3.new(x, y, z) * SECTOR
	local density = galaxyDensity(origin)
	if rng:NextNumber() > SYSTEM_CHANCE * density then
		return nil
	end
	local star = pickWeighted(rng, STAR_TYPES)
	local margin = SECTOR * 0.3
	local recipe = {
		rngSeed = rng:NextInteger(1, 2 ^ 30),
		star = star,
		starSize = rng:NextNumber(star.size[1], star.size[2]),
		pos = origin + Vector3.new(
			rng:NextNumber(-SECTOR / 2 + margin, SECTOR / 2 - margin),
			rng:NextNumber(-SECTOR / 2 + margin, SECTOR / 2 - margin) * 0.4,
			rng:NextNumber(-SECTOR / 2 + margin, SECTOR / 2 - margin)
		),
	}
	return recipe
end

----------------------------------------------------------------- construção (em etapas, pra não travar)
local sectors = {}   -- key -> { recipe, level = "far"|"near", model, orbits }
local orbiters = {}  -- lista de {part, center, radius, speed, phase, tilt, parentOrbit}
local buildQueue = {}

local function buildFar(s)
	local r = s.recipe
	local m = Instance.new("Model")
	m.Name = "Setor"
	local sun = ball(r.starSize, r.star.color, Enum.Material.Neon, r.pos, m)
	sun.Name = "Estrela"
	sun.CanCollide = false
	if r.star.name == "Buraco negro" then
		sun.Material = Enum.Material.SmoothPlastic
		-- disco de acreção
		local disk = Instance.new("Part")
		disk.Name = "Disco"
		disk.Shape = Enum.PartType.Cylinder
		disk.Size = Vector3.new(2, r.starSize * 3.2, r.starSize * 3.2)
		disk.CFrame = CFrame.new(r.pos) * CFrame.Angles(0, 0, math.rad(90))
		disk.Color = Color3.fromRGB(255, 140, 40)
		disk.Material = Enum.Material.Neon
		disk.Transparency = 0.35
		disk.Anchored = true
		disk.CanCollide = false
		disk.CastShadow = false
		disk.Parent = m
	end
	m.Parent = root
	s.model = m
	s.sun = sun
end

local function addOrbit(part, center, radius, speed, phase, tiltCF, parentRef)
	local o = {
		part = part, center = center, radius = radius, speed = speed,
		phase = phase, tilt = tiltCF, parentRef = parentRef,
	}
	table.insert(orbiters, o)
	return o
end

local function buildNear(s)
	local r = s.recipe
	local rng = Random.new(r.rngSeed)
	local m = s.model
	s.orbits = {}

	if r.star.name ~= "Buraco negro" then
		local light = Instance.new("PointLight")
		light.Range = 60
		light.Brightness = 3
		light.Color = r.star.color
		light.Shadows = false
		light.Parent = s.sun
	end
	s.sun.CanCollide = true

	local nPlanets = rng:NextInteger(1, 7)
	local dist = r.starSize * 0.8 + 60
	for i = 1, nPlanets do
		dist += rng:NextNumber(40, 110)
		if dist > SECTOR * 0.45 then break end
		local look = PLANET_LOOKS[rng:NextInteger(1, #PLANET_LOOKS)]
		local gas = look.mat == Enum.Material.SmoothPlastic
		local size = gas and rng:NextNumber(35, 80) or rng:NextNumber(8, 30)
		local color = look.colors[rng:NextInteger(1, #look.colors)]
		local planet = ball(size, color, look.mat, r.pos + Vector3.new(dist, 0, 0), m)
		planet.Name = "Planeta" .. i

		local tilt = CFrame.Angles(math.rad(rng:NextNumber(-8, 8)), 0, math.rad(rng:NextNumber(-8, 8)))
		local orbit = addOrbit(planet, r.pos, dist, (1 / math.sqrt(dist)) * rng:NextNumber(0.6, 1.4), rng:NextNumber(0, math.pi * 2), tilt, nil)
		table.insert(s.orbits, orbit)

		-- anéis
		if gas and rng:NextNumber() < 0.5 then
			local ring = Instance.new("Part")
			ring.Name = "Anel"
			ring.Shape = Enum.PartType.Cylinder
			ring.Size = Vector3.new(0.6, size * 2.2, size * 2.2)
			ring.Color = color:Lerp(Color3.new(1, 1, 1), 0.4)
			ring.Material = Enum.Material.Glass
			ring.Transparency = 0.5
			ring.Anchored = true
			ring.CanCollide = false
			ring.CastShadow = false
			ring.Parent = m
			local ro = addOrbit(ring, r.pos, dist, orbit.speed, orbit.phase, tilt, nil)
			ro.ringTilt = CFrame.Angles(math.rad(rng:NextNumber(-25, 25)), 0, math.rad(90))
			table.insert(s.orbits, ro)
		end

		-- luas
		local nMoons = gas and rng:NextInteger(0, 3) or rng:NextInteger(0, 1)
		for j = 1, nMoons do
			local msize = rng:NextNumber(2, 6)
			local moon = ball(msize, Color3.fromRGB(180, 180, 175), Enum.Material.Slate, planet.Position, m)
			moon.Name = "Lua" .. j
			local mo = addOrbit(moon, nil, size * 0.5 + 8 + j * 9, rng:NextNumber(0.6, 1.5), rng:NextNumber(0, math.pi * 2), CFrame.Angles(math.rad(rng:NextNumber(-20, 20)), 0, 0), orbit)
			table.insert(s.orbits, mo)
		end
	end

	-- cinturão de asteroides
	if rng:NextNumber() < 0.35 then
		local beltR = dist + rng:NextNumber(50, 120)
		if beltR < SECTOR * 0.48 then
			for k = 1, 40 do
				local a = (k / 40) * math.pi * 2 + rng:NextNumber(-0.05, 0.05)
				local rr = beltR + rng:NextNumber(-15, 15)
				local rock = Instance.new("Part")
				rock.Name = "Asteroide"
				rock.Size = Vector3.new(rng:NextNumber(2, 7), rng:NextNumber(2, 6), rng:NextNumber(2, 7))
				rock.Material = Enum.Material.Rock
				rock.Color = Color3.fromRGB(100, 90, 85)
				rock.Anchored = true
				rock.CastShadow = false
				rock.CFrame = CFrame.new(r.pos + Vector3.new(math.cos(a) * rr, rng:NextNumber(-6, 6), math.sin(a) * rr))
					* CFrame.Angles(rng:NextNumber(0, 6), rng:NextNumber(0, 6), rng:NextNumber(0, 6))
				rock.Parent = m
			end
		end
	end
	s.nearBuilt = true
end

local function removeOrbits(s)
	if not s.orbits then return end
	local dead = {}
	for _, o in ipairs(s.orbits) do dead[o] = true end
	for i = #orbiters, 1, -1 do
		if dead[orbiters[i]] then table.remove(orbiters, i) end
	end
	s.orbits = nil
end

local function demoteToFar(s)
	-- Apaga detalhes, mantém só a estrela
	removeOrbits(s)
	for _, c in ipairs(s.model:GetChildren()) do
		if c ~= s.sun and c.Name ~= "Disco" then
			c:Destroy()
		end
	end
	local light = s.sun:FindFirstChildOfClass("PointLight")
	if light then light:Destroy() end
	s.sun.CanCollide = false
	s.nearBuilt = false
end

local function unload(k)
	local s = sectors[k]
	if not s then return end
	removeOrbits(s)
	if s.model then s.model:Destroy() end
	sectors[k] = nil
end

----------------------------------------------------------------- streaming
local lastSector
local function sectorOf(pos)
	return math.floor(pos.X / SECTOR + 0.5), math.floor(pos.Y / SECTOR + 0.5), math.floor(pos.Z / SECTOR + 0.5)
end

local function refresh(cx, cy, cz)
	local wanted = {}
	buildQueue = {}
	for x = cx - VIEW_RADIUS, cx + VIEW_RADIUS do
		for y = cy - VIEW_RADIUS, cy + VIEW_RADIUS do
			for z = cz - VIEW_RADIUS, cz + VIEW_RADIUS do
				local dx, dy, dz = x - cx, y - cy, z - cz
				local d = math.max(math.abs(dx), math.abs(dy), math.abs(dz))
				if dx * dx + dy * dy + dz * dz <= (VIEW_RADIUS + 0.5) ^ 2 then
					local k = key(x, y, z)
					local near = d <= DETAIL_RADIUS
					wanted[k] = near and "near" or "far"
					local s = sectors[k]
					if s == nil then
						local recipe = sectorRecipe(x, y, z)
						s = { recipe = recipe, empty = recipe == nil }
						sectors[k] = s
					end
					if not s.empty then
						table.insert(buildQueue, { k = k, near = near, d = d })
					end
				end
			end
		end
	end
	-- descarrega o que ficou longe / rebaixa o que saiu do raio de detalhe
	for k, s in pairs(sectors) do
		if not wanted[k] then
			unload(k)
		elseif wanted[k] == "far" and s.nearBuilt then
			demoteToFar(s)
		end
	end
	-- mais perto primeiro
	table.sort(buildQueue, function(a, b) return a.d > b.d end)
end

local function processQueue()
	local t0 = os.clock()
	while #buildQueue > 0 and os.clock() - t0 < BUILD_BUDGET do
		local job = table.remove(buildQueue) -- pega o mais perto (fim da lista)
		local s = sectors[job.k]
		if s and not s.empty then
			if not s.model then buildFar(s) end
			if job.near and not s.nearBuilt then buildNear(s) end
		end
	end
end

----------------------------------------------------------------- órbitas (só dos sistemas carregados)
local clock = 0
local function updateOrbits(dt)
	clock += dt
	for _, o in ipairs(orbiters) do
		local center = o.center
		if o.parentRef then
			center = o.parentRef.part.Position
		end
		local a = o.phase + clock * o.speed
		local offset = o.tilt:VectorToWorldSpace(Vector3.new(math.cos(a) * o.radius, 0, math.sin(a) * o.radius))
		local pos = center + offset
		if o.ringTilt then
			o.part.CFrame = CFrame.new(pos) * o.tilt * o.ringTilt
		else
			o.part.CFrame = CFrame.new(pos) * CFrame.Angles(0, a * 0.5, 0)
		end
	end
end

----------------------------------------------------------------- voo
local flying = false
local speed = 120
local lv, ao, att

local function getParts()
	local char = player.Character
	if not char then return end
	return char:FindFirstChildOfClass("Humanoid"), char:FindFirstChild("HumanoidRootPart")
end

local function setFlying(on)
	local hum, hrp = getParts()
	if not (hum and hrp) then return end
	if on and player.Character:GetAttribute("Ragdolled") then return end
	flying = on
	if on then
		att = Instance.new("Attachment")
		att.Name = "VooAtt"
		att.Parent = hrp
		lv = Instance.new("LinearVelocity")
		lv.Attachment0 = att
		lv.MaxForce = math.huge
		lv.VectorVelocity = Vector3.zero
		lv.RelativeTo = Enum.ActuatorRelativeTo.World
		lv.Parent = hrp
		ao = Instance.new("AlignOrientation")
		ao.Mode = Enum.OrientationAlignmentMode.OneAttachment
		ao.Attachment0 = att
		ao.MaxTorque = math.huge
		ao.Responsiveness = 30
		ao.Parent = hrp
		hum.PlatformStand = true
	else
		if lv then lv:Destroy() end
		if ao then ao:Destroy() end
		if att then att:Destroy() end
		lv, ao, att = nil, nil, nil
		hum.PlatformStand = false
	end
end

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then return end
	if input.KeyCode == Enum.KeyCode.F then
		setFlying(not flying)
	elseif input.KeyCode == Enum.KeyCode.E then
		speed = math.min(speed * 1.5, 3000)
	elseif input.KeyCode == Enum.KeyCode.Q then
		speed = math.max(speed / 1.5, 20)
	end
end)

player.CharacterAdded:Connect(function()
	flying = false
	lv, ao, att = nil, nil, nil
end)

local function updateFlight()
	if not flying or not lv then return end
	local hum = getParts()
	if not hum then return end
	local cam = camera.CFrame
	-- MoveDirection funciona no teclado E no analógico do celular
	local rel = cam:VectorToObjectSpace(hum.MoveDirection)
	local dir = cam:VectorToWorldSpace(Vector3.new(rel.X, 0, rel.Z))
	if UserInputService:IsKeyDown(Enum.KeyCode.Space) then dir += Vector3.yAxis end
	if UserInputService:IsKeyDown(Enum.KeyCode.LeftControl) then dir -= Vector3.yAxis end
	local s = speed
	if UserInputService:IsKeyDown(Enum.KeyCode.LeftShift) then s *= 4 end
	if dir.Magnitude > 0.01 then dir = dir.Unit end
	lv.VectorVelocity = dir * s
	ao.CFrame = cam.Rotation
end

----------------------------------------------------------------- HUD
local gui = Instance.new("ScreenGui")
gui.Name = "UniversoGui"
gui.ResetOnSpawn = false
gui.Parent = player:WaitForChild("PlayerGui")

local function mkButton(text, pos, cb)
	local b = Instance.new("TextButton")
	b.Size = UDim2.fromOffset(110, 44)
	b.Position = pos
	b.BackgroundColor3 = Color3.fromRGB(30, 30, 40)
	b.BackgroundTransparency = 0.2
	b.TextColor3 = Color3.new(1, 1, 1)
	b.Font = Enum.Font.GothamBold
	b.TextSize = 16
	b.Text = text
	b.Parent = gui
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, 10)
	c.Parent = b
	b.Activated:Connect(cb)
	return b
end
mkButton("Voar (F)", UDim2.new(1, -125, 1, -280), function() setFlying(not flying) end)
mkButton("Vel +", UDim2.new(1, -125, 1, -330), function() speed = math.min(speed * 1.5, 3000) end)
mkButton("Vel -", UDim2.new(1, -240, 1, -330), function() speed = math.max(speed / 1.5, 20) end)

local info = Instance.new("TextLabel")
info.Size = UDim2.fromOffset(260, 22)
info.Position = UDim2.fromOffset(10, 10)
info.BackgroundTransparency = 1
info.TextColor3 = Color3.fromRGB(200, 220, 255)
info.TextXAlignment = Enum.TextXAlignment.Left
info.Font = Enum.Font.Code
info.TextSize = 14
info.Parent = gui

----------------------------------------------------------------- loop
RunService.Heartbeat:Connect(function(dt)
	local focus = camera.Focus.Position
	local _, hrp = getParts()
	if hrp then focus = hrp.Position end

	local cx, cy, cz = sectorOf(focus)
	if not lastSector or lastSector[1] ~= cx or lastSector[2] ~= cy or lastSector[3] ~= cz then
		lastSector = { cx, cy, cz }
		refresh(cx, cy, cz)
	end
	processQueue()
	updateOrbits(dt)
	updateFlight()

	local loaded = 0
	for _, s in pairs(sectors) do if s.model then loaded += 1 end end
	info.Text = string.format("Setor %d,%d,%d | sistemas: %d | vel: %d", cx, cy, cz, loaded, speed)
end)
]====])

print("Ragdoll + Universo instalados! Aperta Play. F = voar, R = ragdoll, Q/E = velocidade")