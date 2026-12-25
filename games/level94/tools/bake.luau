-- lune run tools/bake.luau   (a partir da raiz do jogo)
-- Gera assets/Map.rbxm, assets/Assets.rbxm e build/map.json (para as prévias no Blender).
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local R = require("@lune/roblox")
local Layout = require("../src/shared/Layout")
local Height = require("../src/shared/Core/Height")(Layout)
local I, CF, V3, C3, E = R.Instance, R.CFrame, R.Vector3, R.Color3, R.Enum
local M = E.Material
local rgb = C3.fromRGB
local pi = math.pi

local WHITE, TRIM = rgb(226, 222, 208), rgb(238, 236, 228)
local WALLS = { WHITE, rgb(214, 205, 176), rgb(184, 198, 196) }
local ROOFS = { rgb(112, 58, 46), rgb(82, 70, 64), rgb(98, 48, 42) }
local DOORS = { rgb(120, 34, 30), rgb(38, 62, 52), rgb(52, 60, 92) }
local WOOD, DARK = rgb(106, 72, 46), rgb(58, 42, 32)

local function folder(name, parent, class)
	local f = I.new(class or "Folder")
	f.Name = name
	f.Parent = parent
	return f
end

local function P(parent, base, size, off, mat, color, o)
	o = o or {}
	local p = I.new(if o.wedge then "WedgePart" else "Part")
	p.Name = o.name or "P"
	p.Anchored = o.anchored ~= false
	p.Size = size
	p.CFrame = base * off
	p.Material = mat
	p.Color = color
	p.TopSurface = E.SurfaceType.Smooth
	p.BottomSurface = E.SurfaceType.Smooth
	if o.shape then p.Shape = E.PartType[o.shape] end
	p.Transparency = o.t or 0
	p.Reflectance = o.r or 0
	p.CanCollide = o.collide ~= false
	if o.collide == false then p.CanQuery = o.query == true; p.CanTouch = false end
	p.CastShadow = o.shadow ~= false
	if o.tag then p:AddTag(o.tag) end
	p.Parent = parent
	return p
end
local at = CF.new
local ang = CF.Angles
local UP = ang(0, 0, pi / 2) -- cilindro em pé

local function light(part, class, props)
	local l = I.new(class)
	for k, v in props do l[k] = v end
	l.Parent = part
	return l
end

local function prompt(part, action, object, dist, hold)
	local pr = I.new("ProximityPrompt")
	pr.ActionText, pr.ObjectText = action, object
	pr.MaxActivationDistance = dist
	pr.HoldDuration = hold or 0
	pr.RequiresLineOfSight = false
	pr.Parent = part
	return pr
end

-- parede ao longo do X local, com vãos {x0,x1,y0,y1}
local function wall(par, base, len, h, th, mat, color, openings)
	local x = -len / 2
	table.sort(openings, function(a, b) return a[1] < b[1] end)
	local function seg(x0, x1, y0, y1)
		if x1 - x0 > 0.01 and y1 - y0 > 0.01 then
			P(par, base, V3.new(x1 - x0, y1 - y0, th), at((x0 + x1) / 2, (y0 + y1) / 2, 0), mat, color, { name = "Parede" })
		end
	end
	for _, o in openings do
		seg(x, o[1], 0, h)
		seg(o[1], o[2], 0, o[3])
		seg(o[1], o[2], o[4], h)
		x = o[2]
	end
	seg(x, len / 2, 0, h)
end

local function window(par, base, o, shutters, color)
	local w, h = o[2] - o[1], o[4] - o[3]
	local c = base * at((o[1] + o[2]) / 2, (o[3] + o[4]) / 2, 0)
	P(par, c, V3.new(w, h, 0.12), at(), M.Glass, rgb(170, 190, 196), { t = 0.55, r = 0.12, name = "Vidro", shadow = false })
	for _, s in { -1, 1 } do
		P(par, c, V3.new(0.35, h + 0.7, 1.3), at(s * w / 2, 0, 0), M.Wood, TRIM, { collide = false })
		P(par, c, V3.new(w + 0.7, 0.35, 1.3), at(0, s * h / 2, 0), M.Wood, TRIM, { collide = false })
		if shutters then
			P(par, c, V3.new(1.5, h + 0.3, 0.2), at(s * (w / 2 + 1), 0, -0.62), M.WoodPlanks, color, { collide = false })
		end
	end
	P(par, c, V3.new(0.16, h, 0.3), at(), M.Wood, TRIM, { collide = false })
	P(par, c, V3.new(w, 0.16, 0.3), at(0, 0.2, 0), M.Wood, TRIM, { collide = false })
	P(par, c, V3.new(w + 1.1, 0.3, 1.8), at(0, -h / 2 - 0.25, 0), M.Wood, TRIM, { collide = false })
end

local function sofa(par, b, color)
	P(par, b, V3.new(7, 1.4, 3), at(0, 0.9, 0), M.Fabric, color)
	P(par, b, V3.new(7, 2.6, 0.9), at(0, 2, 1.25), M.Fabric, color)
	for _, s in { -1, 1 } do
		P(par, b, V3.new(0.9, 2.1, 3), at(s * 3.5, 1.3, 0), M.Fabric, color)
		P(par, b, V3.new(2.95, 0.5, 2.3), at(s * 1.5, 1.8, -0.25), M.Fabric, color:Lerp(rgb(255, 255, 255), 0.08))
	end
end

local function tv(par, b, on)
	P(par, b, V3.new(3.6, 1.8, 2), at(0, 0.9, 0), M.Wood, WOOD)
	P(par, b, V3.new(3, 2.3, 1.9), at(0, 2.95, 0), M.Wood, DARK)
	local s = P(par, b, V3.new(2, 1.6, 0.1), at(-0.3, 3, -0.96), if on then M.Neon else M.Glass, if on then rgb(176, 196, 206) else rgb(28, 32, 30), { r = if on then 0 else 0.2, name = "Tela", tag = if on then "TelaTV" else nil })
	if on then light(s, "SurfaceLight", { Face = E.NormalId.Front, Color = rgb(170, 200, 230), Brightness = 1.6, Range = 14, Angle = 110 }) end
	P(par, b, V3.new(0.08, 2.4, 0.08), at(0.5, 5.1, 0) * ang(0, 0, -0.4), M.Metal, rgb(150, 150, 150), { collide = false })
	P(par, b, V3.new(0.08, 2.4, 0.08), at(-0.5, 5.1, 0) * ang(0, 0, 0.4), M.Metal, rgb(150, 150, 150), { collide = false })
