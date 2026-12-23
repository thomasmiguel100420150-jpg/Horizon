-- ReplicatedStorage > Config
-- TUDO que você vai querer mudar fica aqui: preços, IDs de Robux, bichos, zonas e guardiões.

local cor = Color3.fromRGB
local Config = {}

Config.NomeDoJogo = "Foge com o Ovo!"

------------------------------------------------------------------
-- 1) ROBUX: cole aqui os IDs criados no Creator Hub (create.roblox.com).
--    Com id 0: no Studio a compra é grátis pra testar; publicado, aparece "ainda não configurado".
------------------------------------------------------------------
Config.Passes = {
	{ id = "DobroDinheiro", passe = 0, robux = 199, icone = "💰", nome = "2x Dinheiro", texto = "Seus bichos rendem o dobro, pra sempre." },
	{ id = "MarteloDuplo", passe = 0, robux = 149, icone = "🔨", nome = "2x Martelo", texto = "Quebra os ovos na metade do tempo." },
	{ id = "Vagas", passe = 0, robux = 129, icone = "🏠", nome = "+3 Vagas", texto = "Três vagas a mais na sua base." },
	{ id = "Sorte", passe = 0, robux = 249, icone = "🍀", nome = "2x Sorte", texto = "Dobra a chance de bicho Ouro, Diamante e Arco-íris." },
}
Config.Pacotes = { -- produtos de desenvolvedor; o valor cresce com a melhor zona do player
	{ id = "Pacote1", produto = 0, robux = 25, dinheiro = 1500, icone = "🪙", nome = "Punhado" },
	{ id = "Pacote2", produto = 0, robux = 99, dinheiro = 8000, icone = "💵", nome = "Maleta" },
	{ id = "Pacote3", produto = 0, robux = 299, dinheiro = 30000, icone = "🏦", nome = "Cofre" },
}

------------------------------------------------------------------
-- 2) RITMO DO JOGO
------------------------------------------------------------------
Config.Martelo = { Intervalo = 0.35, Alcance = 14, AlcancePlayer = 11, EsperaPlayer = 1 }
Config.Melhorias = {
	martelo = { nome = "Martelo", icone = "🔨", maximo = 30, precoBase = 25, cresce = 1.75 },
	velocidade = { nome = "Velocidade", icone = "👟", maximo = 30, precoBase = 50, cresce = 1.95 },
	vagas = { nome = "Vagas", icone = "🏠", maximo = 7, precoBase = 400, cresce = 5 },
}
Config.VagasIniciais = 5
Config.VagasMaximo = 12
Config.OvosPorZona = 9
Config.SorteNinhoDourado = 2 -- os ninhos do fundo de cada zona
Config.OvoRenasce = 8 -- segundos
Config.BonusPorDescoberta = 0.03 -- cada bicho diferente já conseguido: +3% de renda
Config.TrancaDura = 45 -- segundos de base trancada
Config.TrancaEspera = 25 -- segundos até poder trancar de novo
Config.NovatoProtegido = 300 -- segundos jogados em que ninguém rouba de você
Config.Offline = { fracao = 0.25, maximoHoras = 4 } -- rende um pouco com você fora do jogo
Config.Venda = 40 -- vender um bicho dá 40 segundos de renda dele
Config.Evento = { cada = 240, dura = 45, sorte = 5, nome = "🌈 CHUVA ARCO-ÍRIS: 5x mais sorte nos ovos!" }

Config.Tutorial = {
	"Siga as setas até um ovo da Floresta e bata nele",
	"Continue batendo até o ovo quebrar!",
	"FOGE! Leve o bicho pra sua base",
	"Pise no tapete verde pra pegar o dinheiro",
	"Abra a OFICINA e melhore o martelo",
	"Traga mais um bicho pra base",
	"Melhore a sua velocidade na OFICINA",
	"Aperte o botão vermelho da base pra trancar ela",
}
Config.PremioTutorial = 300
Config.Escala = { 1, 5, 25, 130, 700, 4000 } -- multiplica prêmios e pacotes, pela melhor zona
Config.Diario = { 200, 300, 450, 600, 800, 1000, 2500 }
Config.Presentes = {
	{ minutos = 2, dinheiro = 100 }, { minutos = 6, dinheiro = 200 }, { minutos = 12, dinheiro = 350 },
	{ minutos = 20, dinheiro = 600 }, { minutos = 32, dinheiro = 1000 }, { minutos = 50, dinheiro = 2000 },
}
Config.Renascimento = { precoBase = 150000, cresce = 6, bonus = 0.5 }

