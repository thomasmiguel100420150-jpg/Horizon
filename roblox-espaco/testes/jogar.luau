-- Joga uma partida de verdade com os scripts do HorizonteEstelar.rbxlx.
-- Rode na pasta roblox-espaco:  lune run testes/jogar          (partida completa, tela de PC)
--                                lune run testes/jogar celular  (mesma partida, tela de celular)
--                                lune run testes/jogar parte 1 4  (pousa em 1/4 dos planetas)
local fs = require("@lune/fs")
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local serde = require("@lune/serde")
local S = require("./simulador")
local task, os = S.task, S.os
local Vector3, Vector2, CFrame, Enum = roblox.Vector3, roblox.Vector2, roblox.CFrame, roblox.Enum
local M, dados, pegar = S.metodos, S.dados, S.pegarSinal

local jogo = S.importar(roblox.deserializePlace(fs.readFile("HorizonteEstelar.rbxlx")))
local servicos = {}
dados[jogo].extra.GetService = function(_, nome)
	if servicos[nome] then return servicos[nome] end
	for _, f in dados[jogo].filhos do if f.ClassName == nome then servicos[nome] = f return f end end
	local s = S.novo(roblox.Instance.new(nome))
	dados[s].pai = jogo
	servicos[nome] = s
	return s
end
local fecharJogo
dados[jogo].extra.BindToClose = function(_, f) fecharJogo = f end
local function servico(n) return dados[jogo].extra.GetService(jogo, n) end
local function extra(n, t) for k, v in t do dados[servico(n)].extra[k] = v end end
local workspace = servico("Workspace")

-- Config mais rápido pro teste
local cfg = servico("ReplicatedStorage").Config
cfg.Source = cfg.Source:gsub("Renascer = 25", "Renascer = 0.3"):gsub("Intervalo = 0.35", "Intervalo = 0.05"):gsub("ReliquiaRenasce = 120", "ReliquiaRenasce = 0.3")

------------------------------------------------ serviços de mentira
local banco = {}
local NO_STUDIO = true
extra("RunService", { IsStudio = function() return NO_STUDIO end,
	BindToRenderStep = function(_, n, _, f) S.passo = f end, UnbindFromRenderStep = function() S.passo = nil end })
extra("DataStoreService", { GetDataStore = function() return {
	GetAsync = function(_, k) return banco[k] and serde.decode("json", banco[k]) end,
	UpdateAsync = function(_, k, f) banco[k] = serde.encode("json", f(banco[k] and serde.decode("json", banco[k]))) end,
} end })
extra("PhysicsService", { RegisterCollisionGroup = function() end, CollisionGroupSetCollidable = function() end })
local pedidos = {}
extra("MarketplaceService", { PromptGamePassPurchase = function(_, _, id) table.insert(pedidos, id) end, PromptProductPurchase = function(_, _, id) table.insert(pedidos, id) end,
	UserOwnsGamePassAsync = function() return false end, GetProductInfoAsync = function() return { PriceInRobux = 77 } end })
extra("TweenService", { Create = function(_, item, _, alvo) return { Play = function() for k, v in alvo do if not dados[item].morta then item[k] = v end end end } end })
extra("ContextActionService", { BindAction = function() end, UnbindAction = function() end })
local CELULAR = table.find(process.args, "celular") ~= nil
extra("UserInputService", { TouchEnabled = CELULAR, KeyboardEnabled = not CELULAR, MouseEnabled = not CELULAR, MouseBehavior = Enum.MouseBehavior.Default,
	GetMouseLocation = function() return Vector2.new(0, 0) end })
M.Play = function() end
M.FireServer = function(self, ...) pegar(self, "OnServerEvent"):Fire(S.eu, ...) end
M.FireClient = function(self, _, ...)
	local a = table.pack(...)
	if self.Name == "Aviso" then S.ultimoAviso = a[2] end
	pegar(self, "OnClientEvent"):Fire(table.unpack(a, 1, a.n))
end
M.CanSetNetworkOwnership = function(s) return not s.Anchored end
M.SetNetworkOwner = function(s) assert(not s.Anchored, "SetNetworkOwner em peça ancorada") end
M.AddPersistentPlayer = function() end
M.UnequipTools = function() end
M.SetStateEnabled = function() end
M.SetMaterialColor = function(_, m, c) assert(typeof(c) == "Color3") roblox.Instance.new("Terrain"):SetMaterialColor(m, c) end
M.ViewportPointToRay = function() return { Origin = Vector3.zero, Direction = Vector3.yAxis } end
M.Sit = function(assento, h)
	dados[assento].extra.Occupant = h
	dados[h].extra.SeatPart = assento
	pegar(assento, "#Occupant"):Fire()