end

local function floorLamp(par, b, on)
	P(par, b, V3.new(0.25, 1.6, 1.6), at(0, 0.12, 0) * UP, M.Metal, rgb(120, 98, 60), { shape = "Cylinder" })
	P(par, b, V3.new(5.4, 0.2, 0.2), at(0, 2.8, 0) * UP, M.Metal, rgb(120, 98, 60), { shape = "Cylinder" })
	local s = P(par, b, V3.new(1.4, 1.9, 1.9), at(0, 5.6, 0) * UP, M.Fabric, rgb(236, 214, 168), { shape = "Cylinder", shadow = false, name = "Cupula", tag = if on then "Abajur" else nil })
	if on then light(s, "PointLight", { Color = rgb(255, 196, 120), Brightness = 1.1, Range = 20, Shadows = true }) end
end

local function house(par, h)
	local m = folder(`Casa{h.id}`, par, "Model")
	local y = Height.at(h.x, h.z)
	local b = at(h.x, y, h.z) * ang(0, h.rot, 0)
	local W, D, WH = Layout.HouseW, Layout.HouseD, 11
	local col, door = WALLS[h.style], DOORS[h.style]
	P(m, b, V3.new(W + 0.6, 8, D + 0.6), at(0, -3.3, 0), M.Brick, rgb(120, 104, 94), { name = "Fundacao" })
	P(m, b, V3.new(W - 1, 0.3, D - 1), at(0, 0.85, 0), M.WoodPlanks, rgb(128, 90, 58), { name = "Piso" })
	local f = b * at(0, 1, 0)
	local outer, inner = M.WoodPlanks, M.Plaster
	local paper = rgb(206, 194, 160)
	-- vãos vistos de cada parede
	local front = { { -2.5, 2.5, 0, 8 }, { -11, -6.5, 3, 7.5 }, { 6.5, 11, 3, 7.5 } }
	local back = { { -10, -5.5, 3, 7.5 }, { 5.5, 10, 3, 7.5 } }
	local side = { { -2.2, 2.2, 3, 7.5 } }
	local faces = {
		{ at(0, 0, -D / 2), W, front }, { at(0, 0, D / 2) * ang(0, pi, 0), W, back },
		{ at(-W / 2, 0, 0) * ang(0, pi / 2, 0), D - 0.9, side }, { at(W / 2, 0, 0) * ang(0, -pi / 2, 0), D - 0.9, side },
	}
	for i, fc in faces do
		local fb = f * fc[1]
		wall(m, fb * at(0, 0, -0.1), fc[2], WH, 0.7, outer, col, fc[3])
		wall(m, fb * at(0, 0, 0.4), fc[2] - 0.9, WH, 0.3, inner, paper, fc[3])
		for _, o in fc[3] do
			if o[3] > 0 then window(m, fb, o, i <= 2, door) end
		end
		P(m, fb, V3.new(fc[2] - 1, 0.7, 0.14), at(0, 0.36, 0.62), M.Wood, TRIM, { collide = false }) -- rodapé
	end
	for _, sx in { -1, 1 } do for _, sz in { -1, 1 } do
		P(m, f, V3.new(1.1, WH, 1.1), at(sx * W / 2, WH / 2, sz * D / 2), M.Wood, TRIM)
	end end
	P(m, f, V3.new(W - 1, 0.4, D - 1), at(0, WH + 0.1, 0), M.Plaster, rgb(214, 208, 192), { name = "Teto" })
	-- telhado
	local rise, half = 8.5, D / 2
	local slope = math.atan2(rise, half)
	local len = math.sqrt(rise * rise + half * half) + 2.6
	for _, s in { -1, 1 } do
		local rb = f * at(0, WH + rise + 0.25, 0) * ang(s * slope, 0, 0)
		P(m, rb, V3.new(W + 3.4, 0.6, len), at(0, 0, -s * -len / 2), M.RoofShingles, ROOFS[h.style], { name = "Telhado" })
		P(m, rb, V3.new(W + 3.7, 0.9, 0.3), at(0, -0.1, s * len), M.Wood, TRIM, { collide = false })
		for _, e in { -1, 1 } do
			P(m, rb, V3.new(0.3, 0.9, len), at(e * (W + 3.5) / 2, -0.1, s * len / 2), M.Wood, TRIM, { collide = false })
			local g = f * at(e * W / 2, WH + rise / 2, 0) * (if s == 1 then ang(0, pi, 0) else at())
			P(m, g, V3.new(0.8, rise, half), at(0, 0, -half / 2), outer, col, { wedge = true, name = "Oitao" })
		end
	end
	P(m, f, V3.new(W + 3.4, 0.5, 1), at(0, WH + rise + 0.55, 0), M.RoofShingles, ROOFS[h.style], { collide = false })
	P(m, f, V3.new(3, 9, 3), at(8.5, WH + rise - 0.5, 5), M.Brick, rgb(122, 66, 54), { name = "Chamine" })
	P(m, f, V3.new(3.6, 0.7, 3.6), at(8.5, WH + rise + 4.2, 5), M.Concrete, rgb(140, 134, 126))
	for _, e in { -1, 1 } do -- janelinha redonda do sótão
		P(m, f, V3.new(1, 3, 3), at(e * (W / 2 + 0.05), WH + 3.2, 0), M.Wood, TRIM, { shape = "Cylinder", collide = false })
		P(m, f, V3.new(1.1, 2.3, 2.3), at(e * (W / 2 + 0.06), WH + 3.2, 0), M.Glass, rgb(46, 54, 60), { shape = "Cylinder", collide = false, r = 0.2 })
	end
	-- varanda
	local pz = -D / 2 - 3.2
	P(m, b, V3.new(14, 4, 6), at(0, -1.02, pz), M.WoodPlanks, rgb(134, 124, 110), { name = "Varanda" })
	P(m, b, V3.new(7, 1.4, 1.6), at(0, -0.2, pz - 3.7), M.WoodPlanks, rgb(134, 124, 110), { name = "Degrau" })
	local pr = f * at(0, 9.6, pz) * ang(-0.17, 0, 0)
	P(m, pr, V3.new(15.4, 0.45, 7.6), at(0, 0, 0), M.RoofShingles, ROOFS[h.style])
	P(m, f, V3.new(14, 0.8, 0.6), at(0, 8.6, pz - 2.6), M.Wood, TRIM, { collide = false })
	for _, s in { -1, 1 } do
		P(m, f, V3.new(8.4, 0.75, 0.75), at(s * 6.4, 4.2, pz - 2.6) * UP, M.Wood, TRIM, { shape = "Cylinder" })
		P(m, f, V3.new(3.2, 0.25, 0.3), at(s * 5, 2.9, pz - 2.6), M.Wood, TRIM)
		for k = 0, 3 do P(m, f, V3.new(0.2, 2.8, 0.2), at(s * (3.7 + k * 0.8), 1.5, pz - 2.6), M.Wood, TRIM, { collide = false }) end
	end
	local pl = P(m, f, V3.new(0.7, 0.9, 0.7), at(3.6, 7, -D / 2 - 0.9), M.Glass, rgb(255, 224, 170), { t = 0.2, tag = "LuzNoturna", collide = false, shadow = false })
	light(pl, "PointLight", { Color = rgb(255, 190, 110), Brightness = 1.2, Range = 18, Enabled = false })
	-- porta (abre com prompt; o servidor gira em torno da dobradiça)
	for _, s in { -1, 1 } do P(m, f, V3.new(0.5, 8.4, 1.3), at(s * 2.7, 4.2, -D / 2), M.Wood, TRIM, { collide = false }) end
	P(m, f, V3.new(5.9, 0.5, 1.3), at(0, 8.2, -D / 2), M.Wood, TRIM, { collide = false })
	local dm = folder("Porta", m, "Model")
	local leaf = P(dm, f, V3.new(4.9, 7.9, 0.3), at(0, 3.98, -D / 2), M.Wood, door, { name = "Folha", tag = "Porta" })
	for _, yy in { 2, 5.6 } do for _, xx in { -1.1, 1.1 } do
		P(dm, f, V3.new(1.6, 2.6, 0.42), at(xx, yy, -D / 2), M.Wood, door:Lerp(rgb(0, 0, 0), 0.18), { collide = false })
	end end
	P(dm, f, V3.new(0.38, 0.38, 0.8), at(2, 3.7, -D / 2), M.Metal, rgb(190, 160, 90), { shape = "Ball", collide = false })
	local hinge = f * at(-2.45, 3.98, -D / 2)
	leaf:SetAttribute("Dobradica", hinge)
	dm.PrimaryPart = leaf
	prompt(leaf, "Abrir", "Porta", 7)
	-- interior: sala (x<2) e quarto (x>2)
	wall(m, f * at(2, 0, 0) * ang(0, pi / 2, 0), D - 1.2, WH, 0.5, inner, paper, { { -6.5, -2.5, 0, 7.6 } })
	P(m, f, V3.new(11, 0.1, 9), at(-6, 0.05, 3), M.Fabric, rgb(120, 46, 42), { collide = false })
	sofa(m, f * at(-8, 0, 9.2), rgb(124, 108, 70))
	tv(m, f * at(-8, 0, -1.2) * ang(0, pi, 0), h.id % 3 ~= 1)
	P(m, f, V3.new(4.2, 0.3, 2.4), at(-8, 1.7, 4.6), M.Wood, WOOD)
	for _, a in { -1.7, 1.7 } do for _, c in { -0.9, 0.9 } do P(m, f, V3.new(0.25, 1.6, 0.25), at(-8 + a, 0.8, 4.6 + c), M.Wood, WOOD) end end
	floorLamp(m, f * at(-13, 0, 9.4), true)
	P(m, f, V3.new(3, 2.2, 0.15), at(-3, 6, D / 2 - 0.7), M.Wood, DARK, { collide = false })
	P(m, f, V3.new(2.5, 1.7, 0.2), at(-3, 6, D / 2 - 0.75), M.Fabric, rgb(108, 132, 96), { collide = false })
	-- quarto
	P(m, f, V3.new(5.4, 1.4, 7.6), at(9, 0.9, 7), M.Wood, WOOD)
	P(m, f, V3.new(5.2, 1, 7.2), at(9, 2, 7), M.Fabric, rgb(218, 212, 198))
	P(m, f, V3.new(5.5, 0.35, 4.8), at(9, 2.45, 5.7), M.Fabric, rgb(96, 112, 128))
	for _, s in { -1.3, 1.3 } do P(m, f, V3.new(2.1, 0.7, 1.4), at(9 + s, 2.75, 9.8), M.Fabric, rgb(232, 228, 216)) end
	P(m, f, V3.new(5.6, 5, 0.4), at(9, 2.5, D / 2 - 0.9), M.Wood, WOOD)
	P(m, f, V3.new(4.6, 8, 2.2), at(12, 4, -9.8), M.Wood, WOOD, { name = "Armario" })
	P(m, f, V3.new(0.08, 7.4, 2.3), at(12, 4, -9.7), M.Wood, DARK, { collide = false })
	P(m, f, V3.new(2, 2.4, 2), at(4.6, 1.2, 9.6), M.Wood, WOOD)
	local al = P(m, f, V3.new(1, 1.3, 1.3), at(4.6, 3.3, 9.6) * UP, M.Fabric, rgb(236, 214, 168), { shape = "Cylinder", tag = "Abajur", shadow = false })
	light(al, "PointLight", { Color = rgb(255, 196, 120), Brightness = 0.8, Range = 14 })
	-- o rodapé da frente não pode cruzar a porta
	for _, c in m:GetChildren() do
		if c.ClassName == "Part" and c.Size == V3.new(W - 1, 0.7, 0.14) then
			local lp = f:PointToObjectSpace(c.Position)
			if lp.Z < 0 then c:Destroy() end
		end
	end
	return m
