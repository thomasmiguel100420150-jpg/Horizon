#!/usr/bin/env python3
"""Gera texturas, modelos e JSONs do add-on Horizon Espaço e empacota o .mcaddon.

Uso: python3 ferramentas/gerar.py   (precisa de Pillow)
Os scripts em BP/scripts são escritos à mão; todo o resto de BP/ e RP/ sai daqui.
"""
import json, math, random, re, zipfile
from pathlib import Path
from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
BP, RP = RAIZ / "BP", RAIZ / "RP"
VERSAO = [int(n) for n in re.search(r'VERSAO = "([\d.]+)"', (BP / "scripts/config.js").read_text(encoding="utf-8"))[1].split(".")]
TITULO = "Horizon Espaço " + ".".join(map(str, VERSAO))  # com a versão no nome dá pra ver na lista qual é a nova
MOTOR = [1, 26, 30]  # primeira versão que tem a API estável 2.8.0 (a 1.26.20 recusa)
U_BP, U_BP_DADOS, U_BP_SCRIPT = ("5b0f5a0e-3f0b-4c55-9d5e-0b7a7f1c1a01", "5b0f5a0e-3f0b-4c55-9d5e-0b7a7f1c1a02", "5b0f5a0e-3f0b-4c55-9d5e-0b7a7f1c1a03")
U_RP, U_RP_MOD = "5b0f5a0e-3f0b-4c55-9d5e-0b7a7f1c1a04", "5b0f5a0e-3f0b-4c55-9d5e-0b7a7f1c1a05"


def salvar(base, caminho, dados):
    p = base / caminho
    p.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(dados, Image.Image):
        dados.save(p)
    elif isinstance(dados, str):
        p.write_text(dados, encoding="utf-8")
    else:
        p.write_text(json.dumps(dados, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def cor(h, a=255):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5)) + (a,)


