-- Avisos do dono. Fica acima de todas as outras telas.
return function(K, I)
	local M, new = K.M, K.M.new
	local gui = new("ScreenGui", nil, {
		Name = "Notice",
		ResetOnSpawn = false,
		DisplayOrder = 20,
		ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
		ScreenInsets = Enum.ScreenInsets.CoreUISafeInsets,
	})
	local holder = new("Frame", gui, {
		Name = "Holder",
		Size = UDim2.fromOffset(780, 110),
		BackgroundTransparency = 1,
		Visible = false,
	})
	new("UIScale", holder, { Name = "Fit" })
	local banner = K.panel(
		holder,
		"Banner",
		UDim2.fromOffset(5, 5),
		Vector2.new(770, 100),
		K.cs("E8B8FF", "B26CF0", "7A2FC8"),
		3,
		0.88
	)
	K.icon(banner, I.Scroll, 84, UDim2.fromOffset(56, 50), 6, -6).Name = "Icon"
	M.text(banner, "", 26, {
		name = "Label",
		pos = UDim2.fromOffset(112, 6),
		size = UDim2.fromOffset(640, 88),
		alignX = Enum.TextXAlignment.Left,
		z = 7,
	}).TextWrapped =
		true
	K.finish(gui)
	holder.AnchorPoint, holder.Position = Vector2.new(0.5, 0), UDim2.new(0.5, 0, 0, 130)
	return gui
end
