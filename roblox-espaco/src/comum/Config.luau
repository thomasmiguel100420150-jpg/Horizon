-- ReplicatedStorage > Config
-- TUDO que você vai querer mudar fica aqui: preços, IDs de Robux, naves, minérios e planetas.

local cor = Color3.fromRGB
local M = Enum.Material

local Config = {}

Config.NomeDoJogo = "Horizonte Estelar"
Config.VersaoDoSave = 1

------------------------------------------------------------------
-- 1) ROBUX: cole aqui os IDs criados no Creator Hub (create.roblox.com).
--    Enquanto o id for 0: no Studio a compra é grátis pra testar,
--    e no jogo publicado aparece "ainda não configurado".
--    O campo "robux" é só o texto do botão enquanto o id for 0.
------------------------------------------------------------------
Config.Passes = {
	{ id = "DobroDinheiro", passe = 0, robux = 249, icone = "💰", nome = "Dinheiro em Dobro", texto = "Tudo que você vender vale 2x, pra sempre." },
	{ id = "MochilaGigante", passe = 0, robux = 149, icone = "🎒", nome = "Mochila Gigante", texto = "Carrega 3x mais minério por viagem." },
	{ id = "LaserTurbo", passe = 0, robux = 199, icone = "⚡", nome = "Laser Turbo", texto = "Seu laser dá 2x mais dano nos minérios." },
	{ id = "Radar", passe = 0, robux = 99, icone = "📡", nome = "Radar de Relíquias", texto = "Mostra onde está a relíquia do planeta em que você pousou." },
}

-- Produtos de desenvolvedor (podem ser comprados várias vezes)
Config.PacotesDeDinheiro = {
	{ id = "Pacote1", produto = 0, robux = 25, dinheiro = 2500, icone = "🪙", nome = "Punhado de Créditos" },
	{ id = "Pacote2", produto = 0, robux = 99, dinheiro = 15000, icone = "💵", nome = "Maleta de Créditos" },
	{ id = "Pacote3", produto = 0, robux = 299, dinheiro = 75000, icone = "🏦", nome = "Cofre de Créditos" },
	{ id = "Pacote4", produto = 0, robux = 799, dinheiro = 400000, icone = "🌌", nome = "Tesouro Galáctico" },
}

------------------------------------------------------------------
-- 2) NAVES
--    preco = dinheiro do jogo | passe + robux = nave paga com Robux
--    salto = até qual galáxia ela chega (1 a 5) | bonus = quanto a máquina paga a mais
------------------------------------------------------------------
Config.NaveInicial = "Pioneira"
Config.Naves = {
	{ id = "Pioneira", nome = "Pioneira", preco = 0, velocidade = 140, salto = 1, bonus = 0, texto = "Velha, mas guerreira." },
	{ id = "Cometa", nome = "Cometa", preco = 1500, velocidade = 200, salto = 1, bonus = 0.05, texto = "Leve e ligeira." },
	{ id = "Falcao", nome = "Falcão Lunar", preco = 6000, velocidade = 240, salto = 2, bonus = 0.10, texto = "Abre a galáxia de Andrômeda." },
	{ id = "Nebulosa", nome = "Nebulosa", preco = 60000, velocidade = 290, salto = 3, bonus = 0.15, texto = "Abre a galáxia do Triângulo." },
	{ id = "Tita", nome = "Titã", preco = 350000, velocidade = 340, salto = 4, bonus = 0.20, texto = "Abre a galáxia do Redemoinho." },
	{ id = "Singularidade", nome = "Singularidade", preco = 2000000, velocidade = 420, salto = 5, bonus = 0.30, texto = "Abre a galáxia do Olho Negro." },

	{ id = "Relampago", nome = "Relâmpago", passe = 0, robux = 149, velocidade = 300, salto = 2, bonus = 0.15, texto = "Rasga o espaço em dois." },
	{ id = "Dragao", nome = "Dragão Cósmico", passe = 0, robux = 399, velocidade = 360, salto = 3, bonus = 0.25, texto = "Asas de fogo estelar." },
	{ id = "Fantasma", nome = "Fantasma", passe = 0, robux = 699, velocidade = 420, salto = 4, bonus = 0.35, texto = "Ninguém vê, todo mundo inveja." },
	{ id = "Leviata", nome = "Leviatã Estelar", passe = 0, robux = 1299, velocidade = 500, salto = 5, bonus = 0.50, texto = "O universo inteiro liberado." },
}

