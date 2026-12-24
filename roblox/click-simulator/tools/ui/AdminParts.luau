-- Peças iguais nas duas telas do Admin (PC e celular).
return function(K)
	local M, new = K.M, K.M.new
	local LEFT = Enum.TextXAlignment.Left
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
	-- Modelo da linha de um jogador: o cliente copia.
	local function row(scroll, w, h)
		local b = K.button(scroll, "Row", UDim2.fromOffset(4, 4), Vector2.new(w, h), K.C.dark, nil, nil, 6)
		b.Base:Destroy()
		new("ImageLabel", b, {
			Name = "Icon",
			Position = UDim2.fromOffset(8, h / 2 - 26),
			Size = UDim2.fromOffset(52, 52),
			BackgroundTransparency = 1,
			ZIndex = 8,
		})
		for _, item in { { "Title", 21, 6, 30, 2 }, { "Info", 16, 35, 22, 1.5 } } do
			M.text(b, "", item[2], {
				name = item[1],
				pos = UDim2.fromOffset(68, item[3]),
				size = UDim2.fromOffset(w - 74, item[4]),
				alignX = LEFT,
				z = 8,
				w = item[5],
			}).TextTruncate =
				Enum.TextTruncate.AtEnd
		end
	end
	return { action = action, input = input, row = row }
end
