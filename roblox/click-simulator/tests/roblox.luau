-- Simulador mínimo do Roblox: abre o .rbxlx construído e roda os scripts de dentro dele.
-- Relógio virtual (minutos passam em milissegundos) e DataStore falso com falhas sob comando.
-- Não simula física, renderização nem replicação de rede de verdade.
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")

local PLACE = "ClickSimulator.rbxlx"
local Sim = {}

-- Relógio e tarefas -------------------------------------------------------

local function newScheduler()
	local s = { now = 1000, queue = {}, seq = 0, errors = {} }
	local function resume(thread, ...)
		local ok, err = coroutine.resume(thread, ...)
		if not ok then
			table.insert(s.errors, tostring(err) .. "\n" .. debug.traceback(thread))
		end
	end
	local function push(at, thread, ...)
		s.seq += 1
		table.insert(s.queue, { at = at, seq = s.seq, thread = thread, args = table.pack(...) })
	end
	local function toThread(f)
		return if type(f) == "thread" then f else coroutine.create(f)
	end
	s.task = {
		spawn = function(f, ...)
			local thread = toThread(f)
			resume(thread, ...)
			return thread
		end,
		defer = function(f, ...)
			push(s.now, toThread(f), ...)
		end,
		delay = function(t, f, ...)
			push(s.now + t, toThread(f), ...)
		end,
		wait = function(t)
			local start = s.now
			push(s.now + math.max(t or 0, 1 / 60), coroutine.running())
			coroutine.yield()
			return s.now - start
		end,
	}
	function s.advance(seconds)
		local target = s.now + seconds
		while true do
			local best
			for i, item in s.queue do
				local b = best and s.queue[best]
				if item.at <= target and (not b or item.at < b.at or (item.at == b.at and item.seq < b.seq)) then
					best = i
				end
			end
			if not best then
				break
			end
			local item = table.remove(s.queue, best)
			s.now = math.max(s.now, item.at)
			resume(item.thread, table.unpack(item.args, 1, item.args.n))
		end
		s.now = target
	end
	return s
end

local function newSignal(s)
	local handlers = {}
	return {
		Connect = function(_, f)
			local c = { f = f }
			table.insert(handlers, c)
			return c
		end,
		Wait = function(self)
			local thread = coroutine.running()
			local connection
			connection = self:Connect(function(...)
				table.remove(handlers, table.find(handlers, connection))
				s.task.spawn(thread, ...)
			end)
			return coroutine.yield()
		end,
		Fire = function(_, ...)
			for _, c in table.clone(handlers) do
				s.task.spawn(c.f, ...)
			end
		end,
	}
end

-- Instances ---------------------------------------------------------------

local SIGNALS = {
	Activated = true,
	AttributeChanged = true,
	OnServerEvent = true,
	OnClientEvent = true,
	PlayerAdded = true,
	PlayerRemoving = true,
	CharacterAdded = true,
	InputBegan = true,
	DescendantAdded = true,
	MouseEnter = true,
	MouseLeave = true,
	MouseButton1Down = true,
	MouseButton1Up = true,
	RenderStepped = true,
	ChildAdded = true,
}
local methods = {}

-- `real` é a Instance do Lune: propriedades inexistentes dão erro como no Roblox.
local function wrap(s, real)
	local self = { _s = s, _real = real, _props = {}, _attrs = {}, _children = {}, _signals = {}, _parent = false }
	setmetatable(self, {
		__index = function(_, key)
			if key == "Parent" then
				return self._parent or nil
			elseif methods[key] then
				return methods[key]
			elseif self._props[key] ~= nil then
				return self._props[key]
			elseif key == "Character" then
				return nil -- jogador ainda sem personagem
			elseif key == "AbsolutePosition" or key == "AbsoluteSize" then
				return roblox.Vector2.new(100, 100) -- não há layout aqui
			elseif key == "Position" and real:IsA("BasePart") then
				return self.CFrame.Position -- no arquivo só existe o CFrame
			elseif SIGNALS[key] then
				self._signals[key] = self._signals[key] or newSignal(s)
				return self._signals[key]
			end
			for _, child in self._children do
				if child.Name == key then
					return child
				end
			end
			return real[key]
		end,
		__newindex = function(_, key, value)
			if key == "Parent" then
				if self._parent then
					table.remove(self._parent._children, table.find(self._parent._children, self))
				end
				rawset(self, "_parent", value or false)
				if value then
					table.insert(value._children, self)
					if value._signals.ChildAdded then
						value._signals.ChildAdded:Fire(self)
					end
				end
			else
				if type(value) ~= "table" then
					real[key] = value -- valida nome e tipo
				end
				self._props[key] = value
			end
		end,
	})
	return self
