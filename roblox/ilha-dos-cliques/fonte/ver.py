"""Prévia no Blender (Cycles CPU). blender -b --factory-startup --python ver.py -- saida cam1 cam2 ... [--res 1280x720] [--amostras 32]"""
import bpy, json, math, sys, os, glob
from mathutils import Matrix, Vector
A = sys.argv[sys.argv.index('--') + 1:]
def arg(k, d):
    if k in A: i = A.index(k); v = A[i + 1]; del A[i:i + 2]; return v
    return d
W, H = map(int, arg('--res', '1280x720').split('x')); AM = int(arg('--amostras', '32')); OUT, CAMS = A[0], A[1:]
os.makedirs(OUT, exist_ok=True)
KM = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
lin = lambda v: ((v / 255 + .055) / 1.055) ** 2.4 if v / 255 > .04045 else v / 255 / 12.92
def material(cor, mat, tr):
    k = f'{cor}{mat}{tr:.2f}'; m = bpy.data.materials.get(k)
    if m: return m
    m = bpy.data.materials.new(k); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; c = [lin(int(cor[i:i + 2], 16)) for i in (1, 3, 5)]
    p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = .6; p.inputs['Specular IOR Level'].default_value = .25; p.inputs['Alpha'].default_value = 1 - tr
    if mat == 'neon': p.inputs['Emission Color'].default_value = (*c, 1); p.inputs['Emission Strength'].default_value = 1.1
    return m
CUBO = ([(x, y, z) for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
CUNHA = ([(-.5, -.5, -.5), (.5, -.5, -.5), (.5, -.5, .5), (-.5, -.5, .5), (-.5, .5, .5), (.5, .5, .5)], [(0, 1, 2, 3), (3, 2, 5, 4), (0, 4, 5, 1), (0, 3, 4), (1, 5, 2)])
n = 24; CIL = ([(s, .5 * math.cos(2 * math.pi * i / n), .5 * math.sin(2 * math.pi * i / n)) for s in (-.5, .5) for i in range(n)], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)])
nu, nv = 16, 10; BOLA = ([(.5 * math.sin(math.pi * j / nv) * math.cos(2 * math.pi * i / nu), .5 * math.cos(math.pi * j / nv), .5 * math.sin(math.pi * j / nv) * math.sin(2 * math.pi * i / nu)) for j in range(nv + 1) for i in range(nu)], [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv) for i in range(nu)])
F = dict(bloco=CUBO, cunha=CUNHA, cil=CIL, bola=BOLA)
fp = glob.glob(os.path.expanduser('~/checar/node_modules/**/FredokaOne*.ttf'), recursive=True); fonte = bpy.data.fonts.load(fp[0]) if fp else None
grupos = {}
for p in json.load(open('build/pecas.json')):
    if p['tr'] >= 1: continue
    grupos.setdefault((p['cor'], p['mat'], round(p['tr'], 2)), []).append(p)
    M = KM @ Matrix(p['R']); T = KM @ Vector(p['pos'])
    for q in p['gui'] or []:                                        # textos (SurfaceGui)
        s = -1 if q['face'] == 'Front' else 1; cu = bpy.data.curves.new('t', 'FONT'); cu.body = q['t']; cu.align_x = cu.align_y = 'CENTER'
        if fonte: cu.font = fonte
        o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o); bpy.context.view_layer.update(); w, h = o.dimensions[:2]; k = min(p['size'][0] * .9 / w, p['size'][1] * .72 / h)
        R = M @ Matrix(((s, 0, 0), (0, 1, 0), (0, 0, s))); 
        o.matrix_world = Matrix.Translation(T + M @ Vector((0, 0, s * (p['size'][2] / 2 + .06)))) @ R.to_4x4() @ Matrix.Scale(k, 4); cu.materials.append(material(q['cor'], 'neon', 0))
        o2 = o.copy(); o2.data = cu.copy(); o2.data.offset = .035; o2.data.materials.clear(); o2.data.materials.append(material(q['borda'], 'smooth', 0)); sc.collection.objects.link(o2)
        o2.matrix_world = Matrix.Translation(T + M @ Vector((0, 0, s * (p['size'][2] / 2 + .03)))) @ R.to_4x4() @ Matrix.Scale(k, 4)
