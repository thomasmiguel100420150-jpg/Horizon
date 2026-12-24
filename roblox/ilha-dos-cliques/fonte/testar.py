"""Testes na geometria real de colisão. blender -b --factory-startup --python testar.py"""
import bpy, json, math, heapq, sys, os, time
from collections import deque, Counter
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.getcwd())
P = json.load(open('build/pecas.json')); T0 = time.time(); falhas = []
def ok(nome, cond, det=''): print(('PASSOU ' if cond else 'FALHOU ') + nome + (' | ' + str(det) if det != '' else '')); cond or falhas.append(nome)
CUBO = ([(x, y, z) for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
CUNHA = ([(-.5, -.5, -.5), (.5, -.5, -.5), (.5, -.5, .5), (-.5, -.5, .5), (-.5, .5, .5), (.5, .5, .5)], [(0, 1, 2, 3), (3, 2, 5, 4), (0, 4, 5, 1), (0, 3, 4), (1, 5, 2)])
n = 20; CIL = ([(s, .5 * math.cos(2 * math.pi * i / n), .5 * math.sin(2 * math.pi * i / n)) for s in (-.5, .5) for i in range(n)], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)])
CIL = (CIL[0], [tuple(reversed(f)) for f in CIL[1]])
F = dict(bloco=CUBO, cunha=CUNHA, cil=CIL, bola=CUBO)
def arv(ps):
    V, Q, D = [], [], []
    for k, p in ps:
        v, f = F[p['forma']]; o = len(V); M = Matrix(p['R']); t = Vector(p['pos']); s = p['size']
        V += [t + M @ Vector((a * s[0], b * s[1], c * s[2])) for a, b, c in v]; Q += [tuple(o + i for i in q) for q in f]; D += [k] * len(f)
    return BVHTree.FromPolygons(V, Q), D
COL, IDC = arv([(i, p) for i, p in enumerate(P) if p['col']]); BAIXO = Vector((0, -1, 0))
import layout_lite as L
# 1 chão
def dentro(x, z, poli):
    r = False; j = len(poli) - 1
    for i in range(len(poli)):
        (a, b), (c, d) = poli[i], poli[j]
        if (b > z) != (d > z) and x < (c - a) * (z - b) / (d - b) + a: r = not r
        j = i
    return r
bur = 0; tot = 0; esp = 99
for i in range(-130, 131):
    for j in range(-140, 125):
        x, z = i + .37, j + .41
        if not dentro(x, z, L.ILHA): continue
        tot += 1; h = COL.ray_cast(Vector((x, 90, z)), BAIXO, 94)
        if h[0] is None or h[0].y < -2.2: bur += 1; continue
ok('chão sem buraco', bur == 0, f'{bur} furos em {tot} pontos (1 por stud)')
fin = min(p['size'][0] for p in P if p['col'] and p['nome'].startswith(('Grama', 'Leito'))); ok('chão grosso (não atravessa)', fin >= 1, f'mínimo {fin:.1f} stud')
# 2 andar
S = 1.0; nos = {}; ALT = 5.2
def livre(x, y, z):
    for h in (2.3, 3.6, 4.4):
        r = COL.find_nearest(Vector((x, y + h, z)), .9)
        if r[0] is not None: return False
    return True
for i in range(-150, 151):
    for j in range(-145, 186):
        x, z = i * S + .05, j * S + .05; y = 60.0; L_ = []
        for _ in range(12):
            h = COL.ray_cast(Vector((x, y, z)), BAIXO, y + 4)
            if h[0] is None: break
            y = h[0].y
            if h[1].y > .6 and livre(x, y, z): L_.append(y)
            y -= .06
        if L_: nos[i, j] = L_
print('nós', sum(map(len, nos.values())), round(time.time() - T0), 's')
VIZ = [(a, b, math.hypot(a, b)) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]
def arestas(k, sobe):
    i, j, y = k
    for a, b, d in VIZ:
        for q in nos.get((i + a, j + b), ()):
            if q - y > sobe: continue
            if abs(q - y) > 1.35:                                   # pulo/queda: a passagem precisa estar aberta
                al = max(q, y); bx, bz, by = ((i + a, j + b, q) if q < y else (i, j, y)); h = COL.ray_cast(Vector((bx + .05, al + 2.6, bz + .05)), BAIXO, 60)
                if h[0] is None or abs(h[0].y - by) > .1 or COL.ray_cast(Vector((i + .05, al + 2.6, j + .05)), Vector((a, 0, b)).normalized(), d)[0] is not None: continue
            yield (i + a, j + b, q), d
def perto(x, z, y=0): return min(((i, j, q) for (i, j), l in nos.items() if abs(i - x) < 6 and abs(j - z) < 6 for q in l), key=lambda k: math.dist((k[0], k[1], k[2] * 2), (x, z, y * 2)))
S0 = perto(0, 23, .7); dist = {S0: 0}; H = [(0, S0)]
while H:
    d, k = heapq.heappop(H)
    if d > dist[k]: continue
    for q, e in arestas(k, 1.35):
        if d + e < dist.get(q, 1e9): dist[q] = d + e; heapq.heappush(H, (d + e, q))
alvo = dict(Treino=(-68, 6, .5), Loja=(65, -42, .5), Rebirth=(27, -92, 20), Ovos=(80, 14, .5), Deserto=(63, 84, 0), Neve=(0, 106, 0), Vulcao=(-63, 84, 0))
for nm, a in alvo.items():
    d = min((v for k, v in dist.items() if math.dist((k[0], k[1]), a[:2]) < 3 and abs(k[2] - a[2]) < 3), default=1e9); ok(f'spawn > {nm} só andando em até 10 s', d / 16 <= 10, f'{d / 16:.1f} s')