def clarear(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (c[3],)


def ruido(tam, paleta, semente, a=255):
    r = random.Random(semente)
    im = Image.new("RGBA", (tam, tam))
    im.putdata([clarear(cor(r.choice(paleta), a), r.uniform(.92, 1.08)) for _ in range(tam * tam)])
    return im


# ---------------------------------------------------------------- manifestos
def manifesto(nome, desc, uid, modulos, deps):
    return {"format_version": 2,
            "header": {"name": nome, "description": desc, "uuid": uid, "version": VERSAO, "min_engine_version": MOTOR},
            "modules": modulos, "dependencies": deps}


salvar(BP, "manifest.json", manifesto(
    TITULO, "Foguete, planetas e um botão que você NÃO deveria apertar.", U_BP,
    [{"type": "data", "uuid": U_BP_DADOS, "version": VERSAO},
     {"type": "script", "language": "javascript", "uuid": U_BP_SCRIPT, "version": VERSAO, "entry": "scripts/main.js"}],
    [{"uuid": U_RP, "version": VERSAO},
     {"module_name": "@minecraft/server", "version": "2.8.0"},
     {"module_name": "@minecraft/server-ui", "version": "2.1.0"}]))
salvar(RP, "manifest.json", manifesto(
    f"{TITULO} (recursos)", "Texturas e modelos do Horizon Espaço.", U_RP,
    [{"type": "resources", "uuid": U_RP_MOD, "version": VERSAO}], [{"uuid": U_BP, "version": VERSAO}]))

# ---------------------------------------------------------------- blocos
terreno, blocos_som, nomes = {}, {}, {}


def bloco(id_, tex, pt, en, extra=None, som="stone", menu=True):
    comp = {"minecraft:material_instances": {"*": {"texture": id_, "render_method": "opaque"}},
            "minecraft:geometry": "minecraft:geometry.full_block",
            "minecraft:destructible_by_mining": {"seconds_to_destroy": 0.8},
            "minecraft:destructible_by_explosion": {"explosion_resistance": 3}}
    comp.update(extra or {})
    desc = {"identifier": f"horizon:{id_}", "menu_category": {"category": "nature" if menu else "none"}}
    salvar(BP, f"blocks/{id_}.json", {"format_version": "1.21.100", "minecraft:block": {"description": desc, "components": comp}})
    salvar(RP, f"textures/blocks/{id_}.png", tex)
    terreno[id_] = {"textures": f"textures/blocks/{id_}"}
    blocos_som[f"horizon:{id_}"] = {"sound": som}
    nomes[f"tile.horizon:{id_}.name"] = (pt, en)


SOLOS = {
    "solo_lua": (["#b8b8b8", "#a9a9ab", "#c6c6c6", "#8f8f92"], "Solo Lunar", "Moon Soil"),
    "solo_mercurio": (["#8a7f76", "#776d65", "#998d82", "#5f5750"], "Solo de Mercúrio", "Mercury Soil"),
    "solo_venus": (["#d9a441", "#c98f2f", "#e6b95c", "#a8721f"], "Solo de Vênus", "Venus Soil"),
    "solo_marte": (["#b5502b", "#c4602f", "#9e4023", "#d07040"], "Solo de Marte", "Mars Soil"),
    "solo_plutao": (["#dcd0c0", "#cbbba8", "#efe6da", "#a99683"], "Gelo de Plutão", "Pluto Ice"),
}
for i, (id_, (pal, pt, en)) in enumerate(SOLOS.items()):
    im = ruido(16, pal, i)
    r = random.Random(100 + i)
    for _ in range(3):  # pedrinhas/crateras
        x, y = r.randrange(1, 13), r.randrange(1, 13)
        ImageDraw.Draw(im).rectangle([x, y, x + 2, y + 1], fill=clarear(cor(pal[3]), .85))
        im.putpixel((x, y), clarear(cor(pal[2]), 1.1))
    bloco(id_, im, pt, en, som="gravel")

GASES = {
    "gas_jupiter": (["#d8a878", "#c98f5e", "#eacba4"], "Gás de Júpiter", "Jupiter Gas"),
    "gas_saturno": (["#e8d59a", "#dcc57e", "#f3e6b8"], "Gás de Saturno", "Saturn Gas"),
    "gas_urano": (["#9fe3e8", "#86d3da", "#bff1f3"], "Gás de Urano", "Uranus Gas"),
    "gas_netuno": (["#3f66d9", "#3256c4", "#5b80ec"], "Gás de Netuno", "Neptune Gas"),
}
for i, (id_, (pal, pt, en)) in enumerate(GASES.items()):
    bloco(id_, ruido(16, pal, 50 + i, 120), pt, en, {
        "minecraft:material_instances": {"*": {"texture": id_, "render_method": "blend", "ambient_occlusion": False}},
        "minecraft:collision_box": False, "minecraft:selection_box": False,
        "minecraft:light_dampening": 0}, som="cloth", menu=False)

# Buraco negro visto de longe: tudo brilha e nada tem colisão, pra dar pra atravessar.
for i, (id_, pal, pt, en) in enumerate((
        ("singularidade", ["#000000"], "Singularidade", "Singularity"),
        ("disco_quente", ["#ffffff", "#fff3c0", "#ffe58a"], "Disco de Acreção", "Accretion Disk"),
        ("disco_morno", ["#ffc04a", "#ff9a2a", "#ff7a1a"], "Disco de Acreção", "Accretion Disk"),
        ("disco_frio", ["#e0501a", "#a02a50", "#6a1f8a"], "Disco de Acreção", "Accretion Disk"))):
    bloco(id_, ruido(16, pal, 90 + i), pt, en, {
        "minecraft:material_instances": {"*": {"texture": id_, "render_method": "opaque", "ambient_occlusion": False, "face_dimming": False}},
        "minecraft:collision_box": False, "minecraft:selection_box": False, "minecraft:destructible_by_explosion": False,
        "minecraft:light_dampening": 0, "minecraft:light_emission": 0 if id_ == "singularidade" else 15}, som="cloth", menu=False)

# Botão secreto: pedestal preto com botão vermelho. Fora do menu criativo de propósito.
bt = Image.new("RGBA", (16, 16), cor("#17171c"))
d = ImageDraw.Draw(bt)
for k in range(0, 16, 4):  # faixas de perigo na borda
    d.rectangle([k, 0, k + 1, 1], fill=cor("#f2c200")); d.rectangle([k, 14, k + 1, 15], fill=cor("#f2c200"))
d.rectangle([4, 4, 11, 11], fill=cor("#3a3a44"))
bloco("botao_secreto", bt, "§5??? §cNÃO APERTE§r", "§5??? §cDO NOT PRESS§r", {
    "minecraft:geometry": "geometry.horizon.botao",
    "minecraft:material_instances": {"*": {"texture": "botao_secreto", "render_method": "opaque"},
                                     "vermelho": {"texture": "botao_vermelho", "render_method": "opaque"}},
    "minecraft:collision_box": {"origin": [-7, 0, -7], "size": [14, 13, 14]},
    "minecraft:selection_box": {"origin": [-7, 0, -7], "size": [14, 13, 14]},
    "minecraft:light_emission": 7, "minecraft:light_dampening": 0,
    "minecraft:destructible_by_explosion": False,
    "horizon:botao_buraco_negro": {}}, som="metal", menu=False)
salvar(RP, "textures/blocks/botao_vermelho.png", ruido(16, ["#e01818", "#d01212", "#f02a2a"], 77))
terreno["botao_vermelho"] = {"textures": "textures/blocks/botao_vermelho"}


def faces(mat=None):
    f = {}
    for n in ("north", "south", "east", "west", "up", "down"):
        f[n] = {"uv": [0, 0], "uv_size": [16, 16]}
        if mat:
            f[n]["material_instance"] = mat
    return f


salvar(RP, "models/blocks/botao.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
    "description": {"identifier": "geometry.horizon.botao", "texture_width": 16, "texture_height": 16,
                    "visible_bounds_width": 2, "visible_bounds_height": 2, "visible_bounds_offset": [0, .5, 0]},
    "bones": [{"name": "base", "pivot": [0, 0, 0], "cubes": [
        {"origin": [-7, 0, -7], "size": [14, 3, 14], "uv": faces()},
        {"origin": [-5, 3, -5], "size": [10, 7, 10], "uv": faces()},
        {"origin": [-3, 10, -3], "size": [6, 3, 6], "uv": faces("vermelho")}]}]}]})
