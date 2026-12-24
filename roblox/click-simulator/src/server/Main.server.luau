--!strict
-- O servidor decide tudo. Os remotes trazem só a intenção; valores são sempre calculados aqui.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local RateLimiter = require(ReplicatedStorage.Shared.Core.RateLimiter)
local Admin = require(script.Parent.Admin)
local DataService = require(script.Parent.DataService)
local PlayerService = require(script.Parent.PlayerService)

local Remotes = ReplicatedStorage.Remotes
local trainingZone = Workspace.Map.TrainingZone :: BasePart

type Limits = { click: RateLimiter.Limiter, menu: RateLimiter.Limiter }
local limits: { [Player]: Limits } = {}

-- A área de treino é um círculo.
local function isInTraining(player: Player): boolean
	local root = PlayerService.root(player)
	if not root then
		return false
	end
	local offset = root.Position - trainingZone.Position
	local radius = trainingZone.Size.X / 2
	return offset.X ^ 2 + offset.Z ^ 2 <= radius ^ 2 and math.abs(offset.Y) <= trainingZone.Size.Y / 2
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
	-- O personagem nasce de novo com a velocidade padrão, então reaplica tudo a cada respawn.
	local ready = character:WaitForChild("HumanoidRootPart", 10) and character:WaitForChild("Humanoid", 10)
	if ready and player.Character == character then
		PlayerService.watchCharacter(player, character)
	end
end

local function onPlayer(player: Player)
	if limits[player] or not Admin.mayJoin(player) then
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
	PlayerService.publish(player, session.profile)
	PlayerService.applySpeed(player) -- o personagem pode ter nascido antes do load terminar
	player:SetAttribute("Loaded", true)
	Admin.setup(player)
end

Remotes.Click.OnServerEvent:Connect(function(player: Player)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.click, os.clock()) then
		return
	end
	local profile = session.profile
	local coins = Economy.coinsPerClick(profile.levels.Click, profile.rebirths, isInTraining(player))
	Economy.addCoins(profile, coins * PlayerService.boost(player))
	PlayerService.publish(player, profile)
end)

Remotes.BuyUpgrade.OnServerEvent:Connect(function(player: Player, id: unknown)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.menu, os.clock()) then
		return
	end
	if type(id) == "string" and Economy.buy(session.profile, id) then
		PlayerService.publish(player, session.profile)
		PlayerService.applySpeed(player)
	end
end)

Remotes.Rebirth.OnServerEvent:Connect(function(player: Player)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.menu, os.clock()) then
		return
	end
	if Economy.rebirth(session.profile) then
		PlayerService.publish(player, session.profile)
		PlayerService.applySpeed(player)
	end
end)

Remotes.SetSetting.OnServerEvent:Connect(function(player: Player, key: unknown, value: unknown)
	local session, limit = DataService.get(player), limits[player]
	if not session or not limit or not RateLimiter.take(limit.menu, os.clock()) then
		return
	end
	if type(key) == "string" and type(value) == "boolean" and Economy.setSetting(session.profile, key, value) then
		PlayerService.publish(player, session.profile)
	end
end)

DataService.start()
Admin.start()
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
				Economy.addCoins(profile, income * PlayerService.boost(player))
				PlayerService.publish(player, profile)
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
