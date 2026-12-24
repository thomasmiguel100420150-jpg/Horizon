-- lune run tests/run   (depois de `rojo build -o ClickSimulator.rbxlx`)
local process = require("@lune/process")
local Sim = require("./roblox")
local Balance = require("../tools/balance")

local passed, failed = 0, 0
local function test(name, f)
	local ok, err = xpcall(f, function(e)
		return tostring(e) .. "\n" .. debug.traceback()
	end)
	if ok then
		passed += 1
		print("ok    " .. name)
	else
		failed += 1
		print("FALHA " .. name .. "\n      " .. err)
	end
end

local function eq(got, want, what)
	if got ~= want then
		error(`{what or "valor"}: esperava {want}, veio {got}`, 2)
	end
end

local TRAINING = Sim.Vector3.new(-108, 3, -58)
local KEY = "Player_7"

local function started(cloud, options)
	return Sim.newServer(cloud or Sim.newCloud(), options).start()
end
local function noErrors(server)
	eq(server.s.errors[1], nil, "erro de script")
end
local function save(coins, rebirths, levels, lock)
	return { data = { version = 1, coins = coins, rebirths = rebirths, levels = levels or {} }, lock = lock }
end
local function cloudWith(record)
	local cloud = Sim.newCloud()
	cloud.data[KEY] = record
	return cloud
end

print("-- clique e autoridade do servidor")

test("clique vale 1 fora do treino e 2 dentro", function()
	local sv = started()
	local p = sv.join(7)
	sv.s.advance(1)
	local _, root = sv.spawnCharacter(p)
	sv.fire("Click", p)
	eq(p:GetAttribute("Coins"), 1)
	root._props.Position = TRAINING
	sv.fire("Click", p)
	eq(p:GetAttribute("Coins"), 3)
	eq(p.leaderstats.Moedas.Value, 3, "leaderboard")
	noErrors(sv)
end)

test("spam de 200 cliques/s por 5 s rende no máximo 10 por segundo", function()
	local sv = started()
	local p = sv.join(7)
	sv.s.advance(1)
	for _ = 1, 1000 do
		sv.fire("Click", p)
		sv.s.advance(0.005)
	end
	eq(p:GetAttribute("Coins"), 50)
end)

test("valores mandados pelo cliente são ignorados", function()
	local sv = started()
	local p = sv.join(7)
	sv.s.advance(1)
	sv.fire("Click", p, 1e9, { coins = 1e9 })
	eq(p:GetAttribute("Coins"), 1)
	for _, bad in { 1, -1, 0 / 0, true, {}, "Nope", "", "__index", "coins" } do
		sv.fire("BuyUpgrade", p, bad)
		sv.s.advance(1)
	end
	sv.fire("BuyUpgrade", p)
	sv.fire("Rebirth", p, 999)
	eq(p:GetAttribute("Coins"), 1)
	eq(p:GetAttribute("Rebirths"), 0)
	noErrors(sv)
end)

test("remotes antes do load terminar não fazem nada", function()
	local cloud = cloudWith(save(500, 2))
	cloud.latency = 5
	local sv = started(cloud)
	local p = sv.join(7)
	sv.fire("Click", p)
	sv.fire("BuyUpgrade", p, "Click")
	eq(p:GetAttribute("Loaded"), nil)
	sv.s.advance(6)
	eq(p:GetAttribute("Coins"), 500)
	noErrors(sv)
end)

print("-- loja, rebirth e velocidade")

test("compra cobra o preço certo, recusa sem saldo e para no nível máximo", function()
	local sv = started(cloudWith(save(120, 0)))
	local p = sv.join(7)
	sv.s.advance(1)
	sv.fire("BuyUpgrade", p, "Click") -- 50
	sv.fire("BuyUpgrade", p, "Click") -- 70
	sv.fire("BuyUpgrade", p, "Click")
	eq(p:GetAttribute("LevelClick"), 2)
	eq(p:GetAttribute("Coins"), 0)
	local rich = started(cloudWith(save(1e15, 0, { Speed = 10 })))
	local r = rich.join(7)
	rich.s.advance(0.5)
	rich.fire("BuyUpgrade", r, "Speed")
	eq(r:GetAttribute("LevelSpeed"), 10)
	eq(r:GetAttribute("Coins"), 1e15)
end)