------------------------------------------------------------------
-- 3) RARIDADES, MUTAÇÕES E PODERES
------------------------------------------------------------------
Config.Raridades = {
	{ nome = "Comum", chance = 68, renda = 1, tamanho = 1, cor = cor(210, 220, 230) },
	{ nome = "Raro", chance = 23, renda = 2.5, tamanho = 1.15, cor = cor(70, 160, 255) },
	{ nome = "Épico", chance = 7.5, renda = 7, tamanho = 1.3, cor = cor(190, 90, 255) },
	{ nome = "Lendário", chance = 1.5, renda = 25, tamanho = 1.6, cor = cor(255, 180, 40) },
}
Config.Mutacoes = {
	Ouro = { nome = "Ouro", chance = 0.06, renda = 2, cor = cor(255, 205, 60) },
	Diamante = { nome = "Diamante", chance = 0.015, renda = 4, cor = cor(130, 235, 255) },
	ArcoIris = { nome = "Arco-íris", chance = 0.004, renda = 8, cor = cor(255, 110, 200) },
}
Config.OrdemMutacoes = { "ArcoIris", "Diamante", "Ouro" }
Config.Poderes = { -- valem enquanto você carrega o bicho
	pulo = { icone = "🦘", nome = "Super pulo" },
	vento = { icone = "💨", nome = "Corre mais" },
	escudo = { icone = "🛡️", nome = "Aguenta uma pancada" },
	fantasma = { icone = "👻", nome = "Guardião fica lento" },
}

