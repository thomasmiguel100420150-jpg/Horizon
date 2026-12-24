--!strict
-- Único arquivo que fala com o DataStore.
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local SaveData = require(ReplicatedStorage.Shared.Core.SaveData)

export type Session = {
	player: Player,
	userId: number,
	id: string, -- uma por entrada, não por servidor: quem sai e volta no mesmo servidor espera o save antigo
	profile: Economy.Profile,
	persistent: boolean, -- false só no Studio sem acesso ao DataStore
}

local DataService = {}

local sessions: { [Player]: Session } = {}
local inFlight = 0 -- loads e saves finais em andamento; o BindToClose espera chegar a zero
local closing = false
local store: DataStore? = nil

local function getStore(): DataStore
	-- GetDataStore dá erro em place não publicado, por isso só é chamado dentro de pcall.
	local opened = store or DataStoreService:GetDataStore(Config.Data.StoreName)
	store = opened
	return opened
end

local function update(session: Session, transform: (any) -> SaveData.Record?): (string, any)
	local result: SaveData.Record? = nil
	local ok, err = pcall(function()
		getStore():UpdateAsync("Player_" .. session.userId, function(record)
			result = transform(record) -- pode rodar mais de uma vez; vale a última
			if not result then
				return nil
			end
			return result, { session.userId }
		end)
	end)
	if not ok then
		return "error", err
	elseif not result then
		return "denied", nil
	end
	return "ok", (result :: SaveData.Record).data
end

local function claim(session: Session): (string, any)
	return update(session, function(record)
		return SaveData.claim(record, session.id, os.time(), Config.Data.LeaseSeconds)
	end)
end

local function write(session: Session, release: boolean): (string, any)
	local snapshot = SaveData.serialize(session.profile)
	return update(session, function(record)
		return SaveData.write(record, session.id, os.time(), snapshot, release)
	end)
end

local function finalSave(session: Session)
	if not session.persistent then
		return
	end
	inFlight += 1
	for attempt = 1, #Config.Data.SaveBackoff + 1 do
		local status, err = write(session, true)
		-- "denied" numa nova tentativa quer dizer que a anterior gravou e só a resposta se perdeu.
		if status ~= "error" then
			if status == "denied" and attempt == 1 then
				warn("[Dados] save final recusado: outra sessão assumiu", session.userId)
			end
			break
		end
		warn("[Dados] save final falhou", session.userId, attempt, err)
		local delay = Config.Data.SaveBackoff[attempt]
		if delay then
			task.wait(delay)
		end
	end
	inFlight -= 1
end

-- Tira a sessão da memória ANTES de qualquer yield, então nunca salva duas vezes.
local function endSession(player: Player)
	local session = sessions[player]
	if session then
		sessions[player] = nil
		finalSave(session)
	end
end

local function autosave(session: Session)
	while true do
		task.wait(Config.Data.AutosaveSeconds)
		if sessions[session.player] ~= session then
			return
		end
		local status, err = write(session, false)
		if sessions[session.player] ~= session then
			return
		elseif status == "ok" then
			session.player:SetAttribute("SaveStatus", "on")
		elseif status == "error" then
			warn("[Dados] autosave falhou", session.userId, err)
			session.player:SetAttribute("SaveStatus", "failing")
		else
			sessions[session.player] = nil
			session.player:Kick("Seu progresso foi aberto em outro servidor. Entre de novo.")
			return
		end
	end
end

function DataService.get(player: Player): Session?
	return sessions[player]
end

function DataService.all(): { [Player]: Session }
	return sessions
end

-- Salva todo mundo agora, sem soltar as travas (yield). Devolve quantos deram certo e o total.
function DataService.saveAll(): (number, number)
	local saved, total = 0, 0
	for _, session in table.clone(sessions) do
		total += 1
		if session.persistent and write(session, false) == "ok" then
			saved += 1
		end
	end
	return saved, total
end

-- Carrega o jogador (yield). Devolve nil se ele saiu ou foi expulso.
function DataService.load(player: Player): Session?
	local session: Session = {
		player = player,
		userId = player.UserId,
		id = HttpService:GenerateGUID(false),
		profile = Economy.newProfile(),
		persistent = true,
	}

	inFlight += 1
	local status, result = "error", nil :: any
	for attempt = 1, #Config.Data.LoadBackoff + 1 do
		status, result = claim(session)
		local delay = Config.Data.LoadBackoff[attempt]
		if status == "ok" or not delay or (status == "error" and RunService:IsStudio()) then
			break
		end
		task.wait(delay)
		if closing or not player:IsDescendantOf(Players) then
			break
		end
	end
	inFlight -= 1

	if status == "ok" then
		session.profile = SaveData.deserialize(result)
		if closing or not player:IsDescendantOf(Players) then
			finalSave(session) -- saiu durante o load: devolve a trava
			return nil
		end
		player:SetAttribute("SaveStatus", "on")
	elseif not player:IsDescendantOf(Players) then
		return nil
	elseif status == "error" and RunService:IsStudio() then
		warn("[Dados] sem DataStore no Studio, progresso NÃO será salvo:", result)
		session.persistent = false
		player:SetAttribute("SaveStatus", "off")
	else
		-- Nunca começar do zero aqui: isso apagaria o progresso real no próximo save.
		warn("[Dados] load falhou", session.userId, status, result)
		player:Kick(
			if status == "denied"
				then "Seu progresso ainda está salvando em outro servidor. Entre de novo em 3 minutos."
				else "Não consegui carregar seu progresso (ele está seguro). Tente de novo em instantes."
		)
		return nil
	end

	sessions[player] = session
	if session.persistent then
		task.spawn(autosave, session)
	end
	return session
end

function DataService.start()
	Players.PlayerRemoving:Connect(endSession)
	game:BindToClose(function()
		closing = true
		for player in table.clone(sessions) do
			task.spawn(endSession, player)
		end
		local deadline = os.clock() + Config.Data.ShutdownSeconds
		while inFlight > 0 and os.clock() < deadline do
			task.wait(0.1)
		end
	end)
end

return DataService
