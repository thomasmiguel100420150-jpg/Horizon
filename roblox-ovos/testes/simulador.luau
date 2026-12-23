-- Um "Roblox de mentira" pra rodar os scripts do .rbxlx fora do Studio.
-- Cada propriedade é gravada numa Instance de verdade do lune, então nome ou tipo errado dá erro.
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local roblox = require("@lune/roblox")
local tarefa = require("@lune/task")
-- O tempo do teste corre 5x mais rápido que o de verdade
local PRESSA = 5
local relogio = os.clock
local hora = os.time
local task = {
	wait = function(t) return tarefa.wait((t or 0) / PRESSA) * PRESSA end,
	spawn = tarefa.spawn,
	delay = function(t, ...) return tarefa.delay(t / PRESSA, ...) end,
}
local os = { clock = function() return relogio() * PRESSA end, time = function() return hora() end }

local S = { task = task, os = os, erros = {}, avisos = {} }
local embrulho = {} -- metatable
local real = setmetatable({}, { __mode = "k" })
local dados = setmetatable({}, { __mode = "k" })

function S.sinal()
	local s = { lista = {} }
	function s:Connect(f)
		local c = { ativa = true }
		function c:Disconnect() c.ativa = false end
		table.insert(s.lista, { c, f })
		return c
	end
	function s:Once(f)
		local c
		c = s:Connect(function(...) c:Disconnect() f(...) end)
		return c
	end
	function s:Fire(...)
		for _, par in table.clone(s.lista) do
			if par[1].ativa then
				local args = table.pack(...)
				task.spawn(function()
					local ok, e = xpcall(function() par[2](table.unpack(args, 1, args.n)) end, function(m) return tostring(m) .. "\n" .. debug.traceback() end)
					if not ok then table.insert(S.erros, e) print("ERRO", e) end
				end)
			end
		end
	end
	return s
end

local function sinal(inst, nome)
	local d = dados[inst]
	d.sinais[nome] = d.sinais[nome] or S.sinal()
	return d.sinais[nome]
end
S.pegarSinal = sinal

local EVENTOS = {}
for n in string.gmatch("Triggered MouseClick OnServerEvent OnClientEvent PlayerAdded PlayerRemoving CharacterAdded ChildAdded Activated Deactivated Unequipped Destroying InputBegan InputEnded InputChanged Heartbeat RenderStepped PromptTriggered PromptShown Died PromptGamePassPurchaseFinished PromptProductPurchaseFinished", "%a+") do EVENTOS[n] = true end

local function novo(r)
	local w = setmetatable({}, embrulho)
	real[w] = r
	dados[w] = { filhos = {}, sinais = {}, refs = {}, extra = {}, classe = r.ClassName }
	return w
end
S.novo = novo

function S.importar(r, pai)
	local w = novo(r)
	for _, f in r:GetChildren() do S.importar(f, w) end
	dados[w].pai = pai
	if pai then table.insert(dados[pai].filhos, w) end
	return w
end

local function descendentes(w, saida)
	for _, f in dados[w].filhos do table.insert(saida, f) descendentes(f, saida) end
	return saida
end

local M = {}
S.metodos = M
function M:IsA(c) return if dados[self].classeFalsa then dados[self].classeFalsa[c] == true else real[self]:IsA(c) end
function M:GetChildren() return table.clone(dados[self].filhos) end
function M:GetDescendants() return descendentes(self, {}) end
function M:FindFirstChild(n) for _, f in dados[self].filhos do if f.Name == n then return f end end return nil end
function M:FindFirstChildOfClass(c) for _, f in dados[self].filhos do if f.ClassName == c then return f end end return nil end
function M:FindFirstAncestorOfClass(c) local p = dados[self].pai while p do if p.ClassName == c then return p end p = dados[p].pai end return nil end
function M:WaitForChild(n, t)
	local fim = os.clock() + (t or 4)
	repeat
		local f = self:FindFirstChild(n)
		if f then return f end
		task.wait(0.02)
	until os.clock() > fim
	if t then return nil end
	error("WaitForChild esperou pra sempre: " .. self.Name .. "." .. n, 2)
end
function M:Destroy()
	if dados[self].morta then return end
	sinal(self, "Destroying"):Fire()
	self.Parent = nil
	dados[self].morta = true
	for _, f in table.clone(dados[self].filhos) do f:Destroy() end
end
function M:Clone()
	local mapa = {}
	local function copiar(w)
		local r = roblox.Instance.new(w.ClassName)
		local n = novo(real[w]:Clone())
		r:Destroy()
		mapa[w] = n
		if w.ClassName == "Model" then local _ = w.PrimaryPart end -- resolve a referência antes de copiar
		for _, f in dados[w].filhos do
			local c = copiar(f)
			dados[c].pai = n
			table.insert(dados[n].filhos, c)
		end
		return n
	end
	local n = copiar(self)
	for a, b in mapa do for k, v in dados[a].refs do dados[b].refs[k] = mapa[v] or v end end
	return n
end
function M:GetAttribute(n) return if dados[self].atributos and dados[self].atributos[n] ~= nil then dados[self].atributos[n] else real[self]:GetAttribute(n) end
function M:SetAttribute(n, v)
	dados[self].atributos = dados[self].atributos or {}
	local antes = self:GetAttribute(n)
	dados[self].atributos[n] = v
	real[self]:SetAttribute(n, v)
	if antes ~= v then sinal(self, "@" .. n):Fire() end
