"""build/pecas.json + src/*.luau -> IlhaDosCliques.rbxlx"""
import base64, json, struct, sys, math
from itertools import count
from xml.sax.saxutils import escape
import xml.etree.ElementTree as ET
SAIDA = '../IlhaDosCliques.rbxlx'; ref = count(1)
f = lambda x: '0' if abs(x) < 1e-6 else ('%.5f' % x).rstrip('0').rstrip('.')
def v3(v, t='Vector3'): return t, ''.join(f'<{a}>{f(x)}</{a}>' for a, x in zip('XYZ', v))
def cf(p, R): return 'CoordinateFrame', v3(p)[1] + ''.join(f'<R{i}{j}>{f(R[i][j])}</R{i}{j}>' for i in range(3) for j in range(3))
def rgb(c): return [int(c[i:i + 2], 16) for i in (1, 3, 5)]
def cor(c): r, g, b = rgb(c); return 'Color3uint8', str(0xFF000000 | r << 16 | g << 8 | b)
def cor3(c): return 'Color3', ''.join(f'<{a}>{f(x / 255)}</{a}>' for a, x in zip('RGB', rgb(c)))
tok = lambda n: ('token', str(n)); tags = lambda *n: ('BinaryString', base64.b64encode('\0'.join(n).encode()).decode())
def attrs(d):
    o = struct.pack('<I', len(d))
    for k, v in d.items(): o += struct.pack('<I', len(k)) + k.encode() + b'\x06' + struct.pack('<d', v)
    return 'BinaryString', base64.b64encode(o).decode()
def item(classe, nome, filhos=(), **p):
    r = f'RBX{next(ref)}'; L = [f'<string name="Name">{escape(nome)}</string>']
    for k, v in p.items():
        if isinstance(v, bool): v = 'bool', str(v).lower()
        elif isinstance(v, int): v = 'int', str(v)
        elif isinstance(v, float): v = 'float', f(v)
        elif isinstance(v, str): v = 'string', escape(v)
        L.append(f'<{v[0]} name="{k}">{v[1]}</{v[0]}>')
    return f'<Item class="{classe}" referent="{r}"><Properties>{"".join(L)}</Properties>{"".join(filhos)}</Item>'
def script(classe, nome, arq): return item(classe, nome, Source=('ProtectedString', '<![CDATA[' + open(arq, encoding='utf8').read() + ']]>'))
UD = lambda a, b, c, d: ('UDim2', f'<XS>{a}</XS><XO>{b}</XO><YS>{c}</YS><YO>{d}</YO>')
def placa(q):
    fonte = ('Font', '<Family><url>rbxasset://fonts/families/FredokaOne.json</url></Family><Weight>400</Weight><Style>Normal</Style>')
    st = item('UIStroke', 'Contorno', Color=cor3(q['borda']), Thickness=float(q['esp']))
    tx = item('TextLabel', 'Texto', [st], Size=UD(.9, 0, .8, 0), Position=UD(.05, 0, .1, 0), BackgroundTransparency=1.0, Text=q['t'], TextColor3=cor3(q['cor']), TextScaled=True, FontFace=fonte)
    return item('SurfaceGui', 'Placa' + q['face'], [tx], Face=tok({'Front': 5, 'Back': 2}[q['face']]), SizingMode=tok(1), PixelsPerStud=40.0, LightInfluence=0.0, MaxDistance=350.0)