end

local function car(par, c, i)
	local cols = { rgb(52, 74, 82), rgb(118, 40, 36), rgb(196, 188, 164) }
	local m = folder(`Carro{i}`, par, "Model")
	local town = math.abs(c.x) < 20 and math.abs(c.z) < 140
	local b = at(c.x, Height.at(c.x, c.z) + (if town then 0.35 else 0.1), c.z) * ang(0, c.rot, 0)
	local paint = { r = 0.12 }
	P(m, b, V3.new(6.4, 1.9, 15.5), at(0, 2.1, 0), M.Metal, cols[c.c], paint)
	P(m, b, V3.new(6, 0.5, 14.6), at(0, 3.2, 0), M.Metal, cols[c.c], paint)
	P(m, b, V3.new(5.6, 0.4, 5.6), at(0, 5.6, 0.8), M.Metal, cols[c.c], paint)
	for _, s in { -1, 1 } do
		P(m, b, V3.new(5.5, 2.4, 2.2), at(0, 4.4, 0.8 + s * 3.7) * (if s == -1 then at() else ang(0, pi, 0)), M.Glass, rgb(40, 48, 50), { wedge = true, t = 0.15, r = 0.15 })
		P(m, b, V3.new(0.2, 2, 5.2), at(s * 2.7, 4.4, 0.8), M.Glass, rgb(40, 48, 50), { t = 0.15, r = 0.15 })
		P(m, b, V3.new(0.35, 2.2, 0.35), at(s * 2.7, 4.4, 0.8), M.Metal, cols[c.c], paint)
		P(m, b, V3.new(6.7, 0.6, 0.5), at(0, 1.6, s * 7.8), M.Metal, rgb(186, 186, 184), { r = 0.3 })
		for _, z in { -4.7, 4.7 } do
			P(m, b, V3.new(0.9, 2.7, 2.7), at(s * 2.9, 1.35, z), M.Rubber, rgb(28, 28, 28), { shape = "Cylinder" })
			P(m, b, V3.new(0.95, 1.4, 1.4), at(s * 2.92, 1.35, z), M.Metal, rgb(180, 180, 178), { shape = "Cylinder", r = 0.25 })
		end
		P(m, b, V3.new(0.3, 1.1, 1.1), at(s * 2.3, 2.4, -7.75) * ang(0, pi / 2, 0), M.Glass, rgb(240, 232, 206), { shape = "Cylinder" })
		P(m, b, V3.new(0.9, 0.6, 0.2), at(s * 2.4, 2.4, 7.75), M.Glass, rgb(140, 24, 20))
	end
	P(m, b, V3.new(3, 0.9, 0.2), at(0, 2.3, -7.75), M.DiamondPlate, rgb(160, 160, 158))
