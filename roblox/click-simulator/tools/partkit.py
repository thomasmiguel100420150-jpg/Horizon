"""Peças nativas do Roblox a partir de formas simples. Espaço do Roblox: X leste, Y cima, Z sul, frente = -Z."""
import math
from xml.sax.saxutils import escape

import numpy as np

UP = np.array([0.0, 1.0, 0.0])
SHAPES = {"ball": 0, "block": 1, "cyl": 2}


def v(*a):
    return np.array(a, float)


def unit(a):
    return a / np.linalg.norm(a)


def look(direction):
    """Rotação cuja frente (-Z) aponta para `direction` (x, z)."""
    back = -unit(v(direction[0], 0, direction[1]))
    return np.column_stack([np.cross(UP, back), UP, back])


def euler(x=0, y=0, z=0):
    x, y, z = (math.radians(a) for a in (x, y, z))
    rx = np.array([[1, 0, 0], [0, math.cos(x), -math.sin(x)], [0, math.sin(x), math.cos(x)]])
    ry = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    rz = np.array([[math.cos(z), -math.sin(z), 0], [math.sin(z), math.cos(z), 0], [0, 0, 1]])
    return ry @ rx @ rz


class Kit:
    """Lista de peças com um sistema de coordenadas local (at) para montar cada objeto."""

    def __init__(self, rng):
        self.parts, self.rng = [], rng
        self.o, self.r, self.opts = v(0, 0, 0), np.eye(3), {}

    def at(self, x, y, z, rot=None, **opts):
        k = Kit.__new__(Kit)
        k.parts, k.rng = self.parts, self.rng
        k.o, k.r = self.o + self.r @ v(x, y, z), self.r @ (np.eye(3) if rot is None else rot)
        k.opts = {**self.opts, **opts}
        return k

    def add(self, shape, size, pos, color, rot=None, **o):
        o = {"mat": "smooth", "tr": 0, "solid": True, "shadow": True, "name": "Part", "gui": None, "jit": 0, "set": "decor", **self.opts, **o}
        c = [int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        if o["jit"]:
            f = 1 + self.rng.uniform(-o["jit"], o["jit"])
            c = [min(1, x * f) for x in c]
        r = self.r @ (np.eye(3) if rot is None else rot)
        self.parts.append({**o, "shape": shape, "size": [max(0.05, float(s)) for s in size], "pos": self.o + self.r @ v(*pos), "rot": r, "color": c})

    def box(self, size, pos, color, rot=None, **o):
        self.add("block", size, pos, color, rot, **o)

    def ball(self, d, pos, color, **o):
        self.add("ball", (d, d, d), pos, color, **o)

    def disc(self, radius, height, pos, color, axis="y", **o):
        rot = {"y": euler(z=90), "z": euler(y=90), "x": np.eye(3)}[axis]
        self.add("cyl", (height, radius * 2, radius * 2), pos, color, rot, **o)

    def tri(self, a, b, c, thick, color, offset=0.0, **o):
        """Triângulo = 2 cunhas. offset desloca ao longo da normal (cross(c-a, b-a))."""
        a, b, c = (np.asarray(p, float) for p in (a, b, c))
        # bc tem que ser o lado maior; permutação cíclica mantém a normal.
        for _ in range(3):
            if np.linalg.norm(c - b) >= max(np.linalg.norm(b - a), np.linalg.norm(c - a)) - 1e-9:
                break
            a, b, c = b, c, a
        right = np.cross(c - a, b - a)
        if np.linalg.norm(right) < 1e-6:
            return
        right, back = unit(right), unit(c - b)
        up = unit(np.cross(back, right))
        h, shift = abs((b - a) @ up), right * offset
        for p, side in ((b, 1), (c, -1)):
            depth = abs((p - a) @ back)
            if depth > 0.03:
                self.add("wedge", (thick, h, depth), (a + p) / 2 + shift, color, np.column_stack([side * right, up, side * back]), **o)

    def prism(self, poly, y0, y1, color, center=None, **o):
        """Polígono (x, z) estrelado em volta do centro, com altura."""
        cx, cz = center or np.mean(poly, axis=0)
        y = (y0 + y1) / 2
        for i, p in enumerate(poly):
            q = poly[(i + 1) % len(poly)]
            self.tri((cx, y, cz), (p[0], y, p[1]), (q[0], y, q[1]), y1 - y0, color, **o)

    def shell(self, verts, faces, color, thick=0.4, **o):
        """Sólido convexo facetado: uma casca de triângulos virados para fora."""
        mid = np.mean(verts, axis=0)
        for f in faces:
            a, b, c = (np.asarray(verts[i], float) for i in f)
            n = np.cross(c - a, b - a)
            if n @ ((a + b + c) / 3 - mid) < 0:
                b, c = c, b
            self.tri(a, b, c, thick, color(f) if callable(color) else color, offset=-thick / 2, **o)

    def sign(self, size, pos, text, color, rot=None, faces=("Front", "Back"), text_color="FFFFFF", **o):
        self.box(size, pos, color, rot, gui=(text, faces, text_color), **o)


def ngon(cx, cz, r, n, rot=0.0, squash=1.0):
    return [(cx + r * math.cos(rot + 2 * math.pi * i / n), cz + r * squash * math.sin(rot + 2 * math.pi * i / n)) for i in range(n)]


# ------------------------------------------------------------------ rbxmx

MATERIAL = {"smooth": 272, "neon": 288, "glass": 1568}
FACE = {"Front": 5, "Back": 2, "Top": 1}


def _gui(text, faces, color, pps=24):
    r, g, b = (int(color[i:i + 2], 16) / 255 for i in (0, 2, 4))
    out = []
    for face in faces:
        out.append(f'''<Item class="SurfaceGui"><Properties><string name="Name">Sign{face}</string><token name="Face">{FACE[face]}</token><token name="SizingMode">1</token><float name="LightInfluence">0</float><float name="PixelsPerStud">{pps}</float></Properties>
<Item class="TextLabel"><Properties><string name="Name">Label</string><float name="BackgroundTransparency">1</float><UDim2 name="Size"><XS>0.9</XS><XO>0</XO><YS>0.86</YS><YO>0</YO></UDim2><UDim2 name="Position"><XS>0.05</XS><XO>0</XO><YS>0.07</YS><YO>0</YO></UDim2><string name="Text">{escape(text)}</string><bool name="TextScaled">true</bool><Color3 name="TextColor3"><R>{r}</R><G>{g}</G><B>{b}</B></Color3><Font name="FontFace"><Family><url>rbxasset://fonts/families/FredokaOne.json</url></Family><Weight>400</Weight><Style>Normal</Style></Font></Properties></Item></Item>''')
    return "".join(out)


def part_xml(p):
    cls = {"wedge": "WedgePart", "spawn": "SpawnLocation"}.get(p["shape"], "Part")
    f = lambda x: f"{x:.5g}"
    r, c = p["rot"], [round(x * 255) for x in p["color"]]
    cf = "".join(f"<{k}>{f(x)}</{k}>" for k, x in zip("XYZ", p["pos"]))
    cf += "".join(f"<R{i}{j}>{r[i][j]:.6g}</R{i}{j}>" for i in range(3) for j in range(3))
    x = [f'<Item class="{cls}"><Properties><string name="Name">{p["name"]}</string><bool name="Anchored">true</bool>',
         f'<CoordinateFrame name="CFrame">{cf}</CoordinateFrame>',
         "<Vector3 name=\"size\">" + "".join(f"<{k}>{f(s)}</{k}>" for k, s in zip("XYZ", p["size"])) + "</Vector3>",
         f'<Color3uint8 name="Color3uint8">{(255 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]}</Color3uint8>',
         f'<token name="Material">{MATERIAL[p["mat"]]}</token><token name="TopSurface">0</token><token name="BottomSurface">0</token>',
         '<bool name="CanTouch">false</bool>']
    if p["shape"] in SHAPES:
        x.append(f'<token name="shape">{SHAPES[p["shape"]]}</token>')
    if p["tr"]:
        x.append(f'<float name="Transparency">{p["tr"]}</float>')
    if not p["solid"]:
        x.append('<bool name="CanCollide">false</bool><bool name="CanQuery">false</bool>')
    if not p["shadow"]:
        x.append('<bool name="CastShadow">false</bool>')
    if cls == "SpawnLocation":
        x.append('<bool name="Neutral">true</bool><int name="Duration">0</int>')
    x.append("</Properties>")
    if p["gui"]:
        x.append(_gui(*p["gui"]))
    x.append("</Item>")
    return "".join(x)


def folder_xml(name, inner):
    return f'<Item class="Folder"><Properties><string name="Name">{name}</string></Properties>{inner}</Item>'
