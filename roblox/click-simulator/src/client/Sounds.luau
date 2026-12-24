--!strict
-- Sons que já vêm com o Roblox: não precisam de upload.
local SoundService = game:GetService("SoundService")
local State = require(script.Parent.State)

local function make(name: string, file: string, volume: number, speed: number): Sound
	local sound = Instance.new("Sound")
	sound.Name = name
	sound.SoundId = "rbxasset://sounds/" .. file
	sound.Volume = volume
	sound.PlaybackSpeed = speed
	sound.Parent = SoundService
	return sound
end

local sounds = {
	Click = make("Click", "clickfast.wav", 0.35, 1.2),
	Menu = make("Menu", "clickfast.wav", 0.5, 0.8),
	Buy = make("Buy", "electronicpingshort.wav", 0.5, 1.2),
	Rebirth = make("Rebirth", "electronicpingshort.wav", 0.8, 0.7),
}

return function(name: "Click" | "Menu" | "Buy" | "Rebirth")
	if State.setting("Sound") then
		sounds[name]:Play()
	end
end