end

local function town(par)
	local t = folder("Cidade", par)
	local O = at()
	local ASPH, SIDE = rgb(74, 74, 76), rgb(152, 148, 140)
	P(t, O, V3.new(16, 2, 290), at(0, -0.75, 0), M.Asphalt, ASPH, { name = "Rua" })
	for _, s in { -1, 1 } do
		P(t, O, V3.new(147, 2, 16), at(s * 81.5, -0.75, 0), M.Asphalt, ASPH, { name = "Rua" })
		for _, z in { -1, 1 } do
			P(t, O, V3.new(6, 2, 134), at(s * 11, -0.4, z * 78), M.Concrete, SIDE, { name = "Calcada" })
			P(t, O, V3.new(141, 2, 6), at(s * 84.5, -0.4, z * 11), M.Concrete, SIDE, { name = "Calcada" })
		end
	end
	for z = -140, 140, 10 do
		if math.abs(z) > 30 then P(t, O, V3.new(0.5, 0.06, 5), at(0, 0.28, z), M.Concrete, rgb(206, 192, 130), { collide = false }) end
	end
	P(t, O, V3.new(2, 54, 54), at(0, -0.35, 0) * UP, M.Cobblestone, rgb(136, 128, 118), { shape = "Cylinder", name = "Praca" })
	-- fonte de água de amêndoas
	local function disc(y, h, d, mat, c, o) o = o or {}; o.shape = "Cylinder"; return P(t, O, V3.new(h, d, d), at(0, y, 0) * UP, mat, c, o) end
	local ST = rgb(172, 164, 150)
	disc(1, 1, 21, M.Limestone, ST)
	for k = 0, 19 do
		local a = k / 20 * 2 * pi
		P(t, O, V3.new(3.25, 2.4, 1), ang(0, a, 0) * at(0, 1.9, 10), M.Limestone, ST, { name = "Borda" })
	end
	local w = disc(2.2, 1.4, 19, M.Glass, rgb(214, 208, 186), { t = 0.35, r = 0.15, name = "Agua", collide = false, tag = "Fonte" })
	disc(3.5, 5, 2.2, M.Limestone, ST); disc(6, 0.7, 9, M.Limestone, ST); disc(6.5, 0.3, 8, M.Glass, rgb(214, 208, 186), { t = 0.3 })
	disc(8, 3.4, 1.2, M.Limestone, ST); disc(9.7, 0.5, 4.4, M.Limestone, ST)
	P(t, O, V3.new(1.6, 1.6, 1.6), at(0, 10.7, 0), M.Limestone, ST, { shape = "Ball" })
	for _, q in { { 18, 18 }, { -18, 18 }, { 18, -18 }, { -18, -18 } } do
		local b = at(q[1], 0.65, q[2]) * ang(0, math.atan2(q[1], q[2]), 0)
		for k = 0, 2 do P(t, b, V3.new(7, 0.25, 0.7), at(0, 1.6, -0.8 + k * 0.8), M.WoodPlanks, WOOD) end
		for k = 0, 1 do P(t, b, V3.new(7, 0.6, 0.2), at(0, 2.4 + k * 0.8, 1.15), M.WoodPlanks, WOOD) end
		for _, s in { -2.8, 2.8 } do P(t, b, V3.new(0.3, 3.4, 2.4), at(s, 1.2, 0.1), M.Metal, rgb(44, 46, 44)) end
	end
	for _, l in Layout.Lamps do
		local b = at(l[1], 0.6, l[2])
		local IR = rgb(40, 44, 42)
		P(t, b, V3.new(1.4, 1.5, 1.5), at(0, 0.7, 0) * UP, M.Metal, IR, { shape = "Cylinder" })
		P(t, b, V3.new(13, 0.5, 0.5), at(0, 6.5, 0) * UP, M.Metal, IR, { shape = "Cylinder" })
		P(t, b, V3.new(0.4, 2.2, 2.2), at(0, 14.9, 0) * UP, M.Metal, IR, { shape = "Cylinder" })
		local g = P(t, b, V3.new(1.7, 1.5, 1.5), at(0, 13.9, 0) * UP, M.Glass, rgb(255, 230, 186), { shape = "Cylinder", t = 0.15, tag = "LuzNoturna", shadow = false, name = "Poste" })
		light(g, "PointLight", { Color = rgb(255, 186, 104), Brightness = 1.8, Range = 42, Shadows = true, Enabled = false })
	end
