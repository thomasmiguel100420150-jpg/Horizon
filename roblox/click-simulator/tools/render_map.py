"""Prévia do mapa no Blender (não faz parte do jogo).

    blender -b --factory-startup --python tools/render_map.py -- peças.json fonte.ttf pasta [câmera ...]
"""
import json
import os
import math
import sys

import bpy
from mathutils import Matrix, Vector

parts_file, font_file, out, *wanted = sys.argv[sys.argv.index("--") + 1:]
HIDDEN = "full" if os.environ.get("LITE") else "lite"  # LITE=1 desenha o modo leve
parts = [p for p in json.load(open(parts_file)) if p["set"] != HIDDEN]
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
B = lambda p: Vector((p[0], -p[2], p[1]))  # Roblox (Y cima) -> Blender (Z cima)

BLOCK = ([(x, y, z) for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
# WedgePart: o lado alto fica atrás (+Z).
WEDGE = ([(-.5, -.5, -.5), (.5, -.5, -.5), (-.5, -.5, .5), (.5, -.5, .5), (-.5, .5, .5), (.5, .5, .5)], [(0, 1, 3, 2), (2, 3, 5, 4), (0, 4, 5, 1), (0, 2, 4), (1, 5, 3)])
N = 24
CYL = ([(x, .5 * math.cos(2 * math.pi * i / N), .5 * math.sin(2 * math.pi * i / N)) for x in (-.5, .5) for i in range(N)], [tuple(range(N)), tuple(range(2 * N - 1, N - 1, -1))] + [(i, i + N, (i + 1) % N + N, (i + 1) % N) for i in range(N)])
BALL = ([(.5 * math.sin(math.pi * j / 10) * math.cos(2 * math.pi * i / 16), .5 * math.cos(math.pi * j / 10), .5 * math.sin(math.pi * j / 10) * math.sin(2 * math.pi * i / 16)) for j in range(11) for i in range(16)], [(j * 16 + i, j * 16 + (i + 1) % 16, (j + 1) * 16 + (i + 1) % 16, (j + 1) * 16 + i) for j in range(10) for i in range(16)])
SHAPE = {"block": BLOCK, "spawn": BLOCK, "wedge": WEDGE, "cyl": CYL, "ball": BALL}

lin = lambda c: tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)


def material(name, glow=0.0, alpha=1.0, flat=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.75
    bsdf.inputs["Alpha"].default_value = alpha
    if flat:
        bsdf.inputs["Base Color"].default_value = flat
        return m
    a = m.node_tree.nodes.new("ShaderNodeVertexColor")
    a.layer_name = "Col"
    m.node_tree.links.new(a.outputs["Color"], bsdf.inputs["Base Color"])
    if glow:
        m.node_tree.links.new(a.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = glow
    return m


mats = {"smooth": material("smooth"), "neon": material("neon", 1.1), "glass": material("glass", 0, 0.5)}
groups = {k: ([], [], []) for k in mats}
for p in parts:
    if p["tr"] >= 1:
        continue
    vs, fs, cs = groups[p["mat"]]
    verts, faces = SHAPE[p["shape"]]
    R, size, base = Matrix(p["rot"]), p["size"], len(vs)
    vs += [B(R @ Vector([a * b for a, b in zip(q, size)]) + Vector(p["pos"])) for q in verts]
    fs += [tuple(base + i for i in f) for f in faces]
    cs += [lin(p["color"])] * len(faces)
for name, (vs, fs, cs) in groups.items():
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    data = []
    for f, c in zip(fs, cs):
        data += list(c) * len(f)
    col.data.foreach_set("color", data)
    me.materials.append(mats[name])
    S.collection.objects.link(bpy.data.objects.new(name, me))

font = bpy.data.fonts.load(font_file)
FACE = {"Front": (Vector((-1, 0, 0)), Vector((0, 0, -1)), 0, 2), "Back": (Vector((1, 0, 0)), Vector((0, 0, 1)), 0, 2)}
for p in parts:
    if not p["gui"]:
        continue
    text, faces, color = p["gui"]
    R = Matrix(p["rot"])
    for face in faces:
        right, normal, wi, di = FACE[face]
        cu = bpy.data.curves.new(text, "FONT")
        cu.body, cu.font, cu.align_x, cu.align_y, cu.offset = text, font, "CENTER", "CENTER", 0.012
        ob = bpy.data.objects.new(text, cu)
        S.collection.objects.link(ob)
        bpy.context.view_layer.update()
        s = min(p["size"][wi] * .9 / ob.dimensions.x, p["size"][1] * .62 / ob.dimensions.y)
        x, n = B(R @ right), B(R @ normal)
        y = n.cross(x)
        ob.matrix_world = Matrix.Translation(B(Vector(p["pos"]) + R @ normal * (p["size"][di] / 2 + .05))) @ Matrix((x, y, n)).transposed().to_4x4() @ Matrix.Scale(s, 4)
        cu.materials.append(material("t", flat=lin([int(color[i:i + 2], 16) / 255 for i in (0, 2, 4)])))

w = bpy.data.worlds.new("w")
S.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = lin((0.66, 0.83, 0.93))
w.node_tree.nodes["Background"].inputs[1].default_value = 0.75
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.data.angle, sun.data.color = 3.1, 0.02, (1, .95, .86)
sun.rotation_euler = B((0.55, -1, 0.0)).to_track_quat("-Z", "Y").to_euler()
sun.rotation_euler = B((0.6, -1, -0.35)).to_track_quat("-Z", "Y").to_euler()
S.collection.objects.link(sun)

CAMS = {  # posição, alvo, lente
    "geral": ((0, 200, 330), (6, -14, -8), 33), "topo": ((0, 620, 1), (0, 0, 0), 40),
    "spawn": ((-42, 11, 42), (4, 19, -8), 20), "treino": ((-54, 26, -8), (-108, 4, -58), 24), "rebirth": ((38, 22, -4), (100, 24, -100), 24),
    "loja": ((88, 18, 22), (137, 9, -8), 26), "ovos": ((62, 30, 128), (102, 5, 78), 24), "portoes": ((-30, 26, 78), (-60, 12, 135), 18),
    "deserto": ((14, 14, 100), (14, 17, 150), 24), "vulcao": ((-118, 14, 16), (-168, 17, 22), 24), "cachoeira": ((-26, 26, -78), (30, 8, -138), 24),
}
S.render.engine = "CYCLES"
S.cycles.samples, S.cycles.use_denoising, S.cycles.max_bounces = 24, True, 4
S.render.resolution_x, S.render.resolution_y = 1280, 720
S.view_settings.view_transform = "Standard"
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
cam.data.clip_end = 3000
S.collection.objects.link(cam)
S.camera = cam
for name in wanted or CAMS:
    pos, target, cam.data.lens = CAMS[name]
    cam.location = B(pos)
    cam.rotation_euler = (B(target) - B(pos)).to_track_quat("-Z", "Y").to_euler()
    S.render.filepath = f"{out}/{name}.png"
    bpy.ops.render.render(write_still=True)
