--!strict
-- Esculpe as colinas com a mesma função de altura que posicionou as casas.
local Workspace = game:GetService("Workspace")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Layout = require(Shared.Layout)
local Height = require(Shared.Core.Height)(Layout)

local TerrainBuilder = {}
local MATERIAL = { Grass = Enum.Material.Grass, Ground = Enum.Material.Ground, Asphalt = Enum.Material.Asphalt } :: { [string]: Enum.Material }
local CHUNK, RES, Y0, NY = 128, 4, -28, 26

function TerrainBuilder.build()
	local terrain = Workspace.Terrain
	terrain:Clear()
	terrain:SetMaterialColor(Enum.Material.Grass, Color3.fromRGB(92, 116, 58))
	terrain:SetMaterialColor(Enum.Material.Ground, Color3.fromRGB(116, 94, 68))
	local half, n = Config.TerrainHalf, CHUNK / RES
	for cx = -half, half - CHUNK, CHUNK do
		for cz = -half, half - CHUNK, CHUNK do
			local mats, occs = table.create(n), table.create(n)
			for i = 1, n do
				mats[i], occs[i] = table.create(NY), table.create(NY)
				for j = 1, NY do
					mats[i][j], occs[i][j] = table.create(n), table.create(n)
				end
				for k = 1, n do
					local x, z = cx + (i - 0.5) * RES, cz + (k - 0.5) * RES
					local h = Height.at(x, z)
					local top = MATERIAL[Height.surface(x, z)]
					for j = 1, NY do
						local occ = math.clamp((h - (Y0 + (j - 1) * RES)) / RES, 0, 1)
						mats[i][j][k] = if occ > 0 then top else Enum.Material.Air
						occs[i][j][k] = occ
					end
				end
			end
			local region = Region3.new(Vector3.new(cx, Y0, cz), Vector3.new(cx + CHUNK, Y0 + NY * RES, cz + CHUNK))
			terrain:WriteVoxels(region, RES, mats, occs)
			task.wait()
		end
	end
end

return TerrainBuilder
