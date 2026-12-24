-- O mesmo painel para celular: menos coisa por tela, botões com pelo menos 44 px e rolagem.
-- Os campos de texto ficam no alto, porque o teclado cobre a metade de baixo.
return function(K, I, load)
	local M, new = K.M, K.M.new
	local W, H = 840, 400
	local gui, pop = K.shell({
		name = "AdminPhone",
		client = "-",
		W = W,
		H = H,
		title = "Admin",
		titleW = 200,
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
	local TOP, ROOM, LINE = 114, 246, 68

	for i, item in { { "Players", "Jogadores" }, { "Server", "Servidor" }, { "Events", "Eventos" } } do
		K.button(
			pop,
			"Tab" .. item[1],
			UDim2.fromOffset(302 + (i - 1) * 146, 20),
			Vector2.new(140, 62),
			if i == 1 then K.C.gold else BLUE,
			item[2],
			21,
			5
		)
	end
	M.text(pop, "Escolha um jogador e uma ação.", 20, {
		name = "Status",
		pos = UDim2.fromOffset(20, 364),
		size = UDim2.fromOffset(W - 40, 30),
		alignX = LEFT,
		z = 7,
		w = 1.8,
		color = Color3.fromHex("C9FF92"),
	})

	local function page(name)
		return new("Frame", pop, {
			Name = name .. "Page",
			Position = UDim2.fromOffset(12, TOP),
			Size = UDim2.fromOffset(W - 24, ROOM),
			BackgroundTransparency = 1,
			ZIndex = 3,
			Visible = name == "Players",
		})
	end
	local function scroller(parent, name, x, y, w, h, canvas)
		return new("ScrollingFrame", parent, {
			Name = name,
			Position = UDim2.fromOffset(x, y),
			Size = UDim2.fromOffset(w, h),
			BackgroundTransparency = 1,
			BorderSizePixel = 0,
			ScrollBarThickness = 8,
			ScrollingDirection = Enum.ScrollingDirection.Y,
			CanvasSize = UDim2.fromOffset(0, canvas),
			ZIndex = 5,
		})
	end
	-- Botões em colunas a partir de y.
	local function grid(parent, items, y, columns, w, size)
		for i, item in items do
			local column, line = (i - 1) % columns, (i - 1) // columns
			action(parent, item[1], item[2], item[3], 4 + column * (w + 8), y + line * LINE, w, 60, item[4], size)
		end
	end

	-- Jogadores: lista à esquerda, quem está escolhido no alto e as ações rolando embaixo.
	local players = page("Players")
	local list = K.panel(players, "List", UDim2.fromOffset(0, 0), Vector2.new(236, ROOM), K.C.dark, 3, 0.94)
	parts.row(scroller(list, "Scroll", 6, 6, 226, ROOM - 12, 0), 206, 62)

	local banner = K.panel(
		players,
		"Banner",
		UDim2.fromOffset(244, 0),
		Vector2.new(572, 70),
		K.cs("FFC27A", "FF9A30", "E8701A"),
		3,
		0.84
	)
	new("ImageLabel", banner, {
		Name = "Icon",
		Position = UDim2.fromOffset(8, 7),
		Size = UDim2.fromOffset(56, 56),
		BackgroundTransparency = 1,
		ZIndex = 7,
	})
	M.text(banner, "", 23, {
		name = "Title",
		pos = UDim2.fromOffset(74, 4),
		size = UDim2.fromOffset(226, 32),
		alignX = LEFT,
		z = 7,
	}).TextTruncate =
		Enum.TextTruncate.AtEnd
	for i, item in { { "Coins", I.Coins }, { "Rebirths", I.Trophy } } do
		local x = 88 + (i - 1) * 118
		K.icon(banner, item[2], 28, UDim2.fromOffset(x, 51), 7, -6).Name = item[1] .. "Icon"
		M.text(banner, "0", 19, {
			name = item[1],
			pos = UDim2.fromOffset(x + 18, 38),
			size = UDim2.fromOffset(80, 26),
			alignX = LEFT,
			z = 7,
			w = 1.7,
		})
	end
	M.text(banner, "Quantia", 19, {
		name = "AmountTitle",
		pos = UDim2.fromOffset(306, 6),
		size = UDim2.fromOffset(100, 58),
		z = 7,
		w = 1.7,
	})
	input(banner, "Amount", "1000", 412, 6, 152, 58)

	local actions = scroller(players, "Actions", 244, 78, 572, ROOM - 78, LINE * 4 + 4)
	grid(actions, {
		{ "Coins", "Dar Moedas", nil, K.C.buy },
		{ "Rebirth", "Dar Rebirth", nil, CYAN },
		{ "MaxUpgrades", "Upgrades máx.", nil, ORANGE },
		{ "Fly", "Voar", nil, BLUE },
		{ "Speed", "Velocidade", nil, K.C.gold },
		{ "Power", "Força x10", nil, PURPLE },
		{ "Bring", "Trazer", nil, BLUE },
		{ "Goto", "Ir até", nil, K.C.buy },
		{ "Freeze", "Congelar", nil, CYAN },
		{ "Hide", "Invisível", nil, STEEL },
		{ "Kick", "Expulsar", nil, ORANGE },
		{ "Ban", "Banir", nil, K.C.close },
	}, 4, 3, 178, 21)

	local function board(name, canvas, stats)
		local frame = scroller(page(name), "Body", 0, 0, W - 24, ROOM, canvas)
		local strip = K.panel(frame, name .. "Stats", UDim2.fromOffset(4, 4), Vector2.new(794, 44), stats, 5, 0.88)
		M.text(strip, "", 21, { name = "Label", z = 7, w = 2 })
		return frame
	end
	local server = board("Server", 56 + LINE * 3 + 4, BLUE)
	input(server, "UnbanBox", "Nome ou ID...", 4, 56, 520, 60)
	action(server, "Unban", "Desbanir", nil, 532, 56, 266, 60, CYAN)
	grid(server, {
		{ "SaveAll", "Salvar todos", I.Low, K.C.buy },
		{ "Lock", "Trancar", I.Lock, ORANGE },
		{ "Night", "Noite", I.Clock, PURPLE },
		{ "Moon", "Gravidade lua", I.Speed, BLUE },
		{ "CloseServer", "Fechar servidor", I.Vfx, K.C.close },
	}, 56 + LINE, 3, 259, 23)

	local events = board("Events", 56 + LINE * 4 + 4, PURPLE)
	input(events, "Message", "Aviso para todos...", 4, 56, 520, 60)
	action(events, "Announce", "Enviar aviso", nil, 532, 56, 266, 60, BLUE)
	input(events, "GiftBox", "1000", 4, 56 + LINE, 520, 60)
	action(events, "Gift", "Dar para todos", I.Gift, 532, 56 + LINE, 266, 60, K.C.buy)
	grid(events, {
		{ "Coins2", "Moedas x2", I.Coins, K.C.gold },
		{ "Coins5", "Moedas x5", I.Coins, ORANGE },
		{ "Coins10", "Moedas x10", I.Coins, K.C.close },
		{ "Rush", "Velocidade x2", I.Bolt, BLUE },
		{ "StopEvent", "Parar evento", I.Clock, STEEL },
	}, 56 + LINE * 2, 3, 259, 23)
	gui.Enabled = false -- o cliente escolhe qual das duas telas usar
	return K.finish(gui)
end