MAT = dict(smooth=272, neon=288); ETIQ = dict(MoedaGirando='Girar', CursorDourado='Flutuar', CursorFlutuante='Flutuar', CristalFlutuante='GirarDevagar')
def peca(p):
    filhos = [placa(q) for q in p['gui'] or []]; k = {}
    if p['click']: filhos.append(item('ClickDetector', 'ClickDetector', MaxActivationDistance=float(p['click'])))
    cl = p['classe'] or ('WedgePart' if p['forma'] == 'cunha' else 'Part')
    if p['forma'] in ('cil', 'bola'): k['shape'] = tok(2 if p['forma'] == 'cil' else 0)
    if cl == 'SpawnLocation': k.update(Neutral=True, Duration=0, AllowTeamChangeOnTouch=False)
    if p['tr']: k['Transparency'] = float(p['tr'])
    if p['tags']: k['Tags'] = tags(*p['tags'])
    if p['attrs']: k['AttributesSerialize'] = attrs(p['attrs'])
    if not p['col']: k['CanCollide'] = False; k['CanQuery'] = bool(p['click'])
    if not p['sombra']: k['CastShadow'] = False
    return item(cl, p['nome'], filhos, Anchored=True, CanTouch=cl == 'SpawnLocation', size=v3(p['size']), CFrame=cf(p['pos'], p['R']), Color3uint8=cor(p['cor']), Material=tok(MAT[p['mat']]), TopSurface=tok(0), BottomSurface=tok(0), **k)
arv = {}
for p in json.load(open('build/pecas.json')):
    n = arv
    for q in p['caminho']: n = n.setdefault(q, {})
    n.setdefault('#', []).append(p)
def monta(nome, no, fundo=0):
    fi = [monta(k, v, fundo + 1) for k, v in no.items() if k != '#'] + [peca(p) for p in no.get('#', [])]; nm = nome.lstrip('*')
    modelo = nome[0] == '*' or (fundo >= 1 and nm[-1].isdigit())
    return item('Model' if modelo else 'Folder', nm, fi, **({'Tags': tags(ETIQ[nm])} if nm in ETIQ else {}))
if __name__ == '__main__':
    mapa = item('Folder', 'Mapa', [monta(k, v) for k, v in arv.items()])
    a, t = (110, 95, 170), (0, 5, -5)                                      # câmera inicial do Studio
    import numpy as np; z = np.array(a, float) - t; z /= np.linalg.norm(z); x = np.cross((0, 1, 0), z); x /= np.linalg.norm(x); y = np.cross(z, x)
    cam = item('Camera', 'Camera', CFrame=cf(a, np.column_stack([x, y, z]).tolist()), Focus=cf(t, np.eye(3).tolist()), FieldOfView=70.0); rcam = cam.split('referent="')[1].split('"')[0]
    S = [item('Workspace', 'Workspace', [cam, mapa], StreamingEnabled=False, FallenPartsDestroyHeight=-400.0, Gravity=196.2, CurrentCamera=('Ref', rcam)),
         item('Lighting', 'Lighting', [item('Atmosphere', 'Atmosphere', Density=.22, Offset=.1, Color=cor3('#cdeeff'), Decay=cor3('#8fc8ff'), Glare=0.0, Haze=.6), item('ColorCorrectionEffect', 'CoresVivas', Saturation=.14, Contrast=.06, Brightness=.02, Enabled=True)],
              TimeOfDay='14:20:00', Brightness=2.6, Ambient=cor3('#8a8fb0'), OutdoorAmbient=cor3('#a3acc9'), ColorShift_Top=cor3('#2b210f'), EnvironmentDiffuseScale=.5, EnvironmentSpecularScale=.2, GlobalShadows=True, ShadowSoftness=.15, ExposureCompensation=0.0, GeographicLatitude=35.0, Technology=tok(3)),
         item('ServerScriptService', 'ServerScriptService', [script('Script', 'VoltarAoSpawn', 'src/VoltarAoSpawn.server.luau'), script('Script', 'TreinoCliques', 'src/TreinoCliques.server.luau')]),
         item('StarterPlayer', 'StarterPlayer', [item('StarterPlayerScripts', 'StarterPlayerScripts', [script('LocalScript', 'EfeitosDoMapa', 'src/EfeitosDoMapa.client.luau')])], CharacterWalkSpeed=16.0)]
    tx = '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" version="4">\n' + '\n'.join(S) + '</roblox>'; ET.fromstring(tx); open(SAIDA, 'w', encoding='utf8').write(tx); print(SAIDA, round(len(tx) / 1e6, 1), 'MB')
