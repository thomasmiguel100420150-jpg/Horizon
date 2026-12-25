--!strict
-- Luz, clima, luzes noturnas, caixinha de música e os membros das Animações.
local CollectionService = game:GetService("CollectionService")
local Lighting = game:GetService("Lighting")
local SoundService = game:GetService("SoundService")
local Workspace = game:GetService("Workspace")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Layout = require(Shared.Layout)
local DayCycle = require(Shared.Core.DayCycle)
local Sounds = require(script.Parent.Sounds)

local World = { Night = 0, Phase = "Dia" }
local rgb = Color3.fromRGB
local lampsOn: boolean? = nil
local wind: Sound?
local windEq: EqualizerSoundEffect?

local function mix(a: Color3, b: Color3, k: number): Color3
	return a:Lerp(b, k)
end

function World.light(position: Vector3)
	local start = Workspace:GetAttribute("CicloInicio")
	if typeof(start) ~= "number" then
		return
	end
	local clock, phase, night = DayCycle.sample(Config.Cycle, Workspace:GetServerTimeNow() - start)
	World.Night, World.Phase = night, phase
	Lighting.ClockTime = clock
	Lighting.Brightness = 2.6 - 2.1 * night
	Lighting.Ambient = mix(rgb(42, 42, 46), rgb(9, 10, 15), night)
	Lighting.OutdoorAmbient = mix(rgb(108, 113, 122), rgb(18, 22, 34), night)
	Lighting.ExposureCompensation = -0.05 + 0.15 * night
	local air = Lighting:FindFirstChildOfClass("Atmosphere")
	if air then
		air.Density = 0.34 + 0.1 * night
		air.Haze = 1.6 + 0.6 * night
		air.Color = mix(rgb(209, 219, 219), rgb(34, 40, 56), night)
		air.Decay = mix(rgb(140, 153, 158), rgb(12, 14, 22), night)
	end
	local cc = Lighting:FindFirstChildOfClass("ColorCorrectionEffect")
	if cc then
		cc.Saturation = -0.08 - 0.32 * night
		cc.Contrast = 0.08 + 0.08 * night
	end

	local on = night > 0.45
	if on ~= lampsOn then
		lampsOn = on
		for _, p in CollectionService:GetTagged("LuzNoturna") do
			if p:IsA("BasePart") then
				p.Material = if on then Enum.Material.Neon else Enum.Material.Glass
				local l = p:FindFirstChildOfClass("PointLight")
				if l then
					l.Enabled = on
				end
			end
		end
	end

	-- vento: abafa dentro de casa
	if not wind then
		local made = Sounds.make("Vento", SoundService, 0, true)
		local e = Instance.new("EqualizerSoundEffect")
		e.HighGain, e.MidGain = -14, -6
		e.Parent = made
		made:Play()
		wind, windEq = made, e
	end
	local w = wind
	local inside = Layout.insideHouse(position.X, position.Z) ~= nil
	if w then
		w.PlaybackSpeed = 0.42 + 0.05 * math.sin(os.clock() * 0.23)
		local goal = (0.09 + 0.05 * math.sin(os.clock() * 0.31)) * (if inside then 0.35 else 1)
		w.Volume += (goal - w.Volume) * 0.15
	end
	if windEq then
		windEq.HighGain = if inside then -40 else -14
	end
	World.ambience(inside)
end

-- laços de ambiente e portas; só começam depois que o arquivo foi aprovado
local crickets: Sound?
local fountain: Sound?
function World.ambience(inside: boolean)
	if not crickets and Sounds.Ready.Grilos then
		local s = Sounds.make("Grilos", SoundService, 0, true)
		s:Play()
		crickets = s
	end
	local c = crickets
	if c then
		c.Volume += (0.16 * World.Night * (if inside then 0.35 else 1) - c.Volume) * 0.1
	end
	if not fountain and Sounds.Ready.Fonte then
		local water = CollectionService:GetTagged("Fonte")[1]
		if water then
			local s = Sounds.make("Fonte", water, 0.45, true)
			s.RollOffMaxDistance = 90
			s:Play()
			fountain = s
		end
	end
end

function World.watchDoors()
	for _, leaf in CollectionService:GetTagged("Porta") do
		leaf:GetAttributeChangedSignal("Aberta"):Connect(function()
			Sounds.play("Porta", 0.5, 0.92 + math.random() * 0.16, leaf)
		end)
	end