blq = []
for nm, (pts, larg) in L.CAMINHOS.items():
    for a, b in zip(pts, pts[1:]):
        D = math.dist(a, b); u = ((b[0] - a[0]) / D, (b[1] - a[1]) / D)
        for t in range(int(D)):
            for l in (-3, 0, 3):
                x, z = a[0] + u[0] * t - u[1] * l, a[1] + u[1] * t + u[0] * l
                if math.dist((x, z), L.PORTOES.get(nm, (999, 999))) > 4 and not any((round(x), round(z), q) in dist and q < 1.2 for q in nos.get((round(x), round(z)), [])): blq.append((nm, round(x), round(z)))
ok('caminhos livres (faixa de 6 studs)', not blq, blq[:8])
# 3 preso: tudo que dá pra alcançar (pulando 7 studs) precisa voltar ao spawn
vis = {S0}; Q = deque([S0]); inv = {}
while Q:
    k = Q.popleft()
    for q, e in arestas(k, 7.0):
        inv.setdefault(q, []).append(k)
        if q not in vis: vis.add(q); Q.append(q)
volta = {S0}; Q = deque([S0])
while Q:
    for q in inv.get(Q.popleft(), ()):
        if q not in volta: volta.add(q); Q.append(q)
pr = [k for k in vis if k not in volta]; ok('ninguém fica preso', not pr, f'{len(vis)} posições alcançáveis, {len(pr)} sem volta {pr[:6]}')
ok('só andando também dá pra circular', len(dist) > 25000, f'{len(dist)} posições')
# 4 zonas fechadas
for nm, (px, pz) in L.PORTOES.items():
    u = Vector((px, 0, pz)).normalized(); v = Vector((-u.z, 0, u.x))
    alem = [k for k in vis if (Vector((k[0], 0, k[1])) - Vector((px, 0, pz))).dot(u) > 1.5 and abs((Vector((k[0], 0, k[1])) - Vector((px, 0, pz))).dot(v)) < 6.5 and k[2] > -1]
    fur = 0
    for l in (-1, 1):
        for d in range(3, 38, 2):
            for h in (.8, 3, 6, 10, 15, 22):
                a = Vector((px, h, pz)) + u * d + v * l * 14; hit = COL.ray_cast(a, -v * l, 8)
                fur += hit[0] is None
    ok(f'portão {nm} fechado', not alem and not fur, f'{len(alem)} posições além, {fur} frestas laterais')
# 5 queda livre
bat = 0; tt = 0; c = L.ILHA; cx = sum(p[0] for p in c) / len(c); cz = sum(p[1] for p in c) / len(c)
for i in range(len(c)):
    for t in range(12):
        a, b = c[i], c[(i + 1) % len(c)]; x, z = a[0] + (b[0] - a[0]) * t / 12, a[1] + (b[1] - a[1]) * t / 12; r = math.hypot(x - cx, z - cz)
        for e in (1.6, 4, 9, 14):
            tt += 1; h = COL.ray_cast(Vector((x + (x - cx) / r * e, .5, z + (z - cz) / r * e)), BAIXO, 40)
            if h[0] is not None and h[0].y < -4: bat += 1
ok('quem sai da borda cai livre até y -25 (ponto do resgate)', bat == 0, f'{bat} batidas em {tt} quedas')
# 6 faces coladas de cores diferentes (piscariam no jogo)
VIS, IDV = arv([(i, p) for i, p in enumerate(P) if p['tr'] < 1 and p['forma'] != 'bola']); z_ = Counter()
def varre(o, d, L_):
    ant = None; q = o.copy(); fim = L_
    for _ in range(60):
        h = VIS.ray_cast(q, d, fim)
        if h[0] is None: return
        t = (h[0] - o).dot(d); fr = h[1].dot(d) < -.2
        if fr:
            if ant and t - ant[0] < .012 and ant[2].dot(h[1]) > .9995 and P[ant[1]]['cor'] != P[IDV[h[2]]]['cor']: z_[('/'.join(P[ant[1]]['caminho']), P[ant[1]]['nome'], P[IDV[h[2]]]['nome'], P[IDV[h[2]]]['caminho'][-1])] += 1
            ant = (t, IDV[h[2]], h[1])
        q = h[0] + d * .0008; fim -= .0008
for a in range(-140, 141, 2):
    for b in range(-145, 190, 2): varre(Vector((a + .31, 60, b + .17)), BAIXO, 70)
for a in range(-140, 141, 2):
    for h in range(0, 50, 2):
        varre(Vector((a + .31, h + .23, 190)), Vector((0, 0, -1)), 340); varre(Vector((a + .31, h + .23, -150)), Vector((0, 0, 1)), 340)
ok('sem faces coladas piscando', sum(z_.values()) <= 3, z_.most_common(14))
# 7 peso
tri = dict(bloco=12, cunha=8, cil=80, bola=200); tt = sum(tri[p['forma']] for p in P); ok('peso de celular', len(P) < 7000 and tt < 120000, f'{len(P)} peças, ~{tt // 1000} mil triângulos, {sum(p["sombra"] for p in P)} com sombra, 0 malhas/texturas baixadas')
sp = [p for p in P if p['classe']]; ok('4 pontos de nascer com espaço', len(sp) == 4 and all(COL.ray_cast(Vector(p['pos']) + Vector((0, .5, 0)), -BAIXO, 12)[0] is None for p in sp))
print('RESULTADO', 'TUDO PASSOU' if not falhas else falhas, round(time.time() - T0), 's')
