#!/usr/bin/env python3
"""Gera src/map/Map.model.json. Rode depois de mudar o mapa."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "src"


def hexc(h):
    return {"Color3": [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]}


def inst(cls, name, props=None, *children):
    return {"name": name, "className": cls, "properties": props or {}, "children": list(children)}


# ---------------------------------------------------------------- mapa

def part(name, pos, size, color, material="SmoothPlastic", cls="Part", children=(), **extra):
    props = {
        "Anchored": True,
        "Size": list(size),
        "CFrame": {"CFrame": {"position": list(pos), "orientation": [[1, 0, 0], [0, 1, 0], [0, 0, 1]]}},
        "Color": hexc(color),
        "Material": material,
        "TopSurface": "Smooth",
        "BottomSurface": "Smooth",
        **extra,
    }
    return inst(cls, name, props, *children)


HALF = 80  # base de 160 x 160, topo do chão em y = 0
TZ = -45  # centro da área de treino

parts = [
    part("Ground", (0, -2, 0), (160, 4, 160), "5FB653", "Grass"),
    part("Path", (0, 0.05, -2), (12, 0.3, 46), "D9C08F", "Sand"),
    part("SpawnPad", (0, 0.1, 30), (20, 0.4, 20), "E8ECF4"),
    part("Spawn", (0, 0.5, 30), (10, 0.6, 10), "3FA7FF", cls="SpawnLocation", Neutral=True, Duration=0),
    part("TrainingFloor", (0, 0.1, TZ), (40, 0.4, 40), "34406B"),
    part("TrainingRing", (0, 0.2, TZ), (28, 0.4, 28), "FFC93C"),
    part("TrainingCore", (0, 0.3, TZ), (26, 0.4, 26), "4A5A94"),
    # Volume invisível que o servidor usa para conferir quem está treinando.
    part("TrainingZone", (0, 10, TZ), (40, 20, 40), "FFC93C", Transparency=1, CanCollide=False,
         CanTouch=False, CanQuery=False, CastShadow=False),
]
for i, (x, z) in enumerate([(-19, TZ - 19), (19, TZ - 19), (-19, TZ + 19), (19, TZ + 19)], 1):
    parts.append(part(f"Post{i}", (x, 5, z), (2, 10, 2), "2A3358"))
    parts.append(part(f"Lamp{i}", (x, 10.75, z), (2.5, 1.5, 2.5), "FFC93C", "Neon"))
# Sacos de treino, só decoração.
for i, x in enumerate((-9, 0, 9), 1):
    parts.append(part(f"DummyBase{i}", (x, 0.9, TZ - 8), (4, 0.8, 4), "2A3358"))
    parts.append(part(f"DummyBody{i}", (x, 3.8, TZ - 8), (2.4, 5, 2.4), "E4574C"))
    parts.append(part(f"DummyBand{i}", (x, 4.3, TZ - 8), (2.6, 0.8, 2.6), "FFFFFF"))
# Placa no fundo da área, virada para o spawn (face Back = +Z).
sign = inst("SurfaceGui", "Sign", {"Face": "Back", "SizingMode": "PixelsPerStud", "PixelsPerStud": 30},
            inst("TextLabel", "Label", {
                "Size": {"UDim2": [[1, 0], [1, 0]]}, "BackgroundTransparency": 1,
                "Text": "ÁREA DE TREINO\nCliques valem x2", "TextColor3": hexc("FFFFFF"), "TextScaled": True,
                "FontFace": {"Font": {"family": "rbxasset://fonts/families/Montserrat.json", "weight": "Heavy", "style": "Normal"}},
            }))
parts.append(part("SignBoard", (0, 9, TZ - 19), (36, 7, 1), "2A3358", children=[sign]))
for name, pos, size in [
    ("North", (0, 1.5, -HALF + 1), (160, 3, 2)), ("South", (0, 1.5, HALF - 1), (160, 3, 2)),
    ("West", (-HALF + 1, 1.5, 0), (2, 3, 156)), ("East", (HALF - 1, 1.5, 0), (2, 3, 156)),
]:
    parts.append(part(f"Wall{name}", pos, size, "8A5A3B", "Wood"))
    # Barreira invisível: ninguém cai do mapa.
    parts.append(part(f"Barrier{name}", (pos[0], 25, pos[2]), (size[0], 50, size[2]), "FFFFFF", Transparency=1, CanQuery=False, CastShadow=False))
for i, (x, z) in enumerate([(-55, 40), (55, 45), (-60, -10), (60, -5), (-50, -62), (52, -60)], 1):
    parts.append(part(f"Trunk{i}", (x, 4, z), (3, 8, 3), "7A4E32", "Wood"))
    parts.append(part(f"Leaves{i}", (x, 11, z), (11, 8, 11), "3E9447", "Grass"))
    parts.append(part(f"LeavesTop{i}", (x, 16.5, z), (7, 5, 7), "4CAA55", "Grass"))

map_model = {"className": "Folder", "children": parts}

out = ROOT / "map/Map.model.json"
out.write_text(json.dumps(map_model, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
print("ok", out.name)
