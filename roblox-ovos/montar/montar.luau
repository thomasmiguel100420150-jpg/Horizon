-- Junta tudo num arquivo só. Rode na pasta roblox-ovos:  lune run montar/montar
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")
local Pecas = require("./pecas")
local Instance, Vector3, Color3, CFrame, Enum = roblox.Instance, roblox.Vector3, roblox.Color3, roblox.CFrame, roblox.Enum
local criar, peca = Pecas.criar, Pecas.peca

-- Model:PivotTo não existe fora do Roblox; aqui basta mover cada peça
roblox.implementMethod("Model", "PivotTo", function(modelo, destino)
	local antes = modelo.PrimaryPart.CFrame
	for _, p in modelo:GetDescendants() do
		if p:IsA("BasePart") then
			p.CFrame = destino * (antes:Inverse() * p.CFrame)
		end
	end
end)

local prontos = {}
local function modulo(nome: string)
	if prontos[nome] == nil then
		prontos[nome] = luau.load(fs.readFile(`src/comum/{nome}.luau`), {
			debugName = nome,
			environment = {
				Vector3 = Vector3, Color3 = Color3, CFrame = CFrame, Enum = Enum, Instance = Instance,
				script = { Parent = { WaitForChild = function(_, outro) return outro end } },
				require = modulo,
			},
		})()
	end
	return prontos[nome]
end
local Config, Mapa, Bichos = modulo("Config"), modulo("Mapa"), modulo("Bichos")

local jogo = Instance.new("DataModel")
local workspace = jogo:GetService("Workspace")
workspace.StreamingEnabled = true
workspace.StreamingMinRadius = 96
workspace.StreamingTargetRadius = 420
workspace.StreamOutBehavior = Enum.StreamOutBehavior.Opportunistic
criar("Camera", "Camera", workspace, { CFrame = CFrame.new(Vector3.new(0, 60, 130), Vector3.new(0, 0, 0)) })
require("./mundo")(Config, Mapa, Bichos, workspace)

local luz = jogo:GetService("Lighting")
luz.ClockTime = 14
luz.Brightness = 2.2
luz.Ambient = Color3.fromRGB(150, 150, 165)
luz.OutdoorAmbient = Color3.fromRGB(150, 150, 165)
luz.GlobalShadows = false
luz.EnvironmentDiffuseScale = 0
luz.EnvironmentSpecularScale = 0
criar("Sky", "Sky", luz, { CelestialBodiesShown = false })
criar("Atmosphere", "Atmosphere", luz, { Density = 0.28, Haze = 1, Color = Color3.fromRGB(200, 225, 255) })
criar("ColorCorrectionEffect", "Cor", luz, { Saturation = 0.18, Contrast = 0.06 })

local comum = jogo:GetService("ReplicatedStorage")
local function script(classe: string, nome: string, caminho: string, pai)
	return criar(classe, nome, pai, { Source = fs.readFile("src/" .. caminho) })
end
for _, nome in { "Config", "Mapa", "Calculos", "Bichos" } do
	script("ModuleScript", nome, `comum/{nome}.luau`, comum)
end
local remotes = criar("Folder", "Remotes", comum)
for _, nome in { "Estado", "Aviso", "Acao", "Bater", "Anuncio", "Efeito" } do
	criar("RemoteEvent", nome, remotes)
end

local servidor = jogo:GetService("ServerScriptService")
script("Script", "Principal", "servidor/Principal.server.luau", servidor)
for _, nome in { "Dados", "Bases", "Ovos", "Carga", "Guardioes" } do
	script("ModuleScript", nome, `servidor/{nome}.luau`, servidor)
end

local inicio = jogo:GetService("StarterPlayer")
inicio.CharacterUseJumpPower = true
inicio.CharacterJumpPower = 50
inicio.CharacterWalkSpeed = 23
local doPlayer = criar("StarterPlayerScripts", "StarterPlayerScripts", inicio)
local cliente = script("LocalScript", "Cliente", "cliente/Cliente.client.luau", doPlayer)
for _, nome in { "Sessao", "Visual", "Janelas", "Tela", "Guia", "Martelo", "Efeitos" } do
	script("ModuleScript", nome, `cliente/{nome}.luau`, cliente)
end

local martelo = criar("Tool", "Martelo", jogo:GetService("StarterPack"), { ToolTip = "Bate no ovo!", CanBeDropped = false })
local cabo = peca(martelo, "Handle", "Bloco", Vector3.new(0.5, 4, 0.5), CFrame.new(0, 0, 0), Color3.fromRGB(150, 96, 56), nil, { Anchored = false, Massless = true })
martelo.Grip = CFrame.new(0, -1.2, 0)
for _, dado in { { "Cabeca", 0, 2, Vector3.new(1.6, 1.6, 2.6), Color3.fromRGB(255, 96, 96) }, { "Faixa", 0, 2, Vector3.new(1.75, 1.75, 0.5), Color3.fromRGB(255, 214, 90) } } do
	local p = peca(martelo, dado[1], "Bloco", dado[4], CFrame.new(dado[2], dado[3], 0), dado[5], nil, { Anchored = false, CanCollide = false, Massless = true })
	local solda = criar("Weld", "Solda", p, { C0 = CFrame.new(dado[2], dado[3], 0) })
	solda.Part0 = cabo
	solda.Part1 = p
end

fs.writeFile("FogeComOOvo.rbxlx", roblox.serializePlace(jogo, true))
local partes = 0
for _, item in workspace:GetDescendants() do
	if item:IsA("BasePart") then
		partes += 1
	end
end
print(`Pronto: FogeComOOvo.rbxlx com {partes} peças no mapa e {#Mapa.Bichos} bichos`)
