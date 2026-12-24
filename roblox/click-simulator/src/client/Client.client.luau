--!strict
-- Só mostra o estado e avisa intenções. Nada aqui vale moeda.
local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local Core = ReplicatedStorage.Shared:WaitForChild("Core")
local Economy = require(Core:WaitForChild("Economy"))
local RateLimiter = require(Core:WaitForChild("RateLimiter"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")

local player = Players.LocalPlayer
-- ResetOnSpawn = false: a mesma UI vive a sessão inteira, então dá para guardar as referências.
local hud = player:WaitForChild("PlayerGui"):WaitForChild("Hud") :: any

local GREEN, GREY, PINK = Color3.fromHex("36C26E"), Color3.fromHex("6B7391"), Color3.fromHex("C65BE8")
local MAX_FLOATERS = 12

local function read(name: string): number
	return (player:GetAttribute(name) :: number?) or 0
end

local function plural(count: number, singular: string, many: string): string
	return `{Economy.format(count)} {if count == 1 then singular else many}`
end

local describe: { [string]: (number) -> string } = {
	Click = function(level)
		return plural(Economy.coinsPerClick(level, read("Rebirths"), false), "moeda por clique", "moedas por clique")
	end,
	Auto = function(level)
		return plural(level * Config.AutoClicksPerLevel, "clique por segundo", "cliques por segundo")
	end,
	Speed = function(level)
		return `velocidade {Economy.walkSpeed(level)}`
	end,
}

local function renderShop(coins: number)
	for _, id in Config.UpgradeOrder do
		local row = hud.ShopPanel.List[id]
		local level = read("Level" .. id)
		local cost = Economy.nextCost(id, level)
		row.Level.Text = `Nível {level} de {Config.Upgrades[id].maxLevel}`
		row.Effect.Text = if cost
			then `{string.match(describe[id](level), "[%d%.]+%a*")} → {describe[id](level + 1)}`
			else describe[id](level)
		row.Buy.Text = if cost then Economy.format(cost) else "MÁX"
		row.Buy.BackgroundColor3 = if cost and coins >= cost then GREEN else GREY
	end
end

local function renderRebirth(coins: number, rebirths: number)
	local panel = hud.RebirthPanel
	local need = Economy.rebirthRequirement(rebirths)
	panel.Info.Text = `Zera moedas e upgrades. Seu multiplicador vai de x{Economy.multiplier(rebirths)} para `
		.. `x{Economy.multiplier(rebirths + 1)}, para sempre.`
	panel.Bar.Fill.Size = UDim2.fromScale(math.clamp(coins / need, 0, 1), 1)
	panel.Bar.Progress.Text = `{Economy.format(coins)} / {Economy.format(need)} moedas`
	panel.Confirm.BackgroundColor3 = if coins >= need then PINK else GREY
end

local SAVE_WARNINGS = {
	off = "Studio sem DataStore: o progresso não será salvo",
	failing = "Problema ao salvar. Tentando de novo...",
}

local function render()
	if not player:GetAttribute("Loaded") then
		return
	end
	local coins, rebirths = read("Coins"), read("Rebirths")
	local click, auto = read("LevelClick"), read("LevelAuto")
	local inTraining = player:GetAttribute("InTraining") == true

	hud.CoinBar.Coins.Text = plural(coins, "moeda", "moedas")
	hud.CoinBar.Rate.Text = `+{Economy.format(Economy.coinsPerClick(click, rebirths, inTraining))} por clique  `
		.. `+{Economy.format(Economy.autoPerSecond(click, auto, rebirths))}/s`
	hud.TrainingHint.Text = if inTraining then "Treinando: cliques x2!" else "Vá para a área de treino: cliques x2"

	local warning = SAVE_WARNINGS[player:GetAttribute("SaveStatus") :: any]
	hud.SaveWarning.Visible = warning ~= nil
	hud.SaveWarning.Text = warning or ""

	renderShop(coins)
	renderRebirth(coins, rebirths)
end

-- O servidor muda vários atributos de uma vez; junta tudo num render só.
local renderQueued = false
player.AttributeChanged:Connect(function()
	if not renderQueued then
		renderQueued = true
		task.defer(function()
			renderQueued = false
			render()
		end)
	end
end)

-- Efeitos ----------------------------------------------------------------

local floaters = 0
local function showGain(amount: number)
	if floaters >= MAX_FLOATERS then
		return
	end
	floaters += 1
	local label = hud.Floaters.Template:Clone()
	label.Text = `+{Economy.format(amount)}`
	label.Position += UDim2.fromOffset(math.random(-50, 50), 0)
	label.Visible = true
	label.Parent = hud.Floaters
	local info = TweenInfo.new(0.6, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
	local rise = if GuiService.ReducedMotionEnabled then 0 else 60
	TweenService:Create(label, info, {
		Position = label.Position - UDim2.fromOffset(0, rise),
		TextTransparency = 1,
	}):Play()
	TweenService:Create(label.Stroke, info, { Transparency = 1 }):Play()
	task.delay(0.6, function()
		label:Destroy()
		floaters -= 1
	end)
end

local function squish()
	if not GuiService.ReducedMotionEnabled then
		hud.ClickButton.Squish.Scale = 0.9
		local info = TweenInfo.new(0.15, Enum.EasingStyle.Back, Enum.EasingDirection.Out)
		TweenService:Create(hud.ClickButton.Squish, info, { Scale = 1 }):Play()
	end
end

-- Clique -----------------------------------------------------------------

-- Mesmo limite do servidor, para não mandar pacote que seria recusado.
local limiter = RateLimiter.new(Config.Click.MaxPerSecond, 1)

local function click()
	if not player:GetAttribute("Loaded") or not RateLimiter.take(limiter, os.clock()) then
		return
	end
	Remotes.Click:FireServer()
	squish()
	showGain(Economy.coinsPerClick(read("LevelClick"), read("Rebirths"), player:GetAttribute("InTraining") == true))
end

hud.ClickButton.Activated:Connect(click)
UserInputService.InputBegan:Connect(function(input, processed)
	local pressed = input.UserInputType == Enum.UserInputType.MouseButton1 or input.KeyCode == Enum.KeyCode.ButtonR2
	if pressed and not processed then
		click()
	end
end)

-- Painéis ----------------------------------------------------------------

local panels = { hud.ShopPanel, hud.RebirthPanel }

local function show(target: any?)
	for _, panel in panels do
		panel.Visible = panel == target and not panel.Visible
	end
	local open = target and target.Visible
	GuiService.SelectedObject = if open and UserInputService.PreferredInput == Enum.PreferredInput.Gamepad
		then target.Close
		else nil
end

hud.Menu.Shop.Activated:Connect(function()
	show(hud.ShopPanel)
end)
hud.Menu.Rebirth.Activated:Connect(function()
	show(hud.RebirthPanel)
end)
for _, panel in panels do
	panel.Close.Activated:Connect(function()
		show(nil)
	end)
end

for _, id in Config.UpgradeOrder do
	hud.ShopPanel.List[id].Buy.Activated:Connect(function()
		Remotes.BuyUpgrade:FireServer(id)
	end)
end
hud.RebirthPanel.Confirm.Activated:Connect(function()
	Remotes.Rebirth:FireServer()
end)

render()
