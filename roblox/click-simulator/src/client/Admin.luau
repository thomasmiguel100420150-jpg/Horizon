--!strict
-- Só a tela: manda o pedido e mostra a resposta. O servidor confere tudo de novo.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage.Shared.Config)
local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local Kit = require(ReplicatedStorage.Shared.Toybox.ScreenKit)
local Motion = require(ReplicatedStorage.Shared.Toybox.ScreenMotion)
local State = require(script.Parent.State)
local play = require(script.Parent.Sounds)

local BLUE = Kit.cs("5FB4FF", "2F80EE", "1B55C4")
local TOGGLES: { [string]: string } =
	{ Fly = "AdminFly", Speed = "AdminSpeed", Power = "AdminPower", Freeze = "AdminFrozen", Hide = "AdminHidden" }
local FLAGS: { [string]: string } = { Lock = "Locked", Night = "Night", Moon = "Moon" }
local CONFIRM = { Kick = true, Ban = true, CloseServer = true } -- pedem um segundo toque

local Admin = {}

local function avatar(userId: number): string
	return `rbxthumb://type=AvatarHeadShot&id={userId}&w=150&h=150`
end

function Admin.start(gui: any)
	while #gui:GetDescendants() < gui:GetAttribute("Parts") do
		task.wait()
	end
	local pop = gui.Window.Pop
	local function find(name: string): any -- as duas telas têm as mesmas peças em lugares diferentes
		return pop:FindFirstChild(name, true)
	end
	local pages: { [string]: any } = { Players = pop.PlayersPage, Server = pop.ServerPage, Events = pop.EventsPage }
	local banner, list = find("Banner"), find("List")
	local rowStep = list.Scroll.Row.Size.Y.Offset + 8
	local search = list:FindFirstChild("Search") -- não tem no celular
	local selected = State.player.UserId
	local window

	local function send(action: string, value: any?)
		play("Menu")
		ReplicatedStorage.Remotes.Admin:FireServer(action, selected, value)
	end
	local function amount(box: any): number?
		return Economy.parse(if box.Text == "" then box.PlaceholderText else box.Text)
	end

	-- Botões -----------------------------------------------------------------
	local values: { [string]: () -> any } = {
		Coins = function()
			return amount(banner.Amount.Box)
		end,
		Gift = function()
			return amount(find("GiftBox").Box)
		end,
		Announce = function()
			return find("Message").Box.Text
		end,
		Unban = function()
			return find("UnbanBox").Box.Text
		end,
	}
	local buttons: { [string]: any } = {}
	for _, page in pages do
		for _, item in page:GetDescendants() do
			local action = item:GetAttribute("Action") :: string?
			if action then
				buttons[action] = item
				local label = (item :: any).Label.Text
				local armed = 0
				Motion.press(item, function()
					if CONFIRM[action] and os.clock() > armed then
						armed = os.clock() + 3
						play("Menu");
						(item :: any).Label.Text = "Certeza?"
						task.delay(3, function()
							(item :: any).Label.Text = label
						end)
						return
					end
					armed = 0
					send(action, if values[action] then values[action]() else nil)
				end, 1.05)
			end
		end
	end

	local function tab(name: string)
		for key, page in pages do
			page.Visible = key == name
			State.paint(pop["Tab" .. key], if key == name then Kit.C.gold else BLUE)
		end
	end
	for key in pages do
		Motion.press(pop["Tab" .. key], function()
			play("Menu")
			tab(key)
		end, 1.05)
	end

	-- Lista de jogadores -------------------------------------------------------
	-- As linhas nascem agora, antes de o kit corrigir as cores da janela.
	local rows: { any } = {}
	for i = 1, Config.Admin.MaxRows do
		local row = list.Scroll.Row:Clone()
		row.Name = "Row" .. i
		row.Position += UDim2.fromOffset(0, (i - 1) * rowStep)
		row.Visible = false
		row.Parent = list.Scroll
		rows[i] = row
	end
	local shown: { Player } = {}
	for i, row in rows do
		Motion.press(row, function()
			if shown[i] then
				play("Menu")
				selected = shown[i].UserId
				gui:SetAttribute("Refresh", os.clock())
			end
		end, 1.03)
	end
	list.Scroll.Row.Visible = false

	local function refresh()
		local filter = if search then search.Box.Text:lower() else ""
		table.clear(shown)
		for _, player in Players:GetPlayers() do
			local names = (player.Name .. " " .. player.DisplayName):lower()
			if filter == "" or names:find(filter, 1, true) then
				table.insert(shown, player)
			end
		end
		table.sort(shown, function(a, b)
			return a.Name:lower() < b.Name:lower()
		end)
		for i, row in rows do
			local player = shown[i]
			row.Visible = i <= #shown
			if player then
				row.Title.Text = player.Name
				row.Info.Text = `{Economy.format((player:GetAttribute("Coins") :: number?) or 0)} moedas`
				row.Icon.Image = avatar(player.UserId)
				State.paint(row, if player.UserId == selected then Kit.C.gold else Kit.C.dark)
			end
		end
		list.Scroll.CanvasSize = UDim2.fromOffset(0, #shown * rowStep)

		local target = Players:GetPlayerByUserId(selected)
		banner.Title.Text = if target then target.Name else "Escolha um jogador"
		banner.Icon.Image = avatar(selected)
		local function stat(name: string): number
			return if target then ((target:GetAttribute(name) :: number?) or 0) else 0
		end
		banner.Coins.Text = Economy.format(stat("Coins"))
		banner.Rebirths.Text = tostring(stat("Rebirths"))
		for action, attribute in TOGGLES do
			local button = buttons[action]
			button.On.Visible = target ~= nil and target:GetAttribute(attribute) == true
		end
		for action, attribute in FLAGS do
			buttons[action].On.Visible = Workspace:GetAttribute(attribute) == true
		end

		local now = Workspace:GetServerTimeNow()
		local minutes = (now - ((Workspace:GetAttribute("StartedAt") :: number?) or now)) // 60
		find("ServerStats").Label.Text = `{#Players:GetPlayers()} jogador(es) aqui   |   no ar há {minutes} min`
		local event = Workspace:GetAttribute("EventName") :: string?
		find("EventsStats").Label.Text = if event then `Rolando agora: {event}` else "Nenhum evento rolando"
	end

	window = Motion.window(gui, Vector2.new(gui.Window.Size.X.Offset, gui.Window.Size.Y.Offset), refresh)
	tab("Players")
	gui:GetAttributeChangedSignal("Refresh"):Connect(refresh)
	if search then
		search.Box:GetPropertyChangedSignal("Text"):Connect(refresh)
	end
	ReplicatedStorage.Remotes.Admin.OnClientEvent:Connect(function(message: string)
		pop.Status.Text = message
		refresh()
	end)
	task.spawn(function()
		while true do
			task.wait(0.5)
			if window.open then
				refresh()
			end
		end
	end)
end

return Admin
