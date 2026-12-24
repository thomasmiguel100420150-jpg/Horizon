--!strict
-- O que o servidor publica e aplica em cada jogador. Main e Admin usam o mesmo caminho.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local DataService = require(script.Parent.DataService)

local PlayerService = {}

local function eventValue(name: string): number
	return (Workspace:GetAttribute(name) :: number?) or 1
end

-- Multiplicador de moedas passageiro: evento do servidor x poder dado pelo Admin.
function PlayerService.boost(player: Player): number
	local power = if player:GetAttribute("AdminPower") then Config.Admin.PowerBoost else 1
	return power * eventValue("EventCoins")
end

-- Atributos do Player replicam sozinhos; o cliente lê daqui e nunca escreve de volta.
function PlayerService.publish(player: Player, profile: Economy.Profile)
	player:SetAttribute("Coins", profile.coins)
	player:SetAttribute("Rebirths", profile.rebirths)
	player:SetAttribute("Boost", PlayerService.boost(player))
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

function PlayerService.root(player: Player): BasePart?
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	return if root and root:IsA("BasePart") then root else nil
end

function PlayerService.applySpeed(player: Player)
	local session = DataService.get(player)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if session and humanoid then
		local power = if player:GetAttribute("AdminSpeed") then Config.Admin.SpeedBoost else 1
		humanoid.WalkSpeed = Economy.walkSpeed(session.profile.levels.Speed) * power * eventValue("EventSpeed")
	end
end

-- Esconde ou devolve uma peça, guardando a transparência que ela tinha.
local function hide(item: Instance, hidden: boolean)
	if not (item:IsA("BasePart") or item:IsA("Decal")) then
		return
	end
	local visible = item :: any
	if hidden and item:GetAttribute("ShownAs") == nil then
		item:SetAttribute("ShownAs", visible.Transparency)
		visible.Transparency = 1
	elseif not hidden and item:GetAttribute("ShownAs") ~= nil then
		visible.Transparency = item:GetAttribute("ShownAs")
		item:SetAttribute("ShownAs", nil)
	end
end

-- Reaplica tudo no personagem atual. Roda a cada respawn e a cada mudança do Admin.
function PlayerService.applyCharacter(player: Player)
	PlayerService.applySpeed(player)
	local character, root = player.Character, PlayerService.root(player)
	if not character or not root then
		return
	end
	root.Anchored = player:GetAttribute("AdminFrozen") == true
	local hidden = player:GetAttribute("AdminHidden") == true
	for _, item in character:GetDescendants() do
		hide(item, hidden)
	end
	local humanoid = character:FindFirstChildOfClass("Humanoid")
	if humanoid then
		humanoid.DisplayDistanceType = if hidden
			then Enum.HumanoidDisplayDistanceType.None
			else Enum.HumanoidDisplayDistanceType.Viewer
	end
end

function PlayerService.watchCharacter(player: Player, character: Model)
	-- Roupas e acessórios chegam depois do corpo.
	character.DescendantAdded:Connect(function(item)
		if player:GetAttribute("AdminHidden") == true then
			hide(item, true)
		end
	end)
	PlayerService.applyCharacter(player)
end

-- Um evento do servidor mudou: atualiza bônus e velocidade de todo mundo.
function PlayerService.refreshAll()
	for _, player in Players:GetPlayers() do
		local session = DataService.get(player)
		if session then
			PlayerService.publish(player, session.profile)
			PlayerService.applySpeed(player)
		end
	end
end

return PlayerService