end
function M:GetAttributeChangedSignal(n) return sinal(self, "@" .. n) end
function M:GetPropertyChangedSignal(n) return sinal(self, "#" .. n) end
function M:GetPivot() local p = if self:IsA("BasePart") then self else self.PrimaryPart or self:FindFirstChildOfClass("Part") return p.CFrame end
function M:PivotTo(cf)
	local antes = self:GetPivot()
	local function mover(p) p.CFrame = cf * (antes:Inverse() * p.CFrame) end
	if self:IsA("BasePart") then mover(self) end
	for _, p in self:GetDescendants() do if p:IsA("BasePart") then mover(p) end end
end

embrulho.__index = function(w, k)
	local d = dados[w]
	if k == "Parent" then return d.pai end
	if d.extra[k] ~= nil then return d.extra[k] end
	if M[k] then return M[k] end
	if EVENTOS[k] then return sinal(w, k) end
	if d.refs[k] ~= nil then return d.refs[k] end
	if k == "Position" and real[w]:IsA("BasePart") then return real[w].CFrame.Position end
	local ok, v = pcall(function() return real[w][k] end)
	if ok and v ~= nil and typeof(v) ~= "Instance" then return v end
	if ok and typeof(v) == "Instance" then
		for _, f in descendentes(w, {}) do if real[f] == v then d.refs[k] = f return f end end
	end
	local filho = M.FindFirstChild(w, k)
	if filho then return filho end
	if ok then return nil end
	error(`{k} não existe em {d.classe} "{real[w].Name}"`, 2)
end
embrulho.__newindex = function(w, k, v)
	local d = dados[w]
	if k == "Position" and real[w]:IsA("BasePart") then real[w].CFrame = real[w].CFrame.Rotation + v return end
	if k == "Parent" then
		assert(not d.morta or v == nil, "Parent travado: objeto já destruído")
		if d.pai then
			local irmaos = dados[d.pai].filhos
			table.remove(irmaos, table.find(irmaos, w) :: number)
		end
		d.pai = v
		if v then
			table.insert(dados[v].filhos, w)
			sinal(v, "ChildAdded"):Fire(w)
		end
		return
	end
	if d.extra[k] ~= nil or (S.livres[d.classe] and S.livres[d.classe][k]) then
		d.extra[k] = v
		sinal(w, "#" .. k):Fire()
		return
	end
	if getmetatable(v :: any) == embrulho then
		d.refs[k] = v
		return
	end
	if v == nil then d.refs[k] = nil return end
	local ok, e = pcall(function() real[w][k] = v end)
	if not ok then error(`{d.classe}.{k} = {typeof(v)}: {e}`, 2) end
end
embrulho.__tostring = function(w) return real[w].Name end
S.livres = {
	Part = { AssemblyLinearVelocity = true, AssemblyAngularVelocity = true }, Seat = { Occupant = true },
	Humanoid = { Health = true, Sit = true, SeatPart = true }, UserInputService = { MouseBehavior = true }, MarketplaceService = { ProcessReceipt = true },
	ScrollingFrame = {},
}
S.dados, S.real = dados, real

local I = {}
function I.new(classe) return novo(roblox.Instance.new(classe)) end
S.Instance = I

function S.ambiente(jogo, script, extras)
	local env = {}
	for k, v in roblox :: any do if k ~= "Instance" then env[k] = v end end
	-- WeldConstraint etc. não precisam: só o que os scripts usam
	env.Instance = I
	env.os = os
	env.RaycastParams = { new = function() return {} end }
	env.TweenInfo = { new = function(...) return { ... } end }
	env.Random = { new = function()
		return {
			NextNumber = function(_, a, b) a = a or 0 b = b or 1 return a + (b - a) * math.random() end,
			NextInteger = function(_, a, b) return math.random(a, b) end,
		}
	end }
	env.game = jogo
	env.workspace = jogo:GetService("Workspace")
	env.script = script
	local function seguro(f)
		if type(f) ~= "function" then return f end
		return function(...)
			local a = table.pack(...)
			local ok, e = xpcall(function() f(table.unpack(a, 1, a.n)) end, function(m) return tostring(m) .. "\n" .. debug.traceback() end)
			if not ok then table.insert(S.erros, e) print("ERRO", e) end
		end
	end
	env.task = { wait = task.wait, spawn = function(f, ...) return task.spawn(seguro(f), ...) end, delay = function(t, f, ...) return task.delay(t, seguro(f), ...) end }
	env.typeof = function(v) return if getmetatable(v) == embrulho then "Instance" else typeof(v) end
	env.warn = function(...) table.insert(S.avisos, table.concat({ ... }, " ")) end
	env.require = function(m)
		local d = dados[m]
		local chave = if extras and extras.lado then "ret" .. extras.lado else "ret"
		if d.extra[chave] == nil then
			d.extra[chave] = luau.load(m.Source, { debugName = m.Name, environment = S.ambiente(jogo, m, extras) })()
		end
		return d.extra[chave]
	end
	for k, v in extras or {} do env[k] = v end
	return env
end
function S.rodar(jogo, script, extras)
	task.spawn(function()
		local ok, e = xpcall(luau.load(script.Source, { debugName = script.Name, environment = S.ambiente(jogo, script, extras) }), function(m) return tostring(m) .. "\n" .. debug.traceback() end)
		if not ok then table.insert(S.erros, e) print("ERRO", e) end
	end)
end
return S
