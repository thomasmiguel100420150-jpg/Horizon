-- lune run tests/place.luau : abre o .rbxlx final e confere se o que os scripts procuram existe mesmo
local fs, R = require("@lune/fs"), require("@lune/roblox")
local g = R.deserializePlace(fs.readFile("Level94.rbxlx"))
local ws, rs = g:GetService("Workspace"), g:GetService("ReplicatedStorage")
local n = {}
local parts = 0
for _, d in ws.Mapa:GetDescendants() do
	if d:IsA("BasePart") then parts += 1; assert(d.Anchored, d.Name .. " solto") end
	for _, t in d:GetTags() do n[t] = (n[t] or 0) + 1 end
	if d:HasTag("Porta") then assert(typeof(d:GetAttribute("Dobradica")) == "CFrame" and d:FindFirstChildOfClass("ProximityPrompt")) end
	if d:HasTag("CordaChave") then assert(d.Parent:GetAttribute("Id") and d.Parent.PrimaryPart == d) end
end
assert(n.Porta == 28 and n.CordaChave == 6 and n.Rei == 1)
local a = rs.Assets.Animacao
local motors, limbs = 0, {}
local joined = {}
for _, d in a:GetDescendants() do
	if d.ClassName == "Motor6D" then
		motors += 1; limbs[d.Name] = true; table.insert(joined, d.Part1)
		local e = (d.Part0.CFrame * d.C0).Position - (d.Part1.CFrame * d.C1).Position
		assert(e.Magnitude < 1e-3, "junta " .. d.Name)
	end
end
for _, d in a:GetDescendants() do if d:IsA("BasePart") and d ~= a.PrimaryPart then assert(table.find(joined, d) and not d.Anchored, d.Name) end end
for _, k in { "Corpo", "Cabeca", "BracoE", "BracoD", "PernaE", "PernaD" } do assert(limbs[k], k) end
assert(ws.Mapa:FindFirstChild("Rei", true):FindFirstChild("Cabeca") and ws.Mapa.Inicio)
assert(g:GetService("Players").CharacterAutoLoads == false)
print("ok place:", parts, "partes,", motors, "juntas,", g:GetService("Lighting").Technology, n)
