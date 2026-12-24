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

local TRAINING = Sim.Vector3.new(0, 3, -45)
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
	eq(#screens, 4)
	for _, screen in screens do
		eq(screen.ResetOnSpawn, false, screen.Name)
	end
end)

print("-- números")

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
