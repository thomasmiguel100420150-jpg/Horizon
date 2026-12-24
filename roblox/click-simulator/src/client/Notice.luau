--!strict
-- Faixa de aviso por cima de tudo, até das janelas abertas. Um aviso de cada vez.
local Workspace = game:GetService("Workspace")

local Motion = require(game:GetService("ReplicatedStorage").Shared.Toybox.ScreenMotion)
local play = require(script.Parent.Sounds)

local SECONDS = 6
local queue: { string } = {}
local running = false

local Notice = {}

function Notice.show(gui: any, text: string)
	table.insert(queue, text)
	if running then
		return
	end
	running = true
	local holder = gui.Holder
	local scale = Motion.scaler(holder.Banner)
	while queue[1] do
		local viewport = (Workspace.CurrentCamera :: Camera).ViewportSize
		local fit = math.clamp(math.min(viewport.Y / 800, viewport.X / 1000), 0.55, 1.4)
		holder.Fit.Scale = fit
		holder.Position = UDim2.new(0.5, 0, 0, 228 * fit) -- logo abaixo do bloco de moedas
		holder.Banner.Label.Text = table.remove(queue, 1)
		holder.Visible = true
		play("Buy")
		if not Motion.reduced() then
			scale.Scale = 0.5
			Motion.tw(scale, 0.3, { Scale = 1 }, Enum.EasingStyle.Back)
		end
		task.wait(SECONDS)
		holder.Visible = false
		task.wait(0.2)
	end
	running = false
end

return Notice
