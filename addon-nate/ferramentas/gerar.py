#!/usr/bin/env python3
"""Gera JSONs, modelo e texturas do addon e empacota. Uso: python3 gerar.py [pasta-da-previa]"""
import json, math, os, random, sys, zipfile
from PIL import Image, ImageDraw
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOME = "v0.3.0" # versão que aparece no nome
# VER é o número interno: só pode subir, senão o Minecraft não troca o pacote antigo
VER = [1, 4, 0]; MIN = [1, 26, 30]
U = "7c1e6f4a-52d8-4b0e-8a61-9d3f0e2b4c0%d"
def js(path, d):
    os.makedirs(os.path.dirname(f"{R}/{path}"), exist_ok=True)
    open(f"{R}/{path}", "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")

# ---------------------------------------------------------------- manifestos
CRED = "Mod de fã, não oficial. Nate Hand Gesture é de Gilang Cumi Art."
js("BP/manifest.json", {"format_version": 2, "header": {"name": f"Nate Hand Gesture {NOME}", "description": CRED, "uuid": U % 1, "version": VER, "min_engine_version": MIN},
  "modules": [{"type": "data", "uuid": U % 2, "version": VER}, {"type": "script", "language": "javascript", "uuid": U % 3, "version": VER, "entry": "scripts/main.js"}],
  "dependencies": [{"uuid": U % 4, "version": VER}, {"module_name": "@minecraft/server", "version": "2.8.0"}, {"module_name": "@minecraft/server-ui", "version": "2.1.0"}]})
js("RP/manifest.json", {"format_version": 2, "header": {"name": f"Nate Hand Gesture {NOME} (recursos)", "description": CRED, "uuid": U % 4, "version": VER, "min_engine_version": MIN},
  "modules": [{"type": "resources", "uuid": U % 5, "version": VER}], "dependencies": [{"uuid": U % 1, "version": VER}]})

# pacote opcional que lê o chat; "beta" acompanha a versão do jogo
js("CHAT/manifest.json", {"format_version": 2, "header": {"name": f"Nate Chat {NOME} (opcional)", "description": "Deixa a Nate ouvir o chat. Precisa do experimento APIs Beta.", "uuid": U % 6, "version": VER, "min_engine_version": MIN},
  "modules": [{"type": "script", "language": "javascript", "uuid": U % 7, "version": VER, "entry": "scripts/main.js"}],
  "dependencies": [{"uuid": U % 1, "version": VER}, {"module_name": "@minecraft/server", "version": "beta"}]})

# ---------------------------------------------------------------- comportamento
js("BP/entities/nate.json", {"format_version": "1.21.100", "minecraft:entity": {"description": {
    "identifier": "nate:nate", "is_spawnable": False, "is_summonable": True, "properties": {
      "nate:gesto": {"type": "int", "range": [0, 8], "default": 0, "client_sync": True},
      "nate:rosto": {"type": "int", "range": [0, 3], "default": 0, "client_sync": True},
      "nate:furia": {"type": "bool", "default": False, "client_sync": True}}},
  "components": {
    "minecraft:type_family": {"family": ["nate"]}, "minecraft:health": {"value": 20, "max": 20},
    "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
    "minecraft:fire_immune": {}, "minecraft:breathable": {"breathes_water": True}, "minecraft:persistent": {},
    "minecraft:knockback_resistance": {"value": 1.0}, "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
    "minecraft:collision_box": {"width": 0.6, "height": 1.8}, "minecraft:physics": {}, "minecraft:movement": {"value": 0},
    "minecraft:movement.basic": {}, "minecraft:navigation.walk": {},
    "minecraft:behavior.look_at_player": {"priority": 1, "look_distance": 24, "probability": 1.0, "look_time": [20, 40]},
    "minecraft:interact": {"interactions": [{"on_interact": {"filters": {"test": "is_family", "subject": "other", "value": "player"}, "event": "nate:tocada", "target": "self"}, "interact_text": "action.interact.nate"}]}},
  "events": {"nate:tocada": {}}}})