end

local function waterTower(par)
	local c = Layout.WaterTower
	local m = folder("CaixaDagua", par, "Model")
	local b = at(c.x, Height.at(c.x, c.z), c.z)
	local IR = rgb(120, 112, 104)
	for k = 0, 3 do
		local a = b * ang(0, k * pi / 2 + pi / 4, 0)
		P(m, a, V3.new(1, 44, 1), at(0, 20, 9.4) * ang(-0.06, 0, 0), M.Metal, IR)
		for _, y in { 10, 24 } do
			P(m, b * ang(0, k * pi / 2, 0), V3.new(14.6, 0.5, 0.5), at(0, y, 7 - y * 0.045), M.Metal, IR)
			P(m, b * ang(0, k * pi / 2, 0), V3.new(18, 0.25, 0.25), at(0, y + 6, 6.6 - y * 0.045) * ang(0, 0, 0.75), M.Metal, IR, { collide = false })
		end
	end
	local function d(y, h, dia, mat, col) P(m, b, V3.new(h, dia, dia), at(0, y, 0) * UP, mat, col, { shape = "Cylinder" }) end
	d(41, 1, 24, M.Metal, IR); d(50, 18, 20, M.CorrodedMetal, rgb(150, 116, 96)); d(20, 42, 1.6, M.CorrodedMetal, IR)
	for k = 0, 9 do d(59.4 + k * 0.8, 0.8, 21 - k * 2.1, M.Metal, rgb(104, 62, 50)) end
end

local function lounge(par)
	local c = Layout.Lounge
	local m = folder("SalaAberta", par, "Model")
	local b = at(c.x, Height.at(c.x, c.z), c.z) * ang(0, 0.35, 0)
	P(m, b, V3.new(14, 0.3, 14), at(0, 0.15, 0), M.Fabric, rgb(116, 44, 40), { name = "Tapete" })
	sofa(m, b * at(0, 0.3, 5), rgb(124, 108, 70)); tv(m, b * at(0, 0.3, -5) * ang(0, pi, 0), true); floorLamp(m, b * at(5.4, 0.3, 5), true)
	P(m, b, V3.new(4.2, 0.3, 2.4), at(0, 1.9, 0), M.Wood, WOOD)
	for _, a in { -1.7, 1.7 } do for _, k in { -0.9, 0.9 } do P(m, b, V3.new(0.25, 1.6, 0.25), at(a, 1, k), M.Wood, WOOD) end end
end

-- boneco de massinha dos anos 30: raiz ancorada, membros em Motor6D (o cliente anima a 12 qps)
local function puppet(name, king)
	local m = folder(name, nil, "Model")
	local INK, CREAM, GLOVE = rgb(24, 22, 22), rgb(232, 220, 190), rgb(238, 234, 222)
	local root = P(m, at(0, 5.2, 0), V3.new(2.2, 3.4, 1.8), at(), M.Fabric, INK, { name = "Raiz", collide = false, shape = "Block", t = 1 })
	m.PrimaryPart = root
	local function limb(n, p0, joint, size, off, mat, col, o)
		o = o or {}; o.name = n; o.anchored = king == true; o.collide = false
		local p = P(m, p0.CFrame * joint * off:Inverse(), size, at(), mat, col, o)
		p.Massless = true
		if not king then
			local j = I.new("Motor6D")
			j.Name, j.Part0, j.Part1, j.C0, j.C1 = n, p0, p, joint, off
			j.Parent = p0
		end
		return p
	end
	local torso = limb("Corpo", root, at(), V3.new(1.6, 3, 1.4), at(), M.Fabric, INK, { shape = "Block" })
	limb("Peito", torso, at(0, 0.8, 0), V3.new(2.9, 2.9, 2.9), at(), M.Fabric, INK, { shape = "Ball" })
	limb("Barriga", torso, at(0, -0.5, 0), V3.new(3.7, 3.7, 3.7), at(), M.Fabric, if king then rgb(112, 26, 30) else INK, { shape = "Ball" })
	for k = 0, 1 do limb(`Botao{k}`, torso, at(0, -0.1 - k * 1, -1.8), V3.new(0.5, 0.5, 0.5), at(), M.Fabric, CREAM, { shape = "Ball" }) end
	local head = limb("Cabeca", torso, at(0, 1.9, 0), V3.new(3.5, 3.5, 3.5), at(0, -1.6, 0), M.Fabric, INK, { shape = "Ball" })
	limb("Rosto", head, at(0, -0.15, -0.5), V3.new(3, 3, 3), at(), M.Fabric, CREAM, { shape = "Ball" })
	for _, s in { -1, 1 } do
		limb("Olho", head, at(s * 0.55, 0.45, -1.72), V3.new(0.25, 1.35, 0.8), at() * ang(0, pi / 2, 0), M.SmoothPlastic, INK, { shape = "Cylinder" })
		limb("Brilho", head, at(s * 0.55 + 0.16, 0.75, -1.9), V3.new(0.2, 0.26, 0.26), at(), M.Neon, rgb(255, 250, 235), { shape = "Ball", tag = "OlhoVivo" })
		for k = 0, 4 do -- sorriso em arco
			local a = s * k * 0.2
			limb("Boca", head, at(math.sin(a) * 1.25, -0.35 - math.cos(a) * 0.72, -1.87 + math.abs(a) * 0.42) * ang(0, 0, a * 0.9), V3.new(0.36, 0.34, 0.2), at(), M.SmoothPlastic, if k % 2 == 0 then rgb(120, 20, 22) else GLOVE)
		end
		local arm = limb(if s < 0 then "BracoE" else "BracoD", torso, at(s * 1.35, 1.2, 0) * ang(0, 0, s * 0.16) * UP, V3.new(4.6, 0.5, 0.5), at(2.2, 0, 0), M.Fabric, INK, { shape = "Cylinder" })
		limb("Luva", arm, at(-2.5, 0, 0), V3.new(1.3, 1.3, 1.3), at(), M.Fabric, GLOVE, { shape = "Ball" })
		for k = -1, 1 do limb("Dedo", arm, at(-3.1, 0, k * 0.42), V3.new(1.1, 0.34, 0.34), at(), M.Fabric, GLOVE, { shape = "Cylinder" }) end
		local leg = limb(if s < 0 then "PernaE" else "PernaD", torso, at(s * 0.8, -1.7, 0) * UP, V3.new(3.2, 0.55, 0.55), at(1.5, 0, 0), M.Fabric, INK, { shape = "Cylinder" })
		limb("Sapato", leg, at(-1.55, 0, 0), V3.new(0.9, 1.3, 2.4), at(0, 0, 0.5), M.Leather, rgb(92, 54, 30), {})
	end
	if king then
		limb("CoroaBase", head, at(0, 1.6, 0) * UP, V3.new(0.8, 2.6, 2.6), at(), M.Metal, rgb(196, 156, 62), { shape = "Cylinder", r = 0.2 })
		for k = 0, 5 do limb("CoroaPonta", head, ang(0, k * pi / 3, 0) * at(0, 2.3, -1.1), V3.new(0.5, 1, 0.3), at(), M.Metal, rgb(196, 156, 62), { r = 0.2 }) end
	else
		limb("Aba", head, at(0, 1.45, 0) * UP, V3.new(0.25, 3.4, 3.4), at(), M.Fabric, INK, { shape = "Cylinder" })
		limb("Cartola", head, at(0, 2.4, 0) * UP, V3.new(2, 2.1, 2.1), at(), M.Fabric, INK, { shape = "Cylinder" })
		limb("Fita", head, at(0, 1.85, 0) * UP, V3.new(0.5, 2.2, 2.2), at(), M.Fabric, rgb(120, 20, 22), { shape = "Cylinder" })
	end
	-- chave de corda nas costas
	limb("Haste", torso, at(0, 0.6, 1.9) * ang(0, pi / 2, 0), V3.new(1.4, 0.3, 0.3), at(), M.Metal, rgb(180, 150, 80), { shape = "Cylinder" })
	for _, s in { -1, 1 } do limb("Corda", torso, at(s * 0.6, 0.6, 2.6), V3.new(1.1, 1, 0.25), at(), M.Metal, rgb(180, 150, 80), {}) end
	return m
