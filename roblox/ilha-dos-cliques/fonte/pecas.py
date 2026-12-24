"""Biblioteca de peças. Tudo vira Part/WedgePart nativa do Roblox (sem malha, sem upload).
Cilindro: eixo no X local. WedgePart: lado alto em +Z, rampa desce para -Z."""
import math, random, contextlib
import numpy as np
PARTS = []; _pilha = [([], np.eye(3), np.zeros(3))]

def hexc(c): c = c.lstrip('#'); return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
def tom(c, k):
    r = hexc(c); return '#%02x%02x%02x' % tuple(int(max(0, min(255, (v * (1 + k) if k < 0 else v + (255 - v) * k)))) for v in r)
def rot(p=0, y=0, r=0):
    p, y, r = map(math.radians, (p, y, r)); cp, sp, cy, sy, cr, sr = math.cos(p), math.sin(p), math.cos(y), math.sin(y), math.cos(r), math.sin(r)
    return (np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]]))
def olhar(de, para): return math.degrees(math.atan2(-(para[0] - de[0]), -(para[1] - de[1])))

@contextlib.contextmanager
def g(nome=None, pos=(0, 0, 0), yaw=0, p=0, r=0):
    """grupo no Explorer + sistema de coordenadas local. '/' cria vários níveis; '*Nome' = Model, 'Nome' = Folder"""
    cam, R, T = _pilha[-1]
    _pilha.append((cam + (nome.split('/') if nome else []), R @ rot(p, yaw, r), T + R @ np.array(pos, float)))
    yield; _pilha.pop()

def peca(forma, size, pos, cor, R=None, mat='smooth', tr=0.0, nome='Peca', col=True, sombra=None, tags=(), gui=None, click=None, attrs=None, classe=None):
    cam, G, T = _pilha[-1]; R = np.eye(3) if R is None else R
    size = [max(.05, float(s)) for s in size]
    if sombra is None: sombra = tr < .05 and mat != 'neon' and sorted(size)[1] > 1.4
    PARTS.append(dict(forma=forma, size=size, pos=(T + G @ np.array(pos, float)).tolist(), R=(G @ R).tolist(), cor=cor, mat=mat, tr=tr, nome=nome,
                      col=bool(col), sombra=bool(sombra), tags=list(tags), gui=gui, click=click, attrs=attrs or {}, classe=classe, caminho=cam))
def b(size, pos, cor, rt=(0, 0, 0), **k): peca('bloco', size, pos, cor, rot(*rt), **k)
def w(size, pos, cor, rt=(0, 0, 0), **k): peca('cunha', size, pos, cor, rot(*rt), **k)
def ball(d, pos, cor, **k): peca('bola', (d, d, d), pos, cor, **k)
def cil(d, h, pos, cor, **k): peca('cil', (h, d, d), pos, cor, rot(0, 0, 90), **k)          # em pé
def cilz(d, h, pos, cor, **k): peca('cil', (h, d, d), pos, cor, rot(0, 90, 0), **k)         # deitado, faces em ±Z

def tri(a, bb, c, fora, cor, t=1.0, **k):
    """triângulo com espessura t para DENTRO (contrário de `fora`): 1 ou 2 WedgeParts"""
    P = [np.array(v, float) for v in (a, bb, c)]
    n = np.cross(P[1] - P[0], P[2] - P[0]); L = np.linalg.norm(n)
    if L < 1e-3: return
    n /= L; fora = np.array(fora, float)
    if n @ fora < 0: n = -n
    i = max(range(3), key=lambda i: np.linalg.norm(P[(i + 1) % 3] - P[(i + 2) % 3])); A, B, C = P[i], P[(i + 1) % 3], P[(i + 2) % 3]
    u = (C - B) / np.linalg.norm(C - B); D = B + u * ((A - B) @ u); Y = A - D; h = np.linalg.norm(Y); Y /= h
    for tip in (B, C):
        z = D - tip; l = np.linalg.norm(z)
        if l < .06 or h < .06: continue
        z /= l; X = np.cross(Y, z)
        peca('cunha', (t, h, l), (A + tip) / 2 - n * t / 2, cor, np.column_stack([X, Y, z]), **k)

def anel(n, r, y, fase=0, jit=0, rnd=random, ry=0, sx=1, sz=1):
    return [(math.cos(a) * rr * sx, y + (rnd.uniform(-ry, ry) if ry else 0), math.sin(a) * rr * sz) for i in range(n)
            for a, rr in [(2 * math.pi * i / n + fase, r * (1 + (rnd.uniform(-jit, jit) if jit else 0)))]]
def faixa(A, B, corf, centro=(0, 0, 0), t=1.0, **k):
    """parede facetada entre dois anéis de mesmo número de pontos"""
    n = len(A); c = np.array(centro, float)
    for i in range(n):
        j = (i + 1) % n
        for T3 in ((A[i], A[j], B[i]), (A[j], B[j], B[i])):
            m = np.mean(np.array(T3), axis=0); fora = m - c; tri(*T3, fora, corf(m, i), t, **k)
def leque(A, ponta, corf, fora, t=1.0, **k):
    for i in range(len(A)): tri(A[i], A[(i + 1) % len(A)], ponta, fora if fora is not None else np.mean(np.array([A[i], A[(i + 1) % len(A)], ponta]), axis=0) - np.mean(np.array(A), axis=0), corf(None, i), t, **k)
def prisma(poli, z0, z1, cor, **k):
    """polígono 2D (x, y) extrudado em Z"""
    from shapely.geometry import Polygon; import shapely
    for T3 in shapely.constrained_delaunay_triangles(Polygon(poli)).geoms:
        v = [(x, y, z0) for x, y in list(T3.exterior.coords)[:3]]; tri(*v, (0, 0, -1), cor, z1 - z0, **k)
def terreno(poli, y, corf, t=3.0, area=420, ang=15, **k):
    """chão plano triangulado (triângulos variados dão o visual low poly)"""
    import triangle as TR
    from shapely.geometry import MultiPolygon
    for pg in (poli.geoms if isinstance(poli, MultiPolygon) else [poli]):
        V, S, H = [], [], []
        for rg in [pg.exterior] + list(pg.interiors):
            c = list(rg.coords)[:-1]; o = len(V); V += c; S += [(o + i, o + (i + 1) % len(c)) for i in range(len(c))]
        from shapely.geometry import Polygon
        H = [list(Polygon(r).representative_point().coords)[0] for r in pg.interiors]
        d = dict(vertices=V, segments=S)
        if H: d['holes'] = H
        o = TR.triangulate(d, f'pq{ang}a{area}')
        for T3 in o['triangles']:
            v = [(o['vertices'][i][0], y, o['vertices'][i][1]) for i in T3]; tri(*v, (0, 1, 0), corf(np.mean(np.array(v), axis=0)), t, **k)
