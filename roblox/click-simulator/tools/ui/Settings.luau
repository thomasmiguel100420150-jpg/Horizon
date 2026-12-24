-- Um cartão por ajuste, em 2 colunas para os botões ficarem grandes no celular. O nome é a chave salva em Config.Settings.
return function(K, I)
	local M = K.M
	local W, H = 900, 336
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
			{ "Motion", "Menus 3D", "Janelas que mexem", I.Bolt },
			{ "Light", "Modo leve", "Mais rápido no celular", I.Low }, -- só neste aparelho, não vai para o save
		}
	do
		local row = K.panel(
			pop,
			item[1],
			UDim2.fromOffset(20 + (i - 1) % 2 * 436, 124 + (i - 1) // 2 * 100),
			Vector2.new(424, 88),
			K.C.dark,
			3,
			0.9
		)
		K.icon(row, item[4], 64, UDim2.fromOffset(48, 44), 6, -6).Name = "Icon"
		M.text(row, item[2], 28, {
			name = "Title",
			pos = UDim2.fromOffset(92, 8),
			size = UDim2.fromOffset(200, 38),
			alignX = Enum.TextXAlignment.Left,
			z = 7,
			w = 2.5,
		})
		M.text(row, item[3], 18, {
			name = "Hint",
			pos = UDim2.fromOffset(92, 46),
			size = UDim2.fromOffset(200, 26),
			alignX = Enum.TextXAlignment.Left,
			z = 7,
			w = 1.5,
			color = Color3.fromHex("B9C6DD"),
		})
		K.button(row, "Toggle", UDim2.fromOffset(424 - 126, 13), Vector2.new(112, 62), K.C.buy, "SIM", 28, 7)
	end
	return K.finish(gui)
end
