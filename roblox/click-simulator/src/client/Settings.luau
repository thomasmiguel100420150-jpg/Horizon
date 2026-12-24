--!strict
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Kit = require(ReplicatedStorage.Shared.Toybox.ScreenKit)
local Motion = require(ReplicatedStorage.Shared.Toybox.ScreenMotion)
local Quality = require(script.Parent.Quality)
local State = require(script.Parent.State)
local play = require(script.Parent.Sounds)

local Settings = {}

function Settings.start(gui: any)
	local pop = gui.Window.Pop
	Motion.window(gui, Vector2.new(900, 336), function()
		Motion.cascade({ pop.Sound, pop.Effects, pop.Motion, pop.Light }, 0.05)
	end)
	for key in Config.Settings do
		Motion.press(pop[key].Toggle, function()
			play("Menu")
			ReplicatedStorage.Remotes.SetSetting:FireServer(key, not State.setting(key))
		end, 1.06)
	end

	-- O modo leve é de cada aparelho: o mesmo jogador pode querer tudo ligado no PC.
	Motion.press(pop.Light.Toggle, function()
		play("Menu")
		Quality.set(not Quality.light)
	end, 1.06)
	local function showLight()
		pop.Light.Toggle.Label.Text = if Quality.light then "SIM" else "NÃO"
		State.paint(pop.Light.Toggle, if Quality.light then Kit.C.buy else Kit.C.close)
	end
	Quality.changed = showLight
	showLight()

	return function()
		Motion.still = not State.setting("Motion")
		for key in Config.Settings do
			local on, toggle = State.setting(key), pop[key].Toggle
			toggle.Label.Text = if on then "SIM" else "NÃO"
			State.paint(toggle, if on then Kit.C.buy else Kit.C.close)
		end
	end
end

return Settings