salvar(RP, "textures/terrain_texture.json", {"resource_pack_name": "horizon", "texture_name": "atlas.terrain",
                                             "padding": 8, "num_mip_levels": 4, "texture_data": terreno})
salvar(RP, "blocks.json", {"format_version": "1.21.40", **blocos_som})

# ---------------------------------------------------------------- itens
itens_tex = {}


def desenho(linhas, pal):
    im = Image.new("RGBA", (16, 16))
    for y, l in enumerate(linhas):
        for x, ch in enumerate(l):
            if ch != ".":
                im.putpixel((x, y), cor(pal[ch]))
    return im


def item(id_, tex, pt, en, comp, cat="equipment"):
    c = {"minecraft:icon": f"horizon_{id_}", "minecraft:display_name": {"value": f"item.horizon:{id_}"}}
    c.update(comp)
    salvar(BP, f"items/{id_}.json", {"format_version": "1.21.100", "minecraft:item": {
        "description": {"identifier": f"horizon:{id_}", "menu_category": {"category": cat}}, "components": c}})
    salvar(RP, f"textures/items/{id_}.png", tex)
    itens_tex[f"horizon_{id_}"] = {"textures": f"textures/items/{id_}"}
    nomes[f"item.horizon:{id_}"] = (pt, en)


P = {"w": "#f2f2f5", "g": "#b9bcc7", "d": "#6d7080", "r": "#d8322a", "R": "#9c1d18", "b": "#3fa9e8", "B": "#1d6fb0",
     "o": "#ff9a1f", "y": "#ffe14a", "k": "#25252d", "v": "#3ad06a", "c": "#bfeaff"}
item("foguete", desenho([
    ".......rr.......", "......rrrR......", "......rrrR......", ".....wwwwgg.....", ".....wwwwgg.....", ".....wbbBgg.....",
    ".....wbcBgg.....", ".....wbbBgg.....", ".....wwwwgg.....", "....rwwwwggR....", "...rrwwwwggRR...", "...rrwwwwggRR...",
    "...rR.dddd.RR...", "......oyyo......", ".......oy.......", ".......o........"], P), "Foguete", "Rocket",
    {"minecraft:max_stack_size": 1, "minecraft:entity_placer": {"entity": "horizon:foguete"}})
