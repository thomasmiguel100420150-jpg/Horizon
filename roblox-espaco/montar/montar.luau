-- Junta tudo num arquivo só. Rode na pasta roblox-espaco:  lune run montar/montar
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")
local Pecas = require("./pecas")
local Instance, Vector3, Color3, CFrame, Enum = roblox.Instance, roblox.Vector3, roblox.Color3, roblox.CFrame, roblox.Enum
local criar, peca = Pecas.criar, Pecas.peca

-- Lê os módulos comuns aqui fora do Roblox, do mesmo jeito que o jogo vai ler
local prontos = {}
local function modulo(nome: string)
	if prontos[nome] == nil then
		prontos[nome] = luau.load(fs.readFile(`src/comum/{nome}.luau`), {
			debugName = nome,
			environment = {
				Vector3 = Vector3, Color3 = Color3, CFrame = CFrame, Enum = Enum,
				script = { Parent = { WaitForChild = function(_, outro) return outro end } },
				require = modulo,
			},
		})()
	end
	return prontos[nome]
end
local Config, Universo = modulo("Config"), modulo("Universo")

local jogo = Instance.new("DataModel")
local workspace = jogo:GetService("Workspace")
workspace.StreamingEnabled = true
workspace.StreamingMinRadius = 128
workspace.StreamingTargetRadius = 640
workspace.StreamOutBehavior = Enum.StreamOutBehavior.Opportunistic
workspace.FallenPartsDestroyHeight = -50000
workspace.Gravity = 196.2
criar("Camera", "Camera", workspace, { CFrame = CFrame.new(Vector3.new(0, 90, 210), Vector3.new(0, 0, 0)) })
require("./mundo")(Config, Universo, workspace)

local luz = jogo:GetService("Lighting")
luz.ClockTime = 0
luz.Brightness = 2.4
luz.Ambient = Color3.fromRGB(150, 152, 172)
luz.OutdoorAmbient = Color3.fromRGB(150, 152, 172)
luz.GlobalShadows = false
luz.EnvironmentDiffuseScale = 0
luz.EnvironmentSpecularScale = 0
criar("Sky", "Sky", luz, { StarCount = 5000, CelestialBodiesShown = false })
criar("Atmosphere", "Atmosphere", luz, { Density = 0, Haze = 0 })
criar("BloomEffect", "Bloom", luz, { Intensity = 0.5, Size = 20, Threshold = 1.6 })

local comum = jogo:GetService("ReplicatedStorage")
local function script(classe: string, nome: string, caminho: string, pai)
	return criar(classe, nome, pai, { Source = fs.readFile("src/" .. caminho) })
end
for _, nome in { "Config", "Universo", "Calculos" } do
	script("ModuleScript", nome, `comum/{nome}.luau`, comum)
end
local remotes = criar("Folder", "Remotes", comum)
for _, nome in { "Estado", "Aviso", "Viagem", "Acao", "Minerar", "Anuncio" } do
	criar("RemoteEvent", nome, remotes)
end
require("./naves")(Config, criar("Folder", "Naves", comum))

local servidor = jogo:GetService("ServerScriptService")
script("Script", "Principal", "servidor/Principal.server.luau", servidor)
for _, nome in { "Dados", "Planetas", "Naves" } do
	script("ModuleScript", nome, `servidor/{nome}.luau`, servidor)
end

local inicio = jogo:GetService("StarterPlayer")
inicio.CharacterUseJumpPower = true
inicio.CharacterJumpPower = 50
inicio.CharacterWalkSpeed = 24
local doPlayer = criar("StarterPlayerScripts", "StarterPlayerScripts", inicio)
local cliente = script("LocalScript", "Cliente", "cliente/Cliente.client.luau", doPlayer)
for _, nome in { "Sessao", "Visual", "Janelas", "Tela", "Voo", "Laser", "Guia", "Ambiente" } do
	script("ModuleScript", nome, `cliente/{nome}.luau`, cliente)
end

-- Ferramenta de minerar
local laser = criar("Tool", "Laser", jogo:GetService("StarterPack"), { ToolTip = "Clique num cristal pra minerar", CanBeDropped = false })
local cabo = peca(laser, "Handle", "Bloco", Vector3.new(0.6, 0.8, 2.6), CFrame.new(0, 0, 0), Color3.fromRGB(60, 68, 92), Enum.Material.Metal, { Anchored = false })
criar("Attachment", "PontaDoLaser", cabo, { Position = Vector3.new(0, 0.15, -2) })
for i, dado in { { 0, 0.15, -1.6, 0.4, 0.4, 0.8, Color3.fromRGB(80, 220, 255) }, { 0, 0.5, 0.2, 0.3, 0.2, 1.8, Color3.fromRGB(255, 190, 60) } } do
	local p = peca(laser, "Luz" .. i, "Bloco", Vector3.new(dado[4], dado[5], dado[6]), CFrame.new(dado[1], dado[2], dado[3]), dado[7], Enum.Material.Neon, { Anchored = false, CanCollide = false, Massless = true })
	local solda = criar("Weld", "Solda", p, { C0 = CFrame.new(dado[1], dado[2], dado[3]) })
	solda.Part0 = cabo
	solda.Part1 = p
end

fs.writeFile("HorizonteEstelar.rbxlx", roblox.serializePlace(jogo, true))
local partes = 0
for _, item in workspace:GetDescendants() do
	if item:IsA("BasePart") then
		partes += 1
	end
end
print(`Pronto: HorizonteEstelar.rbxlx com {partes} peças no mapa e {#Universo.Planetas} planetas`)
