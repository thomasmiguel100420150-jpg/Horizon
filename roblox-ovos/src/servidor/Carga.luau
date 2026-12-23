-- ServerScriptService > Carga
-- O bicho que o player está carregando na cabeça: pegar, soltar e o poder que ele dá.

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Calculos = require(ReplicatedStorage:WaitForChild("Calculos"))
local Mapa = require(ReplicatedStorage:WaitForChild("Mapa"))
local Bichos = require(ReplicatedStorage:WaitForChild("Bichos"))
local Dados = require(script.Parent:WaitForChild("Dados"))

local Carga = {}
Carga.Todos = {} :: { [Player]: any }

function Carga.raiz(player: Player): BasePart?
	local personagem = player.Character
	return personagem and personagem:FindFirstChild("HumanoidRootPart") :: BasePart?
end

function Carga.ajustarCorpo(player: Player)
	local e = Dados.pegar(player)
	local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if not e or not humanoid then
		return
	end
	local c = Carga.Todos[player]
	local poder = c and Mapa.PorId[c.bicho.id].poder
	humanoid.WalkSpeed = Calculos.velocidade(e.velocidade) * (if not c then 1 elseif poder == "vento" then 1.12 else 0.94)
	humanoid.JumpPower = if poder == "pulo" then 85 else 50
end

-- origem: "ninho" (zona = número) ou "roubo" (dono = player roubado)
function Carga.pegar(player: Player, bicho, origem: string, zona: number?, dono: Player?): boolean
	local raiz = Carga.raiz(player)
	if Carga.Todos[player] or not raiz then
		return false
	end
	local modelo = Bichos.criar(bicho.id, bicho.mut)
	modelo.Name = "BichoCarregado"
	local corpo = modelo.PrimaryPart :: BasePart
	modelo:PivotTo(raiz.CFrame * CFrame.new(0, 2.6 + corpo.Position.Y, 0))
	for _, p in modelo:GetDescendants() do
		if p:IsA("BasePart") then
			local solda = Instance.new("Weld")
			solda.Part0 = raiz
			solda.Part1 = p
			solda.C0 = raiz.CFrame:ToObjectSpace(p.CFrame)
			solda.Parent = p
			p.Anchored = false
		end
	end
	modelo.Parent = player.Character
	local poder = Mapa.PorId[bicho.id].poder
	Carga.Todos[player] = { bicho = bicho, origem = origem, zona = zona, dono = dono, modelo = modelo, escudo = poder == "escudo", poder = poder }
	player:SetAttribute("Poder", poder)
	player:SetAttribute("Carregando", bicho.id)
	Carga.ajustarCorpo(player)
	return true
end

-- Tira o bicho da cabeça e devolve os dados dele. Bicho roubado volta pro dono, menos se entregue = true.
function Carga.tirar(player: Player, entregue: boolean?): any
	local c = Carga.Todos[player]
	if not c then
		return nil
	end
	Carga.Todos[player] = nil
	c.modelo:Destroy()
	player:SetAttribute("Carregando", nil)
	player:SetAttribute("Poder", nil)
	Carga.ajustarCorpo(player)
	if c.origem == "roubo" and not entregue then
		c.bicho.fora = nil
		Carga.aoDevolver(c.dono)
	end
	return c
end

function Carga.aoDevolver(_dono: Player) end -- o módulo Bases troca

return Carga