item("combustivel", desenho([
    "................", "......kkk.......", "......k.k..kk...", "...rrrrrrrrkk...", "...rrrrrrrrRk...", "...rwwwwwwrR....",
    "...rwoooowrR....", "...rwoyyowrR....", "...rwoyyowrR....", "...rwoooowrR....", "...rwwwwwwrR....", "...rrrrrrrrR....",
    "...rrrrrrrrR....", "...RRRRRRRRR....", "................", "................"], P), "Combustível de Foguete", "Rocket Fuel",
    {"minecraft:max_stack_size": 16}, "items")
item("mapa_estelar", desenho([
    "................", ".dddddddddddddd.", ".dkkkkkkkkkkkkd.", ".dkkkkkkkwkkkkd.", ".dkwkkkkkkkkrkd.", ".dkkkkbbkkkkkkd.",
    ".dkkkbbvbkkkkkd.", ".dkkkbvvbkkwkkd.", ".dkkkkbbkkkkkkd.", ".dkkkkkkkkoykkd.", ".dkwkkkkkkyokkd.", ".dkkkkkkkkkkkkd.",
    ".dddddddddddddd.", ".dgvgrgggggbbgd.", ".dddddddddddddd.", "................"], P), "Mapa Estelar (piloto automático)", "Star Map (autopilot)",
    {"minecraft:max_stack_size": 1, "minecraft:hand_equipped": False})
item("capacete_espacial", desenho([
    "................", "....wwwwwwww....", "...wwwwwwwwgg...", "..wwkkkkkkkkgg..", "..wkbbbbbbbbkg..", "..wkbccbbbbBkg..",
    "..wkbcbbbbbBkg..", "..wkbbbbbbbBkg..", "..wkbbbbbbBBkg..", "..wkbbbbbBBBkg..", "..wwkkkkkkkkgg..", "...wwwwwwwggg...",
    "....dddddddd....", "...rrdddddddd...", "................", "................"], P), "Capacete Espacial", "Space Helmet",
    {"minecraft:max_stack_size": 1, "minecraft:wearable": {"slot": "slot.armor.head", "protection": 2},
     "minecraft:durability": {"max_durability": 400},
     "minecraft:repairable": {"repair_items": [{"items": ["minecraft:iron_ingot"], "repair_amount": 100}]}})
salvar(RP, "textures/item_texture.json", {"resource_pack_name": "horizon", "texture_name": "atlas.items", "texture_data": itens_tex})

# Capacete vestido: camada 1 de armadura (64x32), só a cabeça
cap = Image.new("RGBA", (64, 32))
d = ImageDraw.Draw(cap)
d.rectangle([0, 0, 31, 15], fill=cor("#f2f2f5")); d.rectangle([0, 13, 31, 15], fill=cor("#b9bcc7"))
d.rectangle([9, 10, 14, 14], fill=cor("#25252d")); d.rectangle([9, 10, 14, 13], fill=cor("#3fa9e8")); d.rectangle([9, 10, 10, 11], fill=cor("#bfeaff"))
salvar(RP, "textures/models/armor/capacete_espacial.png", cap)
salvar(RP, "attachables/capacete_espacial.json", {"format_version": "1.8.0", "minecraft:attachable": {"description": {
    "identifier": "horizon:capacete_espacial", "materials": {"default": "armor", "enchanted": "armor_enchanted"},
    "textures": {"default": "textures/models/armor/capacete_espacial", "enchanted": "textures/misc/enchanted_actor_glint"},
    "geometry": {"default": "geometry.humanoid.armor.helmet"},
    "scripts": {"parent_setup": "variable.helmet_layer_visible = 0.0;"},
    "render_controllers": ["controller.render.armor"]}}})


# ---------------------------------------------------------------- receitas
def receita(id_, padrao, chave, qtd=1):
    salvar(BP, f"recipes/{id_}.json", {"format_version": "1.21.100", "minecraft:recipe_shaped": {
        "description": {"identifier": f"horizon:receita_{id_}"}, "tags": ["crafting_table"], "pattern": padrao,
        "key": {k: {"item": f"minecraft:{v}"} for k, v in chave.items()},
        "unlock": [{"item": f"minecraft:{next(iter(chave.values()))}"}],
        "result": {"item": f"horizon:{id_}", "count": qtd}}})


