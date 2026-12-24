-- HUD 2D: moedas, progresso do rebirth, botão de clique e os atalhos da direita.
return function(K, I)
	local M, new = K.M, K.M.new
	local gui = new("ScreenGui", nil, {
		Name = "Hud",
		ResetOnSpawn = false,
		DisplayOrder = 5,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
		ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets,
	})
	-- Cada bloco tem um UIScale "Fit" que o cliente ajusta ao tamanho da tela.
	local function holder(name, w, h)
		local frame = new("Frame", gui, { Name = name, Size = UDim2.fromOffset(w, h), BackgroundTransparency = 1 })
		new("UIScale", frame, { Name = "Fit" })
		return frame
	end

	local top = holder("Top", 420, 222)
	local bar = K.panel(top, "CoinBar", UDim2.fromOffset(20, 6), Vector2.new(380, 88), K.C.body, 3, 0.9)
	K.icon(bar, I.Coins, 78, UDim2.fromOffset(50, 44), 6, -8).Name = "Icon"
	M.text(bar, "...", 42, {
		name = "Coins",
		pos = UDim2.fromOffset(98, 4),
		size = UDim2.fromOffset(270, 52),
		alignX = Enum.TextXAlignment.Left,
		z = 7,
		color = Color3.fromHex("FFE066"),
	})
	M.text(bar, "", 18, {
		name = "Rate",
		pos = UDim2.fromOffset(98, 54),
		size = UDim2.fromOffset(276, 24),
		alignX = Enum.TextXAlignment.Left,
		z = 7,
		w = 1.5,
		color = Color3.fromHex("DCE6F7"),
	})
	K.tight(bar, 5)

	local goal = K.panel(top, "Goal", UDim2.fromOffset(50, 102), Vector2.new(320, 32), K.C.dark, 3, 0.95)
	local fill = new("Frame", goal, {
		Name = "Fill",
		Size = UDim2.fromScale(0, 1),
		BackgroundColor3 = Color3.new(1, 1, 1),
		BorderSizePixel = 0,
		ZIndex = 4,
		Visible = false,
	})
	K.grad(fill, K.cs("E8B8FF", "B26CF0", "7A2FC8"))
	M.text(goal, "Rebirth 0%", 18, { name = "Label", z = 7, w = 1.5 })

	local warning = K.button(top, "SaveWarning", UDim2.fromOffset(0, 184), Vector2.new(420, 34), K.C.close, "", 16, 5)
	warning.Studs:Destroy()
	warning.Active = false
	warning.Visible = false

	local event = K.button(top, "EventTag", UDim2.fromOffset(50, 142), Vector2.new(320, 36), K.C.gold, "", 20, 5)
	event.Active = false
	event.Visible = false

	local bottom = holder("Bottom", 340, 200)
	local button = K.button(
		bottom,
		"ClickButton",
		UDim2.fromOffset(30, 50),
		Vector2.new(280, 140),
		K.cs("FFE27A", "FFA62E", "F0661A"),
		nil,
		nil,
		3
	)
	K.rays(button, UDim2.fromOffset(140, 70), 520, "FFF3CF", 0.55, 3)
	K.icon(button, I.Strength, 92, UDim2.fromOffset(140, 50), 6, -8).Name = "Icon"
	M.text(
		button,
		"CLIQUE!",
		40,
		{ name = "Label", pos = UDim2.fromOffset(0, 84), size = UDim2.new(1, 0, 0, 44), z = 8 }
	)
	K.tight(button, 6)
	M.text(
		bottom,
		"",
		20,
		{ name = "Hint", pos = UDim2.fromOffset(-60, 8), size = UDim2.fromOffset(460, 32), z = 5, w = 2 }
	)
	local tag =
		K.button(bottom, "TrainingTag", UDim2.fromOffset(90, 2), Vector2.new(160, 42), K.C.gold, "TREINO x2!", 22, 9)
	tag.Rotation = -4
	tag.Active = false
	tag.Visible = false

	local gain = new("Frame", bottom, {
		Name = "Gain",
		Position = UDim2.fromOffset(100, 0),
		Size = UDim2.fromOffset(140, 44),
		BackgroundTransparency = 1,
		ZIndex = 20,
		Visible = false,
	})
	M.icon(gain, I.Coins, 40, UDim2.fromOffset(0, 2), { name = "Icon", z = 21 })
	M.text(gain, "+1", 32, {
		name = "Label",
		pos = UDim2.fromOffset(46, 0),
		size = UDim2.fromOffset(94, 44),
		alignX = Enum.TextXAlignment.Left,
		z = 21,
		color = Color3.fromHex("FFE066"),
	})

	local rail = holder("Rail", 112, 306)
	for i, item in
		{
			{ "OpenShop", "LOJA", I.Bag, K.cs("FFD08A", "FF9A30", "E0601A") },
			{ "OpenRebirth", "REBIRTH", I.Trophy, K.cs("E8B8FF", "B26CF0", "7A2FC8") },
			{ "OpenSettings", "AJUSTES", I.Gear, K.cs("E6ECF5", "A9B6C8", "6E7C92") },
		}
	do
		local b =
			K.button(rail, item[1], UDim2.fromOffset(4, 4 + (i - 1) * 97), Vector2.new(104, 104), item[4], nil, nil, 2)
		b.Base:Destroy()
		K.icon(b, item[3], 94, UDim2.new(0.5, 0, 0, 46), 6, -6).Name = "Icon"
		M.text(b, item[2], #item[2] > 6 and 19 or 26, {
			name = "Label",
			pos = UDim2.new(0.5, 0, 1, -18),
			size = UDim2.new(1, 0, 0, 30),
			anchor = Vector2.new(0.5, 0.5),
			z = 9,
		})
		M.hudStuds(b)
		local badge = new("Frame", rail, {
			Name = item[1] .. "Badge",
			Position = UDim2.fromOffset(-10, -6 + (i - 1) * 97),
			Size = UDim2.fromOffset(34, 34),
			BackgroundColor3 = Color3.fromHex("FF2B2B"),
			BorderSizePixel = 0,
			ZIndex = 30,
			Visible = false,
		})
		new("UICorner", badge, { CornerRadius = UDim.new(1, 0) })
		M.stroke(badge, nil, 3)
		M.text(badge, "!", 22, { name = "Label", z = 31, w = 1.5 })
	end

	-- Escondido: só aparece para quem recebeu a tela do Admin do servidor.
	local side = holder("Side", 112, 112)
	local admin = K.button(
		side,
		"OpenAdmin",
		UDim2.fromOffset(4, 4),
		Vector2.new(104, 104),
		K.cs("FF9AB8", "FF4F7E", "C81E4E"),
		nil,
		nil,
		2
	)
	admin.Base:Destroy()
	K.icon(admin, I.Gear, 94, UDim2.new(0.5, 0, 0, 46), 6, -6).Name = "Icon"
	M.text(admin, "ADMIN", 23, {
		name = "Label",
		pos = UDim2.new(0.5, 0, 1, -18),
		size = UDim2.new(1, 0, 0, 30),
		anchor = Vector2.new(0.5, 0.5),
		z = 9,
	})
	M.hudStuds(admin)
	side.Visible = false

	K.finish(gui)
	-- K.finish centraliza as âncoras; os blocos precisam ficar presos na borda da tela.
	for name, place in
		{
			Top = { Vector2.new(0.5, 0), UDim2.fromScale(0.5, 0) },
			Bottom = { Vector2.new(0.5, 1), UDim2.new(0.5, 0, 1, -4) },
			Side = { Vector2.new(0, 0.5), UDim2.new(0, 10, 0.5, -26) },
			Rail = { Vector2.new(1, 0.5), UDim2.new(1, -10, 0.5, -26) },
		}
	do
		gui[name].AnchorPoint, gui[name].Position = place[1], place[2]
	end
	return gui
end
