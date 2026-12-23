-- Gives every R6 character the SwordMotor the clips drive, with a placeholder blade. Script in ServerScriptService.
game.Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function(char)
		local arm = char:WaitForChild("Right Arm")
		local blade = Instance.new("Part")
		blade.Name, blade.Size, blade.Massless, blade.CanCollide = "Handle", Vector3.new(0.2, 1, 0.35), true, false
		local edge = Instance.new("Part") -- the blade runs along the Handle's +Y
		edge.Size, edge.Massless, edge.CanCollide, edge.Material = Vector3.new(0.1, 3.8, 0.45), true, false, Enum.Material.Metal
		edge.CFrame = blade.CFrame * CFrame.new(0, 2.4, 0)
		edge.Parent = blade
		local weld = Instance.new("WeldConstraint") weld.Part0, weld.Part1, weld.Parent = blade, edge, blade
		local motor = Instance.new("Motor6D")
		motor.Name, motor.Part0, motor.Part1 = "SwordMotor", arm, blade
		motor.C0 = CFrame.new(0, -0.9, 0) * CFrame.Angles(-math.pi / 2, 0, 0)
		blade.Parent = char
		motor.Parent = arm
	end)
end)
