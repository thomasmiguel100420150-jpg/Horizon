-- lune run tests/run.luau
local Config = require("../src/shared/Config")
local Layout = require("../src/shared/Layout")
local Height = require("../src/shared/Core/Height")(Layout)
local Day = require("../src/shared/Core/DayCycle")
local Steer = require("../src/shared/Core/Steer")
local Cam = require("../src/shared/Core/CameraMotion")

local function walk(fps, seconds, over)
	local s, out, steps = Cam.new(), {}, 0
	for _ = 1, fps * seconds do
		local i = { dt = 1 / fps, speed = 10, grounded = true, strafe = 0, turn = 0, fallSpeed = 0, sprint = 0, scale = 1 }
		for k, v in over or {} do i[k] = v end
		local p = Cam.update(s, i, Config.Camera)
		if p.step > 0 then steps += 1 end
		table.insert(out, p)
	end
	return out, steps, s
end

local tests = {
	["casas ficam em chao plano"] = function()
		for _, h in Layout.Houses do
			local y = Height.at(h.x, h.z)
			for _, c in { { 15, 12 }, { -15, 12 }, { 15, -12 }, { -15, -12 }, { 0, -17 } } do
				local x, z = Layout.fromHouse(h, c[1], c[2])
				assert(math.abs(Height.at(x, z) - y) < 0.35, `casa {h.id} desnivel {Height.at(x, z) - y}`)
			end
		end
	end,
	["casas nao se sobrepoem"] = function()
		for a = 1, #Layout.Houses do for b = a + 1, #Layout.Houses do
			local p, q = Layout.Houses[a], Layout.Houses[b]
			local d = math.sqrt((p.x - q.x) ^ 2 + (p.z - q.z) ^ 2)
			assert(d >= 40, `casas {a} e {b} a {d}`)
		end end
	end,
	["encostas subiveis (< 45 graus)"] = function()
		local worst = 0
		for x = -560, 560, 8 do for z = -560, 560, 8 do
			local y = Height.at(x, z)
			worst = math.max(worst, math.abs(Height.at(x + 4, z) - y) / 4, math.abs(Height.at(x, z + 4) - y) / 4)
			assert(y > -22 and y < 70, `altura {y}`)
		end end
		assert(worst < 1, `inclinacao {worst}`)
		print("   inclinacao maxima:", math.deg(math.atan(worst)))
	end,
	["escada do castelo menor que 45 graus"] = function()
		local s, c = Layout.Stairs, Layout.Castle
		assert((c.y - Height.at(s.x, s.z0)) / math.abs(s.z1 - s.z0) < 0.8)
	end,
	["toHouse e fromHouse sao inversos"] = function()
		for _, h in Layout.Houses do
			local lx, lz = Layout.toHouse(h, Layout.fromHouse(h, 3, -7))
			assert(math.abs(lx - 3) < 1e-6 and math.abs(lz + 7) < 1e-6)
		end
	end,
	["seis cordas; as internas dentro da casa"] = function()
		assert(#Layout.Keys == Config.KeysNeeded)
		for _, k in Layout.Keys do
			if k.house then
				local x, z = Layout.fromHouse(Layout.Houses[k.house], k.lx, k.lz)
				assert(Layout.insideHouse(x, z).id == k.house)
			end
		end
	end,
	["grama nao nasce em piso construido"] = function()
		assert(Height.surface(0, 100) == "Asphalt" and Height.surface(-46, 58) == "Ground" and Height.surface(200, 0) == "Grass")
	end,
	["ciclo do dia e continuo"] = function()
		local c = Config.Cycle
		local last, lastN = Day.sample(c, 0), 0
		for t = 0, Day.length(c) * 2, 0.1 do
			local clock, _, n = Day.sample(c, t)
			local d = math.abs(clock - last)
			assert(math.min(d, 24 - d) < 0.1 and math.abs(n - lastN) < 0.02, `salto em {t}`)
			last, lastN = clock, n
		end
	end,
	["Animacoes nunca entram em casa e chegam ao alvo"] = function()
		local obs, reached, total = Layout.obstacles(), 0, 0
		for a = 0, 11 do for b = 0, 11 do
			local x, z = 330 * math.cos(a / 12 * 6.283), 330 * math.sin(a / 12 * 6.283)
			local tx, tz = 160 * math.cos(b / 12 * 6.283 + 0.2), 160 * math.sin(b / 12 * 6.283 + 0.2)
			total += 1
			for _ = 1, 12 * 90 do
				x, z = Steer.step(x, z, tx, tz, 15.5 / 12, obs)
				assert(Layout.insideHouse(x, z) == nil, "entrou numa casa")
				if (x - tx) ^ 2 + (z - tz) ^ 2 < 25 then reached += 1 break end
			end
		end end
		print("   chegaram:", reached, "de", total)
		assert(reached / total > 0.93)
	end,
	["camera: cadencia humana"] = function()
		local _, n = walk(60, 10)
		assert(n >= 18 and n <= 20, `passos {n}`)
	end,
	["camera: calcanhar bate no ponto baixo"] = function()
		local out = walk(120, 5)
		local sum, cnt, mean = 0, 0, 0
		for i = 240, #out do mean += out[i].y / (#out - 239) if out[i].step > 0 then sum += out[i].y cnt += 1 end end
		assert(sum / cnt < mean - 0.05, `passo {sum / cnt} media {mean}`)
	end,
	["camera: igual em 30 e 144 fps"] = function()
		local function range(fps)
			local lo, hi = 9, -9
			local out = walk(fps, 8)
			for i = fps * 3, #out do lo = math.min(lo, out[i].y) hi = math.max(hi, out[i].y) end
			return hi - lo
		end
		local a, b = range(30), range(144)
		print("   amplitude vertical:", a, b)
		assert(math.abs(a - b) < 0.06)
	end,
	["camera: sem passos parado ou no ar; escala 0 zera"] = function()
		local _, n = walk(60, 5, { speed = 0 })
		local _, m = walk(60, 5, { grounded = false })
		assert(n == 0 and m == 0)
		for _, p in walk(60, 5, { scale = 0 }) do assert(p.x == 0 and p.y == 0 and p.roll == 0 and p.pitch == 0) end
	end,
	["camera: queda afunda e volta"] = function()
		local s = Cam.new()
		local lo, p = 0, nil
		for f = 1, 240 do
			p = Cam.update(s, { dt = 1 / 60, speed = 0, grounded = f > 40, strafe = 0, turn = 0, fallSpeed = 40, sprint = 0, scale = 1 }, Config.Camera)
			lo = math.min(lo, p.y)
		end
		print("   afundou:", lo)
		assert(lo < -0.15 and lo > -0.9 and math.abs(p.y) < 0.05)
	end,
}
local bad = 0
for name, fn in tests do
	local ok, err = pcall(fn)
	print(if ok then "ok   " else "FALHA", name, if ok then "" else err)
	if not ok then bad += 1 end
end
if bad > 0 then require("@lune/process").exit(1) end