end

local voxels, blocos = 0, 0
local CFGU
M.WriteVoxels = function(_, regiao, res, mat, occ)
	local t = regiao.CFrame and regiao.Size or Vector3.zero
	assert(res == 4 and #mat == t.X / 4 and #mat[1] == t.Y / 4 and #mat[1][1] == t.Z / 4 and #occ[1][1] == t.Z / 4, `tamanho errado {t}`)
	voxels += #mat * #mat[1] * #mat[1][1]
	blocos += 1
end
M.Raycast = function(_, origem, direcao)
	if direcao.Y > -2 then return nil end
	local U = CFGU
	local fim = origem + direcao
	local achou
	local p = U.maisPerto(origem)
	local y = U.altura(p, origem.X - p.polo.X, origem.Z - p.polo.Z)
	if y and y < origem.Y and y > fim.Y then achou = y end
	if Vector3.new(origem.X, 0, origem.Z).Magnitude < 135 and origem.Y > 0 and fim.Y < 0 then achou = 0.3 end
	return achou and { Position = Vector3.new(origem.X, achou, origem.Z), Instance = workspace }
end

------------------------------------------------ jogador
local Players = servico("Players")
local function novoJogador(id)
	local p = S.novo(roblox.Instance.new("Folder"))
	p.Name = "Tester"
	local e = dados[p].extra
	e.UserId = id
	e.RequestStreamAroundAsync = function() end
	e.Kick = function(_, m) error("KICK " .. m) end
	local gui = S.Instance.new("Folder") gui.Name = "PlayerGui" gui.Parent = p
	local ps = S.Instance.new("Folder") ps.Name = "PlayerScripts" ps.Parent = p
	local c = S.Instance.new("Model") c.Name = "Tester"
	local raiz = S.Instance.new("Part") raiz.Name = "HumanoidRootPart" raiz.CFrame = CFrame.new(0, 3, 16) raiz.Parent = c
	c.PrimaryPart = raiz
	local h = S.Instance.new("Humanoid") h.Parent = c
	dados[h].extra.Health = 100
	dados[h].extra.SeatPart = false
	c.Parent = workspace
	e.Character = c
	p.Parent = Players
	return p, c, h, raiz
end
local eu, corpo, humano, raiz = novoJogador(1003)
S.eu = eu
extra("Players", { LocalPlayer = eu, GetPlayers = function() return { eu } end, GetPlayerByUserId = function() return eu end, GetPlayerFromCharacter = function(_, c) return if c == corpo then eu else nil end })
-- Humanoid.Sit = false levanta do banco
local mt = getmetatable(humano)
local gravar = mt.__newindex
mt.__newindex = function(w, k, v)
	if w == humano and k == "Sit" then
		local a = dados[humano].extra.SeatPart
		if v == false and a then
			dados[humano].extra.SeatPart = false
			dados[a].extra.Occupant = nil
			pegar(a, "#Occupant"):Fire()
		end
		return
	end
	return gravar(w, k, v)
end
local camera = workspace:FindFirstChildOfClass("Camera")
dados[workspace].extra.CurrentCamera = camera
dados[camera].extra.ViewportSize = if CELULAR then Vector2.new(740, 360) else Vector2.new(1280, 720)
dados[workspace].extra.Terrain = S.Instance.new("Terrain")

------------------------------------------------ roda servidor e cliente
local sss = servico("ServerScriptService")
S.rodar(jogo, sss.Principal, { lado = "S" })
task.wait(0.3)
local Dados = dados[sss.Dados].extra.retS
CFGU = dados[servico("ReplicatedStorage").Universo].extra.retS
local Calc = dados[servico("ReplicatedStorage").Calculos].extra.retS
S.rodar(jogo, servico("StarterPlayer").StarterPlayerScripts.Cliente, { lado = "C" })
task.wait(0.5)
local Sessao = dados[servico("StarterPlayer").StarterPlayerScripts.Cliente.Sessao].extra.retC
local Janelas = dados[servico("StarterPlayer").StarterPlayerScripts.Cliente.Janelas].extra.retC
local Voo = dados[servico("StarterPlayer").StarterPlayerScripts.Cliente.Voo].extra.retC
local acao = servico("ReplicatedStorage").Remotes.Acao
local estado = Dados.pegar(eu)

local passou, falhou = 0, 0
local function confere(nome, ok, detalhe)
	if ok then passou += 1 else falhou += 1 end
	print((if ok then "  ok    " else "  FALHOU ") .. nome .. (if detalhe ~= nil then "  -> " .. tostring(detalhe) else ""))
end
local function nave() return workspace.NavesDosPlayers:FindFirstChild("1003") end
local function pedir(...) task.wait(0.17) acao:FireServer(...) task.wait(0.15) end

-- desenha a tela num JSON, pra conferir o visual depois
local PASTA = process.env.PASTA_TELAS
local function foto(nome)
	if not PASTA then return end
	local P = { "Position", "Size", "AnchorPoint", "BackgroundColor3", "BackgroundTransparency", "Visible", "Text", "TextColor3", "TextSize", "TextTransparency", "Rotation", "ZIndex", "CellSize", "CellPadding", "Padding", "CornerRadius", "Color", "Thickness", "Scale", "MaxTextSize", "TextXAlignment", "Enabled", "LayoutOrder", "Font" }
	local function v(x)
		local t = typeof(x)
		if t == "UDim2" then return { x.X.Scale, x.X.Offset, x.Y.Scale, x.Y.Offset } end
		if t == "UDim" then return { x.Scale, x.Offset } end
		if t == "Vector2" then return { x.X, x.Y } end
		if t == "Color3" then return { x.R * 255, x.G * 255, x.B * 255 } end
		if t == "ColorSequence" then local r = {} for _, k in x.Keypoints do table.insert(r, v(k.Value)) end return r end
		if t == "EnumItem" then return x.Name end
		if t == "string" or t == "number" or t == "boolean" then return x end
		return nil
	end
	local function no(w)
		local r = { c = w.ClassName, n = w.Name, f = {} }
		for _, k in P do local ok, x = pcall(function() return S.real[w][k] end) if ok then r[k] = v(x) end end
		if w.ClassName == "ViewportFrame" then local m = w:FindFirstChildOfClass("Model") r.nave = m and m.Name return r end
		for _, f in dados[w].filhos do table.insert(r.f, no(f)) end
		return r
	end
	fs.writeFile(`{PASTA}/{nome}.json`, serde.encode("json", no(eu.PlayerGui.Horizonte)))
end

local certo, motivo = xpcall(function()
print("== Entrada")
confere("nave nasceu na vaga", nave() ~= nil and nave():GetPivot().Position.Magnitude < 120, nave():GetPivot().Position)
confere("tudo soldado e só a raiz ancorada", (function() for _, p in nave():GetDescendants() do if p:IsA("BasePart") and (p.Anchored ~= (p.Name == "Raiz")) then return false end end return true end)())
confere("cliente recebeu o estado", Sessao.estado ~= nil)
foto("inicio")

print("== Exploração barrada")
pedir("Viajar", "Lua")
confere("não viaja fora do banco", not estado.visitados.Lua, S.ultimoAviso)
pedir("ComprarNave", "Singularidade")
confere("não compra sem dinheiro", not estado.naves.Singularidade and estado.dinheiro == 0, S.ultimoAviso)
pedir("UsarNave", "Leviata")
confere("não usa nave que não tem", estado.nave == "Pioneira")
pedir("Melhorar", "dinheiro")
pedir("Melhorar", {} :: any)
pedir("NaoExiste", "x")
confere("pedido inventado é ignorado", estado.dinheiro == 0)

print("== Pilotar e viajar")
pegar(nave().Assento.Pilotar, "Triggered"):Fire(eu)
task.wait(0.2)
confere("pilotando com a nave solta", eu:GetAttribute("Pilotando") == true and nave().Raiz.Anchored == false)
confere("voo ligou no cliente", S.passo ~= nil)
S.passo(1 / 60)
pedir("Viajar", "Umbra")
confere("galáxia travada pela nave", (nave():GetPivot().Position).Magnitude < 200, S.ultimoAviso)
Janelas.abrir("Mapa") task.wait(0.1) foto("mapa") Janelas.fechar()

local function simular(segundos)
	local n = nave()
	local menor = math.huge
	for i = 1, segundos * 60 do
		if not S.passo or not eu:GetAttribute("Pilotando") then break end
		S.passo(1 / 60)
		local r = n.Raiz
		n:PivotTo(r.CFrame + r.Empurrao.VectorVelocity / 60)
		raiz.CFrame = r.CFrame
		local p = CFGU.maisPerto(r.Position)
		if r.Position.Y < p.polo.Y - 20 then menor = math.min(menor, (r.Position - p.centro).Magnitude - p.raio) end
		if i % 30 == 0 then task.wait() end
	end
	return menor
end
local function irEPousar(id)
	pedir("Viajar", id)
	task.wait(1.9)
	local p = CFGU.PorId[id]
	local chegou = (nave():GetPivot().Position - p.polo).Magnitude < 400
	Voo.pousar()
	local antes = os.clock()
	simular(28)
	task.wait(0.6)
	local pos = nave():GetPivot().Position
	local chao = CFGU.altura(p, pos.X - p.polo.X, pos.Z - p.polo.Z)
	return chegou, chao and math.abs(pos.Y - 4.6 - chao) < 0.2 and nave().Raiz.Anchored and not eu:GetAttribute("Pilotando"), pos - p.polo
end
local c, p, onde = irEPousar("Lua")
foto("lua")
confere("chegou na Lua", c)
confere("pousou certinho no chão", p, onde)
confere("ganhou bônus de descoberta", estado.visitados.Lua and estado.dinheiro == 60, estado.dinheiro)
confere("terreno criado", voxels > 0, `{voxels} voxels em {blocos} blocos`)

print("== Minerar")
local laser = servico("StarterPack").Laser:Clone()
laser.Parent = corpo
local minerios = workspace.Minerios
task.wait(1)
confere("22 minérios no planeta", #minerios:GetChildren() == 22, #minerios:GetChildren())
local function minerarTudo(limite)
	local n = 0
	while Calc.contar(estado.carga) < Calc.capacidade(estado) and n < limite and #S.erros < 3 do
		n += 1
		local alvo = minerios:GetChildren()[1]
		if not alvo then task.wait(0.1) continue end
		raiz.CFrame = CFrame.new(alvo:GetPivot().Position + Vector3.new(6, 2, 0))
		pegar(laser, "Activated"):Fire()
		local fim = os.clock() + 6
		while alvo.Parent and os.clock() < fim and Calc.contar(estado.carga) < Calc.capacidade(estado) do task.wait(0.03) end
	end
end
local longe = minerios:GetChildren()[1]
raiz.CFrame = CFrame.new(longe:GetPivot().Position + Vector3.new(60, 0, 0))
servico("ReplicatedStorage").Remotes.Minerar:FireServer(longe)
task.wait(0.1)
confere("de longe não minera", longe:GetAttribute("Vida") == longe:GetAttribute("VidaMaxima"))
minerarTudo(60)
confere("mochila encheu e parou no limite", Calc.contar(estado.carga) == 20, serde.encode("json", estado.carga))
task.wait(0.3)

print("== Máquina e botão VENDER")
pegar(nave().Botao.Vender, "Triggered"):Fire(eu) task.wait(0.05)
confere("sem colocar na máquina não vende", estado.dinheiro == 60, S.ultimoAviso)
pegar(nave().Maquina.Depositar, "Triggered"):Fire(eu) task.wait(0.05)
confere("minérios foram pra máquina", Calc.contar(estado.maquina) == 20 and Calc.contar(estado.carga) == 0, nave().Tela.Placa.Texto.Text)
local esperado = Calc.valorDosMinerios(estado.maquina, estado)
pegar(nave().Botao.Clique, "MouseClick"):Fire(eu) task.wait(0.05)
confere("botão VENDER pagou certo", estado.dinheiro == 60 + esperado and esperado > 0, `+{esperado}`)
pegar(nave().Botao.Vender, "Triggered"):Fire(eu) task.wait(0.05)
confere("não vende duas vezes", estado.dinheiro == 60 + esperado)

print("== Relíquia")
pegar(workspace.Reliquias.Lua:FindFirstChildOfClass("Part").Pegar, "Triggered"):Fire(eu) task.wait(0.1)
confere("pegou a relíquia", estado.reliquias.Lua == 1 and estado.descobertas.Lua, S.ultimoAviso)
Janelas.abrir("Reliquias") task.wait(0.1) foto("reliquias") Janelas.fechar()
local antes = estado.dinheiro
pedir("VenderReliquia", "Lua") pedir("VenderReliquia", "Lua")
confere("vendeu a relíquia uma vez só", estado.dinheiro == antes + 150 and estado.reliquias.Lua == nil and estado.descobertas.Lua)

print("== Lojas")
estado.dinheiro = 10000
pedir("Melhorar", "laser") pedir("Melhorar", "mochila")
confere("melhorias", estado.laser == 2 and estado.mochila == 2 and estado.dinheiro == 10000 - 110, estado.dinheiro)
pedir("ComprarNave", "Falcao")
confere("comprou nave com dinheiro", estado.naves.Falcao == true and estado.dinheiro == 3890)
Janelas.abrir("Naves") task.wait(0.1) foto("naves")
pedir("UsarNave", "Falcao")
confere("trocou de nave no mesmo lugar", estado.nave == "Falcao" and #workspace.NavesDosPlayers:GetChildren() == 1)
Janelas.abrir("Melhorias") task.wait(0.1) foto("melhorias")
Janelas.abrir("Robux") task.wait(0.1) foto("robux") Janelas.fechar()
pedir("ComprarPasse", "DobroDinheiro")
confere("passe de teste no Studio", estado.passes.DobroDinheiro == true, S.ultimoAviso)
NO_STUDIO = false
pedir("ComprarNave", "Dragao")
confere("nave Robux no Studio libera pra teste", estado.passes.Dragao == true)
local MPS = servico("MarketplaceService")
confere("recibo desconhecido não é confirmado", MPS.ProcessReceipt({ PlayerId = 1003, ProductId = 5, PurchaseId = "a" }) == Enum.ProductPurchaseDecision.NotProcessedYet)

print("== Pouso automático nos planetas")
estado.passes.Leviata = true
pedir("UsarNave", "Leviata")
local ruins = {}
local vez = table.find(process.args, "parte")
local qual, partes = if vez then tonumber(process.args[vez + 1]) else 0, if vez then tonumber(process.args[vez + 2]) else 13
for i, planeta in CFGU.Planetas do
	if i % partes ~= qual % partes then continue end
	pegar(nave().Assento.Pilotar, "Triggered"):Fire(eu) task.wait(0.05)
	local a, b, d = irEPousar(planeta.id)
	if not a or not b or not estado.visitados[planeta.id] then table.insert(ruins, `{planeta.id} {a} {b} {d}`) end
end
confere("todos pousaram", #ruins == 0, table.concat(ruins, " | "))

print("== Pouso vindo de baixo do planeta")
pegar(nave().Assento.Pilotar, "Triggered"):Fire(eu) task.wait(0.05)
local marte = CFGU.PorId.Marte
nave():PivotTo(CFrame.new(marte.centro + Vector3.new(150, -430, 60)))
Voo.pousar()
local menor = simular(28)
task.wait(0.5)
confere("deu a volta sem atravessar a bola", not eu:GetAttribute("Pilotando") and menor > 20, menor)

print("== Buraco negro e resgate")
pegar(nave().Assento.Pilotar, "Triggered"):Fire(eu) task.wait(0.05)
local buraco = dados[cfg].extra.retS.Galaxias[5].buracoNegro
nave():PivotTo(CFrame.new(buraco + Vector3.new(0, 300, 0)))
task.wait(2.6)
confere("buraco negro jogou longe", (nave():GetPivot().Position - buraco).Magnitude > 1000, S.ultimoAviso)
pedir("SairDaNave") task.wait(0.4)
confere("levantou no espaço com a nave parada", nave().Raiz.Anchored and not eu:GetAttribute("Pilotando"))
raiz.CFrame = CFrame.new(0, -600, 0)
task.wait(0.8)
confere("caiu no vazio e foi resgatado", (raiz.Position - nave():GetPivot().Position).Magnitude < 30)

print("== Salvar")
pegar(Players, "PlayerRemoving"):Fire(eu) task.wait(0.2)
local salvo = serde.decode("json", banco.User_1003)
confere("salvou sem os passes", salvo.nave == "Leviata" and salvo.laser == 2 and salvo.passes == nil, `{salvo.dinheiro} de dinheiro`)
confere("nave sumiu ao sair", #workspace.NavesDosPlayers:GetChildren() == 0)
confere("nenhum erro nos scripts", #S.erros == 0, #S.erros)
end, function(m) return tostring(m) .. "\n" .. debug.traceback() end)
if not certo then falhou += 1 print("PAROU:", motivo) end
for _, a in S.avisos do print("  aviso:", a) end
print(`\n{passou} passaram, {falhou} falharam`)
process.exit(if falhou > 0 then 1 else 0)