end

-- TV chiando e poste piscando de vez em quando
function World.flicker()
	for _, s in CollectionService:GetTagged("TelaTV") do
		if s:IsA("BasePart") then
			local v = 120 + math.random(0, 90)
			s.Color = rgb(v, v + 12, v + 20)
			local l = s:FindFirstChildOfClass("SurfaceLight")
			if l then
				l.Brightness = 1 + math.random()
			end
		end
	end
end

-- valsa original de caixinha de música, desacelerando como corda no fim
local TUNE = { 0, 7, 7, 4, 7, 7, 5, 9, 9, 2, 5, 5, -1, 5, 5, 0, 4, 4, 0, 7, 12, 11, 7, 2, 0 }
function World.musicBox(slow: number)
	task.spawn(function()
		for i, n in TUNE do
			Sounds.play("Nota", 0.12, 2 ^ (n / 12) * (0.9 - slow * 0.25 * i / #TUNE))
			task.wait(0.34 + slow * 0.5 * (i / #TUNE) ^ 2)
		end
	end)
end

-- stop-motion: as poses mudam só a cada quadro de 1/12 s
type Joints = { [string]: { motor: Motor6D, c0: CFrame } }
local rigs: { [Model]: Joints } = setmetatable({}, { __mode = "k" }) :: any
local frame = 0
function World.animate(cameraPos: Vector3): number
	frame += 1
	local nearest = math.huge
	local folder = Workspace:FindFirstChild("Animacoes")
	if not folder then
		return nearest
	end
	for i, m in folder:GetChildren() do
		local root = m:IsA("Model") and m.PrimaryPart
		if m:IsA("Model") and root then
			local rig: Joints = rigs[m] or {}
			if not rigs[m] then
				for _, d in m:GetDescendants() do
					if d:IsA("Motor6D") then
						rig[d.Name] = { motor = d, c0 = d.C0 }
					end
				end
				rigs[m] = rig
			end
			local dist = (root.Position - cameraPos).Magnitude
			nearest = math.min(nearest, dist)
			if dist < 260 then
				local hunt = m:GetAttribute("Cacando") == true
				local swing = math.sin(frame * (if hunt then 1.05 else 0.55) + i)
				local jitter = (math.random() - 0.5) * 0.09
				local function pose(name: string, cf: CFrame)
					local j = rig[name]
					if j then
						j.motor.C0 = CFrame.new(j.c0.Position) * cf * j.c0.Rotation
					end
				end
				pose("PernaE", CFrame.Angles(swing * 0.75, 0, 0))
				pose("PernaD", CFrame.Angles(-swing * 0.75, 0, 0))
				if hunt then
					pose("BracoE", CFrame.Angles(1.45 + jitter, 0, 0.1))
					pose("BracoD", CFrame.Angles(1.45 - jitter, 0, -0.1))
				else
					pose("BracoE", CFrame.Angles(-swing * 0.6, 0, 0))
					pose("BracoD", CFrame.Angles(swing * 0.6, 0, 0))
				end
				pose("Corpo", CFrame.new(0, math.abs(swing) * 0.22, 0) * CFrame.Angles(if hunt then -0.16 else 0, 0, swing * 0.07))
				pose("Cabeca", CFrame.Angles(0, jitter, -swing * 0.16 + jitter))
				if frame % (if hunt then 4 else 7) == 0 then
					Sounds.play("Grave", if hunt then 0.5 else 0.22, 1.5 + math.random() * 0.2, root)
				end
			end
		end
	end
	return nearest
end

function World.spinKeys(dt: number)
	local owner = game:GetService("Players").LocalPlayer
	for _, stem in CollectionService:GetTagged("CordaChave") do
		local m = stem.Parent
		if m and m:IsA("Model") then
			local taken = owner:GetAttribute(`Corda{m:GetAttribute("Id")}`) == true
			for _, d in m:GetDescendants() do
				if d:IsA("BasePart") then
					d.LocalTransparencyModifier = if taken then 1 else 0
				elseif d:IsA("ProximityPrompt") then
					d.Enabled = not taken
				elseif d:IsA("Light") then
					d.Enabled = not taken
				end
			end
			if not taken then
				m:PivotTo(m:GetPivot() * CFrame.fromAxisAngle(m:GetPivot():VectorToObjectSpace(Vector3.yAxis), dt * 1.2))
			end
		end
	end
end

return World