def item(id, icone, **c):
    js(f"BP/items/{id}.json", {"format_version": "1.21.100", "minecraft:item": {"description": {"identifier": f"nate:{id}", "menu_category": {"category": "items"}},
      "components": {"minecraft:icon": icone, "minecraft:display_name": {"value": f"item.nate:{id}"}, **c}}})
item("botao_elevador", "nate_botao", **{"minecraft:max_stack_size": 16})
item("gravata", "nate_gravata", **{"minecraft:max_stack_size": 1, "minecraft:rarity": "epic"})
js("BP/recipes/botao_elevador.json", {"format_version": "1.21.100", "minecraft:recipe_shaped": {"description": {"identifier": "nate:receita_botao"}, "tags": ["crafting_table"],
  "pattern": ["IRI", "IBI", "III"], "key": {"I": {"item": "minecraft:iron_ingot"}, "R": {"item": "minecraft:redstone"}, "B": {"item": "minecraft:stone_button"}},
  "unlock": [{"item": "minecraft:redstone"}], "result": {"item": "nate:botao_elevador", "count": 2}}})
js("RP/textures/item_texture.json", {"resource_pack_name": "nate", "texture_name": "atlas.items", "texture_data": {
  "nate_botao": {"textures": "textures/items/botao_elevador"}, "nate_gravata": {"textures": "textures/items/gravata"}}})
js("RP/fogs/sala.json", {"format_version": "1.16.100", "minecraft:fog_settings": {"description": {"identifier": "nate:sala"},
  "distance": {"air": {"fog_start": 3, "fog_end": 20, "fog_color": "#0b0a0d", "render_distance_type": "fixed"}}}})
js("RP/texts/languages.json", ["pt_BR", "pt_PT", "en_US"])
for l, t in {"pt_BR": ("Botão de Elevador", "Gravata da Nate", "Jogar"), "pt_PT": ("Botão de Elevador", "Gravata da Nate", "Jogar"), "en_US": ("Elevator Button", "Nate's Tie", "Play")}.items():
    open(f"{R}/RP/texts/{l}.lang", "w", encoding="utf-8").write(f"item.nate:botao_elevador={t[0]}\nitem.nate:gravata={t[1]}\nentity.nate:nate.name=Nate\naction.interact.nate={t[2]}\n")

