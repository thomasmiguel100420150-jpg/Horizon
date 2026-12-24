-- Loja: faixa do próximo rebirth em cima e um card por upgrade.
return function(K, I)
	local M = K.M
	local W, H = 900, 560
	local gui, pop = K.shell({
		name = "Shop",
		client = "-",
		W = W,
		H = H,
		title = "Loja",
		titleW = 220,
		icon = I.Bag,
		head = K.cs("A6F2FF", "38BBF8", "1670D8"),
	})
	local wallet = K.panel(pop, "Wallet", UDim2.fromOffset(W - 95 - 262, 20), Vector2.new(240, 62), K.C.dark, 4, 0.92)
	K.icon(wallet, I.Coins, 54, UDim2.fromOffset(36, 31), 6, -8).Name = "Icon"
	M.text(wallet, "0", 32, {
		name = "Label",
		pos = UDim2.fromOffset(70, 0),
		size = UDim2.new(1, -78, 1, 0),
		alignX = Enum.TextXAlignment.Left,
		z = 7,
		color = Color3.fromHex("FFE066"),
	})

	local goal = K.panel(
		pop,
		"Goal",
		UDim2.fromOffset(24, 122),
		Vector2.new(852, 126),
		K.cs("FFC46A", "FF9A30", "F0661A"),
		3,
		0.84
	)
	K.rays(goal, UDim2.fromOffset(74, 64), 900, "FFE0A6", 0.4, 3)
	K.icon(goal, I.Trophy, 100, UDim2.fromOffset(74, 63), 6, -6).Name = "Icon"
	M.text(goal, "Próximo rebirth: x2", 34, {
		name = "Title",
		pos = UDim2.fromOffset(142, 12),
		size = UDim2.fromOffset(460, 44),
		alignX = Enum.TextXAlignment.Left,
		z = 6,
	})
	local track = K.panel(goal, "Track", UDim2.fromOffset(142, 66), Vector2.new(452, 40), K.C.dark, 5, 0.95)
	local fill = M.new("Frame", track, {
		Name = "Fill",
		Size = UDim2.fromScale(0, 1),
		BackgroundColor3 = Color3.new(1, 1, 1),
		BorderSizePixel = 0,
		ZIndex = 6,
		Visible = false,
	})
	K.grad(fill, K.C.buy)
	M.text(track, "", 20, { name = "Label", z = 8, w = 1.7 })
	K.button(
		goal,
		"Go",
		UDim2.fromOffset(622, 23),
		Vector2.new(206, 80),
		K.cs("E8B8FF", "B26CF0", "7A2FC8"),
		"REBIRTH",
		32,
		6
	)
	K.soft(goal, 8, 0.25)

	for i, card in
		{
			{ "Click", "Força", I.Strength, K.cs("FFB59A", "F2643F", "C93524"), "FFE0D0" },
			{ "Auto", "Automático", I.Clock, K.cs("86DCFF", "3FA8F2", "2276D4"), "BDEBFF" },
			{ "Speed", "Velocidade", I.Speed, K.cs("D7A6FF", "9C55F0", "6A28C8"), "EAD2FF" },
		}
	do
		local f =
			K.panel(pop, card[1], UDim2.fromOffset(24 + (i - 1) * 291, 268), Vector2.new(270, 272), card[4], 3, 0.82)
		K.rays(f, UDim2.fromOffset(135, 88), 520, card[5], 0.45, 3)
		M.text(f, card[2], 30, { name = "Title", pos = UDim2.fromOffset(0, 8), size = UDim2.new(1, 0, 0, 38), z = 6 })
		K.icon(f, card[3], 92, UDim2.fromOffset(135, 92), 6, -6).Name = "Icon"
		M.text(f, "Nv. 0", 22, {
			name = "Level",
			pos = UDim2.fromOffset(184, 96),
			size = UDim2.fromOffset(80, 30),
			z = 7,
			color = Color3.fromHex("FFE066"),
		})
		M.text(
			f,
			"",
			20,
			{ name = "Effect", pos = UDim2.fromOffset(4, 142), size = UDim2.new(1, -8, 0, 28), z = 7, w = 1.7 }
		)
		local buy = K.button(f, "Buy", UDim2.fromOffset(18, 176), Vector2.new(234, 80), K.C.buy, "", 34, 6)
		K.icon(buy, I.Coins, 50, UDim2.fromOffset(40, 38), 8, -8).Name = "Icon"
		K.soft(f, 8, 0.25)
	end
	return K.finish(gui)
end
