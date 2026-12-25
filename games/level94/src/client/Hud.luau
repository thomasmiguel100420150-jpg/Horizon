--!strict
-- Visor de filmadora: REC, contador, poeira de filme, vinheta e legendas.
local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")

local Hud = {}
local gui = Instance.new("ScreenGui")
gui.Name = "Filmadora"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = true
gui.DisplayOrder = 5
local safe = Instance.new("ScreenGui")
safe.Name = "Visor"
safe.ResetOnSpawn = false
safe.DisplayOrder = 6
safe.ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets

local INK = Color3.fromRGB(236, 232, 216)

local function label(parent: Instance, text: string, pos: UDim2, anchor: Vector2, size: UDim2, px: number): TextLabel
	local l = Instance.new("TextLabel")
	l.BackgroundTransparency = 1
	l.Font = Enum.Font.RobotoMono
	l.TextColor3 = INK
	l.TextStrokeTransparency = 0.65
	l.Text = text
	l.TextSize = px
	l.Position, l.AnchorPoint, l.Size = pos, anchor, size
	l.TextXAlignment = if anchor.X == 0 then Enum.TextXAlignment.Left elseif anchor.X == 1 then Enum.TextXAlignment.Right else Enum.TextXAlignment.Center
	l.Parent = parent
	return l
end

local rec = label(safe, "● REC", UDim2.new(0, 24, 0, 14), Vector2.zero, UDim2.fromOffset(120, 24), 18)
rec.TextColor3 = Color3.fromRGB(228, 70, 58)
local clock = label(safe, "00:00:00", UDim2.new(0, 24, 0, 38), Vector2.zero, UDim2.fromOffset(160, 20), 15)
local phase = label(safe, "", UDim2.new(1, -24, 0, 14), Vector2.new(1, 0), UDim2.fromOffset(240, 22), 16)
local ropes = label(safe, "CORDAS 0/6", UDim2.new(1, -24, 0, 38), Vector2.new(1, 0), UDim2.fromOffset(240, 20), 15)
local subtitle = label(safe, "", UDim2.new(0.5, 0, 0.8, 0), Vector2.new(0.5, 0.5), UDim2.new(0.8, 0, 0, 60), 20)
subtitle.TextWrapped = true
subtitle.TextTransparency = 1
subtitle.TextStrokeTransparency = 1

local bar = Instance.new("Frame")
bar.AnchorPoint, bar.Position, bar.Size = Vector2.new(0.5, 1), UDim2.new(0.5, 0, 1, -14), UDim2.fromOffset(160, 3)
bar.BackgroundColor3, bar.BorderSizePixel, bar.BackgroundTransparency = INK, 0, 1
bar.Parent = safe

-- vinheta: quatro bordas em degradê
local EDGES: { { size: UDim2, pos: UDim2, rot: number } } = {
	{ size = UDim2.fromScale(1, 0.28), pos = UDim2.fromScale(0, 0), rot = 90 },
	{ size = UDim2.fromScale(1, 0.28), pos = UDim2.fromScale(0, 0.72), rot = -90 },
	{ size = UDim2.fromScale(0.2, 1), pos = UDim2.fromScale(0, 0), rot = 0 },
	{ size = UDim2.fromScale(0.2, 1), pos = UDim2.fromScale(0.8, 0), rot = 180 },
}
for i, d in EDGES do
	local f = Instance.new("Frame")
	f.Name = `Vinheta{i}`
	f.BackgroundColor3, f.BorderSizePixel = Color3.new(), 0
	f.Size, f.Position = d.size, d.pos
	local g = Instance.new("UIGradient")
	g.Rotation = d.rot
	g.Transparency = NumberSequence.new(0.55, 1)
	g.Parent = f
	f.Parent = gui
end

-- poeira e riscos de película
local dust: { Frame } = {}
for i = 1, 26 do
	local f = Instance.new("Frame")
	f.BorderSizePixel = 0
	f.BackgroundColor3 = if i % 3 == 0 then Color3.new() else INK
	f.Parent = gui
	table.insert(dust, f)
