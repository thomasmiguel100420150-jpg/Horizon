-- StarterPlayerScripts > Cliente
-- Liga a tela, o voo, o laser e o ambiente.

local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ContextActionService = game:GetService("ContextActionService")

local Sessao = require(script:WaitForChild("Sessao"))
local Tela = require(script:WaitForChild("Tela"))
local Janelas = require(script:WaitForChild("Janelas"))
local Voo = require(script:WaitForChild("Voo"))
local Laser = require(script:WaitForChild("Laser"))
local Ambiente = require(script:WaitForChild("Ambiente"))

local gui, novaEscala = Tela.iniciar()
Sessao.ouvir("aviso", Tela.aviso)
Voo.iniciar(gui, novaEscala)
Laser.iniciar(gui)

local estado = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Estado") :: RemoteEvent
estado.OnClientEvent:Connect(function(novo)
	Sessao.estado = novo
	Sessao.emitir("estado")
end)
Sessao.pedir("Pronto")

-- Quiosques da estação abrem a janela com o nome que está no atributo "Janela"
ProximityPromptService.PromptTriggered:Connect(function(prompt)
	local nome = prompt:GetAttribute("Janela")
	if nome and Sessao.janelaAberta ~= nome then
		Janelas.abrir(nome)
	end
end)

ContextActionService:BindAction("Mapa", function(_, situacao)
	if situacao == Enum.UserInputState.Begin then
		Janelas.abrir("Mapa")
	end
	return Enum.ContextActionResult.Pass
end, false, Enum.KeyCode.M, Enum.KeyCode.DPadUp)

Ambiente.iniciar(gui)
