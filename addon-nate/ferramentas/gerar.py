#!/usr/bin/env python3
"""Gera JSONs, modelo e texturas do addon e empacota. Uso: python3 gerar.py [pasta-da-previa]"""
import json, math, os, random, sys, zipfile
from PIL import Image, ImageDraw
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VER = [1, 0, 0]; MIN = [1, 26, 30]
U = "7c1e6f4a-52d8-4b0e-8a61-9d3f0e2b4c0%d"
def js(path, d):
    os.makedirs(os.path.dirname(f"{R}/{path}"), exist_ok=True)
    open(f"{R}/{path}", "w", encoding="utf-8").write(json.dumps(d, ensure_ascii=False, indent=2) + "\n")

# ---------------------------------------------------------------- manifestos
CRED = "Mod de fã, não oficial. Nate Hand Gesture é de Gilang Cumi Art."
js("BP/manifest.json", {"format_version": 2, "header": {"name": "Nate Hand Gesture (mod de fã)", "description": CRED, "uuid": U % 1, "version": VER, "min_engine_version": MIN},
  "modules": [{"type": "data", "uuid": U % 2, "version": VER}, {"type": "script", "language": "javascript", "uuid": U % 3, "version": VER, "entry": "scripts/main.js"}],
  "dependencies": [{"uuid": U % 4, "version": VER}, {"module_name": "@minecraft/server", "version": "2.8.0"}, {"module_name": "@minecraft/server-ui", "version": "2.1.0"}]})
js("RP/manifest.json", {"format_version": 2, "header": {"name": "Nate Hand Gesture (recursos)", "description": CRED, "uuid": U % 4, "version": VER, "min_engine_version": MIN},
  "modules": [{"type": "resources", "uuid": U % 5, "version": VER}], "dependencies": [{"uuid": U % 1, "version": VER}]})

