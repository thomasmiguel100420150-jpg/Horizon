--!strict
-- As Animações: só existem à noite, andam a 12 quadros por segundo e não entram em casas.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Layout = require(Shared.Layout)
local Height = require(Shared.Core.Height)(Layout)
local Steer = require(Shared.Core.Steer)
local C = Config.Entity

type Entity = { model: Model, x: number, z: number, yaw: number, target: Player?, seen: number, wx: number, wz: number, repath: number }

local Entities = {}
local list: { Entity } = {}
local obstacles = Layout.obstacles()
local rng = Random.new()
local folder = Instance.new("Folder")
folder.Name = "Animacoes"
folder.Parent = Workspace

local function rootOf(player: Player): BasePart?
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if hum and hum.Health > 0 and root and root:IsA("BasePart") then
		return root
	end
	return nil
end

-- dá para caçar? (vivo, fora de casa, no nível do chão, sem proteção de renascimento)
local function huntable(player: Player): BasePart?
	local root = rootOf(player)
	if not root or (player:GetAttribute("SafeUntil") or 0) > os.clock() then
		return nil
	end
	local p = root.Position
	if Layout.insideHouse(p.X, p.Z) or p.Y - Height.at(p.X, p.Z) > 14 then
		return nil
	end
	return root
end

local function sees(e: Entity, player: Player, root: BasePart): boolean
	local dx, dz = root.Position.X - e.x, root.Position.Z - e.z
	local d = math.sqrt(dx * dx + dz * dz)
	local range = C.SightRange
	if player:GetAttribute("Lanterna") then
		range += C.FlashlightBonus
	end
	if (root.AssemblyLinearVelocity * Vector3.new(1, 0, 1)).Magnitude > Config.Move.Walk + 3 then
		range += C.SprintBonus
	end
	if d > range then
		return false
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	params.FilterDescendantsInstances = { folder, player.Character :: Model }
	local eye = Vector3.new(e.x, Height.at(e.x, e.z) + 8, e.z)
	return Workspace:Raycast(eye, root.Position - eye, params) == nil
end

local function spawnPoint(): (number?, number?)
	for _ = 1, 30 do
		local a, r = rng:NextNumber(0, 2 * math.pi), rng:NextNumber(60, 400)
		local x, z = math.cos(a) * r, math.sin(a) * r
		local ok = Layout.insideHouse(x, z) == nil
		local near = math.huge
		for _, p in Players:GetPlayers() do
			local root = rootOf(p)
			if root then
				near = math.min(near, (root.Position * Vector3.new(1, 0, 1) - Vector3.new(x, 0, z)).Magnitude)
			end
		end
		if ok and near > C.SpawnMin and near < C.SpawnMax then
			return x, z
		end
	end
	return nil, nil
end

function Entities.spawnNight()
	local template = ReplicatedStorage:WaitForChild("Assets"):WaitForChild("Animacao") :: Model
	local want = math.min(C.Max, C.Base + C.PerPlayer * #Players:GetPlayers())
	while #list < want do
		local x, z = spawnPoint()
		if not x or not z then
			break
		end
		local model = template:Clone()
		local entity: Entity = { model = model, x = x, z = z, yaw = 0, target = nil, seen = 0, wx = x, wz = z, repath = 0 }
		model:PivotTo(CFrame.new(x, Height.at(x, z) + 5.2, z))
		model.Parent = folder
		table.insert(list, entity)
	end
end

function Entities.clear()
	for _, e in list do
		e.model:Destroy()
	end
	table.clear(list)
end

local function think(e: Entity, dt: number, onCatch: (Player, Model) -> ())
	local now = os.clock()
	local target = e.target
	local root = if target and target.Parent then huntable(target) else nil
	if target and root then
		if sees(e, target, root) then
			e.seen = now
		elseif now - e.seen > C.LoseSeconds then
			root = nil
		end
	end
	if not root then
		e.target = nil
		local best = math.huge
		for _, p in Players:GetPlayers() do
			local r = huntable(p)
			if r then
				local d = (r.Position - Vector3.new(e.x, r.Position.Y, e.z)).Magnitude
				if d < best and sees(e, p, r) then
					best, root, e.target, e.seen = d, r, p, now
				end
			end
		end
	end

	local speed, tx, tz = C.WanderSpeed, e.wx, e.wz
	if root and e.target then
		speed, tx, tz = C.ChaseSpeed, root.Position.X, root.Position.Z
		e.wx, e.wz, e.repath = tx, tz, now + 6 -- depois de perder, procura onde viu pela última vez
	elseif now > e.repath or (e.x - e.wx) ^ 2 + (e.z - e.wz) ^ 2 < 16 then
		local a, r = rng:NextNumber(0, 2 * math.pi), rng:NextNumber(30, 330)
		e.wx, e.wz, e.repath = math.cos(a) * r, math.sin(a) * r, now + rng:NextNumber(12, 25)
	end

	local nx, nz = Steer.step(e.x, e.z, tx, tz, speed * dt, obstacles)
	local dx, dz = nx - e.x, nz - e.z
	if dx * dx + dz * dz > 1e-4 then
		e.yaw = math.atan2(-dx, -dz)
	end
	e.x, e.z = nx, nz
	local pos = Vector3.new(nx, Height.at(nx, nz) + 5.2, nz)
	if e.model.PrimaryPart then
		e.model.PrimaryPart.CFrame = CFrame.new(pos) * CFrame.Angles(0, e.yaw, 0)
	end
	local chasing = e.target ~= nil
	if e.model:GetAttribute("Cacando") ~= chasing then
		e.model:SetAttribute("Cacando", chasing)
	end
	if root and e.target and (root.Position - pos).Magnitude < C.CatchDistance + 2 then
		local flat = (root.Position - pos) * Vector3.new(1, 0, 1)
		if flat.Magnitude < C.CatchDistance then
			local victim = e.target
			e.target = nil
			onCatch(victim, e.model)
		end
	end
end

function Entities.start(onCatch: (Player, Model) -> ())
	task.spawn(function()
		local last = os.clock()
		while true do
			task.wait(1 / C.Fps)
			local now = os.clock()
			local dt = math.min(now - last, 0.25)
			last = now
			for _, e in table.clone(list) do
				think(e, dt, onCatch)
			end
		end
	end)
end

return Entities