------------------------------------------------------------------
-- 4) ZONAS: velocidade = nível mínimo pra entrar | vida = do ovo | renda = por segundo do bicho comum
--    bichos vão do Comum ao Lendário. partes: orelhas, orelhonas, chifre, chifres, asas, cauda,
--    casco, espinhos, bico, antenas, coroa, tromba, juba
------------------------------------------------------------------
Config.Zonas = {
	{
		id = "Floresta", nome = "Floresta", icone = "🌳", velocidade = 1, vida = 7, renda = 1.5,
		chao = cor(104, 190, 84), chao2 = cor(82, 164, 70), ovo = cor(190, 235, 140), pinta = cor(90, 170, 70),
		guardiao = { nome = "Ursão", cor = cor(120, 78, 50), cor2 = cor(200, 160, 120), partes = { "orelhas" } },
		bichos = {
			{ id = "Coelhito", poder = "pulo", cor = cor(245, 240, 235), cor2 = cor(255, 170, 190), partes = { "orelhonas" } },
			{ id = "Raposinha", poder = "vento", cor = cor(255, 140, 50), cor2 = cor(255, 245, 230), partes = { "orelhas", "cauda" } },
			{ id = "Cervolume", poder = "pulo", cor = cor(170, 110, 70), cor2 = cor(240, 220, 180), partes = { "chifres" } },
			{ id = "Folhagão", poder = "escudo", cor = cor(70, 170, 80), cor2 = cor(255, 220, 90), partes = { "juba", "coroa" } },
		},
	},
	{
		id = "Deserto", nome = "Deserto", icone = "🏜️", velocidade = 5, vida = 45, renda = 8,
		chao = cor(240, 206, 128), chao2 = cor(222, 180, 100), ovo = cor(255, 225, 150), pinta = cor(220, 130, 60),
		guardiao = { nome = "Escorpião-Rei", cor = cor(170, 70, 40), cor2 = cor(255, 200, 80), partes = { "chifres", "cauda" } },
		bichos = {
			{ id = "Lagartucho", poder = "vento", cor = cor(150, 200, 80), cor2 = cor(250, 220, 120), partes = { "cauda", "espinhos" } },
			{ id = "Cactorro", poder = "escudo", cor = cor(70, 160, 90), cor2 = cor(255, 120, 170), partes = { "espinhos", "orelhas" } },
			{ id = "Camelote", poder = "vento", cor = cor(210, 160, 100), cor2 = cor(180, 60, 60), partes = { "casco", "orelhas" } },
			{ id = "Faraonte", poder = "fantasma", cor = cor(60, 110, 220), cor2 = cor(255, 205, 70), partes = { "coroa", "asas" } },
		},
	},
	{
		id = "Gelo", nome = "Geleira", icone = "❄️", velocidade = 10, vida = 300, renda = 42,
		chao = cor(225, 242, 255), chao2 = cor(180, 215, 245), ovo = cor(190, 230, 255), pinta = cor(90, 160, 240),
		guardiao = { nome = "Urso Polar Brabo", cor = cor(235, 245, 255), cor2 = cor(120, 170, 230), partes = { "orelhas", "espinhos" } },
		bichos = {
			{ id = "Pinguito", poder = "vento", cor = cor(50, 60, 90), cor2 = cor(255, 255, 255), partes = { "bico", "asas" } },
			{ id = "Focalhau", poder = "pulo", cor = cor(140, 170, 200), cor2 = cor(230, 240, 250), partes = { "cauda" } },
			{ id = "Mamutinho", poder = "escudo", cor = cor(130, 90, 70), cor2 = cor(250, 245, 230), partes = { "tromba", "orelhas" } },
			{ id = "Yetizão", poder = "fantasma", cor = cor(200, 230, 255), cor2 = cor(80, 130, 230), partes = { "juba", "chifres" } },
		},
	},
	{
		id = "Doce", nome = "Terra dos Doces", icone = "🍭", velocidade = 15, vida = 2000, renda = 230,
		chao = cor(255, 180, 215), chao2 = cor(255, 150, 195), ovo = cor(255, 210, 235), pinta = cor(150, 90, 220),
		guardiao = { nome = "Panetornado", cor = cor(190, 110, 60), cor2 = cor(255, 90, 140), partes = { "coroa", "casco" } },
		bichos = {
			{ id = "Jujubicho", poder = "pulo", cor = cor(120, 230, 130), cor2 = cor(255, 90, 120), partes = { "antenas" } },
			{ id = "Donutonto", poder = "escudo", cor = cor(255, 130, 190), cor2 = cor(230, 170, 100), partes = { "casco" } },
			{ id = "Pirulobo", poder = "vento", cor = cor(160, 110, 255), cor2 = cor(255, 240, 120), partes = { "orelhas", "cauda" } },
			{ id = "Bolossauro", poder = "fantasma", cor = cor(255, 240, 220), cor2 = cor(230, 50, 80), partes = { "espinhos", "cauda", "coroa" } },
		},
	},
	{
		id = "Vulcao", nome = "Vulcão", icone = "🌋", velocidade = 20, vida = 13000, renda = 1300,
		chao = cor(84, 66, 72), chao2 = cor(230, 90, 40), ovo = cor(255, 150, 70), pinta = cor(120, 30, 30),
		guardiao = { nome = "Golem de Lava", cor = cor(60, 45, 50), cor2 = cor(255, 100, 30), partes = { "chifres", "espinhos" } },
		bichos = {
			{ id = "Brasinha", poder = "vento", cor = cor(255, 130, 40), cor2 = cor(255, 230, 90), partes = { "chifre" } },
			{ id = "Lavagarto", poder = "escudo", cor = cor(120, 40, 40), cor2 = cor(255, 140, 40), partes = { "espinhos", "cauda" } },
			{ id = "Magmacaco", poder = "pulo", cor = cor(90, 50, 50), cor2 = cor(255, 170, 60), partes = { "orelhas", "cauda" } },
			{ id = "Dragorvão", poder = "fantasma", cor = cor(50, 40, 55), cor2 = cor(255, 70, 40), partes = { "asas", "chifres", "cauda" } },
		},
	},
	{
		id = "Cosmos", nome = "Cosmos", icone = "🌌", velocidade = 25, vida = 90000, renda = 7700,
		chao = cor(62, 50, 120), chao2 = cor(110, 80, 200), ovo = cor(150, 120, 255), pinta = cor(255, 240, 150),
		guardiao = { nome = "Buracão Negro", cor = cor(30, 20, 50), cor2 = cor(190, 90, 255), partes = { "antenas", "asas" } },
		bichos = {
			{ id = "Luninho", poder = "pulo", cor = cor(235, 235, 250), cor2 = cor(150, 150, 200), partes = { "antenas" } },
			{ id = "Cometauro", poder = "vento", cor = cor(80, 200, 255), cor2 = cor(255, 255, 255), partes = { "chifres", "cauda" } },
			{ id = "Nebulino", poder = "escudo", cor = cor(220, 100, 230), cor2 = cor(100, 230, 255), partes = { "asas", "chifre" } },
			{ id = "Galaxurso", poder = "fantasma", cor = cor(60, 40, 130), cor2 = cor(255, 215, 110), partes = { "orelhas", "coroa", "asas" } },
		},
	},
}

-- Medidas do mapa (se mudar aqui, remonte o arquivo)
Config.Mapa = { InicioZonas = -24, FundoZona = 150, MeiaLargura = 84, Bases = 8, LadoBase = 52, DistBase = 60, EntreBases = 62 }

return Config
