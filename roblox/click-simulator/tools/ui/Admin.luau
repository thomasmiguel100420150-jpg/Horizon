-- Painel do dono, em três abas. Botão com o atributo "Action" manda essa ação ao servidor.
return function(K, I)
	local M, new = K.M, K.M.new
	local W, H = 1060, 636
	local gui, pop = K.shell({
		name = "Admin",
		client = "-",
		W = W,
		H = H,
		title = "Admin",
		titleW = 210,
		icon = I.Gear,
		head = K.cs("D79BFF", "9C4DF0", "6A1FC8"),
		order = 8,
	})
	local LEFT = Enum.TextXAlignment.Left
	local BLUE = K.cs("5FB4FF", "2F80EE", "1B55C4")
	local CYAN = K.cs("8FF0FF", "38C6EE", "1A8FC4")
	local ORANGE = K.cs("FFC27A", "FF8F2E", "E0601A")
	local PURPLE = K.cs("E8B8FF", "B26CF0", "7A2FC8")
	local STEEL = K.cs("A9B6C8", "6E7C92", "465268")

	local function action(parent, name, text, icon, x, y, w, h, colors, size)
		local b = K.button(parent, "Do" .. name, UDim2.fromOffset(x, y), Vector2.new(w, h), colors, text, size or 24, 5)
		b:SetAttribute("Action", name)
		if icon then
			K.icon(b, icon, 50, UDim2.fromOffset(36, h / 2), 7, -6).Name = "Icon"
			b.Label.Size = UDim2.new(1, -66, 1, 0)
			b.Label.Position = UDim2.fromOffset(62, 0)
			b.Label.AnchorPoint = Vector2.zero
		end
		-- Bolinha verde: essa opção está ligada.
		local on = new("Frame", b, {
			Name = "On",
			Position = UDim2.fromOffset(w - 26, 8),
			Size = UDim2.fromOffset(16, 16),
			BackgroundColor3 = Color3.fromHex("4DFF5B"),
			BorderSizePixel = 0,
			ZIndex = 9,
			Visible = false,
		})
		new("UICorner", on, { CornerRadius = UDim.new(1, 0) })
		return b
	end
	local function input(parent, name, hint, x, y, w, h, wrap)
		local frame = K.panel(
			parent,
			name,
			UDim2.fromOffset(x, y),
			Vector2.new(w, h),
			K.cs("17233B", "111B30", "0C1424"),
			5,
			0.97
		)
		new("TextBox", frame, {
			Name = "Box",
			Position = UDim2.fromOffset(14, 0),
			Size = UDim2.new(1, -28, 1, 0),
			BackgroundTransparency = 1,
			FontFace = M.FONT,
			Text = "",
			PlaceholderText = hint,
			PlaceholderColor3 = Color3.fromHex("8FA0BF"),
			TextColor3 = Color3.new(1, 1, 1),
			TextSize = 20,
			TextXAlignment = LEFT,
			TextWrapped = wrap == true,
			ClearTextOnFocus = false,
			ZIndex = 7,
		})
		return frame
	end

	for i, item in
		{ { "Players", "Jogadores", I.Pets }, { "Server", "Servidor", I.Low }, { "Events", "Eventos", I.Gifts } }
	do
		local b = K.button(
			pop,
			"Tab" .. item[1],
			UDim2.fromOffset(322 + (i - 1) * 206, 20),
			Vector2.new(196, 62),
			if i == 1 then K.C.gold else BLUE,
			item[2],
			23,
			5
		)
		K.icon(b, item[3], 46, UDim2.fromOffset(34, 31), 7, -6).Name = "Icon"
		b.Label.Size, b.Label.Position, b.Label.AnchorPoint =
			UDim2.new(1, -62, 1, 0), UDim2.fromOffset(58, 0), Vector2.zero
	end
	local function page(name)
		return new("Frame", pop, {
			Name = name .. "Page",
			Position = UDim2.fromOffset(18, 120),
			Size = UDim2.fromOffset(1024, 468),
			BackgroundTransparency = 1,
			ZIndex = 3,
			Visible = name == "Players",
		})
	end
	M.text(pop, "Escolha um jogador e uma ação.", 20, {
		name = "Status",
		pos = UDim2.fromOffset(24, 596),
		size = UDim2.fromOffset(W - 48, 30),
		alignX = LEFT,
		z = 7,
		w = 1.8,
		color = Color3.fromHex("C9FF92"),
	})

	-- Jogadores ----------------------------------------------------------------
	local players = page("Players")
	local list = K.panel(players, "List", UDim2.fromOffset(0, 0), Vector2.new(286, 468), K.C.dark, 3, 0.94)
	input(list, "Search", "Buscar jogador...", 12, 12, 262, 48)
	local scroll = new("ScrollingFrame", list, {
		Name = "Scroll",
		Position = UDim2.fromOffset(8, 70),
		Size = UDim2.fromOffset(270, 390),
		BackgroundTransparency = 1,
		BorderSizePixel = 0,
		ScrollBarThickness = 6,
		ScrollingDirection = Enum.ScrollingDirection.Y,
		CanvasSize = UDim2.new(),
		ZIndex = 5,
	})
	local row = K.button(scroll, "Row", UDim2.fromOffset(4, 4), Vector2.new(252, 66), K.C.dark, nil, nil, 6)
	row.Base:Destroy()
	new("ImageLabel", row, {
		Name = "Icon",
		Position = UDim2.fromOffset(8, 7),
		Size = UDim2.fromOffset(52, 52),
		BackgroundTransparency = 1,
		ZIndex = 8,
	})
	M.text(row, "", 21, {
		name = "Title",
		pos = UDim2.fromOffset(68, 6),
		size = UDim2.fromOffset(178, 30),
		alignX = LEFT,
		z = 8,
		w = 2,
	}).TextTruncate =
		Enum.TextTruncate.AtEnd
	M.text(row, "", 16, {
		name = "Info",
		pos = UDim2.fromOffset(68, 35),
		size = UDim2.fromOffset(178, 22),
		alignX = LEFT,
		z = 8,
		w = 1.5,
	})

	local banner = K.panel(
		players,
		"Banner",
		UDim2.fromOffset(300, 0),
		Vector2.new(724, 108),
		K.cs("FFC27A", "FF9A30", "E8701A"),
		3,
		0.84
	)
	K.rays(banner, UDim2.fromOffset(60, 54), 700, "FFF3CF", 0.6, 3)
	new("ImageLabel", banner, {
		Name = "Icon",
		Position = UDim2.fromOffset(12, 10),
		Size = UDim2.fromOffset(88, 88),
		BackgroundTransparency = 1,
		ZIndex = 7,
	})
	M.text(banner, "", 30, {
		name = "Title",
		pos = UDim2.fromOffset(112, 10),
		size = UDim2.fromOffset(270, 42),
		alignX = LEFT,
		z = 7,
	}).TextTruncate =
		Enum.TextTruncate.AtEnd
	for i, item in { { "Coins", I.Coins }, { "Rebirths", I.Trophy } } do
		local x = 134 + (i - 1) * 134
		K.icon(banner, item[2], 40, UDim2.fromOffset(x, 78), 7, -6).Name = item[1] .. "Icon"
		M.text(banner, "0", 22, {
			name = item[1],
			pos = UDim2.fromOffset(x + 24, 62),
			size = UDim2.fromOffset(88, 32),
			alignX = LEFT,
			z = 7,
			w = 2,
		})
	end
	M.text(
		banner,
		"Quantia",
		18,
		{ name = "AmountTitle", pos = UDim2.fromOffset(392, 10), size = UDim2.fromOffset(150, 26), z = 7, w = 1.8 }
	)
	input(banner, "Amount", "1000", 392, 40, 150, 52)
	action(banner, "Goto", "Ir até", nil, 558, 22, 150, 64, K.C.buy, 26)

	for i, item in
		{
			{ "Coins", "Dar Moedas", I.Cash, K.C.buy },
			{ "Rebirth", "Dar Rebirth", I.Trophy, CYAN },
			{ "MaxUpgrades", "Upgrades máx.", I.Bolt, ORANGE },
			{ "Fly", "Voar", I.Speed, BLUE },
			{ "Speed", "Velocidade", I.Bolt, K.C.gold },
			{ "Power", "Força x10", I.Strength, PURPLE },
			{ "Bring", "Trazer", I.Pets, BLUE },
			{ "Freeze", "Congelar", I.Clock, CYAN },
			{ "Hide", "Invisível", I.Vfx, STEEL },
		}
	do
		local column, line = (i - 1) % 3, (i - 1) // 3
		action(players, item[1], item[2], item[3], 300 + column * 244, 122 + line * 74, 236, 64, item[4])
	end

	local notice = K.panel(players, "Notice", UDim2.fromOffset(300, 346), Vector2.new(480, 122), K.C.dark, 3, 0.94)
	M.text(notice, "Anúncio global", 21, {
		name = "Title",
		pos = UDim2.fromOffset(16, 8),
		size = UDim2.fromOffset(300, 30),
		alignX = LEFT,
		z = 7,
		w = 2,
	})
	input(notice, "Message", "Escreva uma mensagem...", 14, 44, 312, 64, true)
	action(notice, "Announce", "Enviar", nil, 340, 44, 126, 64, K.C.buy)
	action(players, "Kick", "Expulsar", nil, 792, 346, 232, 56, ORANGE)
	action(players, "Ban", "Banir", nil, 792, 412, 232, 56, K.C.close)

	-- Servidor e eventos: uma faixa de estado e seis botões grandes -------------
	local function board(name, items, stats)
		local frame = page(name)
		local strip = K.panel(frame, "Stats", UDim2.fromOffset(0, 0), Vector2.new(1024, 84), stats, 3, 0.88)
		M.text(strip, "", 28, { name = "Label", z = 7 })
		for i, item in items do
			local column, line = (i - 1) % 3, (i - 1) // 3
			action(frame, item[1], item[2], item[3], column * 345, 98 + line * 126, 334, 112, item[4], 27)
		end
		return frame
	end
	local server = board("Server", {
		{ "SaveAll", "Salvar todos", I.Low, K.C.buy },
		{ "Lock", "Trancar", I.Lock, ORANGE },
		{ "Unban", "Desbanir", I.Pets, CYAN },
		{ "Night", "Noite", I.Clock, PURPLE },
		{ "Moon", "Gravidade lua", I.Speed, BLUE },
		{ "CloseServer", "Fechar servidor", I.Vfx, K.C.close },
	}, K.cs("5FB4FF", "2F80EE", "1B55C4"))
	input(server, "UnbanBox", "Nome ou ID para desbanir...", 0, 356, 1024, 64)
	local events = board("Events", {
		{ "Coins2", "Moedas x2", I.Coins, K.C.gold },
		{ "Coins5", "Moedas x5", I.Coins, ORANGE },
		{ "Coins10", "Moedas x10", I.Coins, K.C.close },
		{ "Rush", "Velocidade x2", I.Bolt, BLUE },
		{ "Gift", "Presente geral", I.Gift, K.C.buy },
		{ "StopEvent", "Parar evento", I.Clock, STEEL },
	}, K.cs("E8B8FF", "B26CF0", "7A2FC8"))
	input(events, "GiftBox", "1000", 0, 356, 1024, 64)
	M.text(events, "Quantia do presente (vai para todo mundo do servidor). Eventos duram 5 minutos.", 19, {
		name = "Hint",
		pos = UDim2.fromOffset(4, 428),
		size = UDim2.fromOffset(1010, 30),
		alignX = LEFT,
		z = 7,
		w = 1.6,
		color = Color3.fromHex("DCE6F7"),
	})
	return K.finish(gui)
end
