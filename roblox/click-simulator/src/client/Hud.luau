--!strict
local GuiService = game:GetService("GuiService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local RateLimiter = require(ReplicatedStorage.Shared.Core.RateLimiter)
local Motion = require(ReplicatedStorage.Shared.Toybox.ScreenMotion)
local State = require(script.Parent.State)
local play = require(script.Parent.Sounds)

local MAX_GAINS = 12
local SAVE_WARNINGS: { [string]: string } = {
	off = "Studio sem DataStore: o progresso não será salvo",
	failing = "Problema ao salvar. Tentando de novo...",
}

local Hud = {}

function Hud.start(gui: any, playerGui: Instance, open: (string) -> ())
	local top, bottom, rail, side = gui.Top, gui.Bottom, gui.Rail, gui.Side
	local camera = Workspace.CurrentCamera :: Camera
	Motion.grade(gui)

	local function fit()
		local scale = math.clamp(camera.ViewportSize.Y / 800, 0.55, 1.4)
		for _, block in { top, bottom, rail, side } do
			block.Fit.Scale = scale
		end
	end
	camera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
	fit()

	-- As janelas são desenhadas no mundo 3D, atrás da HUD: ela sai da frente enquanto uma está aberta.
	local function menuOpen(): boolean
		return playerGui:GetAttribute("MenuOpen") == true
	end
	playerGui:GetAttributeChangedSignal("MenuOpen"):Connect(function()
		gui.Enabled = not menuOpen()
		-- Sem isto o pulo e o direcional ficam por cima da janela no celular.
		GuiService.TouchControlsEnabled = not menuOpen()
	end)

	local shortcuts: { [string]: any } = {
		Shop = rail.OpenShop,
		Rebirth = rail.OpenRebirth,
		Settings = rail.OpenSettings,
		Admin = side.OpenAdmin,
	}
	for name, button in shortcuts do
		Motion.press(button, function()
			play("Menu")
			open(name)
		end, 1.08)
	end

	local gains = 0
	local function showGain(amount: number)
		if gains >= MAX_GAINS or not State.setting("Effects") then
			return
		end
		gains += 1
		local gain = bottom.Gain:Clone()
		gain.Name = "GainCopy"
		gain.Label.Text = "+" .. Economy.format(amount)
		-- Sobe pelos lados do botão, sem cobrir a dica.
		local side = if math.random() < 0.5 then -1 else 1
		gain.Position += UDim2.fromOffset(side * math.random(195, 225), math.random(90, 130))
		gain.Visible = true
		gain.Parent = bottom
		if not Motion.reduced() then
			local scale = Motion.scaler(gain)
			scale.Scale = 0.4
			Motion.tw(scale, 0.2, { Scale = 1 }, Enum.EasingStyle.Back)
			Motion.tw(gain, 0.7, { Position = gain.Position - UDim2.fromOffset(0, 90) })
		end
		Motion.tw(gain.Icon, 0.7, { ImageTransparency = 1 }, Enum.EasingStyle.Quart, Enum.EasingDirection.In)
		Motion.tw(gain.Label, 0.7, { TextTransparency = 1 }, Enum.EasingStyle.Quart, Enum.EasingDirection.In)
		Motion.tw(gain.Label.UIStroke, 0.7, { Transparency = 1 }, Enum.EasingStyle.Quart, Enum.EasingDirection.In)
		task.delay(0.7, function()
			gain:Destroy()
			gains -= 1
		end)
	end

	-- Mesmo limite do servidor, para não mandar pacote que seria recusado.
	local limiter = RateLimiter.new(Config.Click.MaxPerSecond, 1)
	local function click()
		if menuOpen() or not State.loaded() or not RateLimiter.take(limiter, os.clock()) then
			return
		end
		ReplicatedStorage.Remotes.Click:FireServer()
		play("Click")
		showGain(
			Economy.coinsPerClick(State.number("LevelClick"), State.number("Rebirths"), State.inTraining())
				* State.boost()
		)
	end

	Motion.press(bottom.ClickButton, click, 1.04)
	local function bounce()
		if not Motion.reduced() then
			bottom.ClickButton.Press.Scale = 0.92
			Motion.tw(bottom.ClickButton.Press, 0.2, { Scale = 1 }, Enum.EasingStyle.Back)
		end
	end
	-- No celular, um toque em qualquer lugar livre da tela também é um clique.
	UserInputService.TouchTapInWorld:Connect(function(_, processed)
		if not processed and not menuOpen() then
			click()
			bounce()
		end
	end)
	UserInputService.InputBegan:Connect(function(input, processed)
		local pressed = input.UserInputType == Enum.UserInputType.MouseButton1 or input.KeyCode == Enum.KeyCode.ButtonR2
		if pressed and not processed and not menuOpen() then
			click()
			bounce()
		end
	end)

	-- Evento do servidor, com contagem regressiva.
	task.spawn(function()
		while true do
			local name = Workspace:GetAttribute("EventName") :: string?
			top.EventTag.Visible = name ~= nil
			if name then
				local left = ((Workspace:GetAttribute("EventEnds") :: number?) or 0) - Workspace:GetServerTimeNow()
				left = math.max(0, math.ceil(left))
				top.EventTag.Label.Text = string.format("%s   %d:%02d", name, left // 60, left % 60)
			end
			task.wait(0.5)
		end
	end)

	return function()
		local coins, rebirths = State.number("Coins"), State.number("Rebirths")
		local clickLevel, inTraining = State.number("LevelClick"), State.inTraining()
		top.CoinBar.Coins.Text = Economy.format(coins)
		local perClick = Economy.coinsPerClick(clickLevel, rebirths, inTraining) * State.boost()
		local perSecond = Economy.autoPerSecond(clickLevel, State.number("LevelAuto"), rebirths) * State.boost()
		top.CoinBar.Rate.Text = `+{Economy.format(perClick)} por clique   +{Economy.format(perSecond)}/s`

		local ratio = State.rebirthGoal()
		State.fill(top.Goal, ratio)
		top.Goal.Label.Text = if ratio >= 1 then "REBIRTH PRONTO!" else `Rebirth {math.floor(ratio * 100)}%`
		rail.OpenRebirthBadge.Visible = ratio >= 1

		local affordable = false
		for _, id in Config.UpgradeOrder do
			local cost = Economy.nextCost(id, State.number("Level" .. id))
			affordable = affordable or (cost ~= nil and coins >= cost)
		end
		rail.OpenShopBadge.Visible = affordable

		bottom.TrainingTag.Visible = inTraining
		bottom.Hint.Text = if inTraining then "" else "Vá para a área de treino: cliques x2"

		local warning = SAVE_WARNINGS[(State.player:GetAttribute("SaveStatus") :: string?) or ""]
		top.SaveWarning.Visible = warning ~= nil
		top.SaveWarning.Label.Text = warning or ""
	end
end

return Hud