------------------------------------------------------------------
-- 3) MINERAÇÃO E MELHORIAS
------------------------------------------------------------------
Config.Mineracao = {
	Alcance = 26, -- studs
	Intervalo = 0.35, -- segundos entre tiros do laser
	Renascer = 25, -- segundos pra nascer outro minério
	PorPlaneta = 22, -- minérios ao mesmo tempo em cada planeta
	ChanceVeiaRica = 0.10, -- veia rica dá 5 de uma vez
	QuantidadeVeiaRica = 5,
}
Config.Melhorias = {
	laser = { nome = "Laser", icone = "🔫", maximo = 15, precoBase = 60, cresce = 2.1 },
	mochila = { nome = "Mochila", icone = "🎒", maximo = 20, precoBase = 50, cresce = 1.8 },
}
Config.BonusPorReliquia = 0.02 -- cada relíquia diferente descoberta aumenta a venda em 2%
Config.ReliquiaRenasce = 120 -- segundos
Config.BonusDescoberta = { 60, 400, 2500, 15000, 80000 } -- primeira visita, por galáxia

Config.Minerios = {
	Ferro = { ordem = 1, nome = "Ferro", valor = 5, vida = 3, cor = cor(196, 120, 86) },
	Cobre = { ordem = 2, nome = "Cobre", valor = 8, vida = 4, cor = cor(255, 146, 72) },
	Silicio = { ordem = 3, nome = "Silício", valor = 12, vida = 5, cor = cor(160, 190, 220) },
	Metano = { ordem = 4, nome = "Gelo de Metano", valor = 22, vida = 10, cor = cor(120, 230, 255) },
	Titanio = { ordem = 5, nome = "Titânio", valor = 30, vida = 13, cor = cor(205, 215, 235) },
	Ouro = { ordem = 6, nome = "Ouro", valor = 42, vida = 16, cor = cor(255, 205, 50) },
	Platina = { ordem = 7, nome = "Platina", valor = 110, vida = 34, cor = cor(190, 255, 235) },
	Helio3 = { ordem = 8, nome = "Hélio-3", valor = 150, vida = 42, cor = cor(255, 235, 140) },
	Diamante = { ordem = 9, nome = "Diamante", valor = 200, vida = 52, cor = cor(130, 245, 255) },
	Uranio = { ordem = 10, nome = "Urânio", valor = 500, vida = 110, cor = cor(130, 255, 70) },
	Iridio = { ordem = 11, nome = "Irídio", valor = 700, vida = 135, cor = cor(200, 140, 255) },
	Estelita = { ordem = 12, nome = "Estelita", valor = 950, vida = 160, cor = cor(255, 120, 200) },
	Neutronio = { ordem = 13, nome = "Neutrônio", valor = 2400, vida = 340, cor = cor(90, 130, 255) },
	Antimateria = { ordem = 14, nome = "Antimatéria", valor = 3300, vida = 420, cor = cor(255, 60, 110) },
	MateriaEscura = { ordem = 15, nome = "Matéria Escura", valor = 4500, vida = 500, cor = cor(150, 50, 255) },
}

