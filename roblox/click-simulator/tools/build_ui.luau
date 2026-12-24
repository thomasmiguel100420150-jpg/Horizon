-- Roda os construtores de tools/ui fora do Studio e grava src/gui/<Tela>.rbxmx.
--   lune run tools/build_ui
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")

local starterGui = roblox.Instance.new("Folder")
local warnings = 0
local env = {
	Enum = roblox.Enum,
	Instance = roblox.Instance,
	UDim = roblox.UDim,
	UDim2 = roblox.UDim2,
	Vector2 = roblox.Vector2,
	Vector3 = roblox.Vector3,
	Color3 = roblox.Color3,
	ColorSequence = roblox.ColorSequence,
	CFrame = roblox.CFrame,
	ColorSequenceKeypoint = roblox.ColorSequenceKeypoint,
	NumberSequence = roblox.NumberSequence,
	Font = roblox.Font,
	Rect = roblox.Rect,
	game = {
		GetService = function()
			return starterGui
		end,
	},
	warn = function(...)
		warnings += 1
		print("AVISO", ...)
	end,
}
local function load(path)
	return luau.load(fs.readFile(path), { debugName = path, environment = env })()
end
-- Os módulos do kit fazem require(script.Parent:WaitForChild("X")).
local loaded = {}
env.script = { Parent = {
	WaitForChild = function(_, name)
		return name
	end,
} }
env.require = function(name)
	loaded[name] = loaded[name] or load(`src/shared/Toybox/{name}.luau`)
	return loaded[name]
end

local kit, icons = env.require("ScreenKit"), load("tools/ui/Icons.luau")
fs.writeDir("src/gui")
fs.writeDir("src/admin")
-- A tela do Admin fica no ServerStorage: o servidor só entrega para quem pode usar.
local folders = {
	Hud = "gui",
	Shop = "gui",
	Rebirth = "gui",
	Settings = "gui",
	Notice = "gui",
	Admin = "admin",
	AdminPhone = "admin",
}
for name, folder in folders do
	local gui = load(`tools/ui/{name}.luau`)(kit, icons, load)
	fs.writeFile(`src/{folder}/{name}.rbxmx`, roblox.serializeModel({ gui }, true))
	print("ok", name, #gui:GetDescendants())
end
assert(warnings == 0, "o construtor avisou de elementos fora do centro")
