-- Liga tudo. A ordem importa: o mapa antes dos NPCs.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage.Config)
local Modulos = script.Parent.Modulos
local Admin = require(Modulos.Admin)
local Aparencias = require(Modulos.Aparencias)
local Astros = require(Modulos.Astros)
local Buraco = require(Modulos.Buraco)
local Ferramentas = require(Modulos.Ferramentas)
local Foguetes = require(Modulos.Foguetes)
local Gravidade = require(Modulos.Gravidade)
local Jogadores = require(Modulos.Jogadores)
local Mapa = require(Modulos.Mapa)
local NPC = require(Modulos.NPC)
local Planetas = require(Modulos.Planetas)
local Universo = require(Modulos.Universo)

workspace.Gravity = Config.Gravidades[1].valor
workspace:SetAttribute("IndiceGravidade", 1)
workspace:SetAttribute("GravidadeTerra", Config.Gravidades[1].valor)
game:GetService("Players").RespawnTime = 3.5

Mapa.iniciar()
Gravidade.iniciar()
Foguetes.iniciar()
Jogadores.iniciar()
Ferramentas.iniciar()
Admin.iniciar()
Astros.iniciar()
Buraco.iniciar()
Universo.iniciar()
task.spawn(Planetas.iniciar) -- demora uns segundos; ninguém chega lá antes disso

-- músculos: logo antes de cada passo da física
RunService.PreSimulation:Connect(NPC.passoFisica)
RunService.Heartbeat:Connect(function(dt)
	NPC.passoCerebro(dt)
	workspace:SetAttribute("NPCs", #NPC.todos)
end)

if not Aparencias.preparar() then
	warn("Nenhum visual de NPC carregou. Verifique a internet e aperte Play de novo.")
	return
end

local lugares = Mapa.nascimentos()
for i = 1, math.min(Config.NPCsIniciais, math.max(#lugares, 1)) do
	local cf = lugares[i] or CFrame.new(0, 0.1, 0)
	NPC.novo(cf.Position, cf.LookVector)
	task.wait(0.15)
end