end

local function castle(par)
	local c, m = Layout.Castle, folder("Castelo", par, "Model")
	local b = at(c.x, c.y, c.z)
	local ST, ST2, SL = rgb(150, 146, 140), rgb(128, 124, 120), rgb(64, 66, 82)
	local function cyl(x, y, z, h, d, mat, col, o) o = o or {}; o.shape = "Cylinder"; return P(m, b, V3.new(h, d, d), at(x, y, z) * UP, mat, col, o) end
	P(m, b, V3.new(96, 6, 96), at(0, -3, 0), M.Slate, ST2, { name = "Base" })
	for k = 1, 9 do cyl(0, -5 - k * 5, 0, 6, 104 - k * k * 1.15, M.Slate, ST2:Lerp(rgb(70, 66, 62), k / 10)) end
	-- a colina invisível
	for _, q in { { 0, 0, 300 }, { 0, 0, 290 } } do
		P(m, b, V3.new(q[3], q[3], q[3]), at(q[1], -c.y - 78, q[2]), M.SmoothPlastic, rgb(214, 226, 222), { shape = "Ball", t = 0.94, collide = false, shadow = false, name = "ColinaInvisivel" })
	end
	-- muralha
	local function battlement(base, len)
		for x = -len / 2 + 1.5, len / 2 - 1.5, 5 do P(m, base, V3.new(2.6, 3, 2), at(x, 0, 0), M.Brick, ST) end
	end
	for k = 0, 3 do
		local w = b * ang(0, k * pi / 2, 0) * at(0, 0, 44)
		if k == 0 then
			for _, s in { -1, 1 } do P(m, w, V3.new(36, 20, 3), at(s * 26, 10, 0), M.Brick, ST) end
			P(m, w, V3.new(16, 8, 3), at(0, 16, 0), M.Brick, ST)
			for _, s in { -1, 1 } do P(m, w, V3.new(1.4, 12, 4), at(s * 8, 6, 0), M.Limestone, ST2) end
			P(m, w, V3.new(17.4, 1.4, 4), at(0, 12.4, 0), M.Limestone, ST2)
		else
			P(m, w, V3.new(88, 20, 3), at(0, 10, 0), M.Brick, ST)
		end
		battlement(w * at(0, 21.5, 0), 88)
		local t = b * ang(0, k * pi / 2, 0)
		local tp = (t * at(44, 0, 44)).Position - b.Position
		cyl(tp.X, 16, tp.Z, 34, 17, M.Brick, ST)
		cyl(tp.X, 33.5, tp.Z, 2, 20, M.Limestone, ST2)
		for i = 0, 13 do cyl(tp.X, 35 + i * 1.7, tp.Z, 1.75, 20.5 - i * 1.45, M.RoofShingles, SL) end
		cyl(tp.X, 62, tp.Z, 8, 0.4, M.Metal, rgb(60, 60, 60))
		P(m, b, V3.new(5, 2.6, 0.2), at(tp.X + 2.6, 64, tp.Z), M.Fabric, rgb(120, 24, 28), { collide = false })
	end
	-- salão do trono (entrada voltada para +Z)
	local h = b * at(0, 0, -10)
	local HW, HD, HH = 40, 50, 30
	P(m, h, V3.new(HW, 0.5, HD), at(0, 0.2, 0), M.Marble, rgb(176, 170, 160), { name = "PisoSalao" })
	wall(m, h * at(0, 0, HD / 2), HW, HH, 2, M.Brick, ST, { { -5, 5, 0, 13 } })
	wall(m, h * at(0, 0, -HD / 2), HW, HH, 2, M.Brick, ST, { { -4, 4, 12, 24 } })
	P(m, h, V3.new(8, 12, 0.3), at(0, 18, -HD / 2), M.Glass, rgb(170, 60, 52), { t = 0.35, name = "Vitral" })
	for _, s in { -1, 1 } do
		wall(m, h * at(s * HW / 2, 0, 0) * ang(0, pi / 2, 0), HD, HH, 2, M.Brick, ST, { { -15, -11, 8, 20 }, { -2, 2, 8, 20 }, { 11, 15, 8, 20 } })
		for _, z in { -13, 0, 13 } do
			P(m, h, V3.new(0.3, 12, 4), at(s * HW / 2, 14, z), M.Glass, rgb(196, 176, 110), { t = 0.4 })
		end
		for _, z in { -18, -6, 6, 18 } do
			P(m, h, V3.new(HH, 2.4, 2.4), at(s * 13, HH / 2, z) * UP, M.Limestone, ST, { shape = "Cylinder" })
			P(m, h, V3.new(3.6, 1.6, 3.6), at(s * 13, 0.9, z), M.Limestone, ST2)
			P(m, h, V3.new(3.6, 1.6, 3.6), at(s * 13, HH - 0.8, z), M.Limestone, ST2)
			local fl = P(m, h, V3.new(0.7, 1.3, 0.7), at(s * 11.4, 8.4, z), M.Neon, rgb(255, 176, 84), { collide = false, shadow = false, name = "Tocha" })
			light(fl, "PointLight", { Color = rgb(255, 160, 76), Brightness = 1.4, Range = 22 })
			P(m, h, V3.new(0.4, 2, 0.4), at(s * 11.5, 7, z), M.Metal, rgb(40, 40, 40), { collide = false })
		end
		local rs = math.atan2(14, HW / 2 + 2)
		local L = math.sqrt(14 ^ 2 + 22 ^ 2) + 1
		P(m, h * at(0, HH + 14, 0) * ang(0, 0, -s * rs), V3.new(L, 1, HD + 5), at(s * L / 2, 0, 0), M.RoofShingles, SL)
		for _, e in { -1, 1 } do
			P(m, h * at(0, HH + 6.4, e * HD / 2) * ang(0, s * pi / 2, 0), V3.new(1.6, 12.8, 20), at(0, 0, -10), M.Brick, ST, { wedge = true })
		end
	end
	P(m, h, V3.new(7, 0.12, 44), at(0, 0.5, 2), M.Fabric, rgb(128, 24, 28), { collide = false })
	for k = 0, 2 do P(m, h, V3.new(18 - k * 3, 0.9, 9 - k * 1.6), at(0, 0.7 + k * 0.9, -19), M.Marble, rgb(150, 144, 138)) end
	local th = h * at(0, 3, -19.6) * ang(0, pi, 0)
	local GO = rgb(170, 134, 56)
	P(m, th, V3.new(6, 1.8, 4.6), at(0, 0.9, 0), M.Wood, DARK); P(m, th, V3.new(6, 12, 1), at(0, 6, 2.6), M.Wood, DARK)
	P(m, th, V3.new(4.6, 9, 0.4), at(0, 6.4, 2), M.Fabric, rgb(120, 24, 28))
	for _, s in { -1, 1 } do
		P(m, th, V3.new(0.9, 3.4, 4.6), at(s * 3, 2.4, 0), M.Wood, DARK)
		P(m, th, V3.new(1.4, 1.4, 1.4), at(s * 3, 12.4, 2.6), M.Metal, GO, { shape = "Ball", r = 0.2 })
	end
	local king = puppet("Rei", true)
	local move = th * at(0, 5.1, -0.2) * king.PrimaryPart.CFrame:Inverse()
	for _, d in king:GetDescendants() do
		if d:IsA("BasePart") then d.CFrame = move * d.CFrame end
	end
	king.Parent = m
	local kp = P(m, th, V3.new(3, 3, 1), at(0, 3, -4), M.SmoothPlastic, GO, { t = 1, collide = false, name = "PontoDoRei", tag = "Rei", shadow = false })
	prompt(kp, "Dar corda no Rei", "O Rei Animado", 12, 2)
	-- escada: degraus soltos sobre uma rampa invisível
	local s = Layout.Stairs
	local y0, y1 = Height.at(s.x, s.z0), c.y
	local n = 44
	for k = 0, n do
		local t = k / n
		P(m, at(), V3.new(11 + math.sin(k * 2.3), 0.9, 3.4), at(s.x + math.sin(k * 1.7) * 0.5, y0 + (y1 - y0) * t - 0.35, s.z0 + (s.z1 - s.z0) * t) * ang(0, math.sin(k * 3.1) * 0.05, 0), M.Slate, ST2, { collide = false, query = true, name = "Degrau" })
	end
	local a3, b3 = V3.new(s.x, y0, s.z0 + 2), V3.new(s.x, y1, s.z1 - 1)
	local L = (b3 - a3).Magnitude
	local ramp = CF.lookAt((a3 + b3) / 2, b3)
	P(m, ramp, V3.new(12, 1, L + 1), at(0, -0.5, 0), M.Slate, ST2, { t = 1, shadow = false, name = "Rampa" })
	for _, q in { -1, 1 } do P(m, ramp, V3.new(1, 12, L), at(q * 6.5, 5, 0), M.Slate, ST2, { t = 1, shadow = false, name = "Guarda" }) end
