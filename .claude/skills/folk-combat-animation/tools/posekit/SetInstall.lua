-- Installs a set packed by setpipe.py. Edit only: TAG = "<tag>" return loadstring(game:GetObjects("rbxasset://_swordtmp/SetInstall<tag>.rbxm")[1].Source)()
-- Checks every file's checksum, puts in the Keys + set module + weapon, rebuilds the clip chain in the background. Progress: ServerStorage attribute SetInstall ("ok ..." / "FAILED ...").
local SS, RS, TAG = game.ServerStorage, game.ReplicatedStorage, TAG
assert(not game:GetService("RunService"):IsRunning(), "Studio is in Play: stop it first")
local function read(n) return game:GetObjects("rbxasset://_swordtmp/" .. n .. TAG .. ".rbxm")[1].Source end
local man = loadstring(read("SetManifest"))()
local src = {}
for n, want in man.files do
	local s, h = read(n), 0
	for i = 1, #s do h = (h * 31 + s:byte(i)) % 1000000007 end
	assert(#s == want[1] and h == want[2], n .. " arrived damaged")
	assert(loadstring(s), n .. " does not compile")
	src[n] = s
end
local function put(parent, n)
	local m = parent:FindFirstChild(n) or Instance.new("ModuleScript")
	m.Name = n m.Source = src[n] m.Parent = parent
end
for n in man.files do if n:match("^Keys%d") then put(SS.SlashAuthor, n) elseif n:match("^Set_") then put(RS.SwordSets, n) end end
-- the weapon: every part welded to Handle; a second blade = Handle2 + parts named L_*, welded to that one (SwordServer hangs it on the left arm)
local w = loadstring(src[man.set .. "Parts"])()
local model = Instance.new("Model") model.Name = man.set
local handle, left
for _, p in w.parts do
	local b = Instance.new(p[2] == "Wedge" and "WedgePart" or "Part")
	if p[2] == "Ball" or p[2] == "Cylinder" then b.Shape = Enum.PartType[p[2]] end
	b.Name, b.Size, b.CFrame, b.Color, b.Material = p[1], Vector3.new(unpack(p[3])), CFrame.new(unpack(p[4])), Color3.fromRGB(unpack(p[5])), Enum.Material[p[6]]
	b.Anchored, b.CanCollide, b.CanQuery, b.CanTouch, b.Massless = false, false, false, false, true
	b.TopSurface, b.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	b.Parent = model
	if p[1] == "Handle" then handle = b b.Name = "Grip" elseif p[1] == "Handle2" then left = b b.Name = "L_Grip" end
	if p[1] == "Handle2" or p[1]:match("^L_") then b.CFrame = CFrame.new(-3, 0, 0) * b.CFrame end
	if p[1]:match("^S_") then b.CFrame = CFrame.new(3, 0, 0) * b.CFrame end -- the saya (katana): its own origin, its own motor on the Torso
end
assert(handle, "the weapon has no Handle")
-- the motor drives "Handle", and the clips are written for the weapon's own origin, upright. The visible grip is a cylinder lying on its side: hung on that, the weapon floats 90 degrees off in front of him
local function origin(name, at)
	local b = Instance.new("Part")
	b.Name, b.Size, b.CFrame, b.Transparency, b.CastShadow = name, Vector3.one * 0.2, at, 1, false
	b.Anchored, b.CanCollide, b.CanQuery, b.CanTouch, b.Massless = false, false, false, false, true
	b.Parent = model
	return b
end
handle = origin("Handle", CFrame.new())
left = left and origin("Handle2", CFrame.new(-3, 0, 0))
local saya = w.saya and origin("Saya", CFrame.new(3, 0, 0))
for _, b in model:GetChildren() do if b ~= handle and b ~= left and b ~= saya then local c = Instance.new("WeldConstraint") c.Part0, c.Part1, c.Parent = b.Name:match("^S_") and saya or b.Name:match("^L_") and left or handle, b, b end end
if saya then model:SetAttribute("SayaC0", CFrame.new(unpack(w.saya))) end -- its rest on the Torso (SwordServer, SlashAuthor)
model.PrimaryPart = handle
model:SetAttribute("BladeLength", w.blade) model:SetAttribute("FxSpan", w.span)
local old = RS.SwordWeapons:FindFirstChild(man.set) if old then old:Destroy() end
model.Parent = RS.SwordWeapons
-- the clips
SS:SetAttribute("SetInstall", "building")
task.spawn(function()
	local tmp
	local ok, err = pcall(function()
		local function author(n, f) tmp = SS[n]:Clone() tmp.Name = n .. "_tmp" tmp.Parent = SS SS:SetAttribute("SetInstall", n) f(require(tmp)) tmp:Destroy() tmp = nil task.wait() end
		author("SlashAuthor", function(A) A.build() RS.SlashPaths.Source = A.paths() end)
		author("BowAxeAuthor", function(A) A.build() end)
		author("HitAuthor", function(A) A.build() end)
		author("ParkourAuthor", function(A) A.build() end)
		for _, c in man.clips do assert(RS.SwordAnims:FindFirstChild(c), "no clip " .. c) end
		local def = require(RS.SwordSets["Set_" .. man.set]:Clone())
		for i, mv in def.moves do assert(RS.SwordAnims[mv.clip]:GetAttribute("HitTime"), mv.clip .. " has no HitTime") assert(RS.SlashPaths.Source:find("[" .. def.row.first + i - 1 .. "] =", 1, true), mv.clip .. " has no slash path") end
	end)
	if tmp then tmp:Destroy() end
	SS:SetAttribute("SetInstall", ok and "ok " .. man.set .. ", " .. #man.clips .. " clips" or "FAILED " .. tostring(err))
end)
return "installing " .. man.set
