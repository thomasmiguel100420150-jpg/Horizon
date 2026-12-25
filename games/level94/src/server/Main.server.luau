--!strict
local CollectionService = game:GetService("CollectionService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Layout = require(Shared.Layout)
local Net = require(Shared.Net)
local DayCycle = require(Shared.Core.DayCycle)
local Height = require(Shared.Core.Height)(Layout)
local TerrainBuilder = require(script.Parent.TerrainBuilder)
local Entities = require(script.Parent.Entities)

print("[Level94] servidor", Config.Build)
assert(Workspace:FindFirstChild("Mapa"), "Mapa ausente: rode tools/bake.luau e o rojo build")

local keys: { [Player]: { [number]: boolean } } = {}
local busy: { [Player]: boolean } = {}
local ready = false

local function count(player: Player): number
	local n = 0
	local mine = keys[player]
	if mine then
		for _ in mine do
			n += 1
		end
	end
	return n
end

local function publish(player: Player)
	local mine = keys[player]
	player:SetAttribute("Cordas", count(player))
	for id = 1, Config.KeysNeeded do
		player:SetAttribute(`Corda{id}`, mine ~= nil and mine[id] == true)
	end
end

local function rootOf(player: Player): BasePart?
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	return if root and root:IsA("BasePart") then root else nil
end

local function near(player: Player, part: BasePart, dist: number): boolean
	local root = rootOf(player)
	return root ~= nil and (root.Position - part.Position).Magnitude <= dist
end

local function spawnCharacter(player: Player)
	if player.Parent and ready then
		player:SetAttribute("SafeUntil", os.clock() + 8)
		player:SetAttribute("Lanterna", false)
		player:LoadCharacterAsync()
	end
end

local function join(player: Player)
	if keys[player] then
		return
	end
	keys[player] = {}
	publish(player)
	player.CharacterAdded:Connect(function(char)
		local hum = char:WaitForChild("Humanoid", 10)
		if hum and hum:IsA("Humanoid") then
			hum.Died:Once(function()
				task.wait(2.5)
				if player.Character == char and not busy[player] then
					spawnCharacter(player)
				end
			end)
		end
	end)
	spawnCharacter(player)
end

Players.PlayerAdded:Connect(join)
Players.PlayerRemoving:Connect(function(player)
	keys[player] = nil
	busy[player] = nil
end)

-- portas: a posição fechada fica guardada; o ângulo sai dela, sem acumular erro
for _, leaf in CollectionService:GetTagged("Porta") do
	local model = leaf.Parent
	local prompt = leaf:FindFirstChildOfClass("ProximityPrompt")
	local hinge = leaf:GetAttribute("Dobradica")
	if leaf:IsA("BasePart") and model and model:IsA("Model") and prompt and typeof(hinge) == "CFrame" then
		local pieces = {}
		for _, p in model:GetDescendants() do
			if p:IsA("BasePart") then
				pieces[p] = hinge:ToObjectSpace(p.CFrame)
			end
		end
		local open, moving = false, false
		prompt.Triggered:Connect(function(player)
			if moving or not near(player, leaf, 14) then
				return
			end
			moving = true
			open = not open
			local pivot = hinge * CFrame.Angles(0, if open then math.rad(-100) else 0, 0)
			local info = TweenInfo.new(0.9, Enum.EasingStyle.Quad, Enum.EasingDirection.InOut)
			leaf.CanCollide = false
			leaf:SetAttribute("Aberta", open)
			for part, offset in pieces do
				TweenService:Create(part, info, { CFrame = pivot * offset }):Play()
			end
			task.wait(0.95)
			leaf.CanCollide = true
			prompt.ActionText = if open then "Fechar" else "Abrir"
			moving = false
		end)
	end
end

for _, stem in CollectionService:GetTagged("CordaChave") do
	local model = stem.Parent
	local id = model and model:GetAttribute("Id")
	local prompt = stem:FindFirstChildOfClass("ProximityPrompt")
	if stem:IsA("BasePart") and typeof(id) == "number" and prompt then
		prompt.Triggered:Connect(function(player)
			local mine = keys[player]
			if mine and not mine[id] and near(player, stem, 14) then
				mine[id] = true
				publish(player)
				Net.get("KeyTaken"):FireClient(player, id, count(player))
			end
		end)
	end
end

for _, point in CollectionService:GetTagged("Rei") do
	local prompt = point:FindFirstChildOfClass("ProximityPrompt")
	if point:IsA("BasePart") and prompt then
		prompt.Triggered:Connect(function(player)
			if busy[player] or not near(player, point, 18) then
				return
			end
			local n = count(player)
			if n < Config.KeysNeeded then
				Net.get("NeedKeys"):FireClient(player, Config.KeysNeeded - n)
				return
			end
			busy[player] = true
			Net.get("Ending"):FireClient(player)
			task.wait(15)
			if player.Parent then
				keys[player] = {}
				publish(player)
				busy[player] = nil
				spawnCharacter(player)
			end
		end)
	end
end

local lastLight: { [Player]: number } = {}
Net.get("Flashlight").OnServerEvent:Connect(function(player, on: unknown)
	local now = os.clock()
	if typeof(on) ~= "boolean" or now - (lastLight[player] or 0) < 0.1 then
		return
	end
	lastLight[player] = now
	player:SetAttribute("Lanterna", on)
end)
Players.PlayerRemoving:Connect(function(player)
	lastLight[player] = nil
end)

local function caught(player: Player, model: Model)
	if busy[player] then
		return
	end
	busy[player] = true
	player:SetAttribute("SafeUntil", os.clock() + 20)
	local root = rootOf(player)
	if root then
		root.Anchored = true
	end
	-- perde uma corda
	local mine = keys[player]
	if mine then
		for id = Config.KeysNeeded, 1, -1 do
			if mine[id] then
				mine[id] = nil
				break
			end
		end
	end
	Net.get("Caught"):FireClient(player, model)
	task.delay(2.6, function()
		busy[player] = nil
		if player.Parent then
			publish(player)
			spawnCharacter(player)
		end
	end)
end

-- as colinas não acabam: quem passa da borda volta pelo outro lado
task.spawn(function()
	while true do
		task.wait(0.5)
		for _, player in Players:GetPlayers() do
			local root = rootOf(player)
			local char = player.Character
			if root and char and not busy[player] then
				local p = root.Position
				local r = math.sqrt(p.X * p.X + p.Z * p.Z)
				if r > Config.LoopRadius then
					local k = -(Config.LoopRadius - 30) / r
					local x, z = p.X * k, p.Z * k
					Net.get("Looped"):FireClient(player)
					char:PivotTo(CFrame.new(x, Height.at(x, z) + 4, z) * root.CFrame.Rotation)
				end
			end
		end
	end
end)

TerrainBuilder.build()
Workspace:SetAttribute("CicloInicio", Workspace:GetServerTimeNow())
ready = true
Workspace:SetAttribute("Pronto", true)
print("[Level94] terreno pronto")
for _, player in Players:GetPlayers() do
	if keys[player] then
		spawnCharacter(player)
	else
		task.spawn(join, player)
	end
end

Entities.start(caught)
local phase = ""
while true do
	local start = Workspace:GetAttribute("CicloInicio") :: number
	local _, now = DayCycle.sample(Config.Cycle, Workspace:GetServerTimeNow() - start)
	if now ~= phase then
		phase = now
		Workspace:SetAttribute("Fase", phase)
		if phase == "Amanhecer" or phase == "Dia" then
			Entities.clear()
		end
	end
	if phase == "Noite" then
		Entities.spawnNight()
	end
	task.wait(1)
end
