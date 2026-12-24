--!strict
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local Kit = require(ReplicatedStorage.Shared.Toybox.ScreenKit)
local Motion = require(ReplicatedStorage.Shared.Toybox.ScreenMotion)
local State = require(script.Parent.State)
local play = require(script.Parent.Sounds)

local Rebirth = {}

function Rebirth.start(gui: any)
	local pop = gui.Window.Pop
	local window = Motion.window(gui, Vector2.new(720, 540), function()
		Motion.cascade({ pop.Card, pop.Track, pop.Confirm }, 0.06)
	end)

	Motion.press(pop.Confirm, function()
		ReplicatedStorage.Remotes.Rebirth:FireServer()
	end, 1.05)

	local last = State.number("Rebirths")
	State.player:GetAttributeChangedSignal("Rebirths"):Connect(function()
		local count = State.number("Rebirths")
		if window.open and count > last then
			play("Rebirth")
			Motion.sweep(pop.Confirm)
			if State.setting("Effects") then
				Motion.burst(pop, pop.Card.Position, 30)
			end
		end
		last = count
	end)

	return function()
		local rebirths, coins = State.number("Rebirths"), State.number("Coins")
		local ratio, need = State.rebirthGoal()
		pop.Card.Now.Text = `x{Economy.multiplier(rebirths)}`
		pop.Card.Next.Text = `x{Economy.multiplier(rebirths + 1)}`
		pop.Track.Label.Text = `{Economy.format(coins)} / {Economy.format(need)} moedas`
		State.fill(pop.Track, ratio)
		pop.Confirm.Label.Text = if ratio >= 1 then "FAZER REBIRTH" else `Faltam {Economy.format(need - coins)}`
		State.paint(pop.Confirm, if ratio >= 1 then Kit.C.buy else Kit.C.dark)
	end
end

return Rebirth
