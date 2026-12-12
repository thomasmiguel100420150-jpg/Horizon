--[[
	gerar-lugar.luau

	Monta o mapa com o ConstrutorUniverso, coloca os scripts nos lugares certos
	e salva o jogo pronto em Universo.rbxl (binário) e Universo.rbxlx (XML).

	Precisa do Lune (runtime de Luau). Uso, dentro desta pasta:
	    lune run gerar-lugar.luau
]]

local fs = require("@lune/fs")
local luau = require("@lune/luau")
local process = require("@lune/process")
local roblox = require("@lune/roblox")

local Instance = roblox.Instance
local pasta = process.args[1] or "."

local function ler(nome)
	return fs.readFile(pasta .. "/" .. nome)
end

local function criar(classe, nome, pai)
	local obj = Instance.new(classe)
	obj.Name = nome
	obj.Parent = pai
	return obj
end

------------------------------------------------------------
-- LUGAR VAZIO COM OS SERVIÇOS DE SEMPRE
------------------------------------------------------------
local game = Instance.new("DataModel")
for _, servico in
	{
		"Workspace",
		"Players",
		"Lighting",
		"ReplicatedFirst",
		"ReplicatedStorage",
		"ServerScriptService",
		"ServerStorage",
		"StarterGui",
		"StarterPack",
		"StarterPlayer",
		"Teams",
		"SoundService",
		"TextChatService",
	}
do
	game:GetService(servico)
end

local Workspace = game:GetService("Workspace")
criar("Terrain", "Terrain", Workspace)

local starterPlayer = game:GetService("StarterPlayer")
local starterPlayerScripts = criar("StarterPlayerScripts", "StarterPlayerScripts", starterPlayer)
criar("StarterCharacterScripts", "StarterCharacterScripts", starterPlayer)

------------------------------------------------------------
-- MAPA (o mesmo código que o jogo usa quando monta sozinho)
------------------------------------------------------------
local fonteConstrutor = ler("ConstrutorUniverso.module.lua")
local Construtor = luau.load(fonteConstrutor, {
	debugName = "ConstrutorUniverso",
	environment = {
		game = game,
		workspace = Workspace,
		Instance = roblox.Instance,
		Vector3 = roblox.Vector3,
		CFrame = roblox.CFrame,
		Color3 = roblox.Color3,
		UDim = roblox.UDim,
		UDim2 = roblox.UDim2,
		Enum = roblox.Enum,
		Font = roblox.Font,
		warn = print,
	},
})()

local universo = Construtor.construir(game, { camera = true })

if #Construtor.avisos > 0 then
	print("Propriedades que não entraram:")
	for _, aviso in Construtor.avisos do
		print("  - " .. aviso)
	end
end

------------------------------------------------------------
-- SCRIPTS
------------------------------------------------------------
local servidor = criar("Script", "UniversoServer", game:GetService("ServerScriptService"))
servidor.Source = ler("UniversoServer.server.lua")

local modulo = criar("ModuleScript", "ConstrutorUniverso", servidor)
modulo.Source = fonteConstrutor

local jetpack = criar("LocalScript", "Jetpack", starterPlayerScripts)
jetpack.Source = ler("Jetpack.client.lua")

------------------------------------------------------------
-- SALVAR
------------------------------------------------------------
fs.writeFile(pasta .. "/Universo.rbxl", roblox.serializePlace(game))
fs.writeFile(pasta .. "/Universo.rbxlx", roblox.serializePlace(game, true))

print(`Pronto! {#universo:GetDescendants()} objetos no mapa -> Universo.rbxl e Universo.rbxlx`)
