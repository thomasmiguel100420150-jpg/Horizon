#!/usr/bin/env python3
"""Gera src/map/Map.rbxmx: a ilha inteira em peças nativas, sem malhas nem uploads.

    python3 tools/gen_map.py [peças.json]     # o json é para o tools/render_map.py
"""
import json
import math
import random
import sys
from pathlib import Path

import numpy as np

from partkit import Kit, euler, folder_xml, look, ngon, part_xml, unit, v

rng = random.Random(29)
K = Kit(rng)
SOFT = {"solid": False}  # decoração que ninguém pode travar em cima
# FULL some no modo leve (celular); LITE entra no lugar.
FULL, LITE = {**SOFT, "set": "full"}, {**SOFT, "set": "lite", "shadow": False}

INK, WOOD, WOOD_D, STONE, STONE_D = "262B45", "9A5F35", "6E4126", "C9CCDA", "7D7F9C"
GOLD, GOLD_D, PURPLE, WHITE, CREAM = "FFC52E", "E8961E", "7B4FD6", "F7F7FB", "F3DDB3"
GREENS = ["5CC24E", "57BB4A", "62C953"]

# ------------------------------------------------------------------ planta
PLAZA, TRAIN, SHOP, EGGS = (0, 0, 38), (-108, -58, 44), (132, -6, 27), (98, 82, 43)
STAIR0, STAIR_DIR = v(62, 0, -52), v(0.6, 0, -0.8)
HILL = STAIR0 + STAIR_DIR * 72  # centro do morro do rebirth
LOW_R, LOW_H, TOP_R, TOP_H = 53, 12, 29, 28
FALL, POND = (48, -146, 26, 21), (6, -122, 27)
GATES = {"NEVE": (-98, 118), "DESERTO": (14, 150), "VULCÃO": (-168, 22)}
PATHS = [
    [(-36, -16), (-70, -36)], [(27, -26), (62, -52)], [(38, -2), (108, -5)], [(28, 26), (68, 60)],
    [(4, 38), (14, 141)], [(-24, 30), (-91, 110)], [(-37, 8), (-158, 21)],
]


def island_radius(a):
    d = lambda deg: abs((math.degrees(a) - deg + 180) % 360 - 180)
    return 176 + 3 * math.sin(a * 5) + 36 * max(0, 1 - d(-46) / 45) + 8 * max(0, 1 - d(-85) / 40) - 14 * max(0, 1 - d(90) / 50)


OUTLINE = [(island_radius(2 * math.pi * i / 20) * math.cos(2 * math.pi * i / 20), island_radius(2 * math.pi * i / 20) * math.sin(2 * math.pi * i / 20)) for i in range(20)]
hill_turn = math.atan2(-STAIR_DIR[2], -STAIR_DIR[0]) + math.pi / 12  # um lado reto virado para a escada


