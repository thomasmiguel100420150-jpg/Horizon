--[[
	UNIVERSO (servidor): onde cada jogador está no espaço profundo e o que ele já descobriu.

	- O cliente de quem pilota manda ("pos", x, y, z, vx, vy, vz [, cx, cy, cz, fim]) umas 4 vezes por
	  segundo (cx..fim = para onde o piloto automático está indo). Isso vira atributos do jogador
	  (UniX, UniY, UniZ, UniVX, UniVY, UniVZ, UniT, UniCX, UniCY, UniCZ, UniFim) que todo mundo lê:
	  os passageiros viajam junto e os outros veem um pontinho com o nome dele.
	- ("saiu") apaga os atributos. Morrer ou trocar de personagem também apaga.
	- ("chegou", id) conta uma descoberta, se o lugar existe e o jogador está mesmo perto dele.
	  Fica no atributo "Descobriu_<id>" e no placar (leaderstats.Descobertas).
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Galaxia = require(ReplicatedStorage.Galaxia)
local Mundos = require(ReplicatedStorage.Mundos)
local Remotes = ReplicatedStorage.Remotes
local Efeito = Remotes.Efeito

local Universo = {}

local ATRIBUTOS = { "UniX", "UniY", "UniZ", "UniVX", "UniVY", "UniVZ", "UniT", "UniCX", "UniCY", "UniCZ", "UniFim" }
-- lugares que, descobertos, viram aviso para todo mundo
local FAMOSOS = { sgra = true, m87bn = true, quasar = true, andromeda = true, uyscuti = true, coma = true, pilares = true, vialactea = true }

local ultimo = {} -- [jogador] = os.clock() do último "pos"

local function limpar(plr)
	for _, a in ATRIBUTOS do
		plr:SetAttribute(a, nil)
	end
end

local function numero(x)
	return type(x) == "number" and x == x and math.abs(x) < 1e20
end

local function bancoDe(plr)
	local char = plr.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	return hum and hum.SeatPart, char
end

local function pos(plr, x, y, z, vx, vy, vz, cx, cy, cz, fim)
	if not (numero(x) and numero(y) and numero(z) and numero(vx) and numero(vy) and numero(vz)) then
		return
	end
	local agora = os.clock()
	if agora - (ultimo[plr] or 0) < 0.12 then
		return
	end
	ultimo[plr] = agora
	-- só quem está no banco do piloto de um foguete
	local banco = bancoDe(plr)
	if not (banco and banco.Name == "Piloto" and banco:IsDescendantOf(workspace.Foguetes)) then
		return
	end
	plr:SetAttribute("UniX", x)
	plr:SetAttribute("UniY", y)
	plr:SetAttribute("UniZ", z)
	plr:SetAttribute("UniVX", vx)
	plr:SetAttribute("UniVY", vy)
	plr:SetAttribute("UniVZ", vz)
	plr:SetAttribute("UniT", workspace:GetServerTimeNow())
	local indo = numero(cx) and numero(cy) and numero(cz) and numero(fim) and fim > 0
	plr:SetAttribute("UniCX", if indo then cx else nil)
	plr:SetAttribute("UniCY", if indo then cy else nil)
	plr:SetAttribute("UniCZ", if indo then cz else nil)
	plr:SetAttribute("UniFim", if indo then fim else nil)
end

-- onde o jogador está no universo agora (ele mesmo ou o piloto do foguete em que está)
local function ondeEsta(plr)
	local banco, char = bancoDe(plr)
	local raiz = char and char:FindFirstChild("HumanoidRootPart")
	if not raiz then
		return nil
	end
	local quem = plr
	if not plr:GetAttribute("UniX") and banco and banco.Parent then
		quem = Players:GetPlayerByUserId(banco.Parent:GetAttribute("Piloto") or 0)
	end
	if not quem or not quem:GetAttribute("UniX") then
		return nil
	end
	local t = math.clamp(workspace:GetServerTimeNow() - (quem:GetAttribute("UniT") or 0), 0, 2)
	local p = raiz.Position - Mundos.sol.casa
	return p.X + quem:GetAttribute("UniX") + (quem:GetAttribute("UniVX") or 0) * t,
		p.Y + quem:GetAttribute("UniY") + (quem:GetAttribute("UniVY") or 0) * t,
		p.Z + quem:GetAttribute("UniZ") + (quem:GetAttribute("UniVZ") or 0) * t
end

local function chegou(plr, id)
	local o = type(id) == "string" and Galaxia.porId[id]
	if not o or o.sol or plr:GetAttribute("Descobriu_" .. id) then
		return
	end
	local x, y, z = ondeEsta(plr)
	if not x then
		return
	end
	local d = math.sqrt((o.x - x) ^ 2 + (o.y - y) ^ 2 + (o.z - z) ^ 2)
	-- folga para o atraso da rede (quem chega correndo muito anda bastante em meio segundo)
	if d > Galaxia.chegada(o) * 3 + 2 * Galaxia.AL then
		return
	end
	plr:SetAttribute("Descobriu_" .. id, true)
	local n = (plr:GetAttribute("Descobertas") or 0) + 1
	plr:SetAttribute("Descobertas", n)
	local placar = plr:FindFirstChild("leaderstats")
	local valor = placar and placar:FindFirstChild("Descobertas")
	if valor then
		valor.Value = n
	end
	if n == Galaxia.TOTAL then
		Efeito:FireAllClients("aviso", plr.DisplayName .. " descobriu todos os lugares do universo!")
	elseif FAMOSOS[id] then
		Efeito:FireAllClients("aviso", plr.DisplayName .. " chegou em " .. o.nome .. "!")
	end
end

function Universo.iniciar()
	local remoto = Remotes:FindFirstChild("Universo")
	if not remoto then
		remoto = Instance.new("RemoteEvent")
		remoto.Name = "Universo"
		remoto.Parent = Remotes
	end
	remoto.OnServerEvent:Connect(function(plr, acao, ...)
		if acao == "pos" then
			pos(plr, ...)
		elseif acao == "saiu" then
			limpar(plr)
		elseif acao == "chegou" then
			chegou(plr, ...)
		end
	end)

	local function entrou(plr)
		plr.CharacterAdded:Connect(function()
			limpar(plr)
		end)
		-- o placar é criado pelo módulo Astros
		local placar = plr:WaitForChild("leaderstats", 30)
		if placar and not placar:FindFirstChild("Descobertas") then
			local v = Instance.new("IntValue")
			v.Name = "Descobertas"
			v.Value = plr:GetAttribute("Descobertas") or 0
			v.Parent = placar
		end
	end
	Players.PlayerAdded:Connect(entrou)
	for _, p in Players:GetPlayers() do
		task.spawn(entrou, p)
	end
	Players.PlayerRemoving:Connect(function(plr)
		ultimo[plr] = nil
	end)
end

return Universo