# ---------------------------------------------------------------- comportamento
js("BP/entities/nate.json", {"format_version": "1.21.100", "minecraft:entity": {"description": {
    "identifier": "nate:nate", "is_spawnable": False, "is_summonable": True, "properties": {
      "nate:gesto": {"type": "int", "range": [0, 4], "default": 0, "client_sync": True},
      "nate:furia": {"type": "bool", "default": False, "client_sync": True}}},
  "components": {
    "minecraft:type_family": {"family": ["nate"]}, "minecraft:health": {"value": 20, "max": 20},
    "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
    "minecraft:fire_immune": {}, "minecraft:breathable": {"breathes_water": True}, "minecraft:persistent": {},
    "minecraft:knockback_resistance": {"value": 1.0}, "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
    "minecraft:collision_box": {"width": 0.8, "height": 2.4}, "minecraft:physics": {}, "minecraft:movement": {"value": 0},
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

# ---------------------------------------------------------------- modelo (16 = 1 bloco, frente = -z)
PELE, CAMISA, CALCA, CABELO, OSSO = (17, 16, 21), (222, 222, 226), (34, 33, 40), (5, 5, 8), (150, 150, 158)
OSSOS = [ # nome, pai, pivô, caixas (origem, tamanho, cor)
  ("raiz", None, (0, 0, 0), []),
  ("perna_d", "raiz", (-2, 16, 0), [((-4, 0, -2), (4, 16, 4), CALCA)]),
  ("perna_e", "raiz", (2, 16, 0), [((0, 0, -2), (4, 16, 4), CALCA)]),
  ("corpo", "raiz", (0, 16, 0), [((-4, 16, -2), (8, 13, 4), CAMISA)]),
  ("gravata", "corpo", (0, 28, -2), [((-1, 19, -3), (2, 9, 1), CALCA)]),
  ("cabeca", "corpo", (0, 29, 0), [((-4, 30, -4), (8, 8, 8), PELE), ((-1, 29, -1), (2, 1, 2), PELE)]),
  ("cabelo", "cabeca", (0, 29, 0), [((-5, 38, -5), (10, 1, 10), CABELO), ((-5, 29, -3), (1, 9, 8), CABELO), ((4, 29, -3), (1, 9, 8), CABELO),
     ((-4, 29, 4), (8, 9, 1), CABELO), ((-5, 36, -5), (10, 2, 1), CABELO), ((-5, 31, -5), (1, 5, 2), CABELO), ((4, 31, -5), (1, 5, 2), CABELO)]),
  ("braco_e", "corpo", (5.5, 28, 0), [((4, 16, -1.5), (3, 13, 3), CAMISA), ((4, 12, -1), (3, 4, 2), PELE)]),
  ("braco_d", "corpo", (-5.5, 28, 0), [((-7, 22, -1.5), (3, 7, 3), CAMISA)]),
  ("ante", "braco_d", (-5.5, 22.5, 0), [((-7, 16, -1.5), (3, 6, 3), CAMISA)]),
  ("mao", "ante", (-5.5, 16, 0), [((-8, 11, -1), (5, 5, 2), OSSO)]),
  ("dedo1", "mao", (-7.5, 11.5, 0), [((-8, 6, -0.5), (1, 5, 1), OSSO)]),
  ("dedo2", "mao", (-6.2, 11.5, 0), [((-6.7, 5, -0.5), (1, 6, 1), OSSO)]),
  ("dedo3", "mao", (-4.9, 11.5, 0), [((-5.4, 5, -0.5), (1, 6, 1), OSSO)]),
  ("dedo4", "mao", (-3.5, 11.5, 0), [((-4, 6, -0.5), (1, 5, 1), OSSO)]),
  ("polegar", "mao", (-3, 14.5, 0), [((-3, 11, -0.5), (1, 4, 1), OSSO)]),
]
T = 128
def textura(furia):
    random.seed(7); im = Image.new("RGBA", (T, T)); px = im.load(); x = y = alt = 0; ossos = []
    def ret(x0, y0, w, h, cor, claro=1.0):
        for j in range(h):
            for i in range(w):
                k = claro * random.uniform(0.9, 1.1) * (1.05 - 0.15 * j / max(h, 1))
                px[x0 + i, y0 + j] = tuple(min(255, int(c * k)) for c in cor) + (255,)
    for nome, pai, piv, caixas in OSSOS:
        cubos = []
        for org, (w, h, d), cor in caixas:
            if x + 2 * (w + d) > T: x, y, alt = 0, y + alt, 0
            u, v = x, y; x += 2 * (w + d); alt = max(alt, d + h)
            assert v + d + h <= T
            ret(u + d, v, w, d, cor, 1.15); ret(u + d + w, v, w, d, cor, 0.6)
            for ox, ow, cl in ((0, d, 0.85), (d, w, 1), (d + w, d, 0.85), (2 * d + w, w, 0.8)): ret(u + ox, v + d, ow, h, cor, cl)
            fx, fy = u + d, v + d # frente
            if nome == "cabeca" and w == 8:
                for ex in (0, 5):
                    for j in range(2):
                        for i in range(3): px[fx + ex + i, fy + 3 + j] = (226, 228, 232, 60)
                px[fx + 1, fy + 4] = px[fx + 6, fy + 4] = (10, 10, 12, 255)
                if furia:
                    for ex, ey in ((3, 6), (4, 1), (1, 6), (6, 6)): px[fx + ex, fy + ey] = (226, 228, 232, 60)
            if furia and cor == CAMISA: # escorre preto pela camisa, coluna por coluna
                for i in range(2 * (w + d)):
                    for j in range(min(h, random.randint(h // 4, h * 4 // 5))): px[u + i, v + d + j] = (20, 18, 25, 255)
            if nome == "corpo":
                for i in (2, 3, 4, 5): px[fx + i, fy] = (196, 196, 204, 255) # gola
            if nome == "gravata": px[fx, fy] = px[fx + 1, fy] = (60, 58, 70, 255)
            if furia and h > 8 and nome in ("corpo", "perna_d", "perna_e", "braco_e"):
                for _ in range(3 if nome == "corpo" else 2): # a camisa vira carne cheia de olhos
                    ex, ey = random.randrange(w - 1), random.randrange(2, h - 2)
                    for a, b in ((0, 0), (1, 0), (0, 1), (1, 1)): px[fx + ex + a, fy + ey + b] = (226, 228, 232, 60)
                    px[fx + ex + 1, fy + ey + 1] = (10, 10, 12, 255)
            cubos.append({"origin": list(org), "size": [w, h, d], "uv": [u, v]})
        o = {"name": nome, "pivot": list(piv)}
        if pai: o["parent"] = pai
        if cubos: o["cubes"] = cubos
        ossos.append(o)
    return im, ossos
im, ossos = textura(False); im.save(f"{R}/RP/textures/entity/nate.png")
imf, _ = textura(True); imf.save(f"{R}/RP/textures/entity/nate_furia.png")
js("RP/models/entity/nate.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": "geometry.nate", "texture_width": T, "texture_height": T,
  "visible_bounds_width": 3, "visible_bounds_height": 4, "visible_bounds_offset": [0, 1.5, 0]}, "bones": ossos}]})

# ---------------------------------------------------------------- animação: g = gesto, v.up = 0 braço caído / 1 mão erguida
SUBIDO = {"braco_d": (-30, 0, 38), "ante": (-125, 0, -52)}
ABERTO = {1: (0, 0, 0, 0, 0), 2: (1, 1, 1, 1, 1), 3: (0, 1, 1, 0, 0), 0: (1, 1, 1, 1, 1), 4: (0, 0, 0, 0, 0)}
DEDOS = ["dedo1", "dedo2", "dedo3", "dedo4", "polegar"]
balanco = "(q.property('nate:gesto') == 4 ? math.sin(q.life_time * 720) * 22 : 0)"
ossosA = {"corpo": {"scale": [1, "1 + math.sin(q.life_time * 90) * 0.008", 1]},
  "cabeca": {"rotation": ["q.target_x_rotation", "q.target_y_rotation", "math.sin(q.life_time * 25) * 4 + (q.property('nate:furia') ? 14 : 0)"]},
  "braco_d": {"rotation": [f"v.up * {SUBIDO['braco_d'][0]}", 0, f"v.up * {SUBIDO['braco_d'][2]}"]},
  "ante": {"rotation": [f"v.up * ({SUBIDO['ante'][0]} + {balanco})", 0, f"v.up * {SUBIDO['ante'][2]}"]}}
for i, d in enumerate(DEDOS):
    fechado = " || ".join(f"q.property('nate:gesto') == {g}" for g in ABERTO if not ABERTO[g][i])
    ossosA[d] = {"scale": [1, f"({fechado}) ? 0.25 : 1", 1]}
ossosA["dedo2"]["rotation"] = [0, 0, "q.property('nate:gesto') == 3 ? 12 : 0"]
ossosA["dedo3"]["rotation"] = [0, 0, "q.property('nate:gesto') == 3 ? -12 : 0"]
js("RP/animations/nate.animation.json", {"format_version": "1.8.0", "animations": {"animation.nate.vida": {"loop": True, "bones": ossosA}}})
js("RP/render_controllers/nate.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {"controller.render.nate": {
  "arrays": {"textures": {"Array.t": ["Texture.default", "Texture.furia"]}}, "geometry": "Geometry.default", "materials": [{"*": "Material.default"}],
  "textures": ["Array.t[q.property('nate:furia') ? 1 : 0]"]}}})
