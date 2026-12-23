-- Cliente > Sessao
-- Guarda o que a tela, o martelo e os efeitos precisam saber uns dos outros.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local acao = remotes:WaitForChild("Acao") :: RemoteEvent

local Sessao = {
	estado = nil :: any,
	leve = UserInputService.TouchEnabled and not UserInputService.KeyboardEnabled, -- celular já começa no modo leve
	janelaAberta = nil :: string?,
}

local ouvintes: { [string]: { (...any) -> () } } = {}

function Sessao.ouvir(evento: string, funcao: (...any) -> ())
	ouvintes[evento] = ouvintes[evento] or {}
	table.insert(ouvintes[evento], funcao)
end

function Sessao.emitir(evento: string, ...: any)
	for _, funcao in ouvintes[evento] or {} do
		task.spawn(funcao, ...)
	end
end

function Sessao.pedir(nome: string, alvo: string?)
	acao:FireServer(nome, alvo)
end

return Sessao
