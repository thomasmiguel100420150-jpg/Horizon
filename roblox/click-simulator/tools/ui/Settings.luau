-- Uma linha por ajuste. O nome da linha é a chave salva em Config.Settings.
return function(K, I)
	local M = K.M
	local W, H = 520, 430
	local gui, pop = K.shell({
		name = "Settings",
		client = "-",
		W = W,
		H = H,
		title = "Ajustes",
		titleW = 300,
		icon = I.Gear,
		head = K.cs("C9D3E0", "8A9BB4", "5A6A86"),
	})
	for i, item in
		{
			{ "Sound", "Sons", "Cliques e compras", I.Sfx },
			{ "Effects", "Efeitos", "Números e confete", I.Vfx },
			{ "Motion", "Menus 3D", "Janelas que mexem", I.Low },
		}
	do
		local row =
			K.panel(pop, item[1], UDim2.fromOffset(20, 124 + (i - 1) * 98), Vector2.new(W - 40, 88), K.C.dark, 3, 0.9)
		K.icon(row, item[4], 64, UDim2.fromOffset(48, 44), 6, -6).Name = "Icon"
		M.text(row, item[2], 28, {
			name = "Title",
			pos = UDim2.fromOffset(92, 8),
			size = UDim2.fromOffset(240, 38),
			alignX = Enum.TextXAlignment.Left,
			z = 7,
			w = 2.5,
		})
		M.text(row, item[3], 18, {
			name = "Hint",
			pos = UDim2.fromOffset(92, 46),
			size = UDim2.fromOffset(240, 26),
			alignX = Enum.TextXAlignment.Left,
			z = 7,
			w = 1.5,
			color = Color3.fromHex("B9C6DD"),
		})
		K.button(row, "Toggle", UDim2.fromOffset(W - 40 - 126, 13), Vector2.new(112, 62), K.C.buy, "SIM", 28, 7)
	end
	return K.finish(gui)
end