test("clique automático paga por segundo, sem bônus de treino", function()
	local sv = started(cloudWith(save(0, 1, { Click = 2, Auto = 3 })))
	local p = sv.join(7)
	sv.s.advance(0.5)
	sv.spawnCharacter(p, TRAINING)
	local before = p:GetAttribute("Coins")
	sv.s.advance(10)
	eq(p:GetAttribute("Coins") - before, 10 * 3 * 3 * 2)
end)

test("rebirth exige o valor, zera moedas e upgrades e dá x2 permanente", function()
	local sv = started(cloudWith(save(99999, 0, { Click = 4, Speed = 2 })))
	local p = sv.join(7)
	sv.s.advance(0.5)
	local humanoid = sv.spawnCharacter(p)
	eq(humanoid.WalkSpeed, 20)
	sv.fire("Rebirth", p)
	eq(p:GetAttribute("Rebirths"), 0)
	sv.fire("Click", p)
	sv.fire("Rebirth", p)
	eq(p:GetAttribute("Rebirths"), 1)
	eq(p.leaderstats.Rebirths.Value, 1, "leaderboard")
	eq(p:GetAttribute("Coins"), 0)
	for _, id in { "Click", "Auto", "Speed" } do
		eq(p:GetAttribute("Level" .. id), 0, id)
	end
	eq(humanoid.WalkSpeed, 16, "velocidade volta ao normal")
	sv.fire("Click", p)
	eq(p:GetAttribute("Coins"), 2)
end)

test("velocidade continua depois de 5 respawns e vale na hora da compra", function()
	local sv = started(cloudWith(save(200, 0, { Speed = 0 })))
	local p = sv.join(7)
	local early = sv.spawnCharacter(p) -- nasceu antes do load
	sv.s.advance(1)
	eq(early.WalkSpeed, 16)
	sv.fire("BuyUpgrade", p, "Speed")
	eq(early.WalkSpeed, 18)
	for _ = 1, 5 do
		eq(sv.spawnCharacter(p).WalkSpeed, 18)
		sv.s.advance(1)
	end
	noErrors(sv)
end)

test("personagem que nasce antes do load recebe a velocidade salva", function()
	local sv = started(cloudWith(save(0, 0, { Speed = 5 })))
	local p = sv.join(7)
	local humanoid = sv.spawnCharacter(p)
	sv.s.advance(1)
	eq(humanoid.WalkSpeed, 26)
end)

print("-- save")

test("sai e volta: tudo salvo e trava solta", function()
	local cloud = Sim.newCloud()
	local a = started(cloud)
	local p = a.join(7)
	a.s.advance(1)
	for _ = 1, 9 do
		a.fire("Click", p)
	end
	a.leave(p)
	a.s.advance(1)
	eq(cloud.data[KEY].data.coins, 9)
	eq(cloud.data[KEY].lock, nil, "trava")
	local b = started(cloud)
	local q = b.join(7)
	b.s.advance(1)
	eq(q:GetAttribute("Coins"), 9)
end)

test("servidor fechando salva todo mundo dentro de 30 s, mesmo com falhas", function()
	local cloud = Sim.newCloud()
	local sv = started(cloud)
	local players = {}
	for id = 1, 20 do
		players[id] = sv.join(id)
	end
	sv.s.advance(1)
	for id, p in players do
		for _ = 1, id % 9 + 1 do
			sv.fire("Click", p)
		end
	end
	cloud.failures = 30
	local took = sv.shutdown()
	for id = 1, 20 do
		eq(cloud.data["Player_" .. id].data.coins, id % 9 + 1, "jogador " .. id)
		eq(cloud.data["Player_" .. id].lock, nil, "trava " .. id)
	end
	assert(took < 28, `demorou {took} s`)
end)

test("saiu e o servidor fechou logo em seguida: o save em andamento é esperado", function()
	local cloud = Sim.newCloud()
	cloud.latency = 3
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(4)
	sv.fire("Click", p)
	sv.leave(p)
	assert(sv.shutdown() >= 2.9)
	eq(cloud.data[KEY].data.coins, 1)
end)

test("load falhando expulsa e NÃO apaga o progresso", function()
	local cloud = cloudWith(save(777, 3))
	cloud.mode = "fail"
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(60)
	assert(p:GetAttribute("Kicked"), "deveria expulsar")
	sv.s.advance(200)
	sv.shutdown()
	eq(cloud.data[KEY].data.coins, 777)
	eq(cloud.writes, 0)
end)

test("falha passageira no load se recupera sozinha", function()
	local cloud = cloudWith(save(777, 3))
	cloud.failures = 2
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(10)
	eq(p:GetAttribute("Coins"), 777)
end)

