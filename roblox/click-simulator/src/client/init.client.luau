--!strict
-- Só mostra o estado e avisa intenções. Nada aqui vale moeda.
local State = require(script.State)
local Hud = require(script.Hud)
local Shop = require(script.Shop)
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

local renders = {
	Settings.start(screens.Settings),
	Shop.start(screens.Shop, open),
	Rebirth.start(screens.Rebirth),
	Hud.start(playerGui:WaitForChild("Hud"), playerGui, open),
}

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
