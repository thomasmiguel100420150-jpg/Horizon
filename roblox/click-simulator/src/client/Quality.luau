--!strict
-- Modo leve: troca as copas detalhadas por simples e desliga sombras e brilho. Tudo só neste aparelho.
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Quality = {}
Quality.light = false
Quality.changed = nil :: (() -> ())?

local map: Instance, full: Instance, lite: Instance

function Quality.phone(): boolean
	return UserInputService.TouchEnabled and (Workspace.CurrentCamera :: Camera).ViewportSize.Y < 600
end

function Quality.set(light: boolean)
	Quality.light = light
	full.Parent = if light then nil else map
	lite.Parent = if light then map else nil
	Lighting.GlobalShadows = not light;
	(Lighting:WaitForChild("Bloom") :: BloomEffect).Enabled = not light
	if Quality.changed then
		Quality.changed()
	end
end

-- Tela de toque (celular ou tablet) já começa no modo leve; dá para trocar nos Ajustes.
function Quality.start()
	map = Workspace:WaitForChild("Map")
	full, lite = map:WaitForChild("Full"), ReplicatedStorage:WaitForChild("MapLite")
	Quality.set(UserInputService.TouchEnabled)
end

return Quality
