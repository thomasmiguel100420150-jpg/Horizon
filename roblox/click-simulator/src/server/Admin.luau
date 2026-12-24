--!strict
-- Painel Admin. Quem é admin é decidido só aqui: a tela nem é enviada para os outros jogadores,
-- e um pedido de quem não é admin é ignorado mesmo que ele chame o remote na mão.
local GroupService = game:GetService("GroupService")
local HttpService = game:GetService("HttpService")
local Lighting = game:GetService("Lighting")
local MessagingService = game:GetService("MessagingService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local ServerStorage = game:GetService("ServerStorage")
local TextService = game:GetService("TextService")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local RateLimiter = require(ReplicatedStorage.Shared.Core.RateLimiter)
local DataService = require(script.Parent.DataService)
local PlayerService = require(script.Parent.PlayerService)

local Remotes = ReplicatedStorage.Remotes
local TOPIC = "Announce"

local Admin = {}

local admins: { [Player]: RateLimiter.Limiter } = {}
local serverId = HttpService:GenerateGUID(false)

local function checkOwner(player: Player): boolean
	-- No Studio, um lugar que nunca foi publicado não tem dono. Player1 do teste local também entra.
	if RunService:IsStudio() and (game.CreatorId == 0 or player.UserId == -1) then
		return true
	elseif table.find(Config.Admin.ExtraUserIds, player.UserId) then
		return true
	elseif game.CreatorType == Enum.CreatorType.User then
		return player.UserId == game.CreatorId
	end
	-- Jogo de grupo: só o dono do grupo.
	local ok, group = pcall(function()
		return GroupService:GetGroupInfoAsync(game.CreatorId)
	end)
	return ok and group.Owner.Id == player.UserId
end

-- Número inteiro positivo dentro do teto, ou nil.
local function amountOf(value: unknown): number?
	if type(value) ~= "number" or value ~= value or value < 1 then
		return nil
	end
	return math.min(math.floor(value), Config.MaxCoins)
end

local function textOf(value: unknown): string?
	if type(value) ~= "string" or not utf8.len(value) then
		return nil
	end
	local text = value:gsub("%s+", " "):match("^ ?(.-) ?$") :: string
	return if text ~= "" and (utf8.len(text) :: number) <= Config.Admin.MaxMessage then text else nil
end

local function toggle(player: Player, name: string, on: string, off: string): string
	local value = not player:GetAttribute(name)
	player:SetAttribute(name, value)
	PlayerService.applyCharacter(player)
	return `{player.Name}: {if value then on else off}`
end

-- Ações sobre um jogador ---------------------------------------------------

type Target = { player: Player, profile: Economy.Profile, by: Player }

local onPlayer: { [string]: (Target, unknown) -> string } = {
	Coins = function(target, value)
		local amount = amountOf(value)
		if not amount then
			return "Digite uma quantia válida, tipo 500 ou 10K."
		end
		Economy.addCoins(target.profile, amount)
		return `{target.player.Name} ganhou {Economy.format(amount)} moedas.`
	end,
	Rebirth = function(target)
		target.profile.rebirths += 1
		return `{target.player.Name} agora tem {target.profile.rebirths} rebirths.`
	end,
	MaxUpgrades = function(target)
		for id, upgrade in Config.Upgrades do
			target.profile.levels[id] = upgrade.maxLevel
		end
		return `{target.player.Name} está com todos os upgrades no máximo.`
	end,
	Fly = function(target)
		return toggle(target.player, "AdminFly", "voo ligado", "voo desligado")
	end,
	Speed = function(target)
		return toggle(target.player, "AdminSpeed", "super velocidade ligada", "velocidade normal")
	end,
	Power = function(target)
		return toggle(target.player, "AdminPower", `moedas x{Config.Admin.PowerBoost}`, "força normal")
	end,
	Freeze = function(target)
		return toggle(target.player, "AdminFrozen", "congelado", "descongelado")
	end,
	Hide = function(target)
		return toggle(target.player, "AdminHidden", "invisível", "visível de novo")
	end,
	Bring = function(target)
		local mine, theirs = PlayerService.root(target.by), PlayerService.root(target.player)
		if target.player == target.by then
			return "Escolha outro jogador para trazer."
		elseif not mine or not theirs then
			return "Um dos dois está sem personagem agora."
		end
		(target.player.Character :: Model):PivotTo(mine.CFrame * CFrame.new(0, 0, -5))
		return `{target.player.Name} veio até você.`
	end,
	Goto = function(target)
		local mine, theirs = PlayerService.root(target.by), PlayerService.root(target.player)
		if target.player == target.by then
			return "Esse já é você."
		elseif not mine or not theirs then
			return "Um dos dois está sem personagem agora."
		end
		(target.by.Character :: Model):PivotTo(theirs.CFrame * CFrame.new(0, 0, 5))
		return `Você foi até {target.player.Name}.`
	end,
	Kick = function(target)
		if admins[target.player] then
			return "Admin não pode ser expulso."
		end
		target.player:Kick("Você foi expulso do servidor.")
		return `{target.player.Name} foi expulso.`
	end,
	Ban = function(target)
		if admins[target.player] then
			return "Admin não pode ser banido."
		end
		local name = target.player.Name
		local ok, err = pcall(function()
			Players:BanAsync({
				UserIds = { target.player.UserId },
				ApplyToUniverse = true,
				Duration = -1,
				DisplayReason = "Você foi banido deste jogo.",
				PrivateReason = `Painel Admin, por {target.by.UserId}`,
				ExcludeAltAccounts = false,
			})
		end)
		if not ok then
			warn("[Admin] ban falhou", err)
			return "O Roblox recusou o ban. No Studio ele não funciona, só no jogo publicado."
		end
		return `{name} foi banido para sempre.`
	end,
}

-- Ações do servidor e eventos ----------------------------------------------

local eventToken = 0
local function setEvent(name: string?, coins: number, speed: number)
	eventToken += 1
	local token = eventToken
	Workspace:SetAttribute("EventName", name)
	Workspace:SetAttribute("EventEnds", if name then Workspace:GetServerTimeNow() + Config.Admin.EventSeconds else nil)
	Workspace:SetAttribute("EventCoins", coins)
	Workspace:SetAttribute("EventSpeed", speed)
	PlayerService.refreshAll()
	if name then
		task.delay(Config.Admin.EventSeconds, function()
			if token == eventToken then
				setEvent(nil, 1, 1)
			end
		end)
	end
end

local function coinEvent(multiplier: number): (Player, unknown) -> string
	return function()
		setEvent(`MOEDAS x{multiplier}`, multiplier, 1)
		return `Evento moedas x{multiplier} começou.`
	end
end

local function flag(name: string): boolean
	local value = not Workspace:GetAttribute(name)
	Workspace:SetAttribute(name, value)
	return value
end

local onServer: { [string]: (Player, unknown) -> string } = {
	Announce = function(by, value)
		local text = textOf(value)
		if not text then
			return `Escreva um aviso de até {Config.Admin.MaxMessage} letras.`
		end
		-- O Roblox exige filtrar todo texto digitado que outros jogadores vão ver.
		local ok, filtered = pcall(function()
			return TextService:FilterStringAsync(text, by.UserId):GetNonChatStringForBroadcastAsync()
		end)
		if not ok then
			warn("[Admin] filtro falhou", filtered)
			return "O filtro de texto do Roblox não respondeu. Tente de novo."
		end
		Remotes.Notice:FireAllClients(filtered)
		local sent, err = pcall(function()
			MessagingService:PublishAsync(TOPIC, { from = serverId, text = filtered })
		end)
		if not sent then
			warn("[Admin] aviso global falhou", err)
			return "Aviso mostrado só neste servidor."
		end
		return "Aviso enviado para todos os servidores."
	end,
	SaveAll = function()
		local saved, total = DataService.saveAll()
		return `Salvos: {saved} de {total}.`
	end,
	Lock = function()
		return if flag("Locked") then "Servidor trancado: ninguém novo entra." else "Servidor aberto."
	end,
	Night = function()
		local night = flag("Night")
		local info = TweenInfo.new(3)
		TweenService:Create(Lighting, info, { ClockTime = if night then 0 else Config.DayClock }):Play()
		return if night then "Anoiteceu." else "Amanheceu."
	end,
	Moon = function()
		local moon = flag("Moon")
		Workspace.Gravity = if moon then Config.Admin.MoonGravity else Config.Gravity
		return if moon then "Gravidade da lua ligada." else "Gravidade normal."
	end,
	CloseServer = function()
		Workspace:SetAttribute("Locked", true)
		for _, player in Players:GetPlayers() do
			player:Kick("O servidor foi reiniciado. Entre de novo!")
		end
		return "Servidor fechado."
	end,
	Unban = function(_, value)
		local text = textOf(value)
		if not text then
			return "Digite o nome ou o ID de quem quer desbanir."
		end
		local ok, err = pcall(function()
			local id = tonumber(text) or Players:GetUserIdFromNameAsync(text)
			Players:UnbanAsync({ UserIds = { id }, ApplyToUniverse = true })
		end)
		if not ok then
			warn("[Admin] desbanir falhou", err)
			return "Não deu: confira o nome. No Studio isso não funciona."
		end
		return `{text} pode entrar de novo.`
	end,
	Coins2 = coinEvent(2),
	Coins5 = coinEvent(5),
	Coins10 = coinEvent(10),
	Rush = function()
		setEvent("VELOCIDADE x2", 1, 2)
		return "Evento velocidade x2 começou."
	end,
	Gift = function(_, value)
		local amount = amountOf(value)
		if not amount then
			return "Digite uma quantia válida, tipo 500 ou 10K."
		end
		local count = 0
		for player, session in DataService.all() do
			Economy.addCoins(session.profile, amount)
			PlayerService.publish(player, session.profile)
			count += 1
		end
		Remotes.Notice:FireAllClients(`Presente do dono: +{Economy.format(amount)} moedas!`)
		return `{count} jogador(es) ganharam {Economy.format(amount)}.`
	end,
	StopEvent = function()
		setEvent(nil, 1, 1)
		return "Evento encerrado."
	end,
}

local function handle(by: Player, action: unknown, userId: unknown, value: unknown): string?
	if type(action) ~= "string" then
		return nil
	elseif onServer[action] then
		return onServer[action](by, value)
	elseif not onPlayer[action] or type(userId) ~= "number" then
		return nil
	end
	local player = Players:GetPlayerByUserId(userId)
	local session = player and DataService.get(player)
	if not player or not session then
		return "Esse jogador saiu ou ainda está carregando."
	end
	local message = onPlayer[action]({ player = player, profile = session.profile, by = by }, value)
	if DataService.get(player) == session then
		PlayerService.publish(player, session.profile)
		PlayerService.applySpeed(player)
	end
	return message
end

-- Servidor trancado: só admin entra. Chamado antes de carregar os dados.
function Admin.mayJoin(player: Player): boolean
	if Workspace:GetAttribute("Locked") and not checkOwner(player) then
		player:Kick("Este servidor está trancado. Tente outro.")
		return false
	end
	return true
end

-- Entrega a tela se for admin. Chamado depois de o jogador carregar.
function Admin.setup(player: Player)
	if not checkOwner(player) or not player:IsDescendantOf(Players) then
		return
	end
	admins[player] = RateLimiter.new(10, 1)
	-- Vão as duas telas; o cliente usa a que cabe no aparelho.
	for _, template in { ServerStorage.Admin, ServerStorage.AdminPhone } do
		local screen = template:Clone()
		-- O cliente espera chegar tudo antes de ligar os botões.
		screen:SetAttribute("Parts", #screen:GetDescendants())
		screen.Parent = player:WaitForChild("PlayerGui")
	end
end

function Admin.start()
	Workspace:SetAttribute("StartedAt", Workspace:GetServerTimeNow())
	Players.PlayerRemoving:Connect(function(player)
		admins[player] = nil
	end)
	Remotes.Admin.OnServerEvent:Connect(function(player: Player, action: unknown, userId: unknown, value: unknown)
		local limit = admins[player]
		if not limit or not RateLimiter.take(limit, os.clock()) then
			return
		end
		local message = handle(player, action, userId, value)
		if message and player:IsDescendantOf(Players) then
			Remotes.Admin:FireClient(player, message)
		end
	end)
	task.spawn(function()
		local ok, err = pcall(function()
			MessagingService:SubscribeAsync(TOPIC, function(message)
				if message.Data.from ~= serverId then
					Remotes.Notice:FireAllClients(message.Data.text)
				end
			end)
		end)
		if not ok then
			warn("[Admin] sem avisos entre servidores", err)
		end
	end)
end

return Admin