end

local lid = {}
for i = 0, 1 do
	local f = Instance.new("Frame")
	f.Name = "Palpebra"
	f.BackgroundColor3, f.BorderSizePixel, f.ZIndex = Color3.new(), 0, 20
	f.AnchorPoint, f.Position, f.Size = Vector2.new(0, i), UDim2.fromScale(0, i), UDim2.fromScale(1, 0.51)
	f.Parent = gui
	lid[i + 1] = f
end
local fade = Instance.new("Frame")
fade.BorderSizePixel, fade.ZIndex, fade.Size, fade.BackgroundTransparency = 0, 30, UDim2.fromScale(1, 1), 1
fade.Parent = gui
local card = label(gui, "", UDim2.fromScale(0.5, 0.5), Vector2.new(0.5, 0.5), UDim2.fromScale(0.8, 0.5), 26)
card.ZIndex, card.TextWrapped = 31, true
card.TextTransparency, card.TextStrokeTransparency = 1, 1

local balance = Instance.new("TextButton")
balance.Name = "Balanco"
balance.BackgroundTransparency = 1
balance.Font, balance.TextSize, balance.TextColor3 = Enum.Font.RobotoMono, 14, INK
balance.TextStrokeTransparency = 0.65
balance.TextXAlignment = Enum.TextXAlignment.Left
balance.Position, balance.Size = UDim2.new(0, 24, 0, 58), UDim2.fromOffset(200, 36)
balance.Parent = safe
Hud.BalanceButton = balance

function Hud.start()
	local pg = Players.LocalPlayer:WaitForChild("PlayerGui")
	gui.Parent, safe.Parent = pg, pg
end

local token = 0
function Hud.say(text: string, seconds: number)
	token += 1
	local mine = token
	subtitle.Text = text
	TweenService:Create(subtitle, TweenInfo.new(0.4), { TextTransparency = 0, TextStrokeTransparency = 0.5 }):Play()
	task.delay(seconds, function()
		if token == mine then
			TweenService:Create(subtitle, TweenInfo.new(0.8), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
		end
	end)
end

function Hud.lids(open: number, seconds: number)
	for _, f in lid do
		TweenService:Create(f, TweenInfo.new(seconds, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { Size = UDim2.fromScale(1, 0.51 * (1 - open)) }):Play()
	end
end

function Hud.fade(color: Color3, transparency: number, seconds: number)
	fade.BackgroundColor3 = color
	TweenService:Create(fade, TweenInfo.new(seconds), { BackgroundTransparency = transparency }):Play()
end

function Hud.card(text: string, color: Color3?)
	card.Text = text
	card.TextColor3 = color or INK
	TweenService:Create(card, TweenInfo.new(1), { TextTransparency = if text == "" then 1 else 0 }):Play()
end

function Hud.tick(elapsed: number, stamina: number, night: number)
	rec.TextTransparency = if elapsed % 1.2 < 0.75 then 0 else 1
	local s = math.floor(elapsed)
	clock.Text = string.format("%02d:%02d:%02d", s // 3600, s // 60 % 60, s % 60)
	bar.Size = UDim2.fromOffset(160 * stamina, 3)
	bar.BackgroundTransparency = if stamina > 0.99 then 1 else 0.35
	for i, f in dust do
		if math.random() < 0.6 then
			local scratch = i == 1 and math.random() < 0.25
			f.Size = if scratch then UDim2.new(0, 1, 1, 0) else UDim2.fromOffset(math.random(1, 3), math.random(1, 3))
			f.Position = UDim2.fromScale(math.random(), if scratch then 0 else math.random())
			f.BackgroundTransparency = if scratch then 0.85 else 0.55 + 0.35 * math.random() - 0.1 * night
		end
	end
end

function Hud.status(phaseName: string, n: number, total: number)
	phase.Text = string.upper(phaseName)
	phase.TextColor3 = if phaseName == "Noite" then Color3.fromRGB(228, 70, 58) else INK
	ropes.Text = `CORDAS {n}/{total}`
end

return Hud