------------------------------------------------------------------
-- 3.5) TUTORIAL, DIÁRIO, PRESENTES E RENASCIMENTO
--      Os prêmios em dinheiro crescem sozinhos conforme a melhor nave do player.
------------------------------------------------------------------
Config.Tutorial = {
	"Siga as setas até a sua nave e sente no banco do piloto",
	"Abra o MAPA e viaje pra Lua",
	"Aperte POUSAR e deixa a nave descer",
	"Siga as setas até um cristal e toque nele pra minerar",
	"Junte 10 minérios na mochila",
	"Volte pra nave e coloque os minérios na MÁQUINA",
	"Agora aperte o botão vermelho VENDER",
	"Abra a OFICINA e melhore o seu laser",
}
Config.PremioTutorial = 250
Config.Escala = { 1, 6, 40, 250, 1300 } -- multiplica os prêmios, pelo salto da nave
Config.Diario = { 200, 300, 450, 600, 800, 1000, 2500 } -- 7 dias seguidos, depois repete
Config.Presentes = { -- tempo jogado no dia
	{ minutos = 2, dinheiro = 100 },
	{ minutos = 6, dinheiro = 200 },
	{ minutos = 12, dinheiro = 350 },
	{ minutos = 20, dinheiro = 600 },
	{ minutos = 32, dinheiro = 1000 },
	{ minutos = 50, dinheiro = 2000 },
}
Config.Renascimento = { precoBase = 50000, cresce = 4, bonus = 0.5 } -- cada um soma +50% em toda venda

------------------------------------------------------------------
-- 4) UNIVERSO: 5 galáxias > sistemas > planetas
--    raio em studs (250 a 480) | gravidade: 1 = igual à Terra
--    ceu = cor da atmosfera (sem ceu = astro sem ar, céu preto com estrelas)
--    enfeite: "pedra", "cristal", "arvore", "gelo" ou "cogumelo"
--    reliquia = { nome, ícone, valor }
------------------------------------------------------------------
Config.Estacao = Vector3.new(0, 0, 0)