end

local function trees(par)
	local t = folder("Arvores", par)
	local spots = { { 40, 215 }, { -48, 235 }, { 85, 220 }, { -120, 200 }, { 170, 95 }, { -190, 110 }, { -205, -40 }, { 190, -60 }, { 90, -205 }, { -85, -215 }, { 60, 330 }, { -40, 400 }, { -210, 410 }, { 330, 110 }, { -350, 260 }, { 320, -250 }, { -320, -290 }, { 160, 400 }, { -70, 300 }, { 235, 250 }, { -370, -60 }, { 400, 40 }, { 24, 262 }, { -25, 168 } }
	for i, s in spots do
		local h = 9 + (i * 37 % 7)
		local b = at(s[1], Height.at(s[1], s[2]) - 0.6, s[2]) * ang(0, i * 1.3, 0)
		P(t, b, V3.new(h, 1.7, 1.7), at(0, h / 2, 0) * UP, M.Wood, rgb(92, 72, 54), { shape = "Cylinder" })
		for k = 0, 9 do
			local a, up = k * 2.4 + i, k / 9
			local rr = 4.6 * math.sin((0.18 + up * 0.72) * pi)
			local d = 8.4 - math.abs(up - 0.4) * 5
			P(t, b, V3.new(d, d, d), at(math.cos(a) * rr, h + up * 10 - 1, math.sin(a) * rr), M.LeafyGrass, rgb(74 + (k * 7 % 16), 98 + (k * 11 % 18), 48), { shape = "Ball", collide = false })
		end
	end
	-- postes de telefone seguindo a trilha
	local prev
	for z = 160, 330, 42 do
		local x = 26
		local b = at(x, Height.at(x, z), z)
		P(t, b, V3.new(30, 1, 1), at(0, 13, 0) * UP, M.Wood, rgb(88, 70, 54), { shape = "Cylinder" })
		P(t, b, V3.new(9, 0.6, 0.6), at(0, 25, 0), M.Wood, rgb(88, 70, 54))
		if prev then
			for _, s in { -4, 0, 4 } do
				local q0, q1 = (prev * at(s, 25.4, 0)).Position, (b * at(s, 25.4, 0)).Position
				local pts = {}
				for k = 0, 6 do local u = k / 6; pts[k] = q0:Lerp(q1, u) - V3.new(0, 4 * 2.2 * u * (1 - u), 0) end
				for k = 1, 6 do
					P(t, CF.lookAt((pts[k - 1] + pts[k]) / 2, pts[k]), V3.new(0.12, 0.12, (pts[k] - pts[k - 1]).Magnitude), at(), M.SmoothPlastic, rgb(26, 26, 26), { collide = false, shadow = false })
				end
			end
		end
		prev = b
	end
