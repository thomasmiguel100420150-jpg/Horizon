-- Roda o cliente de verdade no simulador e grava as telas como ficaram, para o preview.mjs desenhar.
--   lune run tools/dump_ui <arquivo.json>
local fs = require("@lune/fs")
local process = require("@lune/process")
local serde = require("@lune/serde")
local roblox = require("@lune/roblox")
local Sim = require("../tests/roblox")

local PROPS = {
	"Position",
	"Size",
	"AnchorPoint",
	"Rotation",
	"ZIndex",
	"Visible",
	"ClipsDescendants",
	"BackgroundColor3",
	"BackgroundTransparency",
	"Text",
	"PlaceholderText",
	"TextSize",
	"TextColor3",
	"TextXAlignment",
	"TextTransparency",
	"TextTruncate",
	"Image",
	"ImageColor3",
	"ImageTransparency",
	"SliceScale",
	"ScaleType",
	"TileSize",
	"Scale",
	"Color",
	"Thickness",
	"ApplyStrokeMode",
	"BorderStrokePosition",
	"CornerRadius",
	"Transparency",
}
local function plain(value)
	local kind = roblox and typeof(value)
	if type(value) ~= "userdata" then
		return value
	elseif tostring(kind) == "UDim2" then
		return { value.X.Scale, value.X.Offset, value.Y.Scale, value.Y.Offset }
	elseif kind == "UDim" then
		return { value.Scale, value.Offset }
	elseif kind == "Vector2" then
		return { value.X, value.Y }
	elseif kind == "Color3" then
		return { value.R, value.G, value.B }
	elseif kind == "ColorSequence" or kind == "NumberSequence" then
		local out = {}
		for i, k in value.Keypoints do
			out[i] = { k.Time, plain(k.Value) }
		end
		return out
	elseif kind == "EnumItem" then
		return value.Name
	end
	return tostring(value)
end
local function dump(node)
	local out = { name = node.Name, class = node.ClassName, p = {}, kids = {} }
	for _, key in PROPS do
		local value = node._props[key]
		if value == nil then
			local ok, got = pcall(function()
				return node._real[key]
			end)
			value = if ok then got else nil
		end
		if value ~= nil then
			out.p[key] = plain(value)
		end
	end
	if node.ClassName == "ImageLabel" then
		out.p.Image = node._props.Image or node._real.ImageContent.Uri -- é assim que a imagem fica gravada no arquivo
	end
	for _, child in node:GetChildren() do
		table.insert(out.kids, dump(child))
	end
	return out
end

local VIEWPORTS = {
	{ "celular", 667, 375, 0 },
	{ "celular-notch", 844, 390, 47 },
	{ "tablet", 1024, 768, 0 },
	{ "pc", 1920, 1080, 0 },
}
local EARLY = { coins = 340, rebirths = 0, levels = { Click = 4, Auto = 1, Speed = 2 } }
local LATE = { coins = 999.9e12, rebirths = 23, levels = { Click = 87, Auto = 50, Speed = 7 } }
local out = {}
for _, view in VIEWPORTS do
	for stage, data in { inicio = EARLY, fim = LATE } do
		for _, screen in { "Hud", "Shop", "Rebirth", "Settings", "Admin-Players", "Admin-Server", "Admin-Events" } do
			local cloud = Sim.newCloud()
			cloud.data.Player_7 = { data = data }
			local name, adminTab = table.unpack(screen:split("-"))
			local sv = Sim.newServer(
				cloud,
				{ creator = 7, touch = view[1] ~= "pc", viewport = roblox.Vector2.new(view[2], view[3]) }
			).start()
			local player = sv.join(7, "DonoDoJogo")
			if adminTab then
				for id, friend in { "Bia_Gamer", "Caua2015", "NomeCompridoDeVinteL", "Zeca" } do
					cloud.data["Player_" .. id] = { data = LATE }
					sv.join(id, friend)
				end
			end
			local gui = sv.startClient(player)
			sv.s.advance(0.5)
			if screen == "Hud" then
				if stage == "fim" then
					sv.spawnCharacter(player, Sim.Vector3.new(-108, 3, -58))
					player:SetAttribute("SaveStatus", "off")
					sv.fire("Admin", player, "Rush")
					sv.fire("Admin", player, "Announce", nil, ("Mano "):rep(23) .. "fim!")
					sv.s.advance(0.4)
				end
				gui.Hud.Bottom.ClickButton.Activated:Fire()
				sv.s.advance(0.25)
			else
				if adminTab then
					gui.Hud.Side.OpenAdmin.Activated:Fire()
				else
					gui[name]:SetAttribute("Open", true)
				end
				sv.s.advance(2)
				if adminTab then
					local pop = (gui:FindFirstChild("AdminPhone_3D") or gui.Admin_3D).Window.Pop
					pop["Tab" .. adminTab].Activated:Fire()
					if stage == "fim" then
						pop.PlayersPage.List.Scroll.Row4.Activated:Fire()
						for _, action in { "Fly", "Freeze", "Coins10", "Lock", "Announce" } do
							sv.fire("Admin", player, action, 3)
						end
					end
					sv.s.advance(1)
				end
			end
			assert(not sv.s.errors[1], sv.s.errors[1])
			table.insert(out, {
				id = `{view[1]}-{screen}-{stage}`,
				w = view[2],
				h = view[3],
				notch = view[4],
				hud = screen == "Hud",
				tree = dump(
					if screen == "Hud" then gui.Hud else gui:FindFirstChild(name .. "Phone_3D") or gui[name .. "_3D"]
				),
			})
			if screen == "Hud" and stage == "fim" then
				table.insert(out, {
					id = `{view[1]}-Notice`,
					w = view[2],
					h = view[3],
					notch = view[4],
					hud = true,
					tree = dump(gui.Notice),
				})
			end
		end
	end
end
fs.writeFile(process.args[1], serde.encode("json", out))
print("ok", #out, "telas")