def in_poly(x, z, poly):
    inside = False
    for i, (x1, z1) in enumerate(poly):
        x2, z2 = poly[i - 1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            inside = not inside
    return inside


LOW = ngon(HILL[0], HILL[2], LOW_R / math.cos(math.pi / 12), 12, hill_turn)
TOP = ngon(HILL[0], HILL[2], TOP_R / math.cos(math.pi / 12), 12, hill_turn)
FALL_POLY = ngon(FALL[0], FALL[1], FALL[2], 8, 0.2)


def height(x, z):
    h = 0
    for poly, top in ((LOW, LOW_H), (FALL_POLY, FALL[3]), (TOP, TOP_H)):
        if in_poly(x, z, poly):
            h = max(h, top)
    return h


# ------------------------------------------------------------------ terreno
def terrain():
    ground = K.at(0, 0, 0, name="Ground")
    rings = [(0.45, 10), (0.75, 20), (1.0, 20)]
    at = lambda f, i, n: (OUTLINE[(i * 20 // n) % 20][0] * f, -1.0, OUTLINE[(i * 20 // n) % 20][1] * f)
    g = lambda: rng.choice(GREENS)
    for i in range(10):
        ground.tri((0, -1, 0), at(0.45, i, 10), at(0.45, i + 1, 10), 2, g(), jit=0.02)
        ground.tri(at(0.45, i, 10), at(0.75, 2 * i, 20), at(0.75, 2 * i + 1, 20), 2, g(), jit=0.02)
        ground.tri(at(0.45, i, 10), at(0.75, 2 * i + 1, 20), at(0.45, i + 1, 10), 2, g(), jit=0.02)
        ground.tri(at(0.45, i + 1, 10), at(0.75, 2 * i + 1, 20), at(0.75, 2 * i + 2, 20), 2, g(), jit=0.02)
    for i in range(20):
        a, b = at(rings[1][0], i, 20), at(rings[1][0], i + 1, 20)
        c, d = at(1, i, 20), at(1, i + 1, 20)
        ground.tri(a, c, d, 2, g(), jit=0.02)
        ground.tri(a, d, b, 2, g(), jit=0.02)
    # Fundo da ilha: camadas que afinam.
    for scale, y0, y1, col in ((0.985, -9, -2, "8A6B4B"), (0.9, -20, -9, "7B7FA6"), (0.68, -34, -20, "686C96"), (0.4, -52, -34, "565A85")):
        K.prism([(x * scale, z * scale) for x, z in OUTLINE], y0, y1, col, (0, 0), name="Rock", jit=0.05)
    for poly, y0, top in ((LOW, 0, LOW_H), (TOP, LOW_H, TOP_H), (FALL_POLY, 0, FALL[3])):
        c = tuple(np.mean(poly, axis=0))
        K.prism([(c[0] + (x - c[0]) * 0.97, c[1] + (z - c[1]) * 0.97) for x, z in poly], y0 - 0.5, top - 2, "8C8CAE", c, name="Cliff", jit=0.06)
        K.prism(poly, top - 2.2, top, "5CC24E", c, name="Grass", jit=0.03)
    # Parede invisível na borda.
    for i, (x, z) in enumerate(OUTLINE):
        x2, z2 = OUTLINE[(i + 1) % 20]
        d = unit(v(x2 - x, 0, z2 - z))
        K.at((x + x2) / 2 * 0.985, 30, (z + z2) / 2 * 0.985, look((-d[2], d[0]))).box((math.hypot(x2 - x, z2 - z) + 2, 60, 2), (0, 0, 0), WHITE, name="Barrier", tr=1, shadow=False)


def paths():
    for line in PATHS:
        for (x1, z1), (x2, z2) in zip(line, line[1:]):
            n = math.hypot(x2 - x1, z2 - z1)
            k = K.at((x1 + x2) / 2, 0, (z1 + z2) / 2, look((x2 - x1, z2 - z1)), shadow=False)
            k.box((13, 0.3, n), (0, 0.1, 0), "DDC592", name="Path")
            rows = max(1, round(n / 6.4))
            for i in range(rows):
                for side in (-1, 1):
                    cut = rng.uniform(-0.8, 0.8)
                    k.box((5.4 + cut * side, 0.3, n / rows - 0.8), (side * 2.95 + cut / 2, 0.24, (i + 0.5) * n / rows - n / 2), "F4E9CF", euler(y=rng.uniform(-3, 3)), jit=0.05)


# ------------------------------------------------------------------ peças reutilizadas
def cursor(k, s, fill=WHITE, depth=2.4):
    """Seta de mouse com contorno; ponta na origem, corpo para baixo e direita, visível dos dois lados."""
    p = [v(x * s, y * s, 0) for x, y in ((0, 0), (0, -16), (3.7, -12.6), (6.2, -18.6), (9.2, -17.3), (6.7, -11.6), (11.6, -11.6))]
    for a, b, c in ((0, 1, 2), (0, 2, 5), (0, 5, 6), (2, 3, 4), (2, 4, 5)):
        k.tri(p[a], p[b], p[c], depth, fill, **SOFT)
    w = 1.5 * s
    for i, a in enumerate(p):
        b = p[(i + 1) % 7]
        d = b - a
        k.box((np.linalg.norm(d) + w * 0.7, w, depth + 0.7 + (i % 3) * 0.12), (a + b) / 2, INK, euler(z=math.degrees(math.atan2(d[1], d[0]))), **SOFT)


def coin(k, r, spin=False):
    k.disc(r, r * 0.34, (0, 0, 0), GOLD_D, "z", name="Coin" if spin else "Part", **SOFT)
    k.disc(r * 0.76, r * 0.42, (0, 0, 0), "FFD84D", "z", name="Coin" if spin else "Part", **SOFT)


def arch(x, z, facing, text, board, w=22):
    k = K.at(x, 0, z, look(facing))
    for s in (-1, 1):
        k.disc(2.3, 2.2, (s * w / 2, 0.9, 0), STONE_D)
        k.box((2.2, 15, 2.2), (s * w / 2, 8, 0), WOOD)
        for y in (5, 11.5):
            k.box((2.6, 1, 2.6), (s * w / 2, y, 0), PURPLE)
        k.box((1.2, 5, 1.2), (s * (w / 2 - 2.4), 12.3, 0), WOOD_D, euler(z=s * 45), **SOFT)
    k.box((w + 5, 2, 2.4), (0, 15.3, 0), WOOD_D)
    k.box((w - 1, 6.6, 3), (0, 17, 0), INK, euler(z=2), **SOFT)
    k.sign((w - 2.4, 5.2, 3.6), (0, 17, 0), text, board, euler(z=2), **SOFT)


def pad(x, z, r, color, inner):
    K.disc(r, 0.5, (x, 0.1, z), WHITE, name="Pad", shadow=False)
    K.disc(r - 1.5, 0.5, (x, 0.2, z), color, name="Pad", shadow=False)
    K.disc(r * 0.62, 0.5, (x, 0.3, z), inner, name="Pad", shadow=False)


ICO = []


def ico():
    if not ICO:
        t = (1 + 5 ** 0.5) / 2
        vs = [unit(v(*p)) for p in ((-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1))]
        fs = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        ICO.extend((vs, fs))
    return ICO


def tree(x, z, s, color):
    k = K.at(x, height(x, z), z, euler(y=rng.uniform(0, 360)))
    k.box((2.2 * s, 9 * s, 2.2 * s), (0, 4 * s, 0), WOOD_D)
    vs, fs = ico()
    pts = [p * v(7.2, 6.2, 7.2) * s * rng.uniform(0.93, 1.07) + v(0, 12.5 * s, 0) for p in vs]
    k.shell(pts, fs, color, 0.5, jit=0.06, **FULL)
    for i in range(3):
        k.box((9.6 * s, 8.6 * s, 9.6 * s), (0, 12.5 * s, 0), color, euler(20 + i * 25, i * 33, 15 + i * 20), jit=0.06, **LITE)


def pine(x, z, s, color="2F8F5B"):
    k = K.at(x, height(x, z), z, euler(y=rng.uniform(0, 360)))
    k.box((1.9 * s, 6 * s, 1.9 * s), (0, 2.5 * s, 0), WOOD_D)
    for i, (y, r, h) in enumerate(((4, 6.8, 8), (8.5, 5.4, 7.5), (13, 3.9, 7.5))):
        base = ngon(0, 0, r * s, 6, i * 0.5)
        tip = v(0, (y + h) * s, 0)
        for j in range(6):
            a, b = base[j], base[(j + 1) % 6]
            pa, pb = v(a[0], y * s, a[1]), v(b[0], y * s, b[1])
            n = np.cross(pb - tip, pa - tip)
            out = v(a[0] + b[0], 0, a[1] + b[1])
            k.tri(tip, *((pa, pb) if n @ out > 0 else (pb, pa)), 0.5, color, offset=-0.25, jit=0.07, **FULL)
        k.disc(r * s * 0.84, 0.4, (0, y * s + 0.3, 0), "23714A", **FULL, shadow=False)
        for lift, width in ((0.14, 0.86), (0.5, 0.5)):
            k.disc(r * s * width, h * s * 0.36, (0, (y + h * (lift + 0.04)) * s, 0), color, jit=0.05, **LITE)
    k.disc(0.9 * s, 2.4 * s, (0, 19.6 * s, 0), color, **LITE)


def rock(x, z, s, y=None, color="8F90AF"):
    k = K.at(x, height(x, z) if y is None else y, z, euler(rng.uniform(-14, 14), rng.uniform(0, 360), rng.uniform(-14, 14)))
    k.box((3.4 * s, 2.4 * s, 2.7 * s), (0, 0.7 * s, 0), color, jit=0.06)
    k.box((2.5 * s, 2.7 * s, 2.9 * s), (0.3 * s, 0.9 * s, 0), color, euler(24, 38, 12), jit=0.06)


def bush(x, z, s, color="3FA653"):
    k = K.at(x, height(x, z), z, euler(y=rng.uniform(0, 360)))
    for i in range(3):
        k.box((3 * s, 2.5 * s, 3 * s), (0, 0.9 * s, 0), color, euler(rng.uniform(15, 45), i * 40, rng.uniform(15, 45)), jit=0.07, **FULL)


def flower(x, z):
    y = height(x, z)
    K.box((0.25, 1.6, 0.25), (x, y + 0.7, z), "3E9A48", shadow=False, **FULL)
    K.disc(0.75, 0.4, (x, y + 1.6, z), rng.choice(["FF6FA3", "FFFFFF", "A974FF", "FF5A4D", "FFD23F"]), shadow=False, **FULL)
    K.disc(0.3, 0.5, (x, y + 1.65, z), "FFD23F", shadow=False, **FULL)


def lamp(x, z):
    k = K.at(x, 0, z)
    k.disc(1.2, 1, (0, 0.6, 0), INK)
    k.box((0.7, 12, 0.7), (0, 6.5, 0), INK)
    k.box((2.4, 0.5, 2.4), (0, 12.4, 0), INK, **SOFT)
    k.box((1.9, 2.4, 1.9), (0, 13.8, 0), "FFE08A", mat="neon", name="LampGlow", **SOFT)
    k.box((2.8, 0.6, 2.8), (0, 15.2, 0), INK, **SOFT)
    k.box((1.5, 0.9, 1.5), (0, 15.9, 0), INK, euler(y=45), **SOFT)


def planter(x, z, color):
    k = K.at(x, 0.4, z)
    k.disc(2.6, 1.7, (0, 0.7, 0), color)
    k.disc(2.8, 0.5, (0, 1.6, 0), WHITE)
    for i in range(3):
        k.box((2.4, 1.6, 2.4), (0, 2.2, 0), "3E9A48", euler(30, i * 40, 25), **SOFT)
    for i in range(5):
        a = i * 1.257
        k.ball(1, (1.5 * math.cos(a), 3.1, 1.5 * math.sin(a)), ["FF5A4D", "FFFFFF", "A974FF", "FF8ABF", "FFD23F"][i], shadow=False, **SOFT)


def bench(x, z, facing):
    k = K.at(x, 0.4, z, look(facing))
    for s in (-3, 3):
        k.box((0.6, 1.8, 2), (s, 0.9, 0), INK)
    for i in range(3):
        k.box((8, 0.35, 0.65), (0, 1.9, -0.8 + i * 0.8), WOOD)
    for i in range(2):
        k.box((8, 0.7, 0.35), (0, 2.8 + i * 0.95, 1.1), WOOD, euler(x=10))


# ------------------------------------------------------------------ áreas
def plaza():
    K.disc(38, 0.5, (0, 0.1, 0), "C9BFE6", name="Plaza", shadow=False)
    K.disc(36.4, 0.5, (0, 0.2, 0), CREAM, name="Plaza", shadow=False)
    K.disc(23, 0.5, (0, 0.28, 0), "EE9A6B", name="Plaza", shadow=False)
    K.disc(22, 0.5, (0, 0.36, 0), "FBEBCB", name="Plaza", shadow=False)
    # Fonte
    for i, (x, z) in enumerate(ngon(0, 0, 11.6, 12)):
        a = 2 * math.pi * i / 12
        K.at(x, 0, z, look((math.cos(a), math.sin(a)))).box((6.6, 3, 2.2), (0, 1.7, 0), STONE, jit=0.03)
    K.disc(11, 0.6, (0, 1.9, 0), "35B4F2", name="Water", shadow=False)
    K.disc(6.4, 3.4, (0, 2.2, 0), "B4B7D0")
    K.disc(5.2, 1.6, (0, 4.6, 0), GOLD_D)
    K.box((6.4, 13, 6.4), (0, 11.5, 0), PURPLE)
    K.box((6.4, 13, 6.4), (0, 11.5, 0), "6B41C4", euler(y=45))
    K.disc(5.6, 1.6, (0, 18.2, 0), GOLD)
    K.disc(4.4, 1.6, (0, 19.6, 0), GOLD_D)
    # Moeda gigante
    c = K.at(0, 39, 0, **SOFT)
    c.disc(19.5, 5, (0, 0, 0), GOLD_D, "z")
    c.disc(17.4, 5.8, (0, 0, 0), GOLD, "z")
    c.disc(14.6, 6.4, (0, 0, 0), "FFE066", "z")
    for i in range(20):
        a = 2 * math.pi * i / 20
        c.box((4.2, 5.2, 5.6), (19.6 * math.cos(a), 19.6 * math.sin(a), 0), GOLD if i % 2 else GOLD_D, euler(z=math.degrees(a)))
    for side in (1, -1):
        f = c.at(0, 0, 0, euler(y=0 if side == 1 else 180))
        for i in range(7):  # brilho em volta da ponta da seta
            a = math.radians(15 + i * 25)
            f.box((4.4, 1.5, 0.6), (8.4 * math.cos(a), 1 + 8.4 * math.sin(a), 3.3), WHITE, euler(z=math.degrees(a)))
        cursor(f.at(-1.5, 3.5, 5.2, euler(z=12)), 1.35)
    for a in (23, 62, 118, 174, 290, 338):
        lamp(33.5 * math.cos(math.radians(a)), -33.5 * math.sin(math.radians(a)))
    for a, col in ((78, "FF6B5E"), (102, "FFC93A"), (130, "38B6E8"), (346, "FF6B5E"), (332, "38B6E8")):
        planter(31 * math.cos(math.radians(a)), -31 * math.sin(math.radians(a)), col)
    for a in (90, 299):
        x, z = 31.5 * math.cos(math.radians(a)), -31.5 * math.sin(math.radians(a))
        bench(x, z, (-x, -z))


def spawns():
    out = []
    for i, a in enumerate((205, 223, 241, 259)):
        x, z = 28.5 * math.cos(math.radians(a)), -28.5 * math.sin(math.radians(a))
        k = Kit(rng)
        k.at(x, 0.75, z, look((-x, -z))).add("spawn", (7, 0.5, 7), (0, 0, 0), "4CC3FF", name=f"Spawn{i + 1}")
        K.at(x, 0.62, z, look((-x, -z))).box((8, 0.5, 8), (0, i * 0.02, 0), WHITE, shadow=False)
        out += k.parts
    return out


def training():
    x, z, r = TRAIN
    pad(x, z, r, "FF8A6B", "FFD9C2")
    k = K.at(x, 0.5, z)
    k.disc(11, 1.8, (0, 0.7, 0), STONE)
    k.disc(9.6, 1.8, (0, 2, 0), INK)
    k.disc(9.2, 1.2, (0, 3.2, 0), GOLD)
    k.disc(8, 3, (0, 4.6, 0), "E8333A")
    k.disc(6.6, 0.8, (0, 6.3, 0), "FF5A5A")
    cursor(k.at(0.5, 24, 0, euler(y=20, z=12)), 0.92, "C9CCDA")
    colors = ["FF5FA2", "34C759", "38B6E8", "FFC93A", "FF8A2E", "A974FF"]
    for i in range(12):
        a = 2 * math.pi * i / 12 + 0.26
        b = k.at(31 * math.cos(a), 0, 31 * math.sin(a))
        b.disc(4, 1.2, (0, 0.4, 0), STONE)
        b.disc(3.3, 1.1, (0, 1.3, 0), INK)
        b.disc(3.2, 0.8, (0, 2.1, 0), GOLD)
        b.disc(2.8, 1.6, (0, 3, 0), colors[i % 6])
    for i in range(14):
        a = 2 * math.pi * i / 14
        coin(k.at((24 if i % 2 else 37) * math.cos(a), 7 + (i % 3), (24 if i % 2 else 37) * math.sin(a), euler(y=i * 40)), 1.5, True)
    arch(-68, -35, (36, 19), "TREINO", "D9482B")


def rebirth():
    arch(57, -45.5, (-0.6, 0.8), "REBIRTH", PURPLE, 24)
    k = K.at(*STAIR0, look((STAIR_DIR[0], STAIR_DIR[2])))
    n, run = 20, 2.25
    for i in range(n):
        top = (i + 1) * TOP_H / n
        k.box((16, 2.4, run + 0.5), (0, top - 1.2, -(i + 0.5) * run), "D9CEF5" if i % 2 else "CBBDF0", name="Stair")
    length, ang = math.hypot(n * run, TOP_H), math.degrees(math.atan2(TOP_H, n * run))
    for s in (-1, 1):
        k.box((2.4, 6, length + 2), (s * 9.2, TOP_H / 2 - 0.3, -n * run / 2), PURPLE, euler(x=ang))
        for f in (0.0, 1.0):
            y, d = f * TOP_H, -f * n * run
            k.box((3.6, 8, 3.6), (s * 9.2, y + 3, d), STONE_D)
            k.box((4.2, 1, 4.2), (s * 9.2, y + 7.4, d), GOLD_D)
            crystal(k.at(s * 9.2, y + 7.9, d), 1.1, "9B6BFF")
    d = K.at(HILL[0], TOP_H, HILL[2], look((-STAIR_DIR[0], -STAIR_DIR[2])))  # frente = quem sobe a escada
    d.disc(19, 1.2, (0, 0.4, 0), STONE)
    d.disc(17.5, 1.2, (0, 0.9, 0), "B79BF2")
    d.disc(11, 1.2, (0, 1.2, 0), WHITE)
    d.disc(5, 1.2, (0, 1.35, 0), GOLD)
    for a in (28, 62, 118, 152, 0, 180):
        c = d.at(16 * math.cos(math.radians(a)), 1.2, 16 * math.sin(math.radians(a)))
        c.box((3, 6, 3), (0, 3, 0), STONE_D)
        c.box((3.6, 0.9, 3.6), (0, 6.2, 0), GOLD_D)
        crystal(c.at(0, 6.6, 0), 1.2, "57C8F5" if a in (28, 152, 0) else "A974FF")
    p = d.at(0, 16.5, 11)
    for i in range(16):
        a = 2 * math.pi * i / 16
        p.box((3.4, 5.7, 4), (13 * math.cos(a), 13 * math.sin(a), 0), GOLD if i % 2 else GOLD_D, euler(z=math.degrees(a)))
    p.disc(12.4, 1.4, (0, 0, 0), "F49AE6", "z", mat="neon", name="PortalGlow", **SOFT)
    p.disc(8.6, 1.9, (0, 0, 0), "FFF2FF", "z", mat="neon", name="PortalGlow", **SOFT)
    for s in (-1, 1):
        p.box((4, 12, 5), (s * 11, -10.5, 0), STONE_D, euler(z=s * 18))
    crystal(d.at(0, 8, 0), 2.3, "C65BE8")


def crystal(k, s, color):
    pts = [v(0, 3.6 * s, 0), v(0, -0.6 * s, 0)] + [v(x * s, 1.1 * s, z * s) for x, z in ngon(0, 0, 1.1, 4)]
    k.shell(pts, [(0, 2 + i, 2 + (i + 1) % 4) for i in range(4)] + [(1, 2 + i, 2 + (i + 1) % 4) for i in range(4)], color, 0.15, mat="neon", jit=0.08, shadow=False, **SOFT)


def waterfall():
    px, pz, pr = POND
    K.disc(pr, 0.5, (px, 0.12, pz), "2F9FE6", name="Water", shadow=False)
    K.disc(pr * 0.75, 0.5, (px, 0.2, pz), "46B9F5", name="Water", shadow=False)
    for i in range(22):
        a = 2 * math.pi * i / 22
        x, z = px + (pr + 0.6) * math.cos(a), pz + (pr + 0.6) * math.sin(a)
        if height(x, z) == 0:
            rock(x, z, rng.uniform(0.9, 1.5), 0)
    d = unit(v(px - FALL[0], 0, pz - FALL[1]))
    k = K.at(FALL[0], 0, FALL[1], look((d[0], d[2])))
    edge = FALL[2] * 0.99
    top = FALL[3]
    k.box((15, 0.5, edge + 14), (0, top + 0.1, -(edge - 14) / 2), "46B9F5", name="Water", shadow=False)
    k.box((15, top, 1.6), (0, top / 2, -edge), "3FB2F2", name="Water", shadow=False)
    for i in range(6):
        h = rng.uniform(5, 11)
        k.box((0.8, h, 0.4), (-5.6 + i * 2.2, rng.uniform(h / 2 + 2, top - h / 2), -edge - 0.8), WHITE, shadow=False, **SOFT)
    for i in range(7):
        k.ball(rng.uniform(2.6, 4), (-7 + i * 2.3, 0.6, -edge - 1.6), WHITE, shadow=False, **SOFT)
    for s in (-1, 1):
        for i in range(4):
            rock(*(lambda p: (p[0], p[2]))(k.o + k.r @ v(s * 9, 0, -edge + 4 + i * 8)), 1.3, top)


def shop():
    x, z, r = SHOP
    pad(x, z, r, "FFB3D1", "FFD3E4")
    k = K.at(x + 5, 0.5, z - 2, look((-1, 0.45)))
    k.box((22, 0.8, 16), (0, 0.4, 0), WOOD)
    for sx in (-10, 10):
        for sz in (-7, 7):
            k.box((1.6, 14, 1.6), (sx, 7, sz), WOOD_D)
    k.box((20, 11, 0.8), (0, 6, 7), "FF9CC4")
    for s in (-1, 1):
        k.box((0.8, 11, 13), (s * 10, 6, 0.6), "FFB7D3")
    k.box((19, 4, 2.6), (0, 2.6, -5.6), WOOD)
    k.box((20.4, 0.7, 3.6), (0, 4.9, -5.6), "E9B87B")
    for i, col in enumerate(("FF5A4D", "38B6E8", "FFC93A", "A974FF")):
        k.disc(0.9, 1.8, (-6.6 + i * 4.4, 6.1, -5.6), col, **SOFT)
        k.ball(1, (-6.6 + i * 4.4, 7.3, -5.6), WHITE, **SOFT)
    for i in range(8):  # toldo listrado, duas águas
        col = "F0437F" if i % 2 else WHITE
        for s in (-1, 1):
            k.box((3.25, 0.7, 11.6), (-11.4 + i * 3.25, 16.2, s * 4.9), col, euler(x=-s * -32))
        k.box((3.25, 2.2, 0.5), (-11.4 + i * 3.25, 12.4, -9.9), col, **SOFT)
    k.box((27, 1, 1), (0, 19.6, 0), WOOD_D)
    k.box((17, 6.6, 1), (0, 21.6, -3.2), INK, euler(z=3), **SOFT)
    k.sign((15.6, 5.2, 1.5), (0, 21.6, -3.2), "LOJA", "F0437F", euler(z=3), **SOFT)
    coin(k.at(9.4, 22, -4), 3)
    for bx, bz in ((-14.5, -6), (-14.5, -1.6)):
        k.disc(1.9, 4, (bx, 2, bz), WOOD)
        for y in (0.9, 3.1):
            k.disc(2.05, 0.45, (bx, y, bz), INK)
    planter(x - 17, z - 15, "FFC93A")
    planter(x - 14, z + 17, "FF6B5E")


def egg(k, s, colors):
    rings = [(0.0, 0), (0.9, 0.18), (1.25, 0.95), (1.08, 1.9), (0.6, 2.75), (0.0, 3.2)]
    n = 7
    pts, faces = [], []
    for j, (r, y) in enumerate(rings):
        pts += [v(r * s * math.cos(2 * math.pi * (i + j % 2 / 2) / n), y * s, r * s * math.sin(2 * math.pi * (i + j % 2 / 2) / n)) for i in range(n)]
    for j in range(5):
        for i in range(n):
            a, b, c, d = j * n + i, j * n + (i + 1) % n, (j + 1) * n + i, (j + 1) * n + (i + 1) % n
            quads = ((a, b, c), (b, d, c)) if j % 2 == 0 else ((a, b, d), (a, d, c))
            faces += [f for f in quads if len({tuple(np.round(pts[q], 4)) for q in f}) == 3]
    k.shell(pts, faces, lambda f: colors[rng.randrange(len(colors))], 0.3, jit=0.05, **SOFT)


def nest(k, s, base):
    k.disc(3.1 * s, 1.4, (0, 0.6, 0), STONE)
    k.disc(2.7 * s, 1.2, (0, 1.6, 0), base)
    for i in range(9):
        a = 2 * math.pi * i / 9
        k.at(1.75 * s * math.cos(a), 2.9, 1.75 * s * math.sin(a), look((math.cos(a), math.sin(a)))).box((1.7 * s, 1.5, 1.1), (0, 0, 0), WOOD if i % 2 else "B9773F", euler(10, 0, rng.uniform(-14, 14)))


def pet(k, body, belly, ears, tail):
    k.disc(3.2, 1, (0, 0.4, 0), WHITE)
    k.disc(2.7, 1, (0, 0.7, 0), "8FD6F7")
    p = k.at(0, 1.2, 0, **SOFT)
    for sx in (-0.8, 0.8):
        for sz in (-1, 1.2):
            p.box((0.8, 1.3, 0.8), (sx, 0.6, sz), body)
    p.box((2.5, 2.1, 3.6), (0, 2.1, 0.1), body)
    p.box((2.2, 0.5, 3), (0, 1.1, 0.1), belly)
    p.box((2.8, 2.5, 2.4), (0, 3.9, -1.7), body)
    p.box((1.3, 0.9, 0.7), (0, 3.3, -3.1), belly)
    for s in (-1, 1):
        p.box((0.45, 0.7, 0.2), (s * 0.8, 4.2, -2.95), INK, shadow=False)
        p.box(ears, (s * 1, 5 + ears[1] / 2, -1.5), body, euler(z=-s * 8))
    p.box((0.8, 0.8, tail), (0, 2.9, 1.8 + tail / 2), belly, euler(x=-30))


def eggs():
    x, z, r = EGGS
    pad(x, z, r, "A583EA", "C4A9F7")
    for dx, dz, s, base, cols in ((-18, 12, 3.1, "34A853", ("7BE07A", "58C964", "B9F2A6")), (4, -2, 3.7, "2D8FD6", ("5CC6FF", "39A8F0", "B5E8FF")), (6, -25, 4.2, GOLD, ("FFC93A", "FFC93A", "F0559A", "FFDE72"))):
        k = K.at(x + dx, 0.5, z + dz)
        nest(k, s, base)
        egg(k.at(0, 2.2, 0), s, cols)
    for dx, dz, a, args in ((13, 24, 20, ("F2842B", "FFE3C2", (0.8, 1.3, 0.5), 2.4)), (22, 12, 50, ("A9805F", "E8D2B8", (1.1, 0.9, 0.5), 1.0)),
                            (28, -1, 75, ("FFFFFF", "FFC6DA", (0.7, 2.6, 0.5), 0.8)), (26, -15, 95, ("8E96B8", "D5DAEC", (1.5, 1.5, 0.4), 1.4))):
        pet(K.at(x + dx, 0.5, z + dz, euler(y=a)), *args)
    arch(66, 57.5, (-0.76, -0.65), "OVOS", PURPLE)
    p = K.at(76, 0.4, 75, look((-0.76, -0.65)))  # ainda não existe sistema de pets
    p.box((0.8, 4, 0.8), (0, 1.8, 0), WOOD_D)
    p.box((10, 3.6, 0.7), (0, 5, 0), INK, **SOFT)
    p.sign((9.2, 2.8, 1), (0, 5, 0), "EM BREVE", PURPLE, faces=("Front",), text_color="FFE066", **SOFT)


def gate(name, body, trim, dark, bars, top):
    x, z = GATES[name]
    d = unit(v(x, 0, z))
    k = K.at(x, 0, z, look((-d[0], -d[2])))  # frente = praça
    for s in (-1, 1):
        k.box((9, 2.4, 9), (s * 12, 1.2, 0), dark)
        for i in range(5):
            w = 7.4 if i % 2 else 6.8
            k.box((w, 4, w), (s * 12, 4.4 + i * 4, 0), body if i % 2 else trim, jit=0.03)
        k.box((9, 2, 9), (s * 12, 23.2, 0), dark)
        top(k, s)
    k.box((33, 4, 7.4), (0, 26, 0), body)
    k.box((35, 1.4, 8.4), (0, 28.6, 0), trim)
    k.box((26, 9, 1.2), (0, 33.2, -1.6), INK, euler(z=1.5), **SOFT)
    k.sign((24.4, 7.4, 1.8), (0, 33.2, -1.6), name, dark, euler(z=1.5), **SOFT)
    k.sign((14, 3, 0.8), (0, 26, -3.9), "EM BREVE", INK, faces=("Front",), text_color="FFE066", **SOFT)
    k.box((17, 24, 1), (0, 12.2, 0), bars, mat="glass", tr=0.45, name="GateWall")
    for i in range(5):
        k.box((0.9, 23, 1.5), (-7 + i * 3.5, 12, 0), WHITE if name != "VULCÃO" else "FF7A1F", mat="smooth" if name != "VULCÃO" else "neon", jit=0.02)
    # Ponte de madeira que sai da ilha.
    b = k.at(0, 0, 0, None)
    for i in range(15):
        b.box((13, 0.8, 3.5), (0, -0.5 - 0.02 * i, 8 + i * 3.8), WOOD if i % 2 else "B9773F", jit=0.05)
    for s in (-1, 1):
        for i in range(5):
            b.box((1, 5, 1), (s * 6.6, 1.6, 8 + i * 13.3), WOOD_D)
        for y in (2.1, 3.8):
            b.box((0.35, 0.35, 53), (s * 6.6, y, 34.6), "E8D9B5", shadow=False, **SOFT)


def gates():
    def snow(k, s):
        k.box((9.6, 1.8, 9.6), (s * 12, 25, 0), WHITE)
        crystal(k.at(s * 15, 29.4, 0), 2.1, "9BE4FF")

    def sand(k, s):
        k.box((5, 2.4, 5), (s * 15, 30.3, 0), "F2B33D")
        k.box((3, 2, 3), (s * 15, 32.4, 0), GOLD_D)

    def lava(k, s):
        for y, a in ((6, 25), (12, -30), (18, 20)):
            k.box((0.7, 5, 7.9), (s * 12, y, 0), "FF7A1F", euler(z=a), mat="neon", **SOFT)
        crystal(k.at(s * 14, 29, 0), 2.2, "FF6A1A")

    gate("NEVE", "8FD0F7", "B9E4FF", "4C9BE0", "9FDcFF".upper(), snow)
    gate("DESERTO", "E9A93A", "F6C865", "B8791F", "FFC24A", sand)
    gate("VULCÃO", "35354A", "45455E", "23232F", "FF8A3D", lava)


# ------------------------------------------------------------------ vegetação
def scatter():
    spots = []
    circles = [(0, 0, 41), (*TRAIN[:2], 48), (*SHOP[:2], 30), (*EGGS[:2], 47), (POND[0], POND[1], 32), (50, -40, 21), (-60, -31, 23), (58, 50, 21), (98, -6, 14)] + [(x, z, 24) for x, z in GATES.values()]

    def free(x, z, r):
        if not in_poly(x * 1.06, z * 1.06, OUTLINE) or math.hypot(x, z) > island_radius(math.atan2(z, x)) - 8 - r:
            return False
        if any(math.hypot(x - a, z - b) < c + r for a, b, c in circles) or any(math.hypot(x - a, z - b) < c + r for a, b, c in spots):
            return False
        for line in PATHS:
            for a, b in zip(line, line[1:]):
                a, b, p = v(*a, 0), v(*b, 0), v(x, z, 0)
                t = min(1, max(0, (p - a) @ (b - a) / ((b - a) @ (b - a))))
                if np.linalg.norm(a + t * (b - a) - p) < 8.5 + r:
                    return False
        # Escada, platô do portal e bordas dos morros.
        p = v(x, 0, z) - STAIR0
        along, side = p @ STAIR_DIR, abs(p @ v(0.8, 0, 0.6))
        if -4 < along < 54 and side < 13 + r or math.hypot(x - HILL[0], z - HILL[2]) < 21 + r:
            return False
        q = v(x - FALL[0], 0, z - FALL[1])
        d = unit(v(POND[0] - FALL[0], 0, POND[1] - FALL[1]))
        if q @ d > -18 and abs(q @ v(-d[2], 0, d[0])) < 11 + r and height(x, z) == FALL[3]:
            return False
        return len({height(x + r * 0.8 * math.cos(a), z + r * 0.8 * math.sin(a)) for a in np.arange(0, 6.3, 0.7)}) == 1

    def fill(n, r, make, where=lambda x, z: True):
        done = 0
        for _ in range(n * 60):
            x, z = rng.uniform(-190, 200), rng.uniform(-200, 180)
            if done < n and where(x, z) and free(x, z, r):
                make(x, z)
                spots.append((x, z, r * 0.8))
                done += 1
        return done

    hill = lambda x, z: height(x, z) > 0
    count = {
        "pinheiros do morro": fill(13, 5, lambda x, z: pine(x, z, rng.uniform(0.75, 1.05)), hill),
        "pinheiros": fill(19, 6.5, lambda x, z: pine(x, z, rng.uniform(1.0, 1.35))),
        "árvores": fill(24, 7, lambda x, z: tree(x, z, rng.uniform(0.95, 1.3), rng.choice(["3FA653", "55B84F", "7CCB4A", "379A58"]))),
        "árvores rosa": fill(8, 6.5, lambda x, z: tree(x, z, rng.uniform(0.85, 1.05), "F58CC0")),
        "arbustos": fill(20, 2.5, lambda x, z: bush(x, z, rng.uniform(0.7, 1.2))),
        "pedras": fill(24, 2.5, lambda x, z: rock(x, z, rng.uniform(0.7, 1.4))),
        "flores": fill(46, 1.2, flower),
    }
    print("vegetação:", count)


def clouds():
    for x, y, z, s in ((-250, 10, -120, 1.6), (260, 30, 60, 1.4), (-240, -30, 130, 1.3), (180, 50, -270, 1.8), (-90, 60, -290, 1.6), (90, -40, 260, 1.4), (290, -20, -110, 1.5), (-300, 60, 10, 1.7)):
        for dx, dy, d in ((0, 0, 26), (17, -3, 19), (-18, -4, 20), (6, 7, 18)):
            K.ball(d * s, (x + dx * s, y + dy * s, z + rng.uniform(-6, 6)), WHITE, shadow=False, **SOFT)


terrain(), paths(), plaza(), training(), rebirth(), waterfall(), shop(), eggs(), gates(), scatter(), clouds()
spawn_parts = spawns()
zones = Kit(rng)
ghost = {"tr": 1, "solid": False, "shadow": False}
zones.box((TRAIN[2] * 2, 24, TRAIN[2] * 2), (TRAIN[0], 11, TRAIN[1]), GOLD, name="TrainingZone", **ghost)
front = v(*[SHOP[0] + 5, 0, SHOP[1] - 2]) + look((-1, 0.45)) @ v(0, 0, -13)
zones.box((14, 14, 14), (front[0], 7, front[2]), GOLD, name="ShopZone", **ghost)
zones.box((13, 14, 13), (HILL[0], TOP_H + 7, HILL[2]), GOLD, name="RebirthZone", **ghost)

coins = [p for p in K.parts if p["name"] == "Coin"]
decor = [p for p in K.parts if p["name"] != "Coin" and p["set"] == "decor"]
full = [p for p in K.parts if p["set"] == "full"]
lite = [p for p in K.parts if p["set"] == "lite"]
xml = lambda ps: "".join(part_xml(p) for p in ps)
out = Path(__file__).resolve().parent.parent / "src/map/Map.rbxmx"
# Decor e Coins ficam em pastas próprias: o jogo só procura pelas zonas e pelas moedas.
out.write_text('<roblox version="4">' + folder_xml("Map", xml(spawn_parts + zones.parts) + folder_xml("Coins", xml(coins)) + folder_xml("Decor", xml(decor)) + folder_xml("Full", xml(full))) + "</roblox>", encoding="utf-8")
out.with_name("MapLite.rbxmx").write_text('<roblox version="4">' + folder_xml("MapLite", xml(lite)) + "</roblox>", encoding="utf-8")
total, light = len(decor) + len(coins) + len(full), len(decor) + len(coins) + len(lite)
print(f"ok {out.name}: {total} peças ({light} no modo leve), {out.stat().st_size // 1024} KB")
if total > 6000 or light > 2800:
    sys.exit("peças demais (limites: 6000 no PC, 2800 no modo leve)")
if len(sys.argv) > 1:
    keep = ("shape", "size", "color", "mat", "tr", "solid", "name", "gui", "set")
    data = [{**{k: p[k] for k in keep}, "pos": list(p["pos"]), "rot": [list(r) for r in p["rot"]]} for p in K.parts + spawn_parts + zones.parts]
    Path(sys.argv[1]).write_text(json.dumps(data))
