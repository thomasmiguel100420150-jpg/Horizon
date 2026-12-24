-- Painel do dono, em três abas. Botão com o atributo "Action" manda essa ação ao servidor.
return function(K, I, load)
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

	local parts = load("tools/ui/AdminParts.luau")(K)
	local action, input = parts.action, parts.input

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
	parts.row(scroll, 252, 66)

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
		local strip = K.panel(frame, name .. "Stats", UDim2.fromOffset(0, 0), Vector2.new(1024, 84), stats, 3, 0.88)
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
	gui.Enabled = false -- o cliente escolhe qual das duas telas usar
	return K.finish(gui)
end
