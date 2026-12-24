--!strict
-- Leitura do que o servidor publicou nos atributos do jogador.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Economy = require(ReplicatedStorage.Shared.Core.Economy)
local ScreenMotion = require(ReplicatedStorage.Shared.Toybox.ScreenMotion)

local State = {}
State.player = Players.LocalPlayer

function State.number(name: string): number
	return (State.player:GetAttribute(name) :: number?) or 0
end

-- Multiplicador passageiro (evento ou poder do Admin).
function State.boost(): number
	return math.max(State.number("Boost"), 1)
end

function State.setting(key: string): boolean
	return State.player:GetAttribute("Setting" .. key) ~= false
end

function State.loaded(): boolean
	return State.player:GetAttribute("Loaded") == true
end

function State.inTraining(): boolean
	return State.player:GetAttribute("InTraining") == true
end

-- Quanto falta para o rebirth, de 0 a 1, e o valor exigido.
function State.rebirthGoal(): (number, number)
	local need = Economy.rebirthRequirement(State.number("Rebirths"))
	return math.clamp(State.number("Coins") / need, 0, 1), need
end

-- Pinta um botão com a mesma correção de cor que o kit aplica no resto da tela. Só mexe se mudou.
local graded: { [ColorSequence]: ColorSequence } = {}
local painted: { [Instance]: ColorSequence } = {}
function State.paint(button: any, colors: ColorSequence)
	if painted[button] == colors then
		return
	end
	painted[button] = colors
	if not graded[colors] then
		local keypoints = {}
		for _, point in colors.Keypoints do
			table.insert(keypoints, ColorSequenceKeypoint.new(point.Time, ScreenMotion.gradeColor(point.Value)))
		end
		graded[colors] = ColorSequence.new(keypoints)
	end
	button:FindFirstChildOfClass("UIGradient").Color = graded[colors]
end

function State.fill(bar: any, ratio: number)
	bar.Fill.Visible = ratio > 0.01
	bar.Fill.Size = UDim2.fromScale(ratio, 1)
end

return State