# ---------------------------------------------------------------- modelo de player (braço fino), na skin ferramentas/skin_nate.png
# medidas em unidades de skin 64x64; a imagem tem 128x128, então cada unidade são 2 pixels
T, D = 64, 2
OSSOS = [ # nome, pai, pivô, caixas (origem, tamanho, uv, folga)
  ("raiz", None, (0, 0, 0), []),
  ("corpo", "raiz", (0, 24, 0), [((-4, 12, -2), (8, 12, 4), (16, 16), 0), ((-4, 12, -2), (8, 12, 4), (16, 32), 0.25)]),
  ("cabeca", "corpo", (0, 24, 0), [((-4, 24, -4), (8, 8, 8), (0, 0), 0), ((-4, 24, -4), (8, 8, 8), (32, 0), 0.5)]),
  ("braco_d", "corpo", (-5, 22, 0), [((-7, 12, -2), (3, 12, 4), (40, 16), 0), ((-7, 12, -2), (3, 12, 4), (40, 32), 0.25)]),
  ("braco_e", "corpo", (5, 22, 0), [((4, 12, -2), (3, 12, 4), (32, 48), 0)]),
  ("perna_d", "raiz", (-1.9, 12, 0), [((-4, 0, -2), (4, 12, 4), (0, 16), 0)]),
  ("perna_e", "raiz", (1.9, 12, 0), [((0, 0, -2), (4, 12, 4), (16, 48), 0)]),
]
BRILHO = 140 # alfa dos olhos: abaixo de 255 o material faz brilhar no escuro
def textura(furia, rosto=0):
    random.seed(11); im = Image.open(f"{R}/ferramentas/skin_nate.png").convert("RGBA"); px = im.load()
    for x in range(im.width):
        for y in range(im.height):
            r, g, b, a = px[x, y]
            if a < 128: px[x, y] = (0, 0, 0, 0)
            elif min(r, g, b) > 200 and y < 32: px[x, y] = (r, g, b, BRILHO)
    if rosto: # 1 = bochechas coradas, 2 = rosto inteiro vermelho, 3 = susto
        for fx in (16, 80): # rosto e a camada do cabelo por cima dele
            for x in range(16):
                for y in range(16):
                    r, g, b, a = px[fx + x, 16 + y]
                    if not a or r > 200: continue
                    k = {1: 0, 2: max(0, min(1, (y - 2) / 7)), 3: 0}[rosto] * (0.55 if fx == 80 else 1)
                    if fx == 16 and y in (12, 13) and (x in (0, 1, 2) or x in (7, 8, 9)): k = 1.5 if rosto != 3 else 0.6
                    px[fx + x, 16 + y] = (min(255, int(r + 150 * k)), int(g + 22 * k), int(b + 34 * k), 255)
        if rosto == 3: # olhos arregalados, pupila minúscula
            for ex in (17, 22):
                for i in range(3):
                    for j in range(4): px[ex + i, 24 + j] = (255, 255, 255, BRILHO)
                px[ex + 1, 26] = (5, 5, 5, 255)
    if furia: # escorre preto pela roupa e abrem olhos por todo lado
        for u0, v0, w in ((16, 20, 24), (40, 20, 14), (32, 52, 14)):
            for c in range(w * D):
                for y in range(random.randint(3, 18)): px[u0 * D + c, v0 * D + y] = (8, 8, 9, 255)
                for y in range(24):
                    if (u0, v0) != (32, 52): px[u0 * D + c, (v0 + 16) * D + y] = (0, 0, 0, 0) # tira a camada de cima
        olhos = [(18, 20), (28, 20), (19, 30), (27, 30), (23, 29)] # no rosto
        for u0, v0, w, h in ((20, 20, 8, 12), (4, 20, 4, 12), (20, 52, 4, 12), (36, 52, 3, 12), (44, 20, 3, 12)):
            for k in range(5 if w == 8 else 2): olhos.append((u0 * D + random.randrange(w * D - 3), v0 * D + 2 + (k * 9 + random.randrange(5)) % (h * D - 5)))
        for x, y in olhos:
            px[x, y] = px[x + 1, y] = px[x + 2, y] = px[x, y + 1] = px[x + 2, y + 1] = (255, 255, 255, BRILHO); px[x + 1, y + 1] = (5, 5, 5, 255)
    return im
ossos = []
for nome, pai, piv, caixas in OSSOS:
    o = {"name": nome, "pivot": list(piv)}
    if pai: o["parent"] = pai
    if caixas: o["cubes"] = [{"origin": list(org), "size": list(tam), "uv": list(uv), **({"inflate": inf} if inf else {})} for org, tam, uv, inf in caixas]
    ossos.append(o)
im = textura(False); im.save(f"{R}/RP/textures/entity/nate.png")
imr = [textura(False, n) for n in (1, 2, 3)]
for n, i in zip(("corada", "vermelha", "susto"), imr): i.save(f"{R}/RP/textures/entity/nate_{n}.png")
imf = textura(True); imf.save(f"{R}/RP/textures/entity/nate_furia.png")
js("RP/models/entity/nate.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": "geometry.nate", "texture_width": T, "texture_height": T,
  "visible_bounds_width": 3, "visible_bounds_height": 3, "visible_bounds_offset": [0, 1.2, 0]}, "bones": ossos}]})

