--!strict
-- Sons. Cada papel tem uma lista de candidatos; usa o primeiro que carregar.
-- Os numerados são da biblioteca licenciada do Roblox (ProSoundEffects / APM); os rbxasset:// vêm com o cliente.
-- Para trocar, ponha "rbxassetid://123" no começo da lista.
local ContentProvider = game:GetService("ContentProvider")
local SoundService = game:GetService("SoundService")

local BANK: { [string]: { string } } = {
	Passo = { "rbxasset://sounds/action_jump_land.ogg", "rbxasset://sounds/action_jump_land.mp3" },
	Vento = { "rbxasset://sounds/action_falling.ogg", "rbxasset://sounds/action_falling.mp3" },
	Nota = { "rbxasset://sounds/electronicpingshort.wav" },
	Grilos = { "rbxassetid://9112764573", "rbxassetid://9112764546", "rbxassetid://9112764558" },
	Porta = { "rbxassetid://9114135682", "rbxassetid://9120839010", "rbxassetid://9120839364" },
	Fonte = { "rbxassetid://9120557577", "rbxassetid://9120557629" },
	Corda = { "rbxassetid://9120769279", "rbxassetid://9120224646" },
	Clique = { "rbxassetid://9114481847", "rbxassetid://9114481073", "rbxasset://sounds/clickfast.wav", "rbxasset://sounds/switch.wav" },
	Grave = { "rbxasset://sounds/bass.wav" },
	Susto = { "rbxassetid://1845391028", "rbxasset://sounds/uuhhh.mp3", "rbxasset://sounds/bass.wav" },
}

-- duração aceitável, medida no arquivo carregado (a listagem da loja erra)
local LENGTH: { [string]: { number } } = {
	Grilos = { 5, 400 }, Porta = { 0.4, 6 }, Fonte = { 5, 400 }, Corda = { 0.4, 12 }, Clique = { 0.02, 1.5 }, Susto = { 0.2, 20 },
}

local Sounds = {}
Sounds.Ready = {} :: { [string]: boolean }
local resolved: { [string]: string } = {}
local group = Instance.new("SoundGroup")
group.Name = "Mundo"
group.Parent = SoundService

function Sounds.load()
	for role, ids in BANK do
		resolved[role] = ids[1]
		Sounds.Ready[role] = false
		task.spawn(function()
			for _, id in ids do
				local good = false
				local s = Instance.new("Sound")
				s.SoundId = id
				pcall(function()
					ContentProvider:PreloadAsync({ s }, function(_, status)
						good = status == Enum.AssetFetchStatus.Success
					end)
				end)
				local band = LENGTH[role]
				if good and band then
					local t0 = os.clock()
					while s.TimeLength == 0 and os.clock() - t0 < 3 do
						task.wait(0.1)
					end
					good = s.TimeLength >= band[1] and s.TimeLength <= band[2]
				end
				s:Destroy()
				if good then
					resolved[role] = id
					Sounds.Ready[role] = true
					return
				end
			end
			resolved[role] = ""
			warn("[Level94] som sem arquivo:", role)
		end)
	end
end

function Sounds.make(role: string, parent: Instance, volume: number, looped: boolean?): Sound
	local s = Instance.new("Sound")
	s.Name = role
	s.SoundId = resolved[role]
	s.Volume = volume
	s.Looped = looped == true
	s.RollOffMode = Enum.RollOffMode.InverseTapered
	s.RollOffMinDistance = 8
	s.RollOffMaxDistance = 140
	s.SoundGroup = group
	s.Parent = parent
	return s
end

function Sounds.play(role: string, volume: number, pitch: number?, parent: Instance?)
	local s = Sounds.make(role, parent or SoundService, volume)
	s.PlaybackSpeed = pitch or 1
	s.PlayOnRemove = false
	s.Ended:Once(function()
		s:Destroy()
	end)
	s:Play()
	task.delay(6, function()
		s:Destroy()
	end)
end

-- um passo: batida abafada, com timbre do piso e pitch sempre diferente
local FLOOR: { [Enum.Material]: { number } } = { -- volume, pitch, agudos (dB)
	[Enum.Material.Grass] = { 0.2, 0.72, -26 },
	[Enum.Material.Ground] = { 0.24, 0.8, -18 },
	[Enum.Material.Fabric] = { 0.14, 0.7, -30 },
	[Enum.Material.WoodPlanks] = { 0.34, 0.9, -8 },
	[Enum.Material.Marble] = { 0.34, 1.25, 0 },
}
local step: Sound?
local eq: EqualizerSoundEffect?
function Sounds.step(material: Enum.Material, foot: number, sprint: number)
	local s = step
	if not s then
		s = Sounds.make("Passo", SoundService, 0.2)
		local e = Instance.new("EqualizerSoundEffect")
		e.Parent = s
		step, eq = s, e
	end
	local f = FLOOR[material] or { 0.28, 1.05, -6 }
	if s and eq then
		s.SoundId = resolved.Passo
		s.Volume = f[1] * (1 + 0.6 * sprint) * (0.85 + math.random() * 0.3)
		s.PlaybackSpeed = f[2] * (if foot == 1 then 1 else 0.94) * (0.95 + math.random() * 0.1)
		eq.HighGain = f[3]
		eq.MidGain = f[3] * 0.4
		s.TimePosition = 0
		s:Play()
	end
end

return Sounds
