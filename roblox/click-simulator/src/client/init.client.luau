--!strict
-- Só mostra o estado e avisa intenções. Nada aqui vale moeda.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local State = require(script.State)
local Admin = require(script.Admin)
local Fly = require(script.Fly)
local Notice = require(script.Notice)
local World = require(script.World)
local Hud = require(script.Hud)
local Shop = require(script.Shop)
local Quality = require(script.Quality)
local Rebirth = require(script.Rebirth)
local Settings = require(script.Settings)

local playerGui = State.player:WaitForChild("PlayerGui")
-- ResetOnSpawn = false em todas: as mesmas telas vivem a sessão inteira, então dá para guardar as referências.
local screens: { [string]: any } = {
	Shop = playerGui:WaitForChild("Shop"),
	Rebirth = playerGui:WaitForChild("Rebirth"),
	Settings = playerGui:WaitForChild("Settings"),
}

local function open(name: string)
	for key, gui in screens do
		gui:SetAttribute("Open", key == name)
	end
end

Quality.start()
local renders = {
	Settings.start(screens.Settings),
	Shop.start(screens.Shop, open),
	Rebirth.start(screens.Rebirth),
	Hud.start(playerGui:WaitForChild("Hud"), playerGui, open),
}
World.start(playerGui, open)
Fly.start()
local notice = playerGui:WaitForChild("Notice")
ReplicatedStorage.Remotes.Notice.OnClientEvent:Connect(function(text: string)
	Notice.show(notice, text)
end)

local adminName = if Quality.phone() then "AdminPhone" else "Admin"

-- O servidor só entrega esta tela para o admin, e depois de o jogador carregar.
local function onScreen(gui: Instance)
	if gui.Name == adminName and gui:IsA("ScreenGui") and not screens.Admin then
		screens.Admin = gui
		Admin.start(gui)
		playerGui:WaitForChild("Hud"):WaitForChild("Side").Visible = true
	end
end
playerGui.ChildAdded:Connect(onScreen)
local early = playerGui:FindFirstChild(adminName)
if early then
	onScreen(early)
end

local function render()
	if State.loaded() then
		for _, update in renders do
			update()
		end
	end
end

-- O servidor muda vários atributos de uma vez; junta tudo num render só.
local queued = false
State.player.AttributeChanged:Connect(function()
	if not queued then
		queued = true
		task.defer(function()
			queued = false
			render()
		end)
	end
end)
render()
