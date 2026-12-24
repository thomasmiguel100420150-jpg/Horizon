return function(K, I)
	local M = K.M
	local W, H = 720, 540
	local gui, pop = K.shell({
		name = "Rebirth",
		client = "-",
		W = W,
		H = H,
		title = "Rebirth",
		titleW = 380,
		icon = I.Trophy,
		head = K.cs("E8B8FF", "B26CF0", "7A2FC8"),
	})
	local card = K.panel(
		pop,
		"Card",
		UDim2.fromOffset(24, 124),
		Vector2.new(W - 48, 206),
		K.cs("FFE27A", "FFB52E", "E8801A"),
		3,
		0.84
	)
	K.rays(card, UDim2.fromOffset(336, 90), 900, "FFF3CF", 0.45, 3)
	for _, side in { { "Now", "AGORA", 24, "FFFFFF" }, { "Next", "DEPOIS", 448, "C9FF92" } } do
		M.text(card, side[2], 22, {
			name = side[1] .. "Title",
			pos = UDim2.fromOffset(side[3], 14),
			size = UDim2.fromOffset(200, 30),
			z = 7,
			w = 1.8,
		})
		M.text(card, "x1", 84, {
			name = side[1],
			pos = UDim2.fromOffset(side[3], 42),
			size = UDim2.fromOffset(200, 100),
			z = 7,
			color = Color3.fromHex(side[4]),
		})
	end
	K.icon(card, I.Trophy, 124, UDim2.fromOffset(336, 82), 6, -6).Name = "Icon"
	M.text(
		card,
		"Zera moedas e upgrades, mas o bônus é pra sempre!",
		22,
		{ name = "Info", pos = UDim2.fromOffset(8, 160), size = UDim2.new(1, -16, 0, 32), z = 7, w = 1.8 }
	)
	K.soft(card, 8, 0.25)

	local track = K.panel(pop, "Track", UDim2.fromOffset(24, 350), Vector2.new(W - 48, 54), K.C.dark, 4, 0.94)
	local fill = M.new("Frame", track, {
		Name = "Fill",
		Size = UDim2.fromScale(0, 1),
		BackgroundColor3 = Color3.new(1, 1, 1),
		BorderSizePixel = 0,
		ZIndex = 5,
		Visible = false,
	})
	K.grad(fill, K.C.buy)
	M.text(track, "", 26, { name = "Label", z = 8, w = 2 })

	local go = K.button(
		pop,
		"Confirm",
		UDim2.fromOffset(W / 2 - 220, 424),
		Vector2.new(440, 92),
		K.C.dark,
		"FAZER REBIRTH",
		38,
		4
	)
	K.tight(go, 5)
	return K.finish(gui)
end