end

function methods.GetChildren(self)
	return table.clone(self._children)
end
function methods.FindFirstChild(self, name, recursive)
	if recursive then
		for _, item in self:GetDescendants() do
			if item.Name == name then
				return item
			end
		end
		return nil
	end
	for _, child in self._children do
		if child.Name == name then
			return child
		end
	end
	return nil
end
function methods.WaitForChild(self, name)
	return methods.FindFirstChild(self, name) or error(`WaitForChild nunca acharia "{name}" em {self.Name}`, 2)
end
function methods.FindFirstChildOfClass(self, class)
	for _, child in self._children do
		if child.ClassName == class then
			return child
		end
	end
	return nil
end
function methods.IsA(self, class)
	return self._real:IsA(class)
end
function methods.IsDescendantOf(self, other)
	local node = self._parent
	while node do
		if node == other then
			return true
		end
		node = node._parent
	end
	return false
end
function methods.GetAttribute(self, name)
	return self._attrs[name]
end
function methods.SetAttribute(self, name, value)
	if self._attrs[name] ~= value then
		self._attrs[name] = value
		self.AttributeChanged:Fire(name)
		self:GetAttributeChangedSignal(name):Fire()
	end
end
function methods.GetAttributeChangedSignal(self, name)
	local key = "attribute " .. name
	self._signals[key] = self._signals[key] or newSignal(self._s)
	return self._signals[key]
end
function methods.GetPropertyChangedSignal(self, name)
	local key = "property " .. name
	self._signals[key] = self._signals[key] or newSignal(self._s)
	return self._signals[key]
end
function methods.GetDescendants(self)
	local out = {}
	local function visit(node)
		for _, child in node._children do
			table.insert(out, child)
			visit(child)
		end
	end
	visit(self)
	return out
end
function methods.Play(self)
	self:SetAttribute("Plays", (self:GetAttribute("Plays") or 0) + 1)
end
function methods.Clone(self)
	local copy = wrap(self._s, self._real:Clone())
	for key, value in self._props do
		copy._props[key] = value
	end
	copy._attrs = table.clone(self._attrs)
	for _, child in self._children do
		child:Clone().Parent = copy
	end
	return copy
end
function methods.PivotTo(self, cframe)
	self.HumanoidRootPart._props.Position = cframe.Position
	self.HumanoidRootPart._props.CFrame = cframe
end
function methods.Destroy(self)
	self.Parent = nil
end

local function convert(s, real)
	local node = wrap(s, real)
	for name, value in real:GetAttributes() do
		node._attrs[name] = value
	end
	for _, child in real:GetChildren() do
		if child.Name ~= "Decor" and child.Parent.Name ~= "Full" and child.Parent.Name ~= "MapLite" then -- 4 mil peças que nenhum script olha
			convert(s, child).Parent = node
		end
	end
	return node
end

-- DataStore falso ---------------------------------------------------------

local function copy(value)
	if type(value) ~= "table" then
		return value
	end
	local out = {}
	for k, v in value do
		out[k] = copy(v)
	end
	return out
end

-- mode: nil | "fail" (não grava) | "lost-response" (grava, mas devolve erro) | "no-access"
function Sim.newCloud()
	return { data = {}, mode = nil, failures = 0, latency = 0.1, writes = 0 }
end

-- Servidor ----------------------------------------------------------------

local place = roblox.deserializePlace(fs.readFile(PLACE))
local source = {}