receita("foguete", [" I ", "IGI", "RFR"], {"I": "iron_block", "G": "glass", "R": "redstone_block", "F": "furnace"})
receita("combustivel", ["CRC", "CGC", "CRC"], {"C": "coal", "R": "redstone", "G": "gunpowder"}, 2)
receita("mapa_estelar", ["PPP", "PCP", "PRP"], {"C": "compass", "P": "paper", "R": "redstone"})
receita("capacete_espacial", ["III", "IGI"], {"I": "iron_ingot", "G": "glass"})


# ---------------------------------------------------------------- modelos de entidade
class Modelo:
    """Cubos com UV por face; cada cubo ganha um pedaço da textura."""

    def __init__(self, id_, lt, at):
        self.id, self.im, self.bones = id_, Image.new("RGBA", (lt, at)), []
        self.x = self.y = self.linha = 0

    def area(self, w, h):
        w, h = max(1, math.ceil(w)), max(1, math.ceil(h))
        if self.x + w > self.im.width:
            self.x, self.y, self.linha = 0, self.y + self.linha, 0
        assert self.y + h <= self.im.height, "textura pequena demais"
        p = (self.x, self.y)
        self.x += w
        self.linha = max(self.linha, h)
        return p, (w, h)

    def cubo(self, origem, tam, pintar):
        sx, sy, sz = tam
        uv = {}
        for n, (w, h) in {"north": (sx, sy), "south": (sx, sy), "east": (sz, sy), "west": (sz, sy), "up": (sx, sz), "down": (sx, sz)}.items():
            if not w or not h:
                continue
            (x, y), (w, h) = self.area(w, h)
            self.im.paste(pintar(n, w, h), (x, y))
            uv[n] = {"uv": [x, y], "uv_size": [w, h]}
        return {"origin": origem, "size": tam, "uv": uv}

    def osso(self, nome, cubos, pivo=(0, 0, 0), pai=None):
        b = {"name": nome, "pivot": list(pivo), "cubes": cubos}
        if pai:
            b["parent"] = pai
        self.bones.append(b)

    def salvar(self, larg, alt, centro):
        salvar(RP, f"models/entity/{self.id}.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
            "description": {"identifier": f"geometry.horizon.{self.id}", "texture_width": self.im.width, "texture_height": self.im.height,
                            "visible_bounds_width": larg, "visible_bounds_height": alt, "visible_bounds_offset": [0, centro, 0]},
            "bones": self.bones}]})
        salvar(RP, f"textures/entity/{self.id}.png", self.im)


def liso(c, borda=None):
    def p(face, w, h):
        f = {"up": 1.08, "down": .7, "east": .9, "west": .9}.get(face, 1)
        im = Image.new("RGBA", (w, h), clarear(cor(c), f))
        if borda:
            ImageDraw.Draw(im).rectangle([0, 0, w - 1, h - 1], outline=clarear(cor(borda), f))
        return im
    return p


