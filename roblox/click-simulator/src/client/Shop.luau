--!strict
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local Kit = require(ReplicatedStorage.Shared.Toybox.ScreenKit)
local Motion = require(ReplicatedStorage.Shared.Toybox.ScreenMotion)
local State = require(script.Parent.State)
local play = require(script.Parent.Sounds)

local PURPLE = Kit.cs("E8B8FF", "B26CF0", "7A2FC8")

local describe: { [string]: (number) -> (string, string) } = {
	Click = function(level)
		return Economy.format(Economy.coinsPerClick(level, State.number("Rebirths"), false)), "por clique"
	end,
	Auto = function(level)
		return Economy.format(level * Config.AutoClicksPerLevel), "cliques/s"
	end,
	Speed = function(level)
		return tostring(Economy.walkSpeed(level)), "de velocidade"
	end,
}

local Shop = {}

function Shop.start(gui: any, open: (string) -> ())
	local pop = gui.Window.Pop
	local cards = {}
	for _, id in Config.UpgradeOrder do
		table.insert(cards, pop[id])
	end

	local window = Motion.window(gui, Vector2.new(900, 560), function()
		Motion.cascade({ pop.Goal, table.unpack(cards) }, 0.05)
	end)

	for i, id in Config.UpgradeOrder do
		Motion.press(cards[i].Buy, function()
			ReplicatedStorage.Remotes.BuyUpgrade:FireServer(id)
		end, 1.05)
	end
	Motion.press(pop.Goal.Go, function()
		play("Menu")
		open("Rebirth")
	end, 1.05)

	-- Comemora só quando o servidor confirma a compra.
	for i, id in Config.UpgradeOrder do
		local last = State.number("Level" .. id)
		State.player:GetAttributeChangedSignal("Level" .. id):Connect(function()
			local level = State.number("Level" .. id)
			if window.open and level > last then
				play("Buy")
				Motion.sweep(cards[i].Buy)
				if State.setting("Effects") then
					Motion.burst(pop, cards[i].Position, 14)
				end
			end
			last = level
		end)
	end

	-- Um brilho passa de vez em quando no que já dá para comprar.
	task.spawn(function()
		while true do
			task.wait(2.6)
			if window.open and not Motion.reduced() then
				for i, id in Config.UpgradeOrder do
					local cost = Economy.nextCost(id, State.number("Level" .. id))
					if cost and State.number("Coins") >= cost then
						Motion.sweep(cards[i].Buy)
					end
				end
			end
		end
	end)

	return function()
		local coins = State.number("Coins")
		pop.Wallet.Label.Text = Economy.format(coins)

		local ratio, need = State.rebirthGoal()
		pop.Goal.Title.Text = `Próximo rebirth: x{Economy.multiplier(State.number("Rebirths") + 1)}`
		pop.Goal.Track.Label.Text = `{Economy.format(coins)} / {Economy.format(need)}`
		State.fill(pop.Goal.Track, ratio)
		State.paint(pop.Goal.Go, if ratio >= 1 then PURPLE else Kit.C.dark)

		for i, id in Config.UpgradeOrder do
			local card, level = cards[i], State.number("Level" .. id)
			local cost = Economy.nextCost(id, level)
			local now, unit = describe[id](level)
			card.Level.Text = `Nv. {level}`
			local after = if cost then describe[id](level + 1) else now
			-- Em nível alto os dois arredondam igual ("2.1K > 2.1K"): mostra um só.
			card.Effect.Text = if after ~= now then `{now} > {after} {unit}` else `{now} {unit}`
			card.Buy.Icon.Visible = cost ~= nil
			local label = card.Buy.Label
			label.Text = if cost then Economy.format(cost) else "MÁXIMO"
			label.Position = if cost then UDim2.new(0.5, 26, 0.5, 0) else UDim2.fromScale(0.5, 0.5)
			State.paint(card.Buy, if not cost then Kit.C.gold elseif coins >= cost then Kit.C.buy else Kit.C.dark)
		end
	end
end

return Shop
