-- Ajudantes pra criar peças leves (sem sombra, ancoradas) na hora de montar o arquivo
local roblox = require("@lune/roblox")
local Instance, CFrame, Vector3, Color3, Enum = roblox.Instance, roblox.CFrame, roblox.Vector3, roblox.Color3, roblox.Enum
local UDim2, UDim = roblox.UDim2, roblox.UDim

local Pecas = {}

function Pecas.criar(classe: string, nome: string, pai, props)
	local item = Instance.new(classe)
	item.Name = nome
	for chave, valor in props or {} do
		(item :: any)[chave] = valor
	end
	item.Parent = pai
	return item
end

-- forma: "Bloco" | "Bola" | "Cilindro" | "Cunha"
function Pecas.peca(pai, nome: string, forma: string, tamanho, cframe, cor, material, props)
	local p = Instance.new(if forma == "Cunha" then "WedgePart" else "Part")
	p.Name = nome
	if forma == "Bola" then
		p.Shape = Enum.PartType.Ball
	elseif forma == "Cilindro" then
		p.Shape = Enum.PartType.Cylinder
	end
	p.Size = tamanho
	p.CFrame = cframe
	p.Color = cor
	p.Material = material or Enum.Material.SmoothPlastic
	p.Anchored = true
	p.CastShadow = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for chave, valor in props or {} do
		(p :: any)[chave] = valor
	end
	p.Parent = pai
	return p
end

function Pecas.placa(peca, face: string, texto: string, cor, fundo, pixels: number?)
	local gui = Pecas.criar("SurfaceGui", "Placa", peca, {
		Face = (Enum.NormalId :: any)[face],
		SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud,
		PixelsPerStud = pixels or 40,
		LightInfluence = 0,
		Active = false,
		MaxDistance = 220,
	})
	return Pecas.criar("TextLabel", "Texto", gui, {
		Size = UDim2.fromScale(1, 1),
		BackgroundColor3 = fundo or Color3.fromRGB(8, 12, 28),
		BorderSizePixel = 0,
		TextColor3 = cor or Color3.new(1, 1, 1),
		Font = Enum.Font.FredokaOne,
		TextScaled = true,
		Text = texto,
	})
end

function Pecas.prompt(peca, nome: string, acao: string, objeto: string, tecla: string, props)
	local p = Pecas.criar("ProximityPrompt", nome, peca, {
		ActionText = acao,
		ObjectText = objeto,
		KeyboardKeyCode = (Enum.KeyCode :: any)[tecla],
		RequiresLineOfSight = false,
		MaxActivationDistance = 9,
		HoldDuration = 0,
	})
	for chave, valor in props or {} do
		(p :: any)[chave] = valor
	end
	return p
end

return Pecas
