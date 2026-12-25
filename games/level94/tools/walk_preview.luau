-- gera build/w*.json: quadros de uma caminhada com a MESMA câmera do jogo (para tools/preview.py)
local fs, serde = require("@lune/fs"), require("@lune/serde")
local R = require("@lune/roblox")
local CF = R.CFrame
local Config = require("../src/shared/Config")
local Layout = require("../src/shared/Layout")
local Height = require("../src/shared/Core/Height")(Layout)
local Cam = require("../src/shared/Core/CameraMotion")
local s, views = Cam.new(), {}
local z, yaw, sprint, last = 236, 0, 0, 0
local FPS, SUB, N = 20, 6, 120
for f = 1, N do
	local pose
	for _ = 1, SUB do
		local dt = 1 / (FPS * SUB)
		local run = f > 75
		sprint += ((if run then 1 else 0) - sprint) * (1 - math.exp(-5 * dt))
		local speed = if f < 12 then 0 else 10 + 8 * sprint
		z -= speed * dt
		local t = f / FPS
		yaw = 0.1 * math.sin(t * 1.1)
		pose = Cam.update(s, { dt = dt, speed = speed, grounded = true, strafe = 0, turn = (yaw - last) / dt, fallSpeed = 0, sprint = sprint, scale = 1 }, Config.Camera)
		last = yaw
	end
	local x = 14 * math.sin((z - 130) / 60) * math.clamp((z - 130) / 70, 0, 1) - 1
	local base = CF.new(x, Height.at(x, z) + 4.6, z) * CF.Angles(0, yaw, 0) * CF.Angles(-0.03, 0, 0)
	local c = base * CF.new(pose.x, pose.y, 0) * CF.Angles(pose.pitch, pose.yaw, pose.roll)
	table.insert(views, { name = string.format("w%03d", f), cf = { c:GetComponents() }, fov = Config.Camera.BaseFov + 8 * sprint })
end
for k = 0, 3 do
	local part = {}
	for i = k * 30 + 1, (k + 1) * 30 do table.insert(part, views[i]) end
	fs.writeFile(`build/w{k}.json`, serde.encode("json", part))
end
