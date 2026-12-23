-- StarterPlayerScripts > Cliente
-- Liga a tela, as setas, o martelo e os efeitos.

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Sessao = require(script:WaitForChild("Sessao"))
local Tela = require(script:WaitForChild("Tela"))
local Guia = require(script:WaitForChild("Guia"))
local Martelo = require(script:WaitForChild("Martelo"))
local Efeitos = require(script:WaitForChild("Efeitos"))

local gui, novaEscala = Tela.iniciar()
Sessao.ouvir("aviso", Tela.aviso)
Martelo.iniciar(gui, novaEscala)
Tela.ajustar()
Guia.iniciar()
Efeitos.iniciar()

local estado = ReplicatedStorage:WaitForChild("Remotes"):WaitForChild("Estado") :: RemoteEvent
estado.OnClientEvent:Connect(function(novo)
	Sessao.estado = novo
	Sessao.emitir("estado")
end)
Sessao.pedir("Pronto")