Config.Galaxias = {
	{
		id = "ViaLactea", nome = "Via Láctea", icone = "🌌", salto = 1, cor = cor(120, 170, 255),
		texto = "Nossa casa. O melhor lugar pra começar.",
		sistemas = {
			{
				id = "Solar", nome = "Sistema Solar", centro = Vector3.new(0, -100, 3600),
				estrela = { nome = "Sol", raio = 520, cor = cor(255, 205, 90) },
				planetas = {
					{ id = "Mercurio", nome = "Mercúrio", raio = 250, cor = cor(150, 140, 132), cor2 = cor(105, 98, 95), material = M.Slate, gravidade = 0.38, enfeite = "pedra", minerios = { "Ferro", "Silicio", "Cobre" }, reliquia = { "Sonda Derretida", "🛰️", 180 } },
					{ id = "Venus", nome = "Vênus", raio = 330, cor = cor(226, 178, 98), cor2 = cor(190, 122, 60), material = M.Sandstone, gravidade = 0.9, ceu = cor(240, 190, 90), enfeite = "pedra", minerios = { "Cobre", "Silicio", "Ferro" }, reliquia = { "Pérola de Ácido", "🟡", 220 } },
					{ id = "Terra", nome = "Terra", raio = 340, cor = cor(46, 110, 205), cor2 = cor(76, 160, 72), chao = cor(86, 150, 70), material = M.Grass, gravidade = 1, ceu = cor(150, 200, 255), enfeite = "arvore", minerios = { "Ferro", "Cobre", "Ouro" }, pesos = { 60, 36, 4 }, reliquia = { "Máscara Antiga", "🗿", 250 } },
					{ id = "Lua", nome = "Lua", raio = 250, cor = cor(200, 200, 205), cor2 = cor(150, 150, 158), material = M.Concrete, gravidade = 0.2, enfeite = "pedra", minerios = { "Ferro", "Cobre" }, pesos = { 70, 30 }, reliquia = { "Bandeira Perdida", "🚩", 150 } },
					{ id = "Marte", nome = "Marte", raio = 300, cor = cor(200, 92, 56), cor2 = cor(150, 62, 40), material = M.Sand, gravidade = 0.4, ceu = cor(232, 150, 110), enfeite = "pedra", minerios = { "Ferro", "Cobre", "Titanio" }, pesos = { 50, 35, 15 }, reliquia = { "Robô Explorador", "🤖", 320 } },
					{ id = "Jupiter", nome = "Júpiter", raio = 480, cor = cor(216, 176, 132), cor2 = cor(168, 108, 76), faixas = true, material = M.Limestone, gravidade = 1.3, ceu = cor(230, 180, 130), enfeite = "cristal", minerios = { "Silicio", "Metano", "Ouro" }, pesos = { 50, 35, 15 }, reliquia = { "Olho da Tempestade", "🌀", 600 } },
					{ id = "Saturno", nome = "Saturno", raio = 420, cor = cor(232, 206, 150), cor2 = cor(200, 166, 110), faixas = true, aneis = cor(222, 200, 160), material = M.Sandstone, gravidade = 1, ceu = cor(240, 215, 160), enfeite = "cristal", minerios = { "Silicio", "Titanio", "Ouro" }, pesos = { 45, 35, 20 }, reliquia = { "Fragmento de Anel", "💍", 700 } },
					{ id = "Urano", nome = "Urano", raio = 380, cor = cor(150, 226, 230), cor2 = cor(110, 190, 210), aneis = cor(180, 230, 235), material = M.Ice, gravidade = 0.85, ceu = cor(170, 235, 240), enfeite = "gelo", minerios = { "Metano", "Titanio" }, reliquia = { "Chuva de Diamante", "💎", 800 } },
					{ id = "Netuno", nome = "Netuno", raio = 380, cor = cor(58, 92, 220), cor2 = cor(110, 150, 250), faixas = true, material = M.Glacier, gravidade = 1.1, ceu = cor(90, 130, 245), enfeite = "gelo", minerios = { "Metano", "Titanio", "Ouro" }, reliquia = { "Tridente Congelado", "🔱", 900 } },
					{ id = "Plutao", nome = "Plutão", raio = 250, cor = cor(214, 190, 166), cor2 = cor(240, 232, 220), material = M.Snow, gravidade = 0.15, enfeite = "gelo", minerios = { "Metano", "Ouro" }, reliquia = { "Coração de Gelo", "💙", 1000 } },
				},
			},
			{
				id = "AlfaCentauri", nome = "Alfa Centauri", centro = Vector3.new(7600, 500, -600),
				estrela = { nome = "Proxima Centauri", raio = 340, cor = cor(255, 110, 70) },
				planetas = {
					{ id = "ProximaB", nome = "Proxima b", raio = 310, cor = cor(150, 80, 70), cor2 = cor(70, 110, 120), material = M.Rock, gravidade = 1.1, ceu = cor(255, 140, 110), enfeite = "cogumelo", minerios = { "Cobre", "Titanio", "Ouro" }, reliquia = { "Semente Alienígena", "🌱", 650 } },
					{ id = "ProximaD", nome = "Proxima d", raio = 250, cor = cor(120, 60, 50), cor2 = cor(230, 90, 40), material = M.Basalt, gravidade = 0.6, enfeite = "pedra", minerios = { "Ferro", "Titanio" }, reliquia = { "Brasa Eterna", "🔥", 550 } },
				},
			},
			{
				id = "Trappist", nome = "TRAPPIST-1", centro = Vector3.new(-7600, -500, -600),
				estrela = { nome = "TRAPPIST-1", raio = 300, cor = cor(255, 80, 60) },
				planetas = {
					{ id = "Trappist1b", nome = "TRAPPIST-1b", raio = 270, cor = cor(90, 60, 60), cor2 = cor(255, 110, 40), material = M.CrackedLava, gravidade = 1, ceu = cor(255, 110, 70), enfeite = "pedra", minerios = { "Ferro", "Ouro" }, reliquia = { "Martelo Vulcânico", "🔨", 750 } },
					{ id = "Trappist1e", nome = "TRAPPIST-1e", raio = 310, cor = cor(50, 130, 150), cor2 = cor(120, 90, 160), chao = cor(120, 90, 160), material = M.LeafyGrass, gravidade = 0.8, ceu = cor(255, 170, 190), enfeite = "cogumelo", minerios = { "Silicio", "Titanio", "Ouro" }, reliquia = { "Flor de Sete Sóis", "🌺", 850 } },
					{ id = "Trappist1h", nome = "TRAPPIST-1h", raio = 260, cor = cor(190, 215, 235), cor2 = cor(140, 170, 210), material = M.Ice, gravidade = 0.5, enfeite = "gelo", minerios = { "Metano", "Ouro" }, reliquia = { "Mapa de Gelo", "🗺️", 950 } },
				},
			},
		},
	},
	{
		id = "Andromeda", nome = "Andrômeda", icone = "💫", salto = 2, cor = cor(255, 150, 220),
		texto = "Vizinha gigante. Platina, hélio-3 e diamante.",
		sistemas = {
			{
				id = "Aurora", nome = "Sistema Aurora", centro = Vector3.new(9500, 1500, 9000),
				estrela = { nome = "Aurora", raio = 420, cor = cor(130, 200, 255) },
				planetas = {
					{ id = "Boreal", nome = "Boreal", raio = 330, cor = cor(40, 150, 130), cor2 = cor(120, 255, 190), material = M.Grass, gravidade = 0.8, ceu = cor(110, 255, 200), enfeite = "arvore", minerios = { "Ouro", "Platina" }, reliquia = { "Lanterna Boreal", "🏮", 3000 } },
					{ id = "Cristalia", nome = "Cristália", raio = 290, cor = cor(170, 120, 240), cor2 = cor(230, 190, 255), material = M.Salt, gravidade = 0.5, ceu = cor(200, 160, 255), enfeite = "cristal", minerios = { "Platina", "Diamante" }, reliquia = { "Coroa de Cristal", "👑", 4500 } },
					{ id = "Ferrugem", nome = "Ferrugem", raio = 350, cor = cor(150, 80, 45), cor2 = cor(90, 55, 45), material = M.Ground, gravidade = 1, ceu = cor(220, 140, 90), enfeite = "pedra", minerios = { "Titanio", "Platina", "Helio3" }, reliquia = { "Motor Ancestral", "⚙️", 3800 } },
				},
			},
			{
				id = "Medusa", nome = "Sistema Medusa", centro = Vector3.new(4500, 3000, 13000),
				estrela = { nome = "Medusa", raio = 460, cor = cor(255, 130, 200) },
				planetas = {
					{ id = "Coralis", nome = "Coralis", raio = 340, cor = cor(255, 120, 130), cor2 = cor(255, 200, 160), material = M.Sand, gravidade = 0.7, ceu = cor(255, 170, 180), enfeite = "cogumelo", minerios = { "Platina", "Helio3" }, reliquia = { "Concha Cantante", "🐚", 4200 } },
					{ id = "Vespera", nome = "Véspera", raio = 420, cor = cor(255, 170, 90), cor2 = cor(200, 90, 120), faixas = true, aneis = cor(255, 200, 170), material = M.Limestone, gravidade = 1.1, ceu = cor(255, 170, 120), enfeite = "cristal", minerios = { "Helio3", "Diamante" }, reliquia = { "Sino do Crepúsculo", "🔔", 5200 } },
					{ id = "Gorgona", nome = "Górgona", raio = 280, cor = cor(90, 120, 80), cor2 = cor(150, 180, 90), material = M.Cobblestone, gravidade = 0.9, enfeite = "pedra", minerios = { "Platina", "Diamante" }, reliquia = { "Estátua de Serpente", "🐍", 5600 } },
				},
			},
		},
	},
	{
		id = "Triangulo", nome = "Triângulo", icone = "🔺", salto = 3, cor = cor(130, 255, 190),
		texto = "Radiação forte e minérios raros.",
		sistemas = {
			{
				id = "Esmeralda", nome = "Sistema Esmeralda", centro = Vector3.new(-9500, 1500, 9000),
				estrela = { nome = "Esmeralda", raio = 440, cor = cor(120, 255, 150) },
				planetas = {
					{ id = "Toxica", nome = "Tóxica", raio = 320, cor = cor(90, 170, 50), cor2 = cor(190, 255, 70), material = M.Mud, gravidade = 0.9, ceu = cor(170, 240, 80), enfeite = "cogumelo", minerios = { "Diamante", "Uranio" }, reliquia = { "Frasco Radioativo", "☢️", 16000 } },
					{ id = "Selvara", nome = "Selvara", raio = 360, cor = cor(30, 110, 60), cor2 = cor(60, 170, 80), material = M.LeafyGrass, gravidade = 1, ceu = cor(140, 230, 170), enfeite = "arvore", minerios = { "Helio3", "Uranio" }, reliquia = { "Ídolo da Selva", "🐸", 18000 } },
					{ id = "Jade", nome = "Jade", raio = 280, cor = cor(80, 200, 150), cor2 = cor(40, 130, 100), material = M.Slate, gravidade = 0.5, enfeite = "cristal", minerios = { "Uranio", "Iridio" }, reliquia = { "Dragão de Jade", "🐲", 24000 } },
				},
			},
			{
				id = "Violeta", nome = "Sistema Violeta", centro = Vector3.new(-4500, 3000, 13000),
				estrela = { nome = "Violeta", raio = 420, cor = cor(190, 120, 255) },
				planetas = {
					{ id = "Lilith", nome = "Lilith", raio = 310, cor = cor(100, 60, 150), cor2 = cor(210, 120, 255), material = M.Rock, gravidade = 0.7, ceu = cor(180, 120, 255), enfeite = "cogumelo", minerios = { "Uranio", "Iridio" }, reliquia = { "Lua Engarrafada", "🌙", 21000 } },
					{ id = "Ametista", nome = "Ametista", raio = 290, cor = cor(150, 90, 220), cor2 = cor(90, 50, 160), material = M.Basalt, gravidade = 0.6, enfeite = "cristal", minerios = { "Iridio", "Estelita" }, reliquia = { "Bola de Cristal", "🔮", 28000 } },
					{ id = "Relva", nome = "Relva Azul", raio = 370, cor = cor(50, 100, 200), cor2 = cor(90, 200, 240), material = M.Grass, gravidade = 0.9, ceu = cor(130, 180, 255), enfeite = "arvore", minerios = { "Uranio", "Estelita" }, reliquia = { "Pena do Vento", "🪶", 26000 } },
				},
			},
		},
	},
	{
		id = "Redemoinho", nome = "Redemoinho", icone = "🌀", salto = 4, cor = cor(255, 190, 110),
		texto = "Mundos de fogo e gelo extremos.",
		sistemas = {
			{
				id = "Forja", nome = "Sistema Forja", centro = Vector3.new(9500, 1500, -9000),
				estrela = { nome = "Forja", raio = 520, cor = cor(255, 130, 40) },
				planetas = {
					{ id = "Infernus", nome = "Infernus", raio = 330, cor = cor(60, 30, 30), cor2 = cor(255, 80, 20), material = M.CrackedLava, gravidade = 1.1, ceu = cor(255, 90, 40), enfeite = "pedra", minerios = { "Iridio", "Estelita" }, reliquia = { "Espada de Magma", "🗡️", 90000 } },
					{ id = "Obsidia", nome = "Obsídia", raio = 300, cor = cor(40, 36, 50), cor2 = cor(90, 70, 120), material = M.Basalt, gravidade = 0.9, enfeite = "cristal", minerios = { "Estelita", "Neutronio" }, reliquia = { "Espelho Negro", "🪞", 110000 } },
					{ id = "Bronzeo", nome = "Brônzeo", raio = 440, cor = cor(200, 130, 60), cor2 = cor(130, 70, 40), faixas = true, aneis = cor(230, 170, 90), material = M.Sandstone, gravidade = 1.2, ceu = cor(240, 170, 90), enfeite = "pedra", minerios = { "Iridio", "Neutronio" }, reliquia = { "Troféu dos Titãs", "🏆", 125000 } },
				},
			},
			{
				id = "Nevasca", nome = "Sistema Nevasca", centro = Vector3.new(4500, 3000, -13000),
				estrela = { nome = "Nevasca", raio = 360, cor = cor(210, 235, 255) },
				planetas = {
					{ id = "Glacius", nome = "Glacius", raio = 340, cor = cor(170, 210, 245), cor2 = cor(240, 250, 255), material = M.Snow, gravidade = 0.8, ceu = cor(200, 230, 255), enfeite = "gelo", minerios = { "Estelita", "Neutronio" }, reliquia = { "Mamute Congelado", "🦣", 115000 } },
					{ id = "Polaris", nome = "Polaris", raio = 280, cor = cor(90, 150, 230), cor2 = cor(200, 230, 255), material = M.Glacier, gravidade = 0.5, enfeite = "gelo", minerios = { "Neutronio", "Iridio" }, reliquia = { "Bússola Estelar", "🧭", 105000 } },
					{ id = "Zefiro", nome = "Zéfiro", raio = 400, cor = cor(200, 240, 230), cor2 = cor(140, 200, 210), faixas = true, material = M.Salt, gravidade = 0.7, ceu = cor(210, 250, 245), enfeite = "cristal", minerios = { "Estelita", "Neutronio" }, reliquia = { "Flauta dos Ventos", "🪈", 130000 } },
				},
			},
		},
	},
	{
		id = "OlhoNegro", nome = "Olho Negro", icone = "🕳️", salto = 5, cor = cor(200, 90, 255),
		texto = "Tem um buraco negro no meio. Chega perto e descobre.",
		buracoNegro = Vector3.new(-7500, 2300, -11500),
		sistemas = {
			{
				id = "Eclipse", nome = "Sistema Eclipse", centro = Vector3.new(-10000, 1500, -8000),
				estrela = { nome = "Eclipse", raio = 400, cor = cor(255, 60, 90) },
				planetas = {
					{ id = "Umbra", nome = "Umbra", raio = 310, cor = cor(40, 20, 60), cor2 = cor(160, 40, 220), material = M.Basalt, gravidade = 0.8, ceu = cor(120, 40, 180), enfeite = "cristal", minerios = { "Neutronio", "Antimateria" }, reliquia = { "Olho das Sombras", "👁️", 500000 } },
					{ id = "Carmesim", nome = "Carmesim", raio = 350, cor = cor(150, 20, 40), cor2 = cor(255, 70, 80), material = M.Mud, gravidade = 1, ceu = cor(255, 70, 90), enfeite = "cogumelo", minerios = { "Antimateria", "Neutronio" }, reliquia = { "Coração de Estrela", "❤️‍🔥", 560000 } },
					{ id = "Espectro", nome = "Espectro", raio = 290, cor = cor(210, 220, 240), cor2 = cor(120, 130, 170), material = M.Salt, gravidade = 0.3, enfeite = "gelo", minerios = { "Antimateria", "MateriaEscura" }, reliquia = { "Lanterna Fantasma", "👻", 640000 } },
				},
			},
			{
				id = "FimDoTempo", nome = "Fim do Tempo", centro = Vector3.new(-4500, 3000, -14500),
				estrela = { nome = "Última Estrela", raio = 440, cor = cor(230, 230, 255) },
				planetas = {
					{ id = "Kronos", nome = "Kronos", raio = 430, cor = cor(200, 170, 90), cor2 = cor(110, 90, 60), faixas = true, aneis = cor(255, 225, 150), material = M.Sand, gravidade = 1, ceu = cor(240, 210, 130), enfeite = "pedra", minerios = { "Antimateria", "MateriaEscura" }, reliquia = { "Ampulheta Infinita", "⏳", 700000 } },
					{ id = "Vazio", nome = "O Vazio", raio = 270, cor = cor(16, 14, 26), cor2 = cor(90, 40, 200), material = M.Slate, gravidade = 0.25, enfeite = "cristal", minerios = { "MateriaEscura" }, reliquia = { "Pedaço do Nada", "⬛", 850000 } },
					{ id = "Genese", nome = "Gênese", raio = 380, cor = cor(255, 230, 160), cor2 = cor(120, 255, 220), chao = cor(120, 220, 170), material = M.Grass, gravidade = 0.8, ceu = cor(255, 240, 200), enfeite = "arvore", minerios = { "Antimateria", "MateriaEscura" }, reliquia = { "Ovo do Universo", "🥚", 1000000 } },
				},
			},
		},
	},
}

return Config
