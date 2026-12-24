--!strict
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Kit = require(ReplicatedStorage.Shared.Toybox.ScreenKit)
local Motion = require(ReplicatedStorage.Shared.Toybox.ScreenMotion)
local State = require(script.Parent.State)
local play = require(script.Parent.Sounds)

local Settings = {}

function Settings.start(gui: any)
	local pop = gui.Window.Pop
	Motion.window(gui, Vector2.new(520, 430), function()
		Motion.cascade({ pop.Sound, pop.Effects, pop.Motion }, 0.05)
	end)
	for key in Config.Settings do
		Motion.press(pop[key].Toggle, function()
			play("Menu")
			ReplicatedStorage.Remotes.SetSetting:FireServer(key, not State.setting(key))
		end, 1.06)
	end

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