test("dois servidores: o segundo espera a trava e pega o dado novo", function()
	local cloud = cloudWith(save(10, 0))
	local a = started(cloud)
	local p = a.join(7)
	a.s.advance(1)
	a.fire("Click", p)
	local b = started(cloud, { now = 1001 })
	local q = b.join(7)
	b.s.advance(1)
	eq(q:GetAttribute("Loaded"), nil, "não pode carregar com a trava ativa")
	a.leave(p)
	a.s.advance(1)
	b.s.advance(10)
	eq(q:GetAttribute("Coins"), 11)
end)

test("trava viva por muito tempo expulsa; trava vencida é assumida", function()
	local live = started(cloudWith(save(5, 0, nil, { owner = "outro", at = 1000 })))
	local p = live.join(7)
	live.s.advance(60)
	assert(p:GetAttribute("Kicked"), "deveria expulsar")
	local stale = started(cloudWith(save(5, 0, nil, { owner = "morto", at = 700 })))
	local q = stale.join(7)
	stale.s.advance(1)
	eq(q:GetAttribute("Coins"), 5)
end)

test("servidor que perdeu a trava não grava por cima", function()
	local cloud = Sim.newCloud()
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(1)
	cloud.data[KEY] = save(5000, 1, nil, { owner = "novo", at = 1001 })
	sv.fire("Click", p)
	sv.s.advance(61)
	assert(p:GetAttribute("Kicked"), "deveria expulsar")
	eq(cloud.data[KEY].data.coins, 5000)
end)

test("sair e voltar rápido no MESMO servidor com save lento não perde nada", function()
	local cloud = cloudWith(save(100, 0))
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(1)
	sv.fire("Click", p)
	cloud.failures = 2
	sv.leave(p)
	local again = sv.join(7)
	sv.s.advance(20)
	eq(again:GetAttribute("Coins"), 101)
	sv.fire("Click", again)
	sv.leave(again)
	sv.s.advance(1)
	eq(cloud.data[KEY].data.coins, 102)
	eq(cloud.data[KEY].lock, nil, "trava")
end)

test("resposta perdida no save final: gravou uma vez só e não trava", function()
	local cloud = Sim.newCloud()
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(1)
	sv.fire("Click", p)
	cloud.failMode, cloud.failures = "lost-response", 1
	sv.leave(p)
	sv.s.advance(5)
	eq(cloud.data[KEY].data.coins, 1)
	eq(cloud.data[KEY].lock, nil, "trava")
end)

test("sair no meio do load devolve a trava e mantém o progresso", function()
	local cloud = cloudWith(save(42, 1))
	cloud.latency = 2
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(1)
	sv.leave(p)
	sv.s.advance(10)
	eq(cloud.data[KEY].data.coins, 42)
	eq(cloud.data[KEY].lock, nil, "trava")
	noErrors(sv)
end)

test("autosave grava a cada minuto e avisa quando falha", function()
	local cloud = Sim.newCloud()
	local sv = started(cloud)
	local p = sv.join(7)
	sv.s.advance(1)
	sv.fire("Click", p)
	sv.s.advance(61)
	eq(cloud.data[KEY].data.coins, 1)
	cloud.mode = "fail"
	sv.s.advance(61)
	eq(p:GetAttribute("SaveStatus"), "failing")
	cloud.mode = nil
	sv.s.advance(61)
	eq(p:GetAttribute("SaveStatus"), "on")
end)

test("save corrompido é consertado em vez de dar erro", function()
	local broken = save(0 / 0, -4, { Click = 1e9, Auto = "x", Speed = 2.7, Velho = 3 })
	local sv = started(cloudWith(broken))
	local p = sv.join(7)
	sv.s.advance(0.5)
	eq(p:GetAttribute("Coins"), 0)
	eq(p:GetAttribute("Rebirths"), 0)
	eq(p:GetAttribute("LevelClick"), 100)
	eq(p:GetAttribute("LevelAuto"), 0)
	eq(p:GetAttribute("LevelSpeed"), 2)
	noErrors(sv)
end)

test("Studio sem DataStore: o jogo roda e avisa que não salva", function()
	local cloud = Sim.newCloud()
	cloud.mode = "no-access"
	local sv = started(cloud, { studio = true })
	local p = sv.join(7)
	sv.s.advance(1)
	eq(p:GetAttribute("Loaded"), true)
	eq(p:GetAttribute("SaveStatus"), "off")
	sv.fire("Click", p)
	eq(p:GetAttribute("Coins"), 1)
	assert(sv.shutdown() < 1)
	noErrors(sv)
end)