# ---------------------------------------------------------------- animação: o player não tem dedos, então cada gesto é uma pose dos braços
# gesto: (braço direito x, y, z, braço esquerdo x, y, z)
POSES = {0: (0, 0, 0, 0), 1: (-90, 0, 0, 0), 2: (-180, -40, 0, 0), 3: (-180, -28, -180, 28), 4: (-60, 0, 0, 0),
  5: (8, 6, 8, -6), 6: (-90, 0, 0, 0),
  7: (-150, -35, -150, 35), 8: (-98, -38, 0, -98, 38, 0)} # 5 = beijo, 6 = segura o jogador, 7 = susto, 8 = vergonha (mãos no rosto)
POSES = {g: p if len(p) == 6 else (p[0], 0, p[1], p[2], 0, p[3]) for g, p in POSES.items()}
INCLINA = {5: 5.5, 6: -4, 7: -9, 8: 3} # corpo inteiro pra frente (beijo) ou pra trás
EIXOS = ("dx", "dy", "dz", "ex", "ey", "ez")
def alvo(i): # escolhe o ângulo do gesto atual
    e = "0"
    for g in range(8, 0, -1): e = f"(v.g == {g} ? {POSES[g][i]} : {e})"
    return e
PRE = ["v.g = q.property('nate:gesto');", "v.k = math.min(1, q.delta_time * 12);"] + [f"v.{n} = math.lerp(v.{n}, {alvo(i)}, v.k);" for i, n in enumerate(EIXOS)] + [f"v.inc = math.lerp(v.inc, (v.g == 5 ? {INCLINA[5]} : (v.g == 6 ? {INCLINA[6]} : (v.g == 7 ? {INCLINA[7]} : (v.g == 8 ? {INCLINA[8]} : 0)))), v.g == 7 ? v.k : v.k * 0.5);",
  # pulinho de susto: sobe e desce em menos de meio segundo
  "v.ts = v.g == 7 ? v.ts + q.delta_time : 0;", "v.pulo = v.ts > 0 && v.ts < 0.4 ? math.sin(v.ts * 450) * 5 : 0;"]
js("RP/animations/nate.animation.json", {"format_version": "1.8.0", "animations": {"animation.nate.vida": {"loop": True, "bones": {
  "raiz": {"rotation": ["v.inc", 0, "v.g == 8 ? math.sin(q.life_time * 1900) * 0.8 : 0"], "position": [0, "v.pulo", 0]},
  "corpo": {"rotation": ["v.g == 1 ? 6 : 0", "v.g == 1 ? 8 : 0", 0]},
  "cabeca": {"rotation": ["v.g == 8 ? 14 : q.target_x_rotation", "v.g == 8 ? math.sin(q.life_time * 130) * 12 : q.target_y_rotation", "math.sin(q.life_time * 25) * 4 + (q.property('nate:furia') ? 14 : 0) + v.inc * 1.5"]},
  "braco_d": {"rotation": ["v.dx + (v.g == 4 ? math.sin(q.life_time * 720) * 25 : 0)", "v.dy", "v.dz + math.cos(q.life_time * 90) * 2 + 2"]},
  "braco_e": {"rotation": ["v.ex", "v.ey", "v.ez - math.cos(q.life_time * 90) * 2 - 2"]}}}}})