for (cor, mat, tr), ps in grupos.items():
    V, Fs, sm = [], [], []
    for p in ps:
        v, f = F[p['forma']]; o = len(V); M = KM @ Matrix(p['R']); T = KM @ Vector(p['pos']); s = p['size']
        V += [T + M @ Vector((a * s[0], bb * s[1], c * s[2])) for a, bb, c in v]; Fs += [tuple(o + i for i in q) for q in f]; sm += [p['forma'] == 'bola' or (p['forma'] == 'cil' and len(q) == 4) for q in f]
    me = bpy.data.meshes.new('m'); me.from_pydata(V, [], Fs); me.polygons.foreach_set('use_smooth', sm); me.materials.append(material(cor, mat, tr)); ob = bpy.data.objects.new('m', me); sc.collection.objects.link(ob)
    if mat == 'neon' or tr > .05: ob.visible_shadow = False
def rb(p): return KM @ Vector(p)
sol = bpy.data.objects.new('Sol', bpy.data.lights.new('Sol', 'SUN')); sol.data.energy = 3.4; sol.data.angle = .02; sol.data.color = (1, .95, .84); sc.collection.objects.link(sol)
sol.rotation_euler = (-rb((-.5, .95, .62))).to_track_quat('-Z', 'Y').to_euler()
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; nt = wd.node_tree; bg = nt.nodes['Background']; bg.inputs[1].default_value = .8
tc = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); cr = nt.nodes.new('ShaderNodeValToRGB'); mp = nt.nodes.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -.6; mp.inputs[2].default_value = .8
nt.links.new(tc.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], mp.inputs[0]); nt.links.new(mp.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], bg.inputs[0])
e = cr.color_ramp.elements; e[0].color = (.30, .62, .95, 1); e[1].color = (.07, .30, .85, 1); x = e.new(.43); x.color = (.55, .85, 1, 1)
sc.render.engine = 'CYCLES'; sc.cycles.samples = AM; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.cycles.transparent_max_bounces = 12; sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.use_persistent_data = True; sc.render.image_settings.file_format = 'PNG'
C = {'spawn': ((0, 9, 38), (2, 17, -30), 76), 'geral': ((150, 135, 225), (4, -6, -8), 48), 'geral2': ((-200, 105, 150), (0, -10, -10), 52), 'treino': ((-54, 25, 40), (-88, 3, 3), 62), 'loja': ((41, 11, -22), (76, 8, -50), 60),
     'rebirth': ((22, 25, -28), (27, 20, -100), 66), 'altar': ((44, 30, -72), (26, 24, -104), 62), 'ovos': ((64, 14, 5), (92, 4, 17), 78), 'portoes': ((0, 22, 38), (0, 8, 115), 80), 'deserto': ((40, 12, 50), (76, 11, 101), 58), 'neve': ((3, 12, 62), (0, 11, 120), 58),
     'vulcao': ((-40, 12, 50), (-76, 11, 101), 58), 'cachoeira': ((-34, 13, -34), (-23, 8, -84), 66), 'pets': ((78, 8, 14), (102, 4, 17), 60), 'baixo': ((-215, -28, 30), (0, -14, -5), 62), 'marco': ((26, 14, 30), (0, 24, -4), 62), 'balcao': ((62, 8, -39), (76, 7, -50), 58), 'topo': None}
for nm in CAMS:
    cam = bpy.data.objects.new(nm, bpy.data.cameras.new(nm)); sc.collection.objects.link(cam); cam.data.clip_end = 3000; sc.camera = cam
    if nm == 'topo': cam.data.type = 'ORTHO'; cam.data.ortho_scale = 390 * W / min(W, H); cam.location = (0, 30, 600); cam.rotation_euler = (0, 0, math.pi)
    else:
        a, t, fov = C[nm]; cam.data.angle = math.radians(fov); cam.location = rb(a); cam.rotation_euler = (rb(t) - rb(a)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(os.path.abspath(OUT), nm + '.png'); bpy.ops.render.render(write_still=True)
