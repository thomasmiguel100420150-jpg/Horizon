#!/usr/bin/env python3
"""Gera src/map/Map.model.json e src/gui/Hud.model.json. Rode depois de mudar o layout."""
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
                "FontFace": {"Font": {"family": "rbxasset://fonts/families/FredokaOne.json", "weight": "Regular", "style": "Normal"}},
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

# ---------------------------------------------------------------- UI

INK, PANEL, ROW = "151B33", "222B4D", "303B66"
WHITE, SOFT, GOLD, GREEN, PINK, RED = "FFFFFF", "B9C4EA", "FFC93C", "36C26E", "C65BE8", "E4574C"


def u2(sx, ox, sy, oy):
    return {"UDim2": [[sx, ox], [sy, oy]]}


def corner(px):
    return inst("UICorner", "Corner", {"CornerRadius": {"UDim": [0, px]}})


def stroke(px=3, color=INK, mode="Border"):
    return inst("UIStroke", "Stroke", {"Thickness": px, "Color": hexc(color), "ApplyStrokeMode": mode})


def box(cls, name, pos, size, color, *kids, anchor=(0, 0), **extra):
    return inst(cls, name, {"Position": pos, "Size": size, "AnchorPoint": list(anchor),
                            "BackgroundColor3": hexc(color), "BorderSizePixel": 0, **extra}, *kids)


def text_props(text, size, color, align="Center"):
    # TextScaled com teto: encolhe em tela pequena, nunca passa do tamanho desenhado.
    return {"Text": text, "TextColor3": hexc(color), "TextScaled": True, "TextWrapped": True, "TextXAlignment": align,
            "FontFace": {"Font": {"family": "rbxasset://fonts/families/FredokaOne.json", "weight": "Regular", "style": "Normal"}}}, \
        inst("UITextSizeConstraint", "TextLimit", {"MaxTextSize": size, "MinTextSize": 9})


def label(name, text, pos, size, px, *kids, color=WHITE, align="Center", anchor=(0, 0), **extra):
    props, limit = text_props(text, px, color, align)
    return box("TextLabel", name, pos, size, WHITE, limit, *kids, anchor=anchor,
               **{"BackgroundTransparency": 1, **props, **extra})


def button(name, text, pos, size, color, px, *kids, anchor=(0, 0), radius=12, **extra):
    props, limit = text_props(text, px, WHITE)
    pad = inst("UIPadding", "Padding", {k: {"UDim": [0, 6]} for k in ("PaddingLeft", "PaddingRight", "PaddingTop", "PaddingBottom")})
    return box("TextButton", name, pos, size, color, limit, pad, corner(radius), stroke(), *kids, anchor=anchor,
               AutoButtonColor=True, **{**props, **extra})


def panel(name, title, max_h, *body):
    return box("Frame", name, u2(0.5, 0, 0.5, 0), u2(0.94, 0, 0.94, 0), PANEL,
               inst("UISizeConstraint", "MaxSize", {"MaxSize": [460, max_h]}),
               corner(16), stroke(4),
               label("Title", title, u2(0, 16, 0, 8), u2(1, -80, 0, 40), 28, align="Left"),
               button("Close", "X", u2(1, -8, 0, 6), u2(0, 44, 0, 44), RED, 22, anchor=(1, 0)),
               *body, anchor=(0.5, 0.5), Active=True, Visible=False, ZIndex=10)


def shop_row(i, key, name):
    return box("Frame", key, u2(0, 0, 0, 0), u2(1, 0, 0, 72), ROW, corner(12),
               label("Title", name, u2(0, 12, 0, 6), u2(1, -140, 0, 24), 20, align="Left"),
               label("Effect", "", u2(0, 12, 0, 31), u2(1, -140, 0, 18), 15, color=SOFT, align="Left"),
               label("Level", "", u2(0, 12, 0, 50), u2(1, -140, 0, 16), 13, color=SOFT, align="Left"),
               button("Buy", "", u2(1, -10, 0.5, 0), u2(0, 108, 0, 48), GREEN, 20, anchor=(1, 0.5)),
               LayoutOrder=i)


def px4(v):
    return inst("UIPadding", "Padding", {k: {"UDim": [0, v]} for k in ("PaddingLeft", "PaddingRight", "PaddingTop", "PaddingBottom")})


