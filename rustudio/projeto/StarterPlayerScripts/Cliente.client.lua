-- Liga a interface, os controles e os efeitos do jogador.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local StarterGui = game:GetService("StarterGui")
local TextChatService = game:GetService("TextChatService")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Config"))
local Remotes = ReplicatedStorage:WaitForChild("Remotes")
local Modulos = script.Parent:WaitForChild("Modulos")
local BuracoNegro = require(Modulos:WaitForChild("BuracoNegro"))
local Efeitos = require(Modulos:WaitForChild("Efeitos"))
local Espaco = require(Modulos:WaitForChild("Espaco"))
local Interface = require(Modulos:WaitForChild("Interface"))
local MeuCorpo = require(Modulos:WaitForChild("MeuCorpo"))
local Mundos = require(ReplicatedStorage:WaitForChild("Mundos"))
local PainelAdmin = require(Modulos:WaitForChild("PainelAdmin"))
local PainelDeVoo = require(Modulos:WaitForChild("PainelDeVoo"))
local Poses = require(Modulos:WaitForChild("Poses"))
local Universo = require(Modulos:WaitForChild("Universo"))
local Uso = require(Modulos:WaitForChild("Uso"))
local Viagem = require(Modulos:WaitForChild("Viagem"))
local Voo = require(Modulos:WaitForChild("Voo"))

local eu = Players.LocalPlayer

for _, c in { Enum.CoreGuiType.Backpack, Enum.CoreGuiType.Health, Enum.CoreGuiType.EmotesMenu } do
	pcall(StarterGui.SetCoreGuiEnabled, StarterGui, c, false)
end

------------------------------------------------------------------ ações do painel

local acoes = {
	{ id = "npc", tecla = "N", nome = "Novo NPC" },
	{ id = "gravidade", tecla = "G", nome = "Gravidade" },
	{ id = "ragdoll", tecla = "R", nome = "Ragdoll" },
	{ id = "limpar", tecla = "L", nome = "Limpar" },
	-- estas duas só aparecem fora da Terra
	{ id = "foguete", tecla = "F", nome = "Foguete" },
	{ id = "terra", tecla = "T", nome = "Voltar à Terra" },
	-- só para o dono e os administradores
	{ id = "admin", tecla = "P", nome = "Painel de admin" },
}

local function acionar(id)
	Efeitos.tocar("clique")
	if id == "ragdoll" then
		MeuCorpo.alternar()
	elseif id == "npc" then
		Remotes.Acao:FireServer("npc", workspace.CurrentCamera.CFrame.LookVector)
	elseif id == "foguete" then
		Voo.tecla()
	elseif id == "admin" then
		PainelAdmin.alternar()
	else
		Remotes.Acao:FireServer(id)
	end
end

Interface.aoAcionar = acionar
Interface.aoEscolher = Uso.escolher
Interface.aoUsar = function(sim)
	if sim then
		Uso.apertar()
	else
		Uso.soltar()
	end
end
Interface.criar(Uso.FERRAMENTAS, acoes)
PainelDeVoo.criar()
PainelAdmin.iniciar()

Efeitos.aoAvisar = Interface.avisar
Efeitos.aoReceberRecado = Interface.recado
Efeitos.aoEmpurrar = Poses.empurrou
Efeitos.aoPousar = function(nome, n, total)
	PainelDeVoo.titulo(nome, "primeiro pouso aqui! " .. n .. " de " .. total)
end
Efeitos.aoEvento = PainelDeVoo.titulo
Efeitos.iniciar(Remotes.Efeito)

------------------------------------------------------------------ o corpo do jogador

MeuCorpo.aoMudar = function(mole)
	Uso.cancelar()
	if mole then
		Interface.dica("Pular levanta mais rápido. R fica mole de propósito.", 4)
	end
end
MeuCorpo.aoNascer = function()
	Uso.escolher(Uso.atual())
end
Poses.iniciar()
MeuCorpo.iniciar()
Uso.iniciar()
Viagem.iniciar()
Voo.iniciar()
BuracoNegro.iniciar()
Universo.aoChegar = PainelDeVoo.titulo
Universo.aoClarao = PainelDeVoo.clarao
Universo.iniciar()
task.spawn(Espaco.construir, 0.006)

------------------------------------------------------------------ controles

-- mouse
UserInputService.InputBegan:Connect(function(inp, usado)
	if inp.UserInputType == Enum.UserInputType.MouseButton1 and not usado then
		Uso.apertar()
	end
end)
UserInputService.InputEnded:Connect(function(inp)
	if inp.UserInputType == Enum.UserInputType.MouseButton1 then
		Uso.soltar()
	end
end)
UserInputService.InputChanged:Connect(function(inp)
	if inp.UserInputType == Enum.UserInputType.MouseWheel and not PainelAdmin.aberto then
		Uso.roda(math.sign(inp.Position.Z))
	end
end)
UserInputService.JumpRequest:Connect(MeuCorpo.apressar)