print("-- cliente e UI (os LocalScripts e as telas de verdade)")

local function client(record, options)
	local sv = started(cloudWith(record), options)
	local p = sv.join(7)
	local gui = sv.startClient(p)
	eq(gui.Hud.Top.CoinBar.Coins.Text, "...")
	sv.s.advance(0.5)
	noErrors(sv)
	return sv, p, gui
end
-- Depois de aberta, a janela vive num SurfaceGui.
local function windowOf(gui, name)
	return (gui:FindFirstChild(name .. "_3D") or gui[name]).Window
end

test("HUD mostra o estado e um toque no botão vale um clique", function()
	local sv, p, gui = client(save(1500, 0, { Click = 1 }))
	local top = gui.Hud.Top
	eq(top.CoinBar.Coins.Text, "1.5K")
	eq(top.Goal.Label.Text, "Rebirth 1%")
	eq(gui.Hud.Rail.OpenShopBadge.Visible, true)
	eq(gui.Hud.Rail.OpenRebirthBadge.Visible, false)
	gui.Hud.Bottom.ClickButton.Activated:Fire()
	eq(p:GetAttribute("Coins"), 1502)
	local before = #gui.Hud.Bottom:GetChildren()
	sv.s.advance(1)
	eq(#gui.Hud.Bottom:GetChildren(), before - 1, "número flutuante limpo")
	noErrors(sv)
end)

test("loja abre, esconde a HUD, compra e comemora só com o sim do servidor", function()
	local sv, p, gui = client(save(120, 0, { Click = 0, Speed = 10 }))
	gui.Hud.Rail.OpenShop.Activated:Fire()
	sv.s.advance(1)
	local win = windowOf(gui, "Shop")
	eq(win.Visible, true)
	eq(gui.Hud.Enabled, false, "HUD some com menu aberto")
	eq(win.Pop.Click.Effect.Text, "1 > 2 por clique")
	eq(win.Pop.Click.Buy.Label.Text, "50")
	eq(win.Pop.Speed.Buy.Label.Text, "MÁXIMO")
	win.Pop.Click.Buy.Activated:Fire()
	sv.s.advance(0.05)
	eq(p:GetAttribute("LevelClick"), 1)
	eq(win.Pop.Click.Level.Text, "Nv. 1")
	eq(sv.services.SoundService.Buy:GetAttribute("Plays"), 1)
	win.Pop.Click.Buy.Activated:Fire() -- 70, tem 70
	win.Pop.Click.Buy.Activated:Fire() -- sem saldo
	sv.s.advance(1)
	eq(p:GetAttribute("LevelClick"), 2)
	eq(sv.services.SoundService.Buy:GetAttribute("Plays"), 2, "sem festa na compra recusada")
	-- clicar no mundo com menu aberto não vale moeda
	sv.services.UserInputService.InputBegan:Fire({ UserInputType = "MouseButton1", KeyCode = "Unknown" }, false)
	eq(p:GetAttribute("Coins"), 0)
	win.Pop.Close.Activated:Fire()
	sv.s.advance(1)
	eq(win.Visible, false)
	eq(gui.Hud.Enabled, true, "HUD volta")
	noErrors(sv)
end)

test("da loja para o rebirth: uma janela por vez, e o rebirth acontece", function()
	local sv, p, gui = client(save(100000, 0, { Click = 3 }))
	eq(gui.Hud.Top.Goal.Label.Text, "REBIRTH PRONTO!")
	gui.Hud.Rail.OpenShop.Activated:Fire()
	sv.s.advance(1)
	windowOf(gui, "Shop").Pop.Goal.Go.Activated:Fire()
	sv.s.advance(1)
	eq(windowOf(gui, "Shop").Visible, false)
	local pop = windowOf(gui, "Rebirth").Pop
	eq(windowOf(gui, "Rebirth").Visible, true)
	eq(pop.Card.Next.Text, "x2")
	pop.Confirm.Activated:Fire()
	sv.s.advance(1)
	eq(p:GetAttribute("Rebirths"), 1)
	eq(pop.Card.Now.Text, "x2")
	eq(pop.Confirm.Label.Text, "Faltam 180K")
	noErrors(sv)
end)

test("ajustes: desligar som silencia, fica salvo e valor inválido é recusado", function()
	local sv, p, gui = client(save(0, 0))
	gui.Hud.Rail.OpenSettings.Activated:Fire()
	sv.s.advance(1)
	local toggle = windowOf(gui, "Settings").Pop.Sound.Toggle
	toggle.Activated:Fire()
	sv.s.advance(0.1)
	eq(toggle.Label.Text, "NÃO")
	windowOf(gui, "Settings").Pop.Close.Activated:Fire()
	sv.s.advance(1)
	gui.Hud.Bottom.ClickButton.Activated:Fire()
	eq(sv.services.SoundService.Click:GetAttribute("Plays"), nil)
	for _, bad in { { "Sound", "sim" }, { "Hack", true }, { 1, true }, {} } do
		sv.fire("SetSetting", p, bad[1], bad[2])
		sv.s.advance(0.5)
	end
	eq(p:GetAttribute("SettingHack"), nil)
	sv.leave(p)
	sv.s.advance(1)
	eq(sv.cloud.data[KEY].data.settings.Sound, false)
	eq(sv.cloud.data[KEY].data.settings.Effects, true)
	noErrors(sv)
end)

test("nenhuma tela some quando o jogador morre", function()
	local screens = started().services.StarterGui:GetChildren()
	eq(#screens, 5)
	for _, screen in screens do
		eq(screen.ResetOnSpawn, false, screen.Name)
	end
end)

print("-- admin")

-- Dono (id 7) e um jogador comum (id 8) no mesmo servidor.
local function adminServer(options)
	options = options or {}
	options.creator = options.creator or 7
	local cloud = cloudWith(save(100, 0))
	cloud.data.Player_8 = save(50, 0)
	local sv = started(cloud, options)
	local owner, other = sv.join(7), sv.join(8)
	sv.s.advance(1)
	return sv, owner, other
end

test("só o dono recebe a tela, e pedido forjado de outro jogador não faz nada", function()
	local sv, owner, other = adminServer()
	assert(owner.PlayerGui:FindFirstChild("Admin"), "dono sem painel")
	eq(other.PlayerGui:FindFirstChild("Admin"), nil, "painel vazou")
	for _, action in
		{ "Coins", "Rebirth", "MaxUpgrades", "Fly", "Speed", "Power", "Freeze", "Hide", "Bring", "Kick", "Ban" }
	do
		sv.fire("Admin", other, action, 8, 1000)
		sv.fire("Admin", other, action, 7, 1000)
	end
	for _, action in { "Announce", "Lock", "Night", "Moon", "CloseServer", "Coins10", "Gift", "Unban", "SaveAll" } do
		sv.fire("Admin", other, action, 8, "1")
	end
	sv.s.advance(1)
	for player, coins in { [owner] = 100, [other] = 50 } do
		eq(player:GetAttribute("Coins"), coins)
		eq(player:GetAttribute("Rebirths"), 0)
		eq(player:GetAttribute("LevelClick"), 0)
		eq(player:GetAttribute("AdminFly"), nil)
		eq(player:GetAttribute("Kicked"), nil)
	end
	for _, name in { "Locked", "Night", "Moon" } do
		eq(sv.services.Workspace:GetAttribute(name), nil, name)
	end
	noErrors(sv)
end)

test("quem é admin: dono do grupo sim, membro não, ninguém por acaso no Studio publicado", function()
	local group = started(nil, { creator = 999, groupOwner = 8 })
	local member, boss = group.join(7), group.join(8)
	group.s.advance(1)
	eq(member.PlayerGui:FindFirstChild("Admin"), nil)
	assert(boss.PlayerGui:FindFirstChild("Admin"))
	local draft = started(nil, { studio = true })
	local me = draft.join(7)
	draft.s.advance(1)
	assert(me.PlayerGui:FindFirstChild("Admin"), "lugar nunca publicado, no Studio")
	local published = started(nil, { studio = true, creator = 1 })
	local guest = published.join(7)
	published.s.advance(1)
	eq(guest.PlayerGui:FindFirstChild("Admin"), nil)
	noErrors(group)
end)

test("dar moedas, rebirth e upgrades cai no save do jogador; valor ruim é recusado", function()
	local sv, owner, other = adminServer()
	for _, bad in { -5, 0 / 0, 0, "1000", {}, true } do
		sv.fire("Admin", owner, "Coins", 8, bad)
	end
	sv.s.advance(1.1)
	eq(other:GetAttribute("Coins"), 50)
	sv.fire("Admin", owner, "Coins", 8, 1000)
	sv.fire("Admin", owner, "Rebirth", 8)
	sv.fire("Admin", owner, "MaxUpgrades", 8)
	sv.fire("Admin", owner, "Coins", 12345, 5)
	sv.fire("Admin", owner, "Nope", 8)
	sv.fire("Admin", owner, { "Coins" }, 8)
	eq(other:GetAttribute("Coins"), 1050)
	eq(other:GetAttribute("LevelSpeed"), 10)
	sv.leave(other)
	sv.s.advance(1)
	eq(sv.cloud.data.Player_8.data.rebirths, 1)
	eq(sv.cloud.data.Player_8.data.levels.Click, 100)
	sv.fire("Admin", owner, "Coins", 7, math.huge)
	eq(owner:GetAttribute("Coins"), 1e15, "teto")
	noErrors(sv)
end)

test("velocidade, congelar e invisível continuam depois de morrer e desligam limpo", function()
	local sv, owner, other = adminServer()
	sv.spawnCharacter(other)
	for _, action in { "Speed", "Freeze", "Hide" } do
		sv.fire("Admin", owner, action, 8)
	end
	local humanoid, root = sv.spawnCharacter(other)
	eq(humanoid.WalkSpeed, 48)
	eq(root.Anchored, true)
	eq(root.Transparency, 1)
	for _, action in { "Speed", "Freeze", "Hide" } do
		sv.fire("Admin", owner, action, 8)
	end
	eq(humanoid.WalkSpeed, 16)
	eq(root.Anchored, false)
	eq(root.Transparency, 0)
	sv.fire("Admin", owner, "Power", 8)
	sv.fire("Click", other)
	eq(other:GetAttribute("Coins"), 60, "clique x10")
	noErrors(sv)
end)

test("trazer e ir até", function()
	local sv, owner, other = adminServer()
	sv.spawnCharacter(owner, Sim.Vector3.new(10, 3, 0))
	local _, root = sv.spawnCharacter(other, Sim.Vector3.new(90, 3, 0))
	sv.fire("Admin", owner, "Bring", 8)
	assert((root.Position - Sim.Vector3.new(10, 3, 0)).Magnitude < 6)
	root._props.CFrame = root.CFrame + Sim.Vector3.new(-100, 0, 0)
	sv.fire("Admin", owner, "Goto", 8)
	local mine = owner.Character.HumanoidRootPart
	assert((mine.Position - root.CFrame.Position).Magnitude < 6)
	noErrors(sv)
end)

test("expulsar salva antes de sair; banir e desbanir; admin não se expulsa", function()
	local sv, owner, other = adminServer()
	sv.fire("Admin", owner, "Kick", 7)
	sv.fire("Admin", owner, "Ban", 7)
	eq(owner:GetAttribute("Kicked"), nil)
	sv.fire("Click", other)
	sv.fire("Admin", owner, "Kick", 8)
	assert(other:GetAttribute("Kicked"))
	sv.s.advance(1)
	eq(sv.cloud.data.Player_8.data.coins, 51)
	eq(sv.cloud.data.Player_8.lock, nil, "trava")
	sv.join(8)
	sv.s.advance(1)
	sv.fire("Admin", owner, "Ban", 8)
	eq(sv.banned[8], true)
	sv.fire("Admin", owner, "Unban", nil, "Player8")
	eq(sv.banned[8], nil)
	noErrors(sv)
end)

test("eventos multiplicam as moedas de todos e acabam sozinhos em 5 min", function()
	local sv, owner, other = adminServer()
	sv.fire("Admin", owner, "Coins5")
	sv.s.advance(100)
	sv.fire("Admin", owner, "Coins2") -- troca: o fim do primeiro não pode derrubar o segundo
	sv.fire("Click", other)
	eq(other:GetAttribute("Coins"), 52)
	sv.s.advance(250)
	eq(sv.services.Workspace:GetAttribute("EventCoins"), 2)
	sv.s.advance(60)
	eq(sv.services.Workspace:GetAttribute("EventName"), nil)
	sv.fire("Click", other)
	eq(other:GetAttribute("Coins"), 53)
	sv.fire("Admin", owner, "Gift", nil, 500)
	eq(other:GetAttribute("Coins"), 553)
	eq(owner:GetAttribute("Coins"), 600)
	noErrors(sv)
end)

test("servidor: trancar barra só quem não é admin, salvar todos e fechar", function()
	local sv, owner = adminServer()
	sv.fire("Admin", owner, "Lock")
	local late = sv.join(9)
	assert(late:GetAttribute("Kicked"))
	sv.leave(owner)
	sv.s.advance(1)
	owner = sv.join(7)
	sv.s.advance(1)
	eq(owner:GetAttribute("Loaded"), true)
	sv.fire("Click", owner)
	sv.fire("Admin", owner, "SaveAll")
	sv.s.advance(1)
	eq(sv.cloud.data[KEY].data.coins, 101)
	sv.fire("Admin", owner, "CloseServer")
	sv.s.advance(1)
	eq(#sv.services.Players:GetPlayers(), 0)
	eq(sv.cloud.data[KEY].lock, nil, "trava")
	noErrors(sv)
end)

test("anúncio passa pelo filtro, chega no outro servidor e não repete no primeiro", function()
	local bus = {}
	local sv, owner = adminServer({ bus = bus })
	local far = started(nil, { bus = bus })
	local shown = 0
	sv.services.ReplicatedStorage.Remotes.Notice.OnClientEvent:Connect(function()
		shown += 1
	end)
	sv.fire("Admin", owner, "Announce", nil, "  oi   palavrão ")
	eq(shown, 1)
	eq(sv.services.ReplicatedStorage.Remotes.Notice.last, "oi ########")
	eq(far.services.ReplicatedStorage.Remotes.Notice.last, "oi ########")
	for _, bad in { "", "   ", ("a"):rep(121), 5, "\xff" } do
		sv.fire("Admin", owner, "Announce", nil, bad)
	end
	eq(shown, 1)
	noErrors(sv)
end)

test("painel de verdade: abre, escolhe jogador, dá moedas, pede confirmação para expulsar", function()
	local sv, owner, other = adminServer()
	local gui = sv.startClient(owner)
	sv.s.advance(0.5)
	eq(gui.Hud.Side.Visible, true)
	gui.Hud.Side.OpenAdmin.Activated:Fire()
	sv.s.advance(1)
	local pop = windowOf(gui, "Admin").Pop
	local page = pop.PlayersPage
	eq(page.Banner.Title.Text, "Player7")
	page.List.Scroll.Row2.Activated:Fire()
	sv.s.advance(0.6)
	eq(page.Banner.Title.Text, "Player8")
	page.Banner.Amount.Box.Text = "2,5k"
	page.DoCoins.Activated:Fire()
	sv.s.advance(0.1)
	eq(other:GetAttribute("Coins"), 2550)
	eq(pop.Status.Text, "Player8 ganhou 2.5K moedas.")
	page.DoFly.Activated:Fire()
	sv.s.advance(0.1)
	eq(other:GetAttribute("AdminFly"), true)
	eq(page.DoFly.On.Visible, true)
	page.DoKick.Activated:Fire()
	sv.s.advance(0.1)
	eq(other:GetAttribute("Kicked"), nil, "um toque só não expulsa")
	page.DoKick.Activated:Fire()
	sv.s.advance(1)
	assert(other:GetAttribute("Kicked"))
	pop.TabEvents.Activated:Fire()
	eq(pop.EventsPage.Visible, true)
	eq(page.Visible, false)
	pop.EventsPage.DoCoins2.Activated:Fire()
	sv.s.advance(3)
	eq(gui.Hud.Top.EventTag.Visible, true)
	eq(gui.Hud.Top.EventTag.Label.Text:match("^MOEDAS x2   4:5%d$") ~= nil, true)
	noErrors(sv)
end)

print("-- celular")

local PHONE = { viewport = Sim.Vector2.new(667, 375), touch = true }

test("celular: toque na tela vale clique, e janela aberta esconde pulo e direcional", function()
	local sv, p, gui = client(save(0, 0), table.clone(PHONE))
	local tap, touch = sv.services.UserInputService.TouchTapInWorld, sv.services.GuiService
	tap:Fire(nil, false)
	eq(p:GetAttribute("Coins"), 1)
	tap:Fire(nil, true) -- o toque foi num botão
	eq(p:GetAttribute("Coins"), 1)
	gui.Hud.Rail.OpenShop.Activated:Fire()
	sv.s.advance(1)
	eq(touch.TouchControlsEnabled, false)
	tap:Fire(nil, false)
	eq(p:GetAttribute("Coins"), 1)
	windowOf(gui, "Shop").Pop.Close.Activated:Fire()
	sv.s.advance(1)
	eq(touch.TouchControlsEnabled, true)
	noErrors(sv)
end)

test("modo leve: ligado no toque, desligado no PC, e o ajuste troca o mapa de volta", function()
	local sv, _, gui = client(save(0, 0), table.clone(PHONE))
	local map, lighting = sv.services.Workspace.Map, sv.services.Lighting
	eq(map:FindFirstChild("Full"), nil)
	assert(map:FindFirstChild("MapLite"))
	eq(lighting.GlobalShadows, false)
	gui.Hud.Rail.OpenSettings.Activated:Fire()
	sv.s.advance(1)
	local toggle = windowOf(gui, "Settings").Pop.Light.Toggle
	eq(toggle.Label.Text, "SIM")
	toggle.Activated:Fire()
	eq(toggle.Label.Text, "NÃO")
	assert(map:FindFirstChild("Full"))
	eq(map:FindFirstChild("MapLite"), nil)
	eq(lighting.GlobalShadows, true)
	local pc = client(save(0, 0))
	assert(pc.services.Workspace.Map:FindFirstChild("Full"))
	eq(pc.services.Workspace.Map:FindFirstChild("MapLite"), nil)
	noErrors(sv)
end)

test("Admin no celular: usa a tela de celular e tem todas as ações da tela de PC", function()
	local options = table.clone(PHONE)
	local sv, owner, other = adminServer(options)
	local gui = sv.startClient(owner)
	sv.s.advance(0.5)
	gui.Hud.Side.OpenAdmin.Activated:Fire()
	sv.s.advance(1)
	eq(gui:FindFirstChild("Admin_3D"), nil)
	local pop = gui.AdminPhone_3D.Window.Pop
	pop.PlayersPage.List.Scroll.Row2.Activated:Fire()
	pop.PlayersPage.Banner.Amount.Box.Text = "1k"
	pop.PlayersPage.Actions.DoCoins.Activated:Fire()
	sv.s.advance(0.1)
	eq(other:GetAttribute("Coins"), 1050)
	pop.TabEvents.Activated:Fire()
	pop.EventsPage.Body.DoGift.Activated:Fire()
	sv.s.advance(0.1)
	eq(other:GetAttribute("Coins"), 2050)
	local function actions(screen)
		local names = {}
		for _, item in screen:GetDescendants() do
			table.insert(names, item:GetAttribute("Action"))
		end
		table.sort(names)
		return table.concat(names, " ")
	end
	eq(actions(pop), actions(gui.Admin))
	noErrors(sv)
end)

print("-- mapa")

test("mapa: zonas certas, spawns livres e portal alto", function()
	local map = started().services.Workspace.Map
	eq(map.TrainingZone.Position.X, -108)
	local spawns = 0
	for _, item in map:GetChildren() do
		if item.ClassName == "SpawnLocation" then
			spawns += 1
			eq(item.Anchored, true)
			eq(item.Neutral, true)
		end
	end
	eq(spawns, 4)
	assert(#map.Coins:GetChildren() > 0)
end)

test("entrar na loja do mapa abre a janela uma vez só", function()
	local sv, p, gui = client(save(0, 0))
	local zone = sv.services.Workspace.Map.ShopZone
	local _, root = sv.spawnCharacter(p, zone.Position)
	sv.s.advance(1.5)
	local win = windowOf(gui, "Shop")
	eq(win.Visible, true)
	win.Pop.Close.Activated:Fire()
	sv.s.advance(2)
	eq(win.Visible, false, "não pode reabrir sozinha")
	root._props.Position = Sim.Vector3.new(0, 3, 30)
	sv.s.advance(1)
	root._props.Position = zone.Position
	sv.s.advance(1.5)
	eq(win.Visible, true)
	noErrors(sv)
end)

print("-- números")

test("ler quantia digitada", function()
	for text, want in { ["500"] = 500, ["10K"] = 10000, ["2,5m"] = 2.5e6, [" 1 b "] = 1e9, ["1qa"] = 1e15 } do
		eq(Balance.economy.parse(text), want, text)
	end
	for _, text in { "", "abc", "10x", "-5", "1e9", "1.2.3" } do
		eq(Balance.economy.parse(text), nil, text)
	end
end)

test("formatação", function()
	for value, want in
		{
			[0] = "0",
			[999] = "999",
			[1000] = "1K",
			[1500] = "1.5K",
			[999949] = "999.9K",
			[999950] = "1M",
			[1e15] = "1Qa",
		}
	do
		eq(Balance.economy.format(value), want)
	end
end)

test("primeiro rebirth entre 9 e 11 min na referência; autoclicker não passa do dobro", function()
	local reference = Balance.run(Balance.styles[1], 0) / 60
	assert(reference >= 9 and reference <= 11, `deu {reference} min`)
	assert(Balance.run(Balance.styles[4], 0) / 60 >= 5)
end)

print(`\n{passed} passaram, {failed} falharam`)
if failed > 0 then
	process.exit(1)
end
