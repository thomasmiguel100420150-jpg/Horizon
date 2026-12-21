#!/usr/bin/env python3
"""Monta a ilha do Natural Disaster: os blocos lisos no estilo do Roblox e as duas construcoes.

  BP/blocks/ e RP/textures/blocks/        os blocos do mod
  BP/structures/desconhecido/ilha.mcstructure     a ilha com a casa
  BP/structures/desconhecido/lobby.mcstructure    a torre onde se espera a rodada

Aqui o chao da ilha e o y 0, x cresce pra direita de quem olha do lobby e z cresce
na direcao dele. Os numeros de encaixe estao em BP/scripts/natural_disaster/arena.js.

  pip install pillow numpy
  python gerar_ilha.py
"""
import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image

MOD = Path(__file__).resolve().parent.parent
BP, RP = MOD / "BP", MOD / "RP"

# nome: (cor, luz que o bloco solta, cor no mapa). A luz deixa a ilha clara de noite,
# nao deixa nascer monstro e nao deixa a agua virar gelo nos lugares frios.
BLOCOS = {
    "grama": ((38, 178, 92), 15),
    "terra": ((124, 70, 38), 0),
    "fundo_do_mar": ((22, 104, 196), 15),
    "parede_verde": ((132, 192, 112), 0),
    "parede_cinza": ((196, 202, 212), 0),
    "tijolo": ((142, 52, 50), 0),
}


# --------------------------------------------------------------------- texturas
def plastico(cor, semente, tam=32):
    """Bloco de plastico: liso, com a borda clara em cima e escura embaixo."""
    sorteio = np.random.default_rng(semente)
    a = np.ones((tam, tam, 3)) * np.array(cor, float)
    a += sorteio.normal(0, 1.4, (tam, tam, 1))
    a[0], a[:, 0] = a[0] * 1.07, a[:, 0] * 1.05
    a[-1], a[:, -1] = a[-1] * 0.90, a[:, -1] * 0.93
    return a