def casco(face, w, h):
    im = liso("#eeeef2")(face, w, h)
    d = ImageDraw.Draw(im)
    if face in ("up", "down"):
        return im
    for y in range(10, h, 14):
        d.line([0, y, w, y], fill=cor("#c3c6d0"))
    d.rectangle([0, h - 6, w, h - 4], fill=cor("#d8322a"))
    d.rectangle([w // 2 - 4, 8, w // 2 + 3, 15], fill=cor("#6d7080"))
    d.rectangle([w // 2 - 3, 9, w // 2 + 2, 14], fill=cor("#3fa9e8"))
    d.rectangle([w // 2 - 3, 9, w // 2 - 2, 10], fill=cor("#bfeaff"))
    return im


m = Modelo("foguete", 256, 256)
m.osso("corpo", [
    m.cubo([-10, 8, -10], [20, 48, 20], casco),
    m.cubo([-8, 56, -8], [16, 8, 16], liso("#d8322a", "#b3251f")),
    m.cubo([-5, 64, -5], [10, 7, 10], liso("#d8322a", "#b3251f")),
    m.cubo([-2, 71, -2], [4, 7, 4], liso("#e8544c")),
    m.cubo([-7, 3, -7], [14, 5, 14], liso("#4a4c58", "#33343d")),
    m.cubo([-1, 0, 10], [2, 22, 8], liso("#d8322a", "#9c1d18")), m.cubo([-1, 0, -18], [2, 22, 8], liso("#d8322a", "#9c1d18")),
    m.cubo([10, 0, -1], [8, 22, 2], liso("#d8322a", "#9c1d18")), m.cubo([-18, 0, -1], [8, 22, 2], liso("#d8322a", "#9c1d18"))])
m.osso("fogo", [
    m.cubo([-5, -9, -5], [10, 12, 10], liso("#ff9a1f")), m.cubo([-3, -19, -3], [6, 12, 6], liso("#ffd23a")),
    m.cubo([-1.5, -26, -1.5], [3, 9, 3], liso("#fff3b0"))], (0, 3, 0), "corpo")
m.salvar(5, 8, 2.5)

# Buraco negro: esfera em degraus + dois discos. A textura do disco tem alfa baixo = brilho próprio.
m = Modelo("buraco_negro", 256, 256)
preto = liso("#000000")
m.osso("raiz", [])
m.osso("nucleo", [m.cubo([-8, -4, -4], [16, 8, 8], preto), m.cubo([-4, -8, -4], [8, 16, 8], preto), m.cubo([-4, -4, -8], [8, 8, 16], preto),
                  m.cubo([-7, -6, -4], [14, 12, 8], preto), m.cubo([-4, -7, -6], [8, 14, 12], preto), m.cubo([-6, -4, -7], [12, 8, 14], preto),
                  m.cubo([-6, -6, -6], [12, 12, 12], preto)], pai="raiz")


def disco(ri, re, paleta):
    def p(face, w, h):
        r = random.Random(5)
        im = Image.new("RGBA", (w, h))
        for y in range(h):
            for x in range(w):
                dx, dy = x - w / 2 + .5, y - h / 2 + .5
                q = math.hypot(dx, dy)
                t = (q - ri) / (re - ri)
                giro = math.sin(math.atan2(dy, dx) * 3 + q * .45)
                if 0 <= t <= 1 and r.random() > t * t * .8 and giro > t * 1.5 - 1.1:
                    im.putpixel((x, y), cor(paleta[min(len(paleta) - 1, int(t * len(paleta)))], 12))
        return im
    return p


m.osso("disco", [m.cubo([-32, 0, -32], [64, 0, 64], disco(9, 32, ["#ffffff", "#fff0b0", "#ffc04a", "#ff8a1f", "#e0501a", "#a02a50", "#6a1f8a"]))], pai="raiz")
m.osso("halo", [m.cubo([-14, -14, 0], [28, 28, 0], disco(8.5, 14, ["#ffffff", "#ffe9a0", "#ffa030"]))], pai="raiz")
m.salvar(44, 44, 0)

# Bloco voador: um cubo com várias texturas possíveis
salvar(RP, "models/entity/bloco_voador.geo.json", {"format_version": "1.12.0", "minecraft:geometry": [{
    "description": {"identifier": "geometry.horizon.bloco_voador", "texture_width": 16, "texture_height": 16,
                    "visible_bounds_width": 3, "visible_bounds_height": 3, "visible_bounds_offset": [0, .5, 0]},
    "bones": [{"name": "cubo", "pivot": [0, 8, 0], "cubes": [{"origin": [-8, 0, -8], "size": [16, 16, 16], "uv": faces()}]}]}]})
# A ordem PRECISA bater com TEXTURAS em BP/scripts/buraco.js
VOADORES = {
    "terra": ["#866043", "#79553a", "#966c4a"], "grama": ["#5d9c3a", "#6fae47", "#4f8a30"], "pedra": ["#7f7f7f", "#747474", "#8a8a8a"],
    "areia": ["#dbd3a0", "#d1c890", "#e6dfb3"], "madeira": ["#6b5132", "#5c4529", "#7a5f3c"], "folhas": ["#3c7a22", "#2f641a", "#4a8f2d"],
    "agua": ["#3463d6", "#2b55c0", "#4674e4"], "neve": ["#f4fbfb", "#e6f0f2", "#ffffff"], "ardosia": ["#4d4d50", "#424246", "#58585c"],
    "tabua": ["#a88754", "#9c7b4a", "#b6945f"], "vidro": ["#cfeaf2", "#b8dbe6", "#e4f6fb"], "gelo": ["#8fb8f5", "#7ea9ea", "#a3c8fb"]}
for i, (n, pal) in enumerate(VOADORES.items()):
    im = ruido(16, pal, 200 + i)
    if n == "grama":
        im.paste(ruido(16, VOADORES["terra"], 200).crop((0, 5, 16, 16)), (0, 5))
    if n == "tabua":
        for y in (3, 7, 11, 15):
            ImageDraw.Draw(im).line([0, y, 15, y], fill=cor("#6e5531"))
    salvar(RP, f"textures/entity/voador/{n}.png", im)


def cliente(id_, materiais, texturas, rcs, anims=None):
    desc = {"identifier": f"horizon:{id_}", "materials": materiais, "textures": texturas,
            "geometry": {"default": f"geometry.horizon.{id_}"}, "render_controllers": rcs}
    if anims:
        desc["animations"] = anims
        desc["scripts"] = {"animate": list(anims)}
    salvar(RP, f"entity/{id_}.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": desc}})


cliente("foguete", {"default": "entity"}, {"default": "textures/entity/foguete"}, ["controller.render.horizon_simples"], {"fogo": "animation.horizon.foguete"})
cliente("buraco_negro", {"default": "entity", "brilho": "entity_emissive_alpha"}, {"default": "textures/entity/buraco_negro"},
        ["controller.render.horizon_buraco"], {"girar": "animation.horizon.buraco"})
cliente("bloco_voador", {"default": "entity"}, {n: f"textures/entity/voador/{n}" for n in VOADORES},
        ["controller.render.horizon_voador"], {"girar": "animation.horizon.voador"})
g = {"geometry": "Geometry.default"}
salvar(RP, "render_controllers/horizon.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {
    "controller.render.horizon_simples": {**g, "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]},
    "controller.render.horizon_buraco": {**g, "materials": [{"*": "Material.default"}, {"disco": "Material.brilho"}, {"halo": "Material.brilho"}], "textures": ["Texture.default"]},
    "controller.render.horizon_voador": {**g, "materials": [{"*": "Material.default"}],
        "arrays": {"textures": {"Array.t": [f"Texture.{n}" for n in VOADORES]}},
        "textures": ["Array.t[q.property('horizon:textura')]"]}}})
T = "q.property('horizon:tamanho')"
salvar(RP, "animations/horizon.animation.json", {"format_version": "1.8.0", "animations": {
    "animation.horizon.foguete": {"loop": True, "bones": {"fogo": {"scale": [
        "q.property('horizon:ligado') ? 1.0 : 0.0", "q.property('horizon:ligado') ? 0.85 + 0.25 * math.sin(q.life_time * 1900) : 0.0", "q.property('horizon:ligado') ? 1.0 : 0.0"]}}},
    "animation.horizon.buraco": {"loop": True, "bones": {
        "raiz": {"scale": T, "rotation": [18, 0, 8]},
        "disco": {"rotation": [0, "q.life_time * 140", 0]},
        "halo": {"rotation": [0, 0, "q.life_time * 60"]}}},
    "animation.horizon.voador": {"loop": True, "bones": {"cubo": {"rotation": ["q.life_time * 170", "q.life_time * 230", "q.life_time * 90"], "scale": 0.9}}}}})


# ---------------------------------------------------------------- entidades (servidor)
def entidade(id_, comps, props):
    salvar(BP, f"entities/{id_}.json", {"format_version": "1.21.100", "minecraft:entity": {
        "description": {"identifier": f"horizon:{id_}", "is_spawnable": False, "is_summonable": True, "properties": props},
        "components": {
            "minecraft:type_family": {"family": ["horizon", id_]},
            "minecraft:health": {"value": 20, "max": 20},
            "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
            "minecraft:fire_immune": {}, "minecraft:breathable": {"breathes_water": True, "breathes_lava": True},
            "minecraft:knockback_resistance": {"value": 1.0},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
            **comps}}})


# Sem gravidade nenhuma: quem move tudo é o script.
entidade("foguete", {
    "minecraft:collision_box": {"width": 1.6, "height": 4.4},
    "minecraft:physics": {"has_gravity": False, "has_collision": True},
    "minecraft:persistent": {},
    "minecraft:rideable": {"seat_count": 2, "family_types": ["player"], "interact_text": "action.interact.horizon_embarcar",
                           "pull_in_entities": False, "crouching_skip_interact": True,
                           "seats": [{"position": [0, 1.9, 0.2], "third_person_camera_radius": 10.0, "min_rider_count": 0, "max_rider_count": 1},
                                     {"position": [0, 1.9, 0.2], "third_person_camera_radius": 10.0, "min_rider_count": 2, "max_rider_count": 2},
                           ]}},
    {"horizon:ligado": {"type": "bool", "default": False, "client_sync": True}})
entidade("buraco_negro", {
    "minecraft:collision_box": {"width": 1, "height": 1}, "minecraft:physics": {"has_gravity": False, "has_collision": False}},
    {"horizon:tamanho": {"type": "float", "range": [0.0, 16.0], "default": 0.05, "client_sync": True}})
entidade("bloco_voador", {
    "minecraft:collision_box": {"width": .5, "height": .5}, "minecraft:physics": {"has_gravity": False, "has_collision": False}},
    {"horizon:textura": {"type": "int", "range": [0, len(VOADORES) - 1], "default": 0, "client_sync": True}})

# ---------------------------------------------------------------- neblina (cor do céu de cada lugar)
NEBLINAS = {"espaco": ("#000004", .95, 1), "lua": ("#050508", .9, 1), "mercurio": ("#0d0a08", .9, 1), "venus": ("#d99a3a", .15, .8),
            "marte": ("#d58a5c", .4, 1), "plutao": ("#0a0d18", .85, 1), "jupiter": ("#c98f5e", .1, .75), "saturno": ("#dcc57e", .1, .75),
            "urano": ("#86d3da", .1, .75), "netuno": ("#2a4cb8", .1, .75), "quarta": ("#e9dfd0", .9, 1)}
for n, (c, ini, fim) in NEBLINAS.items():
    salvar(RP, f"fogs/{n}.json", {"format_version": "1.16.100", "minecraft:fog_settings": {
        "description": {"identifier": f"horizon:{n}"},
        "distance": {"air": {"fog_start": ini, "fog_end": fim, "fog_color": c, "render_distance_type": "render"}}}})

# ---------------------------------------------------------------- textos e ícone
nomes.update({"entity.horizon:foguete.name": ("Foguete", "Rocket"), "entity.horizon:buraco_negro.name": ("Buraco Negro", "Black Hole"),
              "entity.horizon:bloco_voador.name": ("Bloco Voador", "Flying Block"),
              "action.interact.horizon_embarcar": ("Embarcar", "Board")})
for lingua, i in (("pt_BR", 0), ("pt_PT", 0), ("en_US", 1)):
    salvar(RP, f"texts/{lingua}.lang", "".join(f"{k}={v[i]}\n" for k, v in nomes.items()))
salvar(RP, "texts/languages.json", ["pt_BR", "pt_PT", "en_US"])

ic = Image.new("RGBA", (256, 256), cor("#07060f"))
d = ImageDraw.Draw(ic)
r = random.Random(3)
for _ in range(140):
    x, y = r.randrange(256), r.randrange(256)
    d.point([x, y], fill=cor("#ffffff"))
for k, c in enumerate(["#6a1f8a", "#a02a50", "#e0501a", "#ff8a1f", "#ffc04a", "#fff0b0"]):
    e = 100 - k * 9
    d.ellipse([160 - e, 90 - e * .4, 160 + e, 90 + e * .4], fill=cor(c))
d.ellipse([122, 52, 198, 128], fill=cor("#000000"))
ic.alpha_composite(Image.open(RP / "textures/items/foguete.png").resize((144, 144), 0), (8, 104))
salvar(BP, "pack_icon.png", ic); salvar(RP, "pack_icon.png", ic)

# ---------------------------------------------------------------- empacotar
saida = RAIZ / "Horizon-Espaco.mcaddon"
with zipfile.ZipFile(saida, "w", zipfile.ZIP_DEFLATED) as z:
    for pasta, nome in ((BP, "HorizonEspaco_BP"), (RP, "HorizonEspaco_RP")):
        for f in sorted(pasta.rglob("*")):
            if f.is_file():
                info = zipfile.ZipInfo(f"{nome}/{f.relative_to(pasta).as_posix()}", (2026, 1, 1, 0, 0, 0))
                info.compress_type = zipfile.ZIP_DEFLATED
                z.writestr(info, f.read_bytes())
print("ok:", saida)
