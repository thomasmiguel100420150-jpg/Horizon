--!strict
-- O mapa vivo: moedas girando e as áreas que abrem a janela certa quando você entra.
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local Motion = require(game:GetService("ReplicatedStorage").Shared.Toybox.ScreenMotion)
local State = require(script.Parent.State)

local SPIN = 2 -- radianos por segundo

local World = {}

local function inside(zone: BasePart, point: Vector3): boolean
	local offset, half = point - zone.Position, zone.Size / 2
	return math.abs(offset.X) <= half.X and math.abs(offset.Y) <= half.Y and math.abs(offset.Z) <= half.Z
end

function World.start(playerGui: Instance, open: (string) -> ())
	local map = Workspace:WaitForChild("Map")

	local coins: { { part: BasePart, base: CFrame, turn: CFrame } } = {}
	for _, part in map:WaitForChild("Coins"):GetChildren() do
		if part:IsA("BasePart") then
			local base = CFrame.new(part.Position)
			table.insert(coins, { part = part, base = base, turn = base:Inverse() * part.CFrame })
		end
	end
	RunService.RenderStepped:Connect(function()
		if not Motion.reduced() then
			local spin = CFrame.Angles(0, os.clock() * SPIN % (2 * math.pi), 0)
			for _, coin in coins do
				coin.part.CFrame = coin.base * spin * coin.turn
			end
		end
	end)

	-- Abre só ao entrar: fechou a janela, ela não volta enquanto você não sair e entrar de novo.
	local zones: { [string]: any } = { Shop = map:WaitForChild("ShopZone"), Rebirth = map:WaitForChild("RebirthZone") }
	local current: string? = nil
	task.spawn(function()
		while true do
			task.wait(0.2)
			local character = State.player.Character
			local root = character and character:FindFirstChild("HumanoidRootPart")
			local now: string? = nil
			if root and root:IsA("BasePart") then
				for name, zone in zones do
					if inside(zone, root.Position) then
						now = name
					end
				end
			end
			if now and now ~= current and State.loaded() and playerGui:GetAttribute("MenuOpen") ~= true then
				open(now)
			end
			current = now
		end
	end)
end

return World