def tijolos(cor, semente, tam=32):
    """Tijolinho a vista: 4 fiadas por bloco, desencontradas."""
    sorteio = np.random.default_rng(semente)
    a = np.ones((tam, tam, 3)) * np.array((186, 160, 152), float)
    for fiada in range(4):
        y = fiada * 8
        for k in range(-1, 3):
            x = k * 16 + (8 if fiada % 2 else 0)
            tom = np.array(cor, float) * sorteio.uniform(0.86, 1.12)
            a[y + 1:y + 8, max(x + 1, 0):max(min(x + 16, tam), 0)] = tom
            a[y + 1, max(x + 1, 0):max(min(x + 16, tam), 0)] = tom * 1.12
            a[y + 7, max(x + 1, 0):max(min(x + 16, tam), 0)] = tom * 0.86
    # os tijolos que passam da borda continuam do outro lado
    a[:, 0] = np.where((np.arange(tam) // 8 % 2 == 1)[:, None], a[:, 1], a[:, 0])
    return a + sorteio.normal(0, 2.5, (tam, tam, 1))


def salva_blocos():
    pasta = RP / "textures" / "blocks" / "desconhecido"
    pasta.mkdir(parents=True, exist_ok=True)
    (BP / "blocks").mkdir(exist_ok=True)
    texturas, sons = {}, {"format_version": [1, 1, 0]}
    for i, (nome, (cor, luz)) in enumerate(BLOCOS.items()):
        pintura = tijolos(cor, i) if nome == "tijolo" else plastico(cor, i)
        Image.fromarray(np.clip(pintura, 0, 255).astype(np.uint8)).save(pasta / f"{nome}.png")
        ident = f"desconhecido:{nome}"
        texturas[ident.replace(":", "_")] = {"textures": f"textures/blocks/desconhecido/{nome}"}
        sons[ident] = {"sound": "grass" if nome == "grama" else "stone"}
        componentes = {
            "minecraft:geometry": "minecraft:geometry.full_block",
            "minecraft:material_instances": {"*": {"texture": ident.replace(":", "_"), "render_method": "opaque"}},
            "minecraft:map_color": "#%02X%02X%02X" % cor,
        }
        if luz:
            componentes["minecraft:light_emission"] = luz
        bloco = {"format_version": "1.21.90",
                 "minecraft:block": {"description": {"identifier": ident, "menu_category": {"category": "none"}},
                                     "components": componentes}}
        grava_json(BP / "blocks" / f"{nome}.json", bloco)
    grava_json(RP / "textures" / "terrain_texture.json",
               {"resource_pack_name": "desconhecido", "texture_name": "atlas.terrain", "padding": 8,
                "num_mip_levels": 4, "texture_data": texturas})
    grava_json(RP / "blocks.json", sons)


def grava_json(arquivo, dados):
    arquivo.write_text(json.dumps(dados, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


# ------------------------------------------------------------------ construcoes
class Obra:
    """Um monte de blocos em (x, y, z). O que ficar de fora vira ar."""

    def __init__(self, de, ate):
        self.de, self.ate, self.blocos = de, ate, {}

    def poe(self, x, y, z, nome, **estados):
        dentro = all(a <= v <= b for a, v, b in zip(self.de, (x, y, z), self.ate))
        assert dentro, f"{nome} fora da obra: {(x, y, z)}"
        self.blocos[x, y, z] = (nome if ":" in nome else f"minecraft:{nome}", tuple(sorted(estados.items())))

    def caixa(self, x0, y0, z0, x1, y1, z1, nome, **estados):
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                for z in range(z0, z1 + 1):
                    self.poe(x, y, z, nome, **estados)

    def abre(self, x0, y0, z0, x1, y1, z1):
        """Buraco: porta, janela sem vidro, vao da escada."""
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                for z in range(z0, z1 + 1):
                    self.blocos.pop((x, y, z), None)

    def salva(self, arquivo):
        """Escreve no formato do bloco de estrutura (NBT, com os bytes ao contrario)."""
        tam = [b - a + 1 for a, b in zip(self.de, self.ate)]
        paleta, ordem = {("minecraft:air", ()): 0}, []
        for x in range(tam[0]):
            for y in range(tam[1]):
                for z in range(tam[2]):
                    b = self.blocos.get((x + self.de[0], y + self.de[1], z + self.de[2]), ("minecraft:air", ()))
                    ordem.append(paleta.setdefault(b, len(paleta)))
        versao = (1 << 24) | (21 << 16) | (90 << 8) | 3
        lista = [{"name": nome, "states": dict(estados), "version": versao} for nome, estados in paleta]
        dados = {
            "format_version": 1,
            "size": tam,
            "structure": {
                "block_indices": [ordem, [-1] * len(ordem)],
                "entities": [],
                "palette": {"default": {"block_palette": lista, "block_position_data": {}}},
            },
            "structure_world_origin": [0, 0, 0],
        }
        arquivo.parent.mkdir(parents=True, exist_ok=True)
        arquivo.write_bytes(b"\x0a\x00\x00" + nbt(dados))
        print(f"{arquivo.relative_to(MOD)}: {'x'.join(map(str, tam))}, {len(self.blocos)} blocos, {len(paleta)} tipos")


def tipo_nbt(v):
    return {bool: 1, int: 3, str: 8, list: 9, dict: 10}[type(v)]


def nbt(v):
    if isinstance(v, bool):
        return struct.pack("<b", v)
    if isinstance(v, int):
        return struct.pack("<i", v)
    if isinstance(v, str):
        return struct.pack("<H", len(v.encode())) + v.encode()
    if isinstance(v, list):
        if v and isinstance(v[0], int):
            return b"\x03" + struct.pack(f"<i{len(v)}i", len(v), *v)
        return bytes([tipo_nbt(v[0]) if v else 0]) + struct.pack("<i", len(v)) + b"".join(map(nbt, v))
    return b"".join(bytes([tipo_nbt(x)]) + nbt(str(k)) + nbt(x) for k, x in v.items()) + b"\x00"


LESTE, OESTE, SUL, NORTE = 0, 1, 2, 3  # pra que lado o degrau sobe


def degrau(lado):
    return {"weirdo_direction": lado, "upside_down_bit": False}


def laje(metade):
    return {"minecraft:vertical_half": metade}


# ------------------------------------------------------------------------- ilha
VERDE, CINZA, TIJOLO = "desconhecido:parede_verde", "desconhecido:parede_cinza", "desconhecido:tijolo"
BRANCO, VIDRO, PISO = "white_concrete", "glass", "packed_mud"


def ilha():
    o = Obra((-24, -6, -20), (23, 22, 19))
    chao(o)
    asa(o, -12, -8)
    asa(o, 1, 5)
    asa_verde(o)
    centro(o)
    escadas(o)
    jardim(o)
    return o


def chao(o):
    """Tres degraus de terra e a grama em cima, com a borda em quadrados de 2 blocos."""
    def dentro(x, z, folga):
        cx, cz = math.floor(x / 2) * 2 + 1, math.floor(z / 2) * 2 + 1
        return (cx / (24 - folga)) ** 2 + (cz / (20 - folga)) ** 2 <= 1

    for x in range(-24, 24):
        for z in range(-20, 20):
            for y, folga in ((-6, 2.2), (-5, 2.2), (-4, 0), (-3, 0), (-2, 1.2), (-1, 1.2)):
                if dentro(x, z, folga):
                    o.poe(x, y, z, "desconhecido:terra")
            if dentro(x, z, 2.6):
                o.poe(x, 0, z, "desconhecido:grama")
            if (x, -6, z) not in o.blocos:
                o.poe(x, -6, z, "water", liquid_depth=0)  # o mar


def janela(o, parede, onde, u0, u1, y0, y1):
    """Vidro com moldura branca em volta. parede: "z" pra frente e fundos, "x" pros lados."""
    for u in range(u0 - 1, u1 + 2):
        for y in range(y0 - 1, y1 + 2):
            vidro = u0 <= u <= u1 and y0 <= y <= y1
            o.poe(*((u, y, onde) if parede == "z" else (onde, y, u)), VIDRO if vidro else BRANCO)


def telhado(o, x0, x1, z0, z1, y, bloco):
    """Duas aguas baixinhas, subindo meio bloco por vez, com a cumeeira no meio."""
    fundo = z1 - z0 + 1
    for i in range((fundo + 1) // 2):
        alto, metade = y + i // 2, "top" if i % 2 else "bottom"
        for z in (z0 + i, z1 - i):
            for x in range(x0, x1 + 1):
                o.poe(x, alto, z, bloco, **laje(metade))


def oitao(o, x, z0, z1, y, bloco):
    """Fecha o triangulo da parede do lado, embaixo do telhado."""
    fundo = z1 - z0 + 1
    for i in range((fundo + 1) // 2):
        for z in (z0 + i, z1 - i):
            for alto in range(y, y + i // 2):
                o.poe(x, alto, z, bloco)


def asa(o, x0, x1):
    """Os dois pedacos cinzas, um de cada lado da frente de tijolo: dois andares."""
    z0, z1 = -8, 3
    o.caixa(x0, 1, z0, x1, 11, z1, CINZA)
    o.abre(x0 + 1, 1, z0 + 1, x1 - 1, 5, z1 - 1)
    o.abre(x0 + 1, 7, z0 + 1, x1 - 1, 11, z1 - 1)
    o.caixa(x0, 0, z0, x1, 0, z1, PISO)
    o.caixa(x0 + 1, 6, z0 + 1, x1 - 1, 6, z1 - 1, PISO)
    meio = (x0 + x1) // 2
    for andar in (2, 8):
        janela(o, "z", z1, meio, meio, andar, andar + 2)
        janela(o, "z", z0, meio, meio, andar, andar + 2)
    for x in (x0, x1):
        oitao(o, x, z0 - 1, z1 + 1, 12, CINZA)
    telhado(o, x0 - (x0 < 0), x1, z0 - 1, z1 + 1, 12, "andesite_slab")
    if x0 < 0:
        for andar in (2, 8):
            janela(o, "x", x0, -6, -5, andar, andar + 1)
            janela(o, "x", x0, 0, 1, andar, andar + 1)


def asa_verde(o):
    """A parte verde: um andar so, com o rodape cinza e a varanda de janelas do lado."""
    x0, x1, z0, z1 = 6, 14, -8, 4
    o.caixa(x0, 1, z0, x1, 6, z1, VERDE)
    o.caixa(x0, 1, z0, x1, 1, z1, "gray_concrete")
    o.abre(x0 + 1, 1, z0 + 1, x1 - 1, 6, z1 - 1)
    o.caixa(x0, 0, z0, x1, 0, z1, PISO)
    for z in (z0, z1):
        janela(o, "z", z, 8, 8, 3, 4)
        janela(o, "z", z, 12, 12, 3, 4)
    for z in (-6, -2, 2):
        janela(o, "x", x1, z, z, 3, 4)
    oitao(o, x1, z0 - 1, z1 + 1, 7, VERDE)
    telhado(o, x0, x1 + 1, z0 - 1, z1 + 1, 7, "andesite_slab")
    # a asa cinza e mais alta: o telhado verde encosta na parede dela


def centro(o):
    """A frente de tijolo: porta larga embaixo, janelao em cima e o telhado bem inclinado."""
    x0, x1, z0, z1 = -7, 0, -9, 5
    o.caixa(x0, 1, z0, x1, 13, z1, TIJOLO)
    o.abre(x0 + 1, 1, z0 + 1, x1 - 1, 5, z1 - 1)
    o.abre(x0 + 1, 7, z0 + 1, x1 - 1, 13, z1 - 1)
    o.caixa(x0, 0, z0, x1, 0, z1, PISO)
    o.caixa(x0 + 1, 6, z0 + 1, x1 - 1, 6, z1 - 1, PISO)
    # as pontas de tijolo sobem ate a cumeeira
    for i in range(4):
        for z in (z0, z1):
            o.caixa(x0 + i, 14, z, x1 - i, 14 + i, z, TIJOLO)
    for i in range(5):
        for z in range(z0 - 1, z1 + 2):
            esq, dir_ = x0 - 1 + i, x1 + 1 - i
            if i < 4 or esq != dir_:
                o.poe(esq, 13 + i, z, "deepslate_tile_stairs", **degrau(LESTE))
                o.poe(dir_, 13 + i, z, "deepslate_tile_stairs", **degrau(OESTE))
    # janelao da frente, que acompanha o bico do telhado
    for x in range(-6, 0):
        for y in range(8, 17):
            beirada = min(x + 6, -1 - x)
            if y <= 13 + beirada:
                moldura = x in (-6, -1) or y in (8, 13 + beirada)
                o.poe(x, y, z1, BRANCO if moldura else VIDRO)
    janela(o, "z", z0, -4, -3, 9, 12)
    # entrada: dois vaos abertos no meio e vidro dos lados
    o.caixa(-6, 1, z1, -1, 4, z1, BRANCO)
    o.caixa(-5, 1, z1, -2, 3, z1, VIDRO)
    o.abre(-4, 1, z1, -3, 3, z1)
    for x in (-7, 0):
        o.caixa(x, 1, z1 + 1, x, 5, z1 + 1, "andesite_wall", wall_post_bit=True)
        o.poe(x, 0, z1 + 1, "polished_andesite")
    o.caixa(-7, 6, z1 + 1, 0, 6, z1 + 1, "smooth_stone_slab", **laje("bottom"))
    # porta dos fundos
    o.abre(-4, 1, z0, -3, 3, z0)
    # passagens pras asas, nos dois andares
    for y in (1, 7):
        o.abre(-8, y, -3, -7, y + 2, -2)
        o.abre(0, y, -3, 1, y + 2, -2)
    o.abre(5, 1, -3, 6, 3, -2)


def escadas(o):
    # do terreo pro segundo andar, encostada na parede da esquerda
    for i in range(6):
        for x in (-6, -5):
            o.poe(x, 1 + i, 2 - i, "smooth_quartz_stairs", **degrau(NORTE))
            if i:
                o.caixa(x, 1, 2 - i, x, i, 2 - i, BRANCO)
    o.abre(-6, 6, -2, -5, 6, 2)
    # do segundo andar pro telhado: uma escadinha em cada asa cinza
    for x in (-11, 4):
        o.caixa(x, 7, -7, x, 13, -7, "ladder", facing_direction=3)
        o.caixa(x, 12, -8, x, 13, -8, CINZA)
        o.abre(x, 14, -7, x, 14, -7)
    # por fora da parte verde, direto do quintal
    o.caixa(10, 1, -9, 10, 7, -9, "ladder", facing_direction=2)
    o.poe(10, 7, -8, VERDE)
    # luz escondida pra casa nao ficar escura
    for x, y, z in ((-3, 4, 0), (-3, 4, -6), (-10, 4, -2), (3, 4, -2), (10, 5, -2), (-3, 10, 0), (-3, 10, -6), (-10, 10, -2), (3, 10, -2)):
        o.poe(x, y, z, "light_block_14")


def jardim(o):
    # caminho de concreto da porta ate a beirada, abrindo pra esquerda
    for z in range(6, 19):
        abre = (z - 6) // 3
        for x in range(-6 - abre, 1 - abre // 2):
            if (x, 0, z) in o.blocos and o.blocos[x, 0, z][0] == "desconhecido:grama":
                o.poe(x, 0, z, CINZA)
    folhas = {"persistent_bit": True, "update_bit": False}
    for x, z, alto in ((-12, 5, 2), (-10, 5, 2), (-9, 7, 1), (2, 5, 2), (4, 5, 2), (6, 6, 1), (8, 6, 1), (10, 6, 1), (12, 6, 1),
                       (16, 3, 1), (16, -1, 1), (16, -5, 1), (-14, -3, 1), (-14, 1, 1)):
        o.caixa(x, 1, z, x, alto, z, "azalea_leaves", **folhas)


# ------------------------------------------------------------------------ lobby
def lobby():
    """Uma torre com a frente aberta (norte), virada pra ilha. O chao dela e o y 0 daqui."""
    o = Obra((-7, -1, -6), (6, 8, 6))
    o.caixa(-7, 0, -6, 6, 0, 6, BRANCO)
    for x in range(-7, 7):
        for z in range(-2, 6):
            if (x // 2 + z // 2) % 2:
                o.poe(x, 0, z, CINZA)
    # o chao da frente e de vidro, pra ver a ilha inteira la embaixo
    o.caixa(-6, 0, -6, 5, 0, -3, VIDRO)
    # no fundo, o portal onde flutua o icone que leva de volta pro mundo
    o.caixa(-7, 1, 6, 6, 8, 6, "light_blue_concrete")
    o.caixa(-3, 1, 6, 2, 6, 6, "black_concrete")
    o.caixa(-2, 2, 6, 1, 5, 6, "sea_lantern")
    # paredes dos lados com janela
    for x in (-7, 6):
        o.caixa(x, 1, -5, x, 6, 5, BRANCO)
        o.caixa(x, 2, -4, x, 5, 4, VIDRO)
        o.caixa(x, 2, 0, x, 5, 0, BRANCO)
        o.caixa(x, 7, -6, x, 8, 6, "barrier")
    # a frente e o teto sao barreira invisivel
    o.caixa(-7, 1, -6, 6, 8, -6, "barrier")
    o.caixa(-6, 8, -5, 5, 8, 5, "barrier")
    for x, z in ((-6, 4), (5, 4), (-6, -2), (5, -2)):
        o.poe(x, 0, z, "sea_lantern")
    # viga embaixo, onde encosta a coluna da torre
    o.caixa(-3, -1, 0, 2, -1, 5, "gray_concrete")
    return o


if __name__ == "__main__":
    salva_blocos()
    ilha().salva(BP / "structures" / "desconhecido" / "ilha.mcstructure")
    lobby().salva(BP / "structures" / "desconhecido" / "lobby.mcstructure")