-- teclado e controle: as teclas estão em ReplicatedStorage.Inputs.Jogo
local jogo = ReplicatedStorage:WaitForChild("Inputs"):WaitForChild("Jogo")
local function aoApertar(nome, f, fim)
	local a = jogo:WaitForChild(nome)
	a.Pressed:Connect(function()
		-- escrevendo no chat ou no painel, as letras não são comandos
		if not UserInputService:GetFocusedTextBox() then
			f()
		end
	end)
	if fim then
		a.Released:Connect(fim)
	end
end
for i = 1, #Uso.FERRAMENTAS do
	aoApertar("Ferramenta" .. i, function()
		Uso.escolher(i)
	end)
end
aoApertar("Proxima", function()
	Uso.trocar(1)
end)
aoApertar("Anterior", function()
	Uso.trocar(-1)
end)
aoApertar("Usar", Uso.apertar, Uso.soltar)
aoApertar("NovoNPC", function()
	acionar("npc")
end)
aoApertar("Gravidade", function()
	acionar("gravidade")
end)
aoApertar("Ragdoll", function()
	acionar("ragdoll")
end)
aoApertar("Limpar", function()
	acionar("limpar")
end)
aoApertar("Foguete", function()
	acionar("foguete")
end)
aoApertar("Terra", function()
	acionar("terra")
end)
aoApertar("Admin", function()
	acionar("admin")
end)
task.spawn(function()
	-- U: mapa do universo
	if jogo:WaitForChild("Universo", 10) then
		aoApertar("Universo", Universo.alternarPainel)
	end
end)
aoApertar("Subir", function()
	Voo.sobe = true
end, function()
	Voo.sobe = false
end)
aoApertar("Descer", function()
	Voo.desce = true
end, function()
	Voo.desce = false
end)
aoApertar("Correr", function()
	MeuCorpo.correr(true)
end, function()
	MeuCorpo.correr(false)
end)

-- mouse, toque ou controle?
local function entrada()
	local p = UserInputService.PreferredInput
	Uso.mouse = p == Enum.PreferredInput.KeyboardAndMouse
	local modo = if Uso.mouse then "mouse" elseif p == Enum.PreferredInput.Touch then "toque" else "controle"
	Interface.modoDeEntrada(modo)
	PainelDeVoo.modoDeEntrada(modo)
	Interface.escolher(Uso.atual())
end
UserInputService:GetPropertyChangedSignal("PreferredInput"):Connect(entrada)
entrada()

------------------------------------------------------------------ dono e administradores

local function meuCargo()
	Interface.mostrarAcao("admin", eu:GetAttribute("Cargo") ~= nil)
end
eu:GetAttributeChangedSignal("Cargo"):Connect(meuCargo)
meuCargo()

-- etiqueta do cargo antes do nome, no chat
local ETIQUETA = { Dono = '<font color="#FFC531">[DONO]</font> ', Admin = '<font color="#78D2FF">[ADMIN]</font> ' }
TextChatService.OnIncomingMessage = function(msg)
	local p = msg.TextSource and Players:GetPlayerByUserId(msg.TextSource.UserId)
	local etiqueta = p and ETIQUETA[p:GetAttribute("Cargo")]
	if not etiqueta then
		return nil
	end
	local props = Instance.new("TextChatMessageProperties")
	props.PrefixText = etiqueta .. msg.PrefixText
	return props
end

------------------------------------------------------------------ números do painel

local function numeros()
	Interface.valor("npc", (workspace:GetAttribute("NPCs") or 0) .. "/" .. Config.MaxNPCs)
	local m = Viagem.mundo
	local daTerra = Config.Gravidades[workspace:GetAttribute("IndiceGravidade") or 1].nome
	Interface.valor("gravidade", if m == Mundos.terra then daTerra elseif m then (string.format("%.2f", m.gravidade):gsub("%.", ",")) else "zero")
	Interface.mostrarAcao("foguete", m ~= Mundos.terra)
	Interface.mostrarAcao("terra", m ~= Mundos.terra)
end
Viagem.aoMudar = function()
	Voo.chegou()
	numeros()
end
workspace:GetAttributeChangedSignal("NPCs"):Connect(numeros)
workspace:GetAttributeChangedSignal("IndiceGravidade"):Connect(numeros)
numeros()