end

local function keys(par)
	local f = folder("Cordas", par)
	for _, k in Layout.Keys do
		local base
		if k.house then
			local h = Layout.Houses[k.house]
			base = at(h.x, Height.at(h.x, h.z) + 1, h.z) * ang(0, h.rot, 0) * at(k.lx, k.ly, k.lz)
			if k.house == 11 or k.house == 22 then base = base * at(0, 1.75, 0) end -- em cima da TV
		else
			base = at(k.x, Height.at(k.x, k.z) + k.ly, k.z)
			if k.id == 5 then base = base * at(3, 0, 0) end
		end
		local m = folder(`Corda{k.id}`, f, "Model")
		m:SetAttribute("Id", k.id)
		local BR = rgb(206, 168, 84)
		local s = P(m, base, V3.new(1.3, 0.24, 0.24), at(0, 0, 0) * UP, M.Metal, BR, { shape = "Cylinder", collide = false, r = 0.25, name = "Haste", tag = "CordaChave" })
		for _, q in { -1, 1 } do
			P(m, base, V3.new(0.2, 0.95, 0.95), at(q * 0.5, 0.95, 0) * ang(0, pi / 2, 0), M.Metal, BR, { shape = "Cylinder", collide = false, r = 0.25 })
			P(m, base, V3.new(0.22, 0.42, 0.42), at(q * 0.5, 0.95, 0) * ang(0, pi / 2, 0), M.Metal, rgb(70, 54, 26), { shape = "Cylinder", collide = false })
		end
		P(m, base, V3.new(0.45, 0.3, 0.2), at(0.2, -0.5, 0), M.Metal, BR, { collide = false })
		m.PrimaryPart = s
		light(s, "PointLight", { Color = rgb(255, 214, 140), Brightness = 0.6, Range = 7 })
		prompt(s, "Pegar", "Chave de corda", 8, 0.4)
		if k.id == 5 then P(f, base, V3.new(2, 2, 2), at(0, -1.7, 0), M.WoodPlanks, WOOD, { name = "Caixote" }) end
	end
end

local map = I.new("Folder")
map.Name = "Mapa"
local hs = folder("Casas", map)
for _, h in Layout.Houses do house(hs, h) end
town(map); waterTower(map); lounge(map); castle(map); trees(map); keys(map)
local cs = folder("Carros", map)
for i, c in Layout.Cars do car(cs, c, i) end
local sp = I.new("SpawnLocation")
sp.Name = "Inicio"; sp.Anchored = true; sp.Transparency = 1; sp.CanCollide = false; sp.Size = V3.new(6, 1, 6); sp.Neutral = true; sp.Duration = 0
sp.CFrame = at(Layout.Spawn.x, Height.at(Layout.Spawn.x, Layout.Spawn.z) + 0.6, Layout.Spawn.z)
sp.Parent = map

local assets = I.new("Folder")
assets.Name = "Assets"
local anim = puppet("Animacao", false)
anim.Parent = assets

fs.writeFile("assets/Map.rbxm", R.serializeModel({ map }))
fs.writeFile("assets/Assets.rbxm", R.serializeModel({ assets }))

-- prévia
local parts = {}
local function dump(root, off)
	for _, d in root:GetDescendants() do
		if d:IsA("BasePart") and d.Transparency < 0.99 then
			local cf = if off then off * d.CFrame else d.CFrame
			local sh = if d.ClassName == "WedgePart" then "Wedge" elseif d.ClassName == "Part" then d.Shape.Name else "Block"
			local l = d:FindFirstChildWhichIsA("PointLight") or d:FindFirstChildWhichIsA("SurfaceLight")
			table.insert(parts, { n = d.Name, s = { d.Size.X, d.Size.Y, d.Size.Z }, cf = { cf:GetComponents() }, m = d.Material.Name, c = { d.Color.R, d.Color.G, d.Color.B }, t = d.Transparency, sh = sh, own = d.Parent.Name,
				l = if l then { l.Brightness, l.Range, l.Color.R, l.Color.G, l.Color.B } else nil })
		end
	end
end
dump(map)
local px, pz = 9, 196 -- só na prévia: uma Animação de pé na trilha
local foot = at(px, Height.at(px, pz), pz) * ang(0, pi, 0)
dump(assets, foot)
local hf = { half = 640, step = 4, y = {} }
for z = -640, 640, 4 do for x = -640, 640, 4 do table.insert(hf.y, math.round(Height.at(x, z) * 100) / 100) end end
fs.writeDir("build")
fs.writeFile("build/map.json", serde.encode("json", { parts = parts, height = hf }))
print(`{#parts} partes visiveis`)
