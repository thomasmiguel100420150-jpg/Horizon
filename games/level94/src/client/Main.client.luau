--!strict
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local TweenService = game:GetService("TweenService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared.Config)
local Layout = require(Shared.Layout)
local Net = require(Shared.Net)
local Sounds = require(script.Parent.Sounds)
local Hud = require(script.Parent.Hud)
local World = require(script.Parent.World)
local CameraRig = require(script.Parent.CameraRig)
local Flashlight = require(script.Parent.Flashlight)

local player = Players.LocalPlayer
local BLACK, WHITE = Color3.new(), Color3.new(1, 1, 1)
print("[Level94] cliente", Config.Build)

Sounds.load()
Hud.start()
Hud.card("LEVEL 94\nMOTION")
CameraRig.start()
World.watchDoors()
Flashlight.start()
pcall(function()
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Backpack, false)
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.Health, false)
	StarterGui:SetCoreGuiEnabled(Enum.CoreGuiType.PlayerList, false)
end)

-- opção de acessibilidade: intensidade do balanço
local LEVELS = { { scale = 1, name = "NORMAL" }, { scale = 0.5, name = "SUAVE" }, { scale = 0, name = "DESLIGADO" } }
local level = 1
local function setLevel(i: number)
	level = i
	CameraRig.Scale = LEVELS[i].scale
	Hud.BalanceButton.Text = `[B] BALANÇO: {LEVELS[i].name}`
