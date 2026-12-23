-- Joga uma partida de verdade com os scripts do FogeComOOvo.rbxlx, com 2 players.
-- Rode na pasta roblox-ovos:  lune run testes/jogar   (ou: lune run testes/jogar celular)
local fs = require("@lune/fs")
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local serde = require("@lune/serde")
local S = require("./simulador")
local task, os = S.task, S.os
local Vector3, Vector2, CFrame, Enum = roblox.Vector3, roblox.Vector2, roblox.CFrame, roblox.Enum
local M, dados, pegar = S.metodos, S.dados, S.pegarSinal
local CELULAR = table.find(process.args, "celular") ~= nil
local PASTA = process.env.PASTA_TELAS

local jogo = S.importar(roblox.deserializePlace(fs.readFile("FogeComOOvo.rbxlx")))
local servicos = {}
dados[jogo].extra.GetService = function(_, nome)
	if servicos[nome] then return servicos[nome] end
	for _, f in dados[jogo].filhos do if f.ClassName == nome then servicos[nome] = f return f end end
	local s = S.novo(roblox.Instance.new(nome))
	dados[s].pai = jogo
	servicos[nome] = s
	return s
end
dados[jogo].extra.BindToClose = function() end
local function servico(n) return dados[jogo].extra.GetService(jogo, n) end
local function extra(n, t) for k, v in t do dados[servico(n)].extra[k] = v end end
local workspace, RS = servico("Workspace"), servico("ReplicatedStorage")

------------------------------------------------ serviços de mentira
local banco, NO_STUDIO = {}, not CELULAR -- no celular roda como jogo publicado
extra("RunService", { IsStudio = function() return NO_STUDIO end })
extra("DataStoreService", { GetDataStore = function() return {
	GetAsync = function(_, k) return banco[k] and serde.decode("json", banco[k]) end,
	UpdateAsync = function(_, k, f) banco[k] = serde.encode("json", f(nil)) end,
} end })
extra("MarketplaceService", { PromptGamePassPurchase = function() end, PromptProductPurchase = function() end,
	UserOwnsGamePassAsync = function() return false end, GetProductInfoAsync = function() return { PriceInRobux = 77 } end })