js("RP/entity/nate.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {"identifier": "nate:nate", "materials": {"default": "entity_emissive"},
  "textures": {"default": "textures/entity/nate", "furia": "textures/entity/nate_furia"}, "geometry": {"default": "geometry.nate"}, "render_controllers": ["controller.render.nate"],
  "animations": {"vida": "animation.nate.vida"}, "scripts": {"initialize": ["v.up = 0;"],
    "pre_animation": ["v.up = math.lerp(v.up, q.property('nate:gesto') > 0 ? 1 : 0, math.min(1, q.delta_time * 10));"], "animate": ["vida"]}}}})

# ---------------------------------------------------------------- ícones das mãos (cinza, traço preto) e itens
def mao(g):
    S = 4; im = Image.new("RGBA", (32 * S, 32 * S)); d = ImageDraw.Draw(im)
    def cap(x1, y1, x2, y2, r, cor):
        for k in range(41):
            t = k / 40; x, y = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
            d.ellipse([(x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S], fill=cor)
    ab = ABERTO[g]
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
    pose = {k: v for k, v in SUBIDO.items()} if g else {}
    if g == 3: pose |= {"dedo2": (0, 0, 12), "dedo3": (0, 0, -12)}
    passo = 1 / esc / 1.6
    for o in ossos:
        cadeia = []; n = o["name"]
        while n: cadeia.append(n); n = por[n].get("parent")
        sy = 0.25 if o["name"] in DEDOS and not ABERTO[g][DEDOS.index(o["name"])] else 1
        for c in o.get("cubes", []):
            (ox, oy, oz), (w, h, dp), (u, v) = c["origin"], c["size"], c["uv"]
            faces = [(w, h, lambda a, b: (ox + w - a, oy + h - b, oz), u + dp, v + dp, 1), (w, h, lambda a, b: (ox + a, oy + h - b, oz + dp), u + 2 * dp + w, v + dp, .7),
              (dp, h, lambda a, b: (ox + w, oy + h - b, oz + dp - a), u, v + dp, .8), (dp, h, lambda a, b: (ox, oy + h - b, oz + a), u + dp + w, v + dp, .8), (w, dp, lambda a, b: (ox + w - a, oy + h, oz + dp - b), u + dp, v, 1.1)]
            for fw, fh, f, tu, tv, luz in faces:
                for i in range(int(fw / passo)):
                    for j in range(int(fh / passo)):
                        a, bb = i * passo, j * passo; cor = tp[min(tu + int(a), T - 1), min(tv + int(bb), T - 1)]; p = f(a, bb)
                        pv = o["pivot"]; p = (p[0], pv[1] + (p[1] - pv[1]) * sy, p[2])
                        for n in cadeia:
                            if n in pose: p = rot(p, por[n]["pivot"], pose[n])
                        p = rot(p, (0, 0, 0), (0, giro, 0)); X, Y = int(W / 2 - p[0] * esc), int(H - 20 - p[1] * esc)
                        if 0 <= X < W and 0 <= Y < H and p[2] < zb.get((X, Y), 1e9):
                            zb[X, Y] = p[2]; k = 1 if cor[3] < 255 else luz; q[X, Y] = tuple(min(255, int(t * k) + 8) for t in cor[:3])
    return im
ic = desenhar(im, 0, 0, esc=18, W=256, H=760, fundo=(70, 12, 18)).crop((0, 20, 256, 276))
ic.save(f"{R}/BP/pack_icon.png"); ic.save(f"{R}/RP/pack_icon.png")
if len(sys.argv) > 1:
    vistas = [desenhar(im, 0, 0), desenhar(im, 1, 0), desenhar(im, 2, 0), desenhar(im, 3, 0), desenhar(im, 3, -35), desenhar(imf, 0, 0)]
    f = Image.new("RGB", (360 * 6, 480 + 140), (120, 120, 120)); [f.paste(v, (360 * i, 0)) for i, v in enumerate(vistas)]
    for i, n in enumerate(("nate/pedra", "nate/papel", "nate/tesoura", "items/botao_elevador", "items/gravata")):
        t = Image.open(f"{R}/RP/textures/{n}.png").resize((128, 128), Image.NEAREST); f.paste(t, (20 + i * 150, 486), t)
    f.save(f"{sys.argv[1]}/previa.png")

# ---------------------------------------------------------------- pacote
saida = f"{R}/Nate-Hand-Gesture.mcaddon"
with zipfile.ZipFile(saida, "w", zipfile.ZIP_DEFLATED) as z:
    for pk in ("BP", "RP"):
        for raiz, _, arqs in sorted(os.walk(f"{R}/{pk}")):
            for a in sorted(arqs): z.write(f"{raiz}/{a}", f"nate_{pk}/" + os.path.relpath(f"{raiz}/{a}", f"{R}/{pk}"))
print("ok", os.path.getsize(saida) // 1024, "KB")