# animações do próprio jogador (nomes de ossos do player do jogo)
passada = lambda s: [f"{s}math.sin(q.anim_time * 540) * 32", 0, 0]
js("RP/animations/player.animation.json", {"format_version": "1.8.0", "animations": {
  "animation.nate.player_andar": {"animation_length": 1.1, "bones": {"rightLeg": {"rotation": passada("")}, "leftLeg": {"rotation": passada("-")}, "rightArm": {"rotation": passada("-")}, "leftArm": {"rotation": passada("")}}},
  "animation.nate.player_beijo": {"animation_length": 1.7, "bones": {
    "root": {"rotation": {"0.0": [0, 0, 0], "0.5": [5.5, 0, 0], "1.3": [5.5, 0, 0], "1.7": [0, 0, 0]}},
    "head": {"rotation": {"0.0": [0, 0, 0], "0.5": [0, 0, 8], "1.3": [0, 0, 8], "1.7": [0, 0, 0]}},
    "rightArm": {"rotation": {"0.0": [0, 0, 0], "0.5": [8, 0, 6], "1.3": [8, 0, 6], "1.7": [0, 0, 0]}},
    "leftArm": {"rotation": {"0.0": [0, 0, 0], "0.5": [8, 0, -6], "1.3": [8, 0, -6], "1.7": [0, 0, 0]}}}}}})
js("RP/render_controllers/nate.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {"controller.render.nate": {
  "arrays": {"textures": {"Array.t": ["Texture.default", "Texture.corada", "Texture.vermelha", "Texture.susto", "Texture.furia"]}}, "geometry": "Geometry.default", "materials": [{"*": "Material.default"}],
  "textures": ["Array.t[q.property('nate:furia') ? 4 : q.property('nate:rosto')]"]}}})
js("RP/entity/nate.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {"identifier": "nate:nate", "materials": {"default": "entity_emissive_alpha"},
  "textures": {"default": "textures/entity/nate", "furia": "textures/entity/nate_furia",
    "corada": "textures/entity/nate_corada", "vermelha": "textures/entity/nate_vermelha", "susto": "textures/entity/nate_susto"}, "geometry": {"default": "geometry.nate"}, "render_controllers": ["controller.render.nate"],
  "animations": {"vida": "animation.nate.vida"}, "scripts": {"scale": "0.9375", "initialize": [f"v.{n} = 0;" for n in (*EIXOS, "inc", "ts", "pulo")],
    "pre_animation": PRE, "animate": ["vida"]}}}})

# ---------------------------------------------------------------- ícones das mãos (cinza, traço preto) e itens
def mao(g):
    S = 4; im = Image.new("RGBA", (32 * S, 32 * S)); d = ImageDraw.Draw(im)
    def cap(x1, y1, x2, y2, r, cor):
        for k in range(41):
            t = k / 40; x, y = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
            d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=cor)
    ab = {1: (0, 0, 0, 0, 0), 2: (1, 1, 1, 1, 1), 3: (0, 1, 1, 0, 0)}[g] # dedos abertos
    pontas = [((9, 15), (6, 6)), ((13.5, 14), (12 if g == 2 else 9, 3)), ((18, 14), (18.5 if g == 2 else 23, 3)), ((22, 15), (25, 6))]
    formas = []
    for (b, p), a in zip(pontas, ab): formas.append((*b, *(p if a else (b[0], b[1] - 0.5)), 2.2))
    formas.append((22, 21, 28, 15, 2.2) if ab[4] else (21, 19, 13, 19.5, 2.2))
    for passo, cor, cor2 in ((1.3, (12, 12, 15, 255), (12, 12, 15, 255)), (0, (205, 205, 210, 255), (232, 232, 236, 255))):
        cap(15.5, 27, 15.5, 31, 4 + passo, cor); cap(12, 21, 19, 21, 6 + passo, cor)
        for i, (x1, y1, x2, y2, r) in enumerate(formas):
            if passo == 0 and (i == 4 or not ab[i]): cap(x1, y1, x2, y2, r + 0.7, (90, 90, 98, 255))
            cap(x1, y1, x2, y2, r + passo, cor2)
    return im.resize((32, 32), Image.LANCZOS)