extra("TweenService", { Create = function(_, item, _, alvo) return { Play = function() for k, v in alvo do if not dados[item].morta then item[k] = v end end end } end })
extra("UserInputService", { TouchEnabled = CELULAR, KeyboardEnabled = not CELULAR, GetMouseLocation = function() return Vector2.new(0, 0) end })
extra("StarterGui", { SetCoreGuiEnabled = function() end })
extra("Debris", { AddItem = function(_, i, t) task.delay(t, i.Destroy, i) end })
dados[workspace].extra.GetServerTimeNow = function() return os.clock() end
dados[workspace].extra.BulkMoveTo = function(_, pecas, lugares) assert(#pecas == #lugares) for i, p in pecas do p.CFrame = lugares[i] end end
M.Play = function() end
M.EquipTool = function(h, t) t.Parent = h.Parent end
M.ViewportPointToRay = function() return { Origin = Vector3.zero, Direction = Vector3.yAxis } end
local mirado
M.Raycast = function() return mirado and { Instance = mirado } end
local eu, ela
local avisos = { [0] = "" } :: any
M.FireServer = function(self, ...) pegar(self, "OnServerEvent"):Fire(eu, ...) end
M.FireClient = function(self, quem, ...)
	local a = table.pack(...)
	if self.Name == "Aviso" then avisos[quem] = a[2] end
	if quem == eu then pegar(self, "OnClientEvent"):Fire(table.unpack(a, 1, a.n)) end
end
M.FireAllClients = function(self, ...) pegar(self, "OnClientEvent"):Fire(...) end

------------------------------------------------ jogadores
local Players = servico("Players")
local function novoJogador(id, nome)
	local p = S.novo(roblox.Instance.new("Folder"))
	p.Name = nome
	local e = dados[p].extra
	e.UserId, e.DisplayName = id, nome
	e.Kick = function(_, m) error("KICK " .. m) end
	for _, n in { "PlayerGui", "PlayerScripts" } do local f = S.Instance.new("Folder") f.Name = n f.Parent = p end
	local mochila = S.Instance.new("Backpack") mochila.Parent = p
	local c = S.Instance.new("Model") c.Name = nome
	local raiz = S.Instance.new("Part") raiz.Name = "HumanoidRootPart" raiz.Size = Vector3.new(2, 2, 1) raiz.Transparency = 1 raiz.CFrame = CFrame.new(0, 3, 4) raiz.Parent = c
	c.PrimaryPart = raiz
	local pele, roupa = roblox.Color3.fromRGB(255, 205, 150), if id == 1 then roblox.Color3.fromRGB(60, 130, 255) else roblox.Color3.fromRGB(230, 70, 130)
	for _, d in { { 2, 2, 1, 0, 0, 0, roupa }, { 1.3, 1.3, 1.3, 0, 1.7, 0, pele }, { 1, 2, 1, -1.5, 0, 0, pele }, { 1, 2, 1, 1.5, 0, 0, pele }, { 0.95, 2, 1, -0.5, -2, 0, roblox.Color3.fromRGB(50, 60, 90) }, { 0.95, 2, 1, 0.5, -2, 0, roblox.Color3.fromRGB(50, 60, 90) } } do
		local q = S.Instance.new("Part") q.Size = Vector3.new(d[1], d[2], d[3]) q.CFrame = raiz.CFrame * CFrame.new(d[4], d[5], d[6]) q.Color = d[7] q.Parent = c
	end
	local h = S.Instance.new("Humanoid") h.Parent = c
	dados[h].extra.Health = 100
	c.Parent = workspace
	e.Character = c
	local martelo = servico("StarterPack").Martelo:Clone()
	local cabo = martelo:FindFirstChild("Handle")
	local leva = raiz.CFrame * CFrame.new(1.5, 0.2, -1.6) * CFrame.Angles(-0.6, 0, 0) * cabo.CFrame:Inverse()
	for _, q in martelo:GetChildren() do if q:IsA("BasePart") then q.CFrame = leva * q.CFrame end end
	martelo.Parent = c
	p.Parent = Players
	return p, c, h, raiz
end
local lista = {}
local corpo, humano, raiz, corpoDela, _, raizDela
eu, corpo, humano, raiz = novoJogador(1, "Thomas_Teste")
table.insert(lista, eu)
extra("Players", { LocalPlayer = eu, GetPlayers = function() return table.clone(lista) end, GetPlayerByUserId = function(_, id) return lista[id] end,
	GetPlayerFromCharacter = function(_, c) for _, p in lista do if p.Character == c then return p end end return nil end })
local camera = workspace:FindFirstChildOfClass("Camera")
dados[workspace].extra.CurrentCamera = camera
dados[camera].extra.ViewportSize = if CELULAR then Vector2.new(740, 360) else Vector2.new(1280, 720)

------------------------------------------------ roda servidor e cliente
local sss = servico("ServerScriptService")
S.rodar(jogo, sss.Principal, { lado = "S" })
task.wait(1.5)
local function doServidor(n) return dados[sss[n]].extra.retS end
local Dados, Carga, Bases, Ovos = doServidor("Dados"), doServidor("Carga"), doServidor("Bases"), doServidor("Ovos")
local Mapa, Calc, Config = dados[RS.Mapa].extra.retS, dados[RS.Calculos].extra.retS, dados[RS.Config].extra.retS
local cliente = servico("StarterPlayer").StarterPlayerScripts.Cliente
S.rodar(jogo, cliente, { lado = "C" })
task.wait(1)
local Janelas, Sessao = dados[cliente.Janelas].extra.retC, dados[cliente.Sessao].extra.retC
local rodando = true
task.spawn(function() while rodando do local dt = task.wait(0.08) camera.CFrame = CFrame.new(raiz.Position + Vector3.new(0, 14, 22)) pegar(servico("RunService"), "Heartbeat"):Fire(dt) end end)
local estado = Dados.pegar(eu)

local passou, falhou = 0, 0
local function confere(nome, ok, detalhe)
	if ok then passou += 1 else falhou += 1 end
	print((if ok then "  ok    " else "  FALHOU ") .. nome .. (if detalhe ~= nil then "  -> " .. tostring(detalhe) else ""))
end
local acao, bater = RS.Remotes.Acao, RS.Remotes.Bater
local function pedir(...) task.wait(0.2) acao:FireServer(...) task.wait(0.2) end
local function por(c, p) c:PivotTo(CFrame.new(p.X, 3, p.Z)) task.wait(0.25) end
local function ovoDa(zona) for _, o in workspace.Ovos:GetChildren() do if o:GetAttribute("Zona") == zona then return o end end return nil end
local function guarda(zona) return workspace.Guardioes[Config.Zonas[zona].id] end

------------------------------------------------ fotos: tela em JSON e mundo em JSON
local function foto(nome)
	if not PASTA then return end
	local P = { "Position", "Size", "AnchorPoint", "BackgroundColor3", "BackgroundTransparency", "Visible", "Text", "TextColor3", "TextSize", "TextTransparency", "Rotation", "ZIndex", "CellSize", "CellPadding", "Padding", "CornerRadius", "Color", "Thickness", "Scale", "MaxTextSize", "TextXAlignment", "Enabled", "LayoutOrder", "Font", "ApplyStrokeMode" }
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
		if w.ClassName == "ViewportFrame" then
			local m = w:FindFirstChildOfClass("Model")
			r.nave = m and m.Name
			r.sombra = m ~= nil and m.PrimaryPart.Color.B < 0.12 and m.PrimaryPart.Color.R < 0.06
			for _, f in dados[w].filhos do if f.ClassName == "UICorner" then table.insert(r.f, no(f)) end end
			return r
		end
		for _, f in dados[w].filhos do table.insert(r.f, no(f)) end
		return r
	end
	fs.writeFile(`{PASTA}/{nome}.json`, serde.encode("json", no(eu.PlayerGui.Ovos)))
end
local function pecas(onde)
	local o = {}
	for _, p in onde:GetDescendants() do
		if p:IsA("BasePart") and p.Transparency < 1 and p.CFrame.Position.Y > -100 then
			local g, bola = p:FindFirstChildOfClass("SurfaceGui"), p:FindFirstChildOfClass("SpecialMesh")
			table.insert(o, { s = { p.Size.X, p.Size.Y, p.Size.Z }, c = { p.CFrame:GetComponents() }, k = { p.Color.R, p.Color.G, p.Color.B }, t = p.Transparency,
				n = p.Material.Name == "Neon", f = if bola then "Ball" elseif p.ClassName ~= "Part" then "Block" else p.Shape.Name, texto = g and g.Texto.Text, face = g and g.Face.Name })
		end
		local b = p.ClassName == "BillboardGui" and p.Name == "Placa" and p.Parent
		if b then
			local linhas = {}
			for _, t in p:GetChildren() do if t.ClassName == "TextLabel" then table.insert(linhas, { t.Text, t.TextColor3.R, t.TextColor3.G, t.TextColor3.B }) end end
			local d = p.StudsOffsetWorldSpace
			table.insert(o, { placa = linhas, c = { b.CFrame.X, b.CFrame.Y + d.Y, b.CFrame.Z }, s = { p.Size.X.Scale, p.Size.Y.Scale } })
		end
	end
	return o
end
local function mundo(nome) if PASTA then fs.writeFile(`{PASTA}/m_{nome}.json`, serde.encode("json", pecas(workspace))) end end

local fotografou = false
-- Anda como gente até um ponto, desviando ou não das investidas
local function correr(p, r, h, destino, desviar)
	local fim = os.clock() + 60
	local menor = math.huge
	while os.clock() < fim and p:GetAttribute("Carregando") do
		local dt = task.wait(0.05)
		local d = (destino - r.Position) * Vector3.new(1, 0, 1)
		if d.Magnitude < 2 then break end
		local rumo = d.Unit
		local zona = Mapa.zonaDe(r.Position)
		if zona then
			local g = guarda(zona)
			local e = g:GetAttribute("Estado")
			local pos = g:GetAttribute("Pos")
			if pos then menor = math.min(menor, ((pos - r.Position) * Vector3.new(1, 0, 1)).Magnitude) end
			if desviar and (e == "mirando" or e == "investida") then
				local mira = g:GetAttribute("Rumo")
				if zona >= 2 and e == "mirando" and not fotografou then
					fotografou = true
					task.wait(0.2) foto("perigo") mundo("perigo")
				end
				local lado = Vector3.new(-mira.Z, 0, mira.X)
				if lado.X * r.Position.X > 0 then lado = -lado end
				rumo = (rumo * 0.4 + lado).Unit
			elseif desviar and pos then -- contorna em vez de passar por cima dele
				local dele = (r.Position - pos) * Vector3.new(1, 0, 1)
				if dele.Magnitude < 45 and dele.Z < 12 then
					rumo = (rumo * 0.8 + Vector3.new(if dele.X >= 0 then 1 else -1, 0, 0)).Unit
				end
			end
		end
		r.Parent:PivotTo(CFrame.lookAt(r.Position, r.Position + rumo) + rumo * h.WalkSpeed * dt)
	end
	return menor
end

local certo, motivo = xpcall(function()
print("== Entrada")
confere("ganhou a base 1 e nasceu nela", Bases.numero(eu) == 1 and Mapa.dentroDaBase(1, raiz.Position), raiz.Position)
confere("cliente recebeu o estado", Sessao.estado ~= nil)
confere("54 ovos no mapa", #workspace.Ovos:GetChildren() == 54, #workspace.Ovos:GetChildren())
confere("tutorial no passo 1", string.find(eu.PlayerGui.Ovos.Topo.Faixa:GetDescendants()[1].ClassName, "UI") ~= nil and estado.tutorial == 1)
por(corpo, Vector3.new(0, 0, 10))
task.wait(1) foto("inicio") mundo("inicio")

print("== Primeiro ovo")
local ovo = Mapa.ninho(1, 2)
bater:FireServer(ovoDa(1)) task.wait(0.4)
confere("de longe não bate", ovoDa(1):GetAttribute("Vida") == Config.Zonas[1].vida)
por(corpo, ovo + Vector3.new(0, 0, 9))
corpo:PivotTo(CFrame.lookAt(raiz.Position, Vector3.new(ovo.X, 3, ovo.Z)))
pegar(corpo.Martelo, "Activated"):Fire()
task.wait(1.4) foto("batendo") mundo("batendo")
confere("bate sozinho com um toque", estado.tutorial == 2)
local fim = os.clock() + 12
while not eu:GetAttribute("Carregando") and os.clock() < fim do task.wait(0.1) end
confere("ovo quebrou e o bicho subiu na cabeça", Carga.Todos[eu] ~= nil and estado.tutorial == 3, eu:GetAttribute("Carregando"))
confere("ficou mais lento ou com poder", humano.WalkSpeed ~= Calc.velocidade(1), humano.WalkSpeed)
task.wait(2.5)
foto("fuga") mundo("fuga")
confere("guardião acordou e saiu da toca", guarda(1):GetAttribute("Estado") ~= "dormindo", guarda(1):GetAttribute("Estado"))
correr(eu, raiz, humano, Vector3.new(0, 3, 10), true)
correr(eu, raiz, humano, Mapa.tapete(1), true)
task.wait(0.5)
confere("primeira fuga deu certo", #estado.bichos == 1 and estado.tutorial >= 4, avisos[eu])
confere("entrou na coleção", Calc.contar(estado.descobertas) == 1)
task.wait(2)
confere("rendeu na caixa", estado.caixa > 0 or estado.dinheiro > 0, estado.caixa)
por(corpo, Mapa.tapete(1)) task.wait(0.4)
confere("tapete verde pagou", estado.dinheiro > 0 and estado.tutorial == 5, estado.dinheiro)

print("== Oficina")
pedir("Melhorar", "martelo")
estado.dinheiro = 5000
pedir("Melhorar", "martelo")
confere("melhorou martelo e pagou certo", estado.martelo >= 2 and estado.tutorial == 6, estado.dinheiro)
pedir("Melhorar", "dinheiro") pedir("Melhorar", {} :: any) pedir("NaoExiste", "x")
confere("pedido inventado é ignorado", estado.dinheiro <= 5000)
por(corpo, Mapa.centroDaZona(2)) task.wait(0.4)
confere("zona 2 barrada sem velocidade", Mapa.zonaDe(raiz.Position) == 1, avisos[eu])
task.wait(1.2) Carga.tirar(eu)
Carga.pegar(eu, { id = "Folhagão", mut = "Ouro" }, "ninho", 1)
por(corpo, Mapa.frente(1).Position) task.wait(0.4)
confere("entregou o segundo", #estado.bichos == 2 and estado.tutorial == 7)
pedir("Melhorar", "velocidade")
confere("melhorou velocidade", estado.velocidade == 2 and estado.tutorial == 8 and math.abs(humano.WalkSpeed - Calc.velocidade(2)) < 0.01)
local botao = Bases.modelo(1).Trancar.Trancar
pegar(botao, "Triggered"):Fire(eu) task.wait(0.3)
confere("trancou e completou o tutorial", Bases.trancada(1) and estado.tutorial == 9 and Bases.modelo(1).Escudo.Transparency < 1, avisos[eu])
Janelas.abrir("Melhorias") task.wait(0.4) foto("melhorias") Janelas.fechar()

print("== Fuga em todas as zonas (velocidade mínima de cada uma)")
for zona, z in Config.Zonas do
	estado.velocidade = z.velocidade
	local ok, reto, vezes, perto = 0, 0, 0, math.huge
	for _, caso in { { 2, true }, { 5, true }, { 9, true }, { 5, false }, { 8, false } } do
		local ninho, desviar = caso[1], caso[2]
		if desviar then vezes += 1 end
		por(corpo, Mapa.ninho(zona, ninho) + Vector3.new(0, 0, 8))
		task.wait(1.2)
		Carga.pegar(eu, { id = z.bichos[1].id }, "ninho", zona)
		local c = Carga.Todos[eu] c.escudo = false c.poder = "nada" humano.WalkSpeed = Calc.velocidade(z.velocidade) * 0.94
		doServidor("Guardioes").acordar(zona)
		perto = math.min(perto, correr(eu, raiz, humano, Vector3.new(0, 3, Mapa.centroDaZona(zona).Z + 80), desviar))
		if Carga.Todos[eu] then if desviar then ok += 1 else reto += 1 end Carga.tirar(eu) end
		task.wait(5)
	end
	confere(`{z.nome}: dá pra fugir desviando`, ok >= 2, `desviando {ok}/{vezes}, correndo reto {reto}/2`)
end
-- parado, o guardião pega
por(corpo, Mapa.ninho(1, 8) + Vector3.new(0, 0, 8))
task.wait(1.2)
Carga.pegar(eu, { id = "Raposinha" }, "ninho", 1) doServidor("Guardioes").acordar(1)
fim = os.clock() + 15
while Carga.Todos[eu] and os.clock() < fim do task.wait(0.1) end
confere("ficar parado: guardião pega", Carga.Todos[eu] == nil, avisos[eu])
task.wait(8)

print("== Segundo player: roubo")
ela, corpoDela, _, raizDela = novoJogador(2, "Bia_Teste")
table.insert(lista, ela)
pegar(Players, "PlayerAdded"):Fire(ela) task.wait(1)
local dela = Dados.pegar(ela)
confere("ela ganhou a base 2", Bases.numero(ela) == 2)
por(corpo, Mapa.frente(1).Position)
table.insert(estado.bichos, { id = "Coelhito" }) Bases.desenhar(eu)
local function achar(id, dono) for _, m in workspace.BichosDasBases:GetChildren() do if m.Name == id and m.PrimaryPart.Mexer:GetAttribute("Dono") == (dono or 1) then return m.PrimaryPart.Mexer end end return nil end
corpoDela:PivotTo(Mapa.frente(1)) task.wait(1.2)
pegar(achar("Coelhito"), "Triggered"):Fire(ela) task.wait(0.3)
confere("novato está protegido", Carga.Todos[ela] == nil, avisos[ela])
estado.jogado = 9999
Bases.modelo(1):SetAttribute("TrancaAte", os.clock() + 50)
pegar(achar("Coelhito"), "Triggered"):Fire(ela) task.wait(0.3)
confere("base trancada não rouba", Carga.Todos[ela] == nil, avisos[ela])
Bases.modelo(1):SetAttribute("TrancaAte", 0)
local rendaAntes = Calc.renda(estado)
pegar(achar("Coelhito"), "Triggered"):Fire(ela) task.wait(0.3)
confere("roubou e parou de render pro dono", Carga.Todos[ela] ~= nil and Calc.renda(estado) < rendaAntes, avisos[eu])
corpoDela:PivotTo(Mapa.frente(1) * CFrame.new(0, 0, -25)) corpo:PivotTo(Mapa.frente(1) * CFrame.new(0, 0, -19)) task.wait(0.2)
foto("roubo") mundo("roubo")
pegar(corpo.Martelo, "Activated"):Fire() task.wait(0.5)
confere("bati e o bicho voltou", Carga.Todos[ela] == nil and #estado.bichos == 3 and math.abs(Calc.renda(estado) - rendaAntes) < 0.01, avisos[eu])
corpoDela:PivotTo(Mapa.frente(1)) task.wait(1.2)
pegar(achar("Coelhito"), "Triggered"):Fire(ela) task.wait(0.3)
corpoDela:PivotTo(CFrame.new(0, 3, 30)) task.wait(1.2)
corpoDela:PivotTo(Mapa.frente(2)) task.wait(0.6)
confere("levou pra base dela", #estado.bichos == 2 and #dela.bichos == 1 and dela.bichos[1].id == "Coelhito" and dela.bichos[1].fora == nil, avisos[eu])
-- ladrão sai no meio do roubo: bicho volta
dela.jogado = 9999 table.insert(dela.bichos, { id = "Cervolume" }) Bases.desenhar(ela)
por(corpo, Mapa.frente(2).Position) task.wait(1.2)
pegar(achar("Cervolume", 2), "Triggered"):Fire(eu) task.wait(0.3)
confere("eu roubei o dela", Carga.Todos[eu] ~= nil and dela.bichos[2].fora == true)
Carga.tirar(eu) task.wait(0.2)
confere("soltou: devolvido", dela.bichos[2].fora == nil)

print("== Base cheia, venda e prêmios")
por(corpo, Mapa.frente(1).Position)
local venda = estado.dinheiro
pegar(achar(estado.bichos[1].id), "Triggered"):Fire(eu) task.wait(0.3)
confere("vendeu na própria base", estado.dinheiro > venda and #estado.bichos == 1, avisos[eu])
estado.bichos = {}
for i, b in { { "Folhagão", "ArcoIris" }, { "Raposinha" }, { "Faraonte" }, { "Pinguito", "Diamante" }, { "Donutonto" }, { "Lavagarto" }, { "Galaxurso" }, { "Yetizão", "Ouro" }, { "Dragorvão" }, { "Mamutinho" }, { "Bolossauro" }, { "Cometauro" } } do
	estado.bichos[i] = { id = b[1], mut = b[2] } estado.descobertas[b[1]] = true
end
estado.vagas = 7 estado.passes.Vagas = true
confere("no máximo 12 vagas", Calc.vagas(estado) == 12)
Bases.desenhar(eu)
Carga.pegar(eu, { id = "Dragorvão", mut = "Diamante" }, "ninho", 5) task.wait(0.4)
local tem = false for _, b in estado.bichos do tem = tem or b.id == "Raposinha" end
confere("base cheia troca o mais fraco", #estado.bichos == 12 and not tem, avisos[eu])
corpo:PivotTo(Mapa.frente(1) * CFrame.new(0, 0, -4)) task.wait(4) foto("base") mundo("base")
for _, nome in { "Loja", "Colecao", "Diario", "Presentes", "Renascer", "Ajustes" } do Janelas.abrir(nome) task.wait(0.4) foto(string.lower(nome)) end
Janelas.fechar()
confere("janela fechou", eu.PlayerGui.Ovos:FindFirstChild("Ajustes") == nil)
local antes = estado.dinheiro
pedir("PegarDiario") pedir("PegarDiario")
confere("diário uma vez só", estado.dinheiro - antes == Config.Diario[1] * Calc.escala(estado), avisos[eu])
antes = estado.dinheiro
pedir("PegarPresente", "3")
confere("presente antes da hora não dá", estado.dinheiro == antes)
estado.relogio -= 900
pedir("PegarPresente", "3") pedir("PegarPresente", "3")
confere("presente uma vez só", estado.dinheiro - antes == Config.Presentes[3].dinheiro * Calc.escala(estado))
pedir("ComprarPasse", "DobroDinheiro")
if NO_STUDIO then
	confere("passe de teste no Studio", estado.passes.DobroDinheiro == true)
else
	confere("publicado sem ID não dá de graça", not estado.passes.DobroDinheiro, avisos[eu])
end
confere("recibo desconhecido não confirma", servico("MarketplaceService").ProcessReceipt({ PlayerId = 1, ProductId = 5, PurchaseId = "a" }) == Enum.ProductPurchaseDecision.NotProcessedYet)
estado.dinheiro = Calc.precoRenascer(estado) + 5
pedir("Renascer")
confere("renasceu e ficou com o melhor", estado.renascimentos == 1 and #estado.bichos == 1 and estado.martelo == 1 and estado.dinheiro < 100 and estado.bichos[1].id == "Galaxurso", estado.bichos[1].id)

print("== Sorteio")
local conta = {}
for _ = 1, 20000 do local b = Ovos.sortear(1, 1) conta[b.id] = (conta[b.id] or 0) + 1 if b.mut then conta[b.mut] = (conta[b.mut] or 0) + 1 end end
confere("chances batem com o Config", math.abs(conta.Coelhito / 200 - 68) < 2 and math.abs(conta["Folhagão"] / 200 - 1.5) < 0.5 and math.abs(conta.Ouro / 200 - 6) < 1, `lendário {conta["Folhagão"] / 200}%`)

print("== Salvar e voltar")
estado.saiu = 0
pegar(Players, "PlayerRemoving"):Fire(eu) table.remove(lista, 1) task.wait(0.5)
local salvo = serde.decode("json", banco.User_1)
confere("salvou sem passes nem marca de roubo", salvo.renascimentos == 1 and salvo.passes == nil and #salvo.bichos == 1)
confere("base ficou livre", Bases.dono(1) == nil and Bases.modelo(1).Placa.Placa.Texto.Text == "BASE LIVRE")
confere("bichos da base sumiram", #workspace.BichosDasBases:GetChildren() == #dela.bichos)
confere("nenhum erro nos scripts", #S.erros == 0, #S.erros)
end, function(m) return tostring(m) .. "\n" .. debug.traceback() end)
if not certo then falhou += 1 print("PAROU:", motivo) end
for _, a in S.avisos do print("  aviso:", a) end
if PASTA then
	local Bichos = dados[RS.Bichos].extra.retS
	local t = {}
	for _, b in Mapa.Bichos do t[b.id] = pecas(Bichos.criar(b.id)) end
	fs.writeFile(`{PASTA}/bichos.json`, serde.encode("json", t))
end
print(`\n{passou} passaram, {falhou} falharam`)
process.exit(if falhou > 0 then 1 else 0)
