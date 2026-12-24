--!strict
-- O servidor decide tudo. Os remotes trazem só a intenção; valores são sempre calculados aqui.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local RateLimiter = require(ReplicatedStorage.Shared.Core.RateLimiter)
local DataService = require(script.Parent.DataService)

local Remotes = ReplicatedStorage.Remotes
local trainingZone = Workspace.Map.TrainingZone :: BasePart

type Limits = { click: RateLimiter.Limiter, menu: RateLimiter.Limiter }
local limits: { [Player]: Limits } = {}

local function isInTraining(player: Player): boolean
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	if not root or not root:IsA("BasePart") then
		return false
	end
	local offset = trainingZone.CFrame:PointToObjectSpace(root.Position)
	local half = trainingZone.Size / 2
	return math.abs(offset.X) <= half.X and math.abs(offset.Y) <= half.Y and math.abs(offset.Z) <= half.Z
end

local function applySpeed(player: Player)
	local session = DataService.get(player)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if session and humanoid then
		humanoid.WalkSpeed = Economy.walkSpeed(session.profile.levels.Speed)
	end
end

-- Atributos do Player replicam sozinhos; o cliente lê daqui e nunca escreve de volta.
local function publish(player: Player, profile: Economy.Profile)
	player:SetAttribute("Coins", profile.coins)
	player:SetAttribute("Rebirths", profile.rebirths)
	for id, level in profile.levels do
		player:SetAttribute("Level" .. id, level)
	end
	for key, value in profile.settings do
		player:SetAttribute("Setting" .. key, value)
	end
	local stats = player:FindFirstChild("leaderstats")
	if stats then
		(stats:FindFirstChild("Moedas") :: IntValue).Value = profile.coins;
		(stats:FindFirstChild("Rebirths") :: IntValue).Value = profile.rebirths
	end
end

local function createLeaderstats(player: Player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	for _, name in { "Moedas", "Rebirths" } do
		local value = Instance.new("IntValue")
		value.Name = name
		value.Parent = stats
	end
	stats.Parent = player
end

local function onCharacter(player: Player, character: Model)
	-- O personagem nasce de novo com a velocidade padrão, então reaplica a cada respawn.
	if character:WaitForChild("Humanoid", 10) and player.Character == character then
		applySpeed(player)
	end
end

local function onPlayer(player: Player)
	if limits[player] then
		return
	end
	limits[player] = {
		click = RateLimiter.new(Config.Click.MaxPerSecond, 1),
		menu = RateLimiter.new(8, 1),
	}
	player.CharacterAdded:Connect(function(character)
		onCharacter(player, character)
	end)

	local session = DataService.load(player)
	if not session then
		return
	end
	createLeaderstats(player)
	publish(player, session.profile)
	applySpeed(player) -- o personagem pode ter nascido antes do load terminar
	player:SetAttribute("Loaded", true)
end

Remotes.Click.OnServerEvent:Connect(function(player: Player)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.click, os.clock()) then
		return
	end
	local profile = session.profile
	Economy.addCoins(profile, Economy.coinsPerClick(profile.levels.Click, profile.rebirths, isInTraining(player)))
	publish(player, profile)
end)

Remotes.BuyUpgrade.OnServerEvent:Connect(function(player: Player, id: unknown)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.menu, os.clock()) then
		return
	end
	if type(id) == "string" and Economy.buy(session.profile, id) then
		publish(player, session.profile)
		applySpeed(player)
	end
end)

Remotes.Rebirth.OnServerEvent:Connect(function(player: Player)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.menu, os.clock()) then
		return
	end
	if Economy.rebirth(session.profile) then
		publish(player, session.profile)
		applySpeed(player)
	end
end)

Remotes.SetSetting.OnServerEvent:Connect(function(player: Player, key: unknown, value: unknown)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.menu, os.clock()) then
		return
	end
	if type(key) == "string" and type(value) == "boolean" and Economy.setSetting(session.profile, key, value) then
		publish(player, session.profile)
	end
end)

DataService.start()
Players.PlayerAdded:Connect(onPlayer)
Players.PlayerRemoving:Connect(function(player)
	limits[player] = nil
end)
for _, player in Players:GetPlayers() do
	task.spawn(onPlayer, player)
end

-- Clique automático: uma vez por segundo.
task.spawn(function()
	while true do
		task.wait(1)
		for player, session in DataService.all() do
			local profile = session.profile
			local income = Economy.autoPerSecond(profile.levels.Click, profile.levels.Auto, profile.rebirths)
			if income > 0 then
				Economy.addCoins(profile, income)
				publish(player, profile)
			end
		end
	end
end)

-- Avisa a UI quem está na área de treino. O bônus em si é conferido em cada clique.
while true do
	task.wait(0.25)
	for player in DataService.all() do
		player:SetAttribute("InTraining", isInTraining(player))
	end
end