for g, n in ((1, "pedra"), (2, "papel"), (3, "tesoura")): mao(g).save(f"{R}/RP/textures/nate/{n}.png")
b = Image.new("RGBA", (16, 16)); d = ImageDraw.Draw(b)
d.rectangle([3, 1, 12, 14], fill=(126, 128, 136), outline=(52, 53, 60)); d.ellipse([5, 3, 10, 8], fill=(200, 40, 40), outline=(90, 12, 16))
d.point((7, 4), fill=(255, 150, 140)); d.polygon([(5, 10), (10, 10), (8, 13), (7, 13)], fill=(30, 30, 36)); b.save(f"{R}/RP/textures/items/botao_elevador.png")
b = Image.new("RGBA", (16, 16)); d = ImageDraw.Draw(b)
d.polygon([(6, 1), (10, 1), (9, 4), (7, 4)], fill=(58, 56, 70), outline=(8, 8, 12)); d.polygon([(7, 4), (9, 4), (11, 12), (8, 15), (5, 12)], fill=(36, 35, 44), outline=(8, 8, 12))
d.line([(7, 9), (9, 7)], fill=(110, 108, 126)); d.line([(6, 12), (10, 9)], fill=(110, 108, 126)); b.save(f"{R}/RP/textures/items/gravata.png")

# ---------------------------------------------------------------- prévia e ícone: desenha o modelo sem abrir o jogo
def rot(p, piv, r):
    # sinais do Bedrock: braço direito com z positivo abre pra fora, x negativo vai pra frente
    x, y, z = (p[i] - piv[i] for i in range(3)); ax, ay, az = (math.radians(a) for a in (-r[0], r[1], -r[2]))
    y, z = y * math.cos(ax) - z * math.sin(ax), y * math.sin(ax) + z * math.cos(ax)
    x, z = x * math.cos(ay) + z * math.sin(ay), -x * math.sin(ay) + z * math.cos(ay)
    x, y = x * math.cos(az) - y * math.sin(az), x * math.sin(az) + y * math.cos(az)
    return x + piv[0], y + piv[1], z + piv[2]
def desenhar(tex, g, giro, esc=10, W=360, H=480, fundo=(38, 37, 44)):
    im = Image.new("RGB", (W, H), fundo); q = im.load(); zb = {}; tp = tex.load(); por = {o["name"]: o for o in ossos}
    a = POSES[g]; pose = {"braco_d": a[:3], "braco_e": a[3:]}
    if g in INCLINA: pose["raiz"] = (INCLINA[g], 0, 0); pose["cabeca"] = (0, 0, INCLINA[g] * 1.5)
    if g == 1: pose["corpo"] = (6, 8, 0)
    passo = 1 / esc / 1.6
    for o in ossos:
        cadeia = []; n = o["name"]
        while n: cadeia.append(n); n = por[n].get("parent")
        for c in o.get("cubes", []):
            (ox, oy, oz), (w, h, dp), (u, v), inf = c["origin"], c["size"], c["uv"], c.get("inflate", 0)
            meio = (ox + w / 2, oy + h / 2, oz + dp / 2); cres = [1 + 2 * inf / k for k in (w, h, dp)]
            faces = [(w, h, lambda a, b: (ox + w - a, oy + h - b, oz), u + dp, v + dp, 1), (w, h, lambda a, b: (ox + a, oy + h - b, oz + dp), u + 2 * dp + w, v + dp, .7),
              (dp, h, lambda a, b: (ox + w, oy + h - b, oz + dp - a), u, v + dp, .8), (dp, h, lambda a, b: (ox, oy + h - b, oz + a), u + dp + w, v + dp, .8), (w, dp, lambda a, b: (ox + w - a, oy + h, oz + dp - b), u + dp, v, 1.1),
              (w, dp, lambda a, b: (ox + w - a, oy, oz + dp - b), u + dp + w, v, .6)]
            for fw, fh, f, tu, tv, luz in faces:
                for i in range(int(fw / passo)):
                    for j in range(int(fh / passo)):
                        a, bb = i * passo, j * passo; cor = tp[int((tu + a) * D), int((tv + bb) * D)]
                        if not cor[3]: continue
                        p = tuple(m + (q0 - m) * k for q0, m, k in zip(f(a, bb), meio, cres))
                        for n in cadeia:
                            if n in pose: p = rot(p, por[n]["pivot"], pose[n])
                        p = rot(p, (0, 0, 0), (0, giro, 0)); X, Y = int(W / 2 - p[0] * esc), int(H - 20 - p[1] * esc)
                        if 0 <= X < W and 0 <= Y < H and p[2] < zb.get((X, Y), 1e9):
                            zb[X, Y] = p[2]; k = 1 if cor[3] < 255 else luz; q[X, Y] = tuple(min(255, int(t * k) + 8) for t in cor[:3])
    return im