function Sim.newServer(cloud, options)
	options = options or {}
	local s = newScheduler()
	s.now = options.now or s.now
	local server = { s = s, cloud = cloud, warnings = {}, closeHandlers = {} }
	local services = {}
	for _, real in place:GetChildren() do
		services[real.ClassName] = convert(s, real)
	end
	services.Players = services.Players or wrap(s, roblox.Instance.new("Folder"))
	local Players = services.Players
	server.services = services
	methods.GetPlayers = methods.GetChildren
	Players._props.GetPlayerByUserId = function(_, id)
		for _, player in Players:GetChildren() do
			if player.UserId == id then
				return player
			end
		end
		return nil
	end
	-- Ban de verdade só existe em jogo publicado: no Studio a chamada dá erro.
	server.banned = {}
	Players._props.BanAsync = function(_, config)
		assert(not options.studio, "BanAsync não funciona no Studio")
		for _, id in config.UserIds do
			server.banned[id] = true
			server.leave(Players:GetPlayerByUserId(id))
		end
	end
	Players._props.UnbanAsync = function(_, config)
		assert(not options.studio, "UnbanAsync não funciona no Studio")
		for _, id in config.UserIds do
			server.banned[id] = nil
		end
	end
	Players._props.GetUserIdFromNameAsync = function(_, name)
		return tonumber(name:match("^Player(%d+)$")) or error("usuário não existe")
	end

	local guid = 0
	services.HttpService = {
		GenerateGUID = function()
			guid += 1
			return `{tostring(server)}-{guid}`
		end,
	}
	services.RunService = {
		IsStudio = function()
			return options.studio == true
		end,
	}
	services.DataStoreService = {
		GetDataStore = function()
			if cloud.mode == "no-access" then
				error("You must publish this place to the web to access DataStore.")
			end
			return {
				UpdateAsync = function(_, key, transform)
					s.task.wait(cloud.latency)
					local mode = cloud.mode
					if cloud.failures > 0 then
						cloud.failures -= 1
						mode = cloud.failMode or "fail"
					end
					if mode == "fail" then
						error("502: API Services rejected request")
					end
					-- O Roblox pode chamar a transformação mais de uma vez.
					transform(copy(cloud.data[key]))
					local value = transform(copy(cloud.data[key]))
					if value ~= nil then
						cloud.data[key] = copy(value)
						cloud.writes += 1
					end
					if mode == "lost-response" then
						error("504: timeout")
					end
				end,
			}
		end,
	}

	services.TextService = {
		FilterStringAsync = function(_, text)
			return {
				GetNonChatStringForBroadcastAsync = function()
					return (text:gsub("palavrão", "########"))
				end,
			}
		end,
	}
	services.GroupService = {
		GetGroupInfoAsync = function()
			return { Owner = { Id = options.groupOwner } }
		end,
	}
	-- Um "tópico" pode ser dividido entre dois servidores do teste.
	local bus = options.bus or {}
	services.MessagingService = {
		SubscribeAsync = function(_, _topic, f)
			table.insert(bus, f)
		end,
		PublishAsync = function(_, _topic, data)
			for _, f in bus do
				f({ Data = data })
			end
		end,
	}
	services.Lighting = services.Lighting or wrap(s, roblox.Instance.new("Folder"))
	services.Workspace._props.GetServerTimeNow = function()
		return s.now
	end

	local game = {
		CreatorId = options.creator or 0,
		CreatorType = if options.groupOwner then "Group" else "User",
		GetService = function(_, name)
			return services[name] or error("serviço não simulado: " .. name)
		end,
		BindToClose = function(_, f)
			table.insert(server.closeHandlers, f)
		end,
	}
	services.GuiService = {
		ReducedMotionEnabled = false,
		GetGuiInset = function()
			return roblox.Vector2.new(0, 58), roblox.Vector2.new(0, 0)
		end,
	}
	services.UserInputService = {
		InputBegan = newSignal(s),
		TouchTapInWorld = newSignal(s),
		TouchEnabled = options.touch == true,
		GetMouseLocation = function()
			return roblox.Vector2.new(0, 0)
		end,
	}
	services.RunService.RenderStepped = newSignal(s)
	services.ContentProvider = { PreloadAsync = function() end }
	services.SoundService = wrap(s, roblox.Instance.new("Folder"))
	local camera = wrap(s, roblox.Instance.new("Camera"))
	camera._props.ViewportSize = options.viewport or roblox.Vector2.new(1920, 1080)
	camera._props.FieldOfView = 70
	camera.Parent = services.Workspace
	services.Workspace._props.CurrentCamera = camera
	-- Tween: chega no valor final depois do tempo pedido.
	services.TweenService = {
		Create = function(_, target, info, goal)
			local completed = newSignal(s)
			return {
				Completed = completed,
				Play = function()
					s.task.delay(info.time, function()
						for key, value in goal do
							target[key] = value
						end
						completed:Fire()
					end)
				end,
			}
		end,
	}

	local loaded = {}
	local run
	for _, remote in services.ReplicatedStorage.Remotes:GetChildren() do
		remote._props.FireClient = function(_, player, ...)
			if player == Players._props.LocalPlayer then
				remote.OnClientEvent:Fire(...)
			end
		end
		remote._props.FireAllClients = function(_, ...)
			remote._props.last = ...
			remote.OnClientEvent:Fire(...)
		end
	end
	function server.require(module)
		if loaded[module] == nil then
			loaded[module] = run(module)
		end
		return loaded[module]
	end
	function run(script)
		local env = {
			game = game,
			script = script,
			task = s.task,
			Instance = {
				new = function(class)
					return wrap(s, roblox.Instance.new(class))
				end,
			},
			os = {
				clock = function()
					return s.now
				end,
				time = function()
					return math.floor(s.now)
				end,
			},
			utf8 = utf8,
			warn = function(...)
				local parts = { ... }
				for i, part in parts do
					parts[i] = tostring(part)
				end
				table.insert(server.warnings, table.concat(parts, " "))
			end,
			Enum = setmetatable({}, {
				__index = function(_, enum)
					if enum == "CreatorType" then
						return { User = "User", Group = "Group" }
					end
					local ok, value = pcall(function()
						return roblox.Enum[enum]
					end)
					return if ok and value
						then value
						else setmetatable({}, {
							__index = function(_, k)
								return k
							end,
						})
				end,
			}),
			TweenInfo = {
				new = function(time)
					return { time = time }
				end,
			},
			workspace = services.Workspace,
			Vector2 = roblox.Vector2,
			Vector3 = roblox.Vector3,
			CFrame = roblox.CFrame,
			Rect = roblox.Rect,
			UDim = roblox.UDim,
			Font = roblox.Font,
			ColorSequence = roblox.ColorSequence,
			ColorSequenceKeypoint = roblox.ColorSequenceKeypoint,
			NumberSequence = roblox.NumberSequence,
			UDim2 = roblox.UDim2,
			Color3 = roblox.Color3,
		}
		env.require = server.require
		local name = script._real:GetFullName()
		source[name] = source[name] or script._real.Source
		return luau.load(source[name], { debugName = name, environment = env })()
	end

	function server.start()
		s.task.spawn(run, services.ServerScriptService.Server.Main)
		return server
	end

	-- Um jogador: instância, personagem e remotes.
	function server.join(userId, name)
		local player = wrap(s, roblox.Instance.new("Folder"))
		player.Name = name or `Player{userId}`
		player._props.UserId = userId
		player._props.Kick = function(_, reason)
			player._attrs.Kicked = reason
			server.leave(player)
		end
		player._props.DisplayName = player.Name
		local gui = wrap(s, roblox.Instance.new("Folder"))
		gui.Name = "PlayerGui"
		gui.Parent = player
		player.Parent = Players
		Players.PlayerAdded:Fire(player)
		return player
	end
	function server.leave(player)
		if player._parent then
			Players.PlayerRemoving:Fire(player)
			player.Parent = nil
		end
	end
	function server.spawnCharacter(player, position)
		local character = wrap(s, roblox.Instance.new("Model"))
		local humanoid = wrap(s, roblox.Instance.new("Humanoid"))
		humanoid._props.WalkSpeed = 16
		humanoid.Parent = character
		local root = wrap(s, roblox.Instance.new("Part"))
		root.Name = "HumanoidRootPart"
		root._props.Position = position or roblox.Vector3.new(0, 3, 30)
		root._props.CFrame = roblox.CFrame.new(root._props.Position)
		root.Parent = character
		player._props.Character = character
		player.CharacterAdded:Fire(character)
		return humanoid, root
	end
	function server.fire(remote, player, ...)
		services.ReplicatedStorage.Remotes[remote].OnServerEvent:Fire(player, ...)
	end
	function server.shutdown()
		local running = #server.closeHandlers
		local started = s.now
		for _, f in server.closeHandlers do
			s.task.spawn(function()
				f()
				running -= 1
			end)
		end
		while running > 0 and s.now - started < 30 do
			s.advance(0.1)
		end
		return s.now - started
	end

	-- Cliente: roda o LocalScript de verdade contra as telas de verdade, ligado a este servidor.
	function server.startClient(player)
		local gui = player.PlayerGui
		for _, screen in services.StarterGui:GetChildren() do
			screen:Clone().Parent = gui
		end
		Players._props.LocalPlayer = player
		for _, remote in services.ReplicatedStorage.Remotes:GetChildren() do
			remote._props.FireServer = function(_, ...)
				remote.OnServerEvent:Fire(player, ...)
			end
		end
		s.task.spawn(run, services.StarterPlayer.StarterPlayerScripts.Client)
		s.task.spawn(function()
			while true do
				s.task.wait(0.05)
				services.RunService.RenderStepped:Fire(0.05)
			end
		end)
		return gui
	end
	return server
end

-- Só a economia, para as contas de balanceamento.
function Sim.economy()
	local server = Sim.newServer(Sim.newCloud())
	local shared = server.services.ReplicatedStorage.Shared
	return server.require(shared.Core.Economy), server.require(shared.Config)
end

Sim.Vector2 = roblox.Vector2
Sim.Vector3 = roblox.Vector3
return Sim