end
setLevel(1)
local function nextLevel()
	setLevel(level % #LEVELS + 1)
end
Hud.BalanceButton.Activated:Connect(nextLevel)
UserInputService.InputBegan:Connect(function(input, processed)
	if not processed and input.KeyCode == Enum.KeyCode.B then
		nextLevel()
	end
end)

-- acordar: deitado de lado na grama, pisca, levanta a cabeça e fica de pé
local first = true
local layer = Instance.new("CFrameValue")
layer.Changed:Connect(function(v)
	CameraRig.Extra = v
end)
local function wake(char: Model)
	local hum = char:WaitForChild("Humanoid", 10) :: Humanoid?
	local root = char:WaitForChild("HumanoidRootPart", 10) :: BasePart?
	if not hum or not root then
		return
	end
	local cam = Workspace.CurrentCamera
	if cam then
		cam.CameraType = Enum.CameraType.Custom
		cam.CameraSubject = hum
	end
	CameraRig.Suspended = false
	task.spawn(function() -- cala o passo padrão do Roblox; o nosso segue o balanço da câmera
		local default = root:WaitForChild("Running", 10)
		if default and default:IsA("Sound") then
			default.Volume = 0
		end
	end)
	Flashlight.set(false)
	Hud.card("")
	Hud.fade(BLACK, 1, 0.3)
	local function move(cf: CFrame, t: number)
		local tw = TweenService:Create(layer, TweenInfo.new(t, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { Value = cf })
		tw:Play()
		tw.Completed:Wait()
	end
	CameraRig.Locked = true
	layer.Value = CFrame.new(0.6, -3.7, 0) * CFrame.Angles(math.rad(12), 0, math.rad(68))
	Hud.lids(0.35, 0.9)
	task.wait(1)
	Hud.lids(0.02, 0.25)
	task.wait(0.35)
	Hud.lids(1, 1.1)
	if first then
		task.wait(1.3)
	end
	move(CFrame.new(0.3, -2.6, 0) * CFrame.Angles(math.rad(-14), math.rad(8), math.rad(24)), 1.3)
	move(CFrame.new(0, -1.1, 0) * CFrame.Angles(math.rad(-20), math.rad(-5), math.rad(-7)), 0.9)
	move(CFrame.identity, 0.8)
	CameraRig.Locked = false
	if first then
		first = false
		Hud.say("As colinas não têm fim. Só o castelo parece perto.", 5)
		task.wait(6)
		Hud.say("Ache 6 chaves de corda e dê corda no Rei. Quando escurecer, entre numa casa.", 7)
		task.wait(8)
		Hud.say(if UserInputService.KeyboardEnabled then "[Shift] correr   [F] lanterna   [E] interagir" else "Use os botões Correr e Luz.", 5)
	end
end
player.CharacterAdded:Connect(wake)
if player.Character then
	task.spawn(wake, player.Character)
end

local function nextHint(): string
	for _, k in Layout.Keys do
		if player:GetAttribute(`Corda{k.id}`) ~= true then
			return k.hint
		end
	end
	return "O castelo. A escada fica ao norte da cidade."
end

Net.get("KeyTaken").OnClientEvent:Connect(function(_, n: number)
	for i = 0, 2 do
		Sounds.play("Nota", 0.16, 1 + i * 0.26)
		task.wait(0.09)
	end
	Hud.say(`Corda {n} de {Config.KeysNeeded}. {nextHint()}`, 7)
end)

Net.get("NeedKeys").OnClientEvent:Connect(function(missing: number)
	Hud.say(if missing == 1 then "O Rei não se mexe. Falta 1 corda." else `O Rei não se mexe. Faltam {missing} cordas.`, 5)
end)

Net.get("Looped").OnClientEvent:Connect(function()
	Hud.fade(BLACK, 0, 0)
	task.wait(0.25)
	Hud.fade(BLACK, 1, 0.9)
	Hud.say("Você já passou por esta colina.", 4)
end)

Net.get("Caught").OnClientEvent:Connect(function(model: Model?)
	local cam = Workspace.CurrentCamera
	CameraRig.Suspended = true
	Sounds.play("Susto", 0.7, 0.8)
	Sounds.play("Grave", 1, 0.5)
	local head = model and model:FindFirstChild("Cabeca")
	if cam and head and head:IsA("BasePart") then
		cam.CameraType = Enum.CameraType.Scriptable
		local t0 = os.clock()
		-- em 12 quadros por segundo, a cara chega cada vez mais perto
		while os.clock() - t0 < 1.1 and head.Parent do
			local k = (os.clock() - t0) / 1.1
			local face = head.CFrame
			local eye = face * CFrame.new(0, -0.1, -(6.5 - 3.4 * k)) * CFrame.Angles(0, math.pi, 0)
			cam.CFrame = eye * CFrame.Angles(math.rad(math.random(-2, 2)), math.rad(math.random(-2, 2)), math.rad(math.random(-6, 6)))
			cam.FieldOfView = 70 - 22 * k
			task.wait(1 / 12)
		end
	end
	Hud.fade(BLACK, 0, 0)
	Hud.lids(0, 0)
	Hud.card("A corda acabou.", Color3.fromRGB(190, 60, 50))
end)

Net.get("Ending").OnClientEvent:Connect(function()
	Hud.say("Tec. Tec. Tec.", 3)
	Sounds.play("Corda", 0.7)
	World.musicBox(0)
	local cam = Workspace.CurrentCamera
	local king = Workspace:FindFirstChild("Rei", true)
	local head = king and king:FindFirstChild("Cabeca")
	if cam and head and head:IsA("BasePart") then
		CameraRig.Suspended = true
		cam.CameraType = Enum.CameraType.Scriptable
		local target = CFrame.lookAt((head.CFrame * CFrame.new(0, 0.2, -7)).Position, head.Position)
		TweenService:Create(cam, TweenInfo.new(6, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut), { CFrame = target, FieldOfView = 46 }):Play()
	end
	task.wait(5.5)
	Hud.fade(WHITE, 0, 2)
	task.wait(2.2)
	Hud.card("O Rei sorri. Tudo volta a se mexer.\n\nVOCÊ ESCAPOU DO LEVEL 94", Color3.fromRGB(40, 34, 30))
	task.wait(5)
	Hud.card("")
	task.wait(1.1)
	Hud.fade(BLACK, 0, 0.8)
	Hud.lids(0, 0.5)
	first = true
end)

local lastPhase = ""
local function onPhase(p: string)
	if p == "Entardecer" then
		World.musicBox(1)
		Hud.say("Está escurecendo. Ache uma casa.", 5)
	elseif p == "Noite" then
		Sounds.play("Grave", 0.8, 0.4)
		Hud.say("Elas acordaram.", 4)
	elseif p == "Amanhecer" and lastPhase == "Noite" then
		Hud.say("Amanheceu. Elas pararam.", 4)
	end
end

-- relógio de filme: tudo que é "mundo" anda a 12 quadros por segundo
local acc, t0 = 0, os.clock()
RunService.Heartbeat:Connect(function(dt)
	acc += dt
	if acc < 1 / 12 then
		return
	end
	local step = acc
	acc = 0
	local cam = Workspace.CurrentCamera
	if not cam then
		return
	end
	local pos = cam.CFrame.Position
	World.light(pos)
	World.flicker()
	World.spinKeys(step)
	World.animate(pos)
	Hud.tick(os.clock() - t0, CameraRig.Stamina, World.Night)
	Hud.status(World.Phase, (player:GetAttribute("Cordas") :: number?) or 0, Config.KeysNeeded)
	if World.Phase ~= lastPhase then
		onPhase(World.Phase)
		lastPhase = World.Phase
	end
end)