ic = desenhar(im, 0, 0, esc=22, W=256, H=760, fundo=(70, 12, 18)).crop((0, 10, 256, 266))
ic.save(f"{R}/BP/pack_icon.png"); ic.save(f"{R}/RP/pack_icon.png"); ic.save(f"{R}/CHAT/pack_icon.png")
if len(sys.argv) > 1:
    vistas = [desenhar(im, 0, 30), desenhar(im, 1, 0), desenhar(im, 2, 0), desenhar(im, 3, 0), desenhar(im, 3, -35), desenhar(imf, 0, 0)]
    f = Image.new("RGB", (360 * 6, 480 + 140), (120, 120, 120)); [f.paste(v, (360 * i, 0)) for i, v in enumerate(vistas)]
    for i, n in enumerate(("nate/pedra", "nate/papel", "nate/tesoura", "items/botao_elevador", "items/gravata")):
        t = Image.open(f"{R}/RP/textures/{n}.png").resize((128, 128), Image.NEAREST); f.paste(t, (20 + i * 150, 486), t)
    f.save(f"{sys.argv[1]}/previa.png")
    f = Image.new("RGB", (360 * 4, 480))
    for i, v in enumerate((desenhar(imr[0], 0, 0), desenhar(imr[2], 7, 0), desenhar(imr[1], 8, 0), desenhar(imr[1], 8, 35))): f.paste(v, (360 * i, 0))
    f.save(f"{sys.argv[1]}/vergonha.png")

if len(sys.argv) > 1: # a cena do beijo de lado: a mesma boneca faz o papel do jogador, só pra conferir distância
    fundo = (38, 37, 44); q = Image.new("RGB", (760, 480), fundo)
    for k, (gn, gp, dist) in enumerate(((5, 5, 0.75), (6, 0, 0.8))):
        a = desenhar(im, gn, 90); b = desenhar(im, gp, 90).transpose(Image.FLIP_LEFT_RIGHT); px = int(dist * 16 / 0.9375 * 10)
        dois = Image.new("RGB", (380, 480), fundo)
        for img, dx in ((a, -px // 2), (b, px // 2)):
            m = Image.new("L", img.size); m.putdata([0 if c == fundo else 255 for c in img.getdata()]); dois.paste(img, (10 + dx, 0), m)
        q.paste(dois, (380 * k, 0))
    q.save(f"{sys.argv[1]}/beijo.png")

# ---------------------------------------------------------------- pacotes
def empacotar(saida, pastas):
    with zipfile.ZipFile(f"{R}/{saida}", "w", zipfile.ZIP_DEFLATED) as z:
        for pk in pastas:
            for raiz, _, arqs in sorted(os.walk(f"{R}/{pk}")):
                for a in sorted(arqs): z.write(f"{raiz}/{a}", f"nate_{pk}/" + os.path.relpath(f"{raiz}/{a}", f"{R}/{pk}"))
    print(saida, os.path.getsize(f"{R}/{saida}") // 1024, "KB")
empacotar(f"Nate-Hand-Gesture-{NOME}.mcaddon", ("BP", "RP"))
empacotar(f"Nate-Chat-{NOME}-opcional.mcaddon", ("CHAT",))
