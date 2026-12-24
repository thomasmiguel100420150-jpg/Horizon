-- ServerScriptService/VoltarAoSpawn (Script)
-- Quem cai da ilha volta para um dos pontos de nascer, sem morrer e sem perder nada.
local Players = game:GetService("Players")

local ALTURA_LIMITE = -25 -- abaixo disso, o jogador caiu
local INTERVALO = 0.2

local pontos: { BasePart } = {}
for _, item in workspace:WaitForChild("Mapa"):WaitForChild("Spawn"):GetDescendants() do
	if item:IsA("SpawnLocation") then
		table.insert(pontos, item)
	end
end

local function resgatar(personagem: Model, raiz: BasePart)
	local ponto = pontos[math.random(#pontos)]
	raiz.AssemblyLinearVelocity = Vector3.zero
	raiz.AssemblyAngularVelocity = Vector3.zero
	personagem:PivotTo(ponto.CFrame + Vector3.new(0, 4, 0))
end

while true do
	task.wait(INTERVALO)
	for _, player in Players:GetPlayers() do
		local personagem = player.Character
		local raiz = personagem and personagem:FindFirstChild("HumanoidRootPart")
		if personagem and raiz and raiz:IsA("BasePart") and raiz.Position.Y < ALTURA_LIMITE then
			resgatar(personagem, raiz)
		end
	end
end