hud = {
    "className": "ScreenGui",
    "properties": {"ResetOnSpawn": False, "ZIndexBehavior": "Sibling", "ScreenInsets": "CoreUISafeInsets", "DisplayOrder": 5},
    "children": [
        box("Frame", "CoinBar", u2(0.5, 0, 0, 8), u2(1, -196, 0, 62), PANEL,
            inst("UISizeConstraint", "MaxSize", {"MaxSize": [320, 62]}), corner(14), stroke(),
            label("Coins", "Carregando...", u2(0, 10, 0, 4), u2(1, -20, 0, 32), 28, color=GOLD),
            label("Rate", "", u2(0, 10, 0, 37), u2(1, -20, 0, 18), 14, color=SOFT), anchor=(0.5, 0)),
        label("SaveWarning", "", u2(0.5, 0, 0, 120), u2(0.94, 0, 0, 30), 14, corner(8),
              inst("UISizeConstraint", "MaxSize", {"MaxSize": [420, 30]}), anchor=(0.5, 0),
              BackgroundTransparency=0, BackgroundColor3=hexc(RED), Visible=False),
        box("Frame", "Menu", u2(0, 8, 0, 8), u2(0, 80, 0, 104), PANEL,
            button("Shop", "LOJA", u2(0, 0, 0, 0), u2(1, 0, 0, 48), GREEN, 18),
            button("Rebirth", "REBIRTH", u2(0, 0, 0, 56), u2(1, 0, 0, 48), PINK, 16),
            BackgroundTransparency=1),
        label("TrainingHint", "Vá para a área de treino: cliques x2", u2(0.5, 0, 1, -140), u2(0.94, 0, 0, 26), 16,
              inst("UISizeConstraint", "MaxSize", {"MaxSize": [340, 26]}),
              inst("UIStroke", "Stroke", {"Thickness": 2, "Color": hexc(INK)}), anchor=(0.5, 1)),
        button("ClickButton", "CLIQUE!", u2(0.5, 0, 1, -72), u2(0, 116, 0, 116), "FF9F2E", 24,
               inst("UIScale", "Squish", {}), anchor=(0.5, 0.5), radius=58),
        inst("Frame", "Floaters", {"Size": u2(1, 0, 1, 0), "BackgroundTransparency": 1, "ZIndex": 5},
             label("Template", "+1", u2(0.5, 0, 1, -140), u2(0, 120, 0, 30), 26,
                   inst("UIStroke", "Stroke", {"Thickness": 2, "Color": hexc(INK)}), color=GOLD, anchor=(0.5, 0.5), Visible=False)),
        panel("ShopPanel", "Loja", 310,
              inst("ScrollingFrame", "List", {
                  "Position": u2(0, 0, 0, 56), "Size": u2(1, 0, 1, -56), "BackgroundTransparency": 1, "BorderSizePixel": 0,
                  "AutomaticCanvasSize": "Y", "CanvasSize": u2(0, 0, 0, 0), "ScrollBarThickness": 6, "ScrollingDirection": "Y"},
                   inst("UIListLayout", "Layout", {"Padding": {"UDim": [0, 8]}, "SortOrder": "LayoutOrder"}), px4(8),
                   shop_row(1, "Click", "Força do clique"),
                   shop_row(2, "Auto", "Clique automático"),
                   shop_row(3, "Speed", "Velocidade"))),
        panel("RebirthPanel", "Rebirth", 270,
              label("Info", "", u2(0, 16, 0, 56), u2(1, -32, 0, 66), 18, color=SOFT),
              box("Frame", "Bar", u2(0, 16, 0, 132), u2(1, -32, 0, 30), INK, corner(10),
                  box("Frame", "Fill", u2(0, 0, 0, 0), u2(0, 0, 1, 0), GOLD, corner(10)),
                  label("Progress", "", u2(0, 0, 0, 4), u2(1, 0, 1, -8), 16,
                        inst("UIStroke", "Stroke", {"Thickness": 2, "Color": hexc(INK)}), ZIndex=2)),
              button("Confirm", "FAZER REBIRTH", u2(0.5, 0, 0, 180), u2(0.7, 0, 0, 54), PINK, 22, anchor=(0.5, 0))),
    ],
}

for rel, data in (("map/Map.model.json", map_model), ("gui/Hud.model.json", hud)):
    (ROOT / rel).write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print("ok", rel)
