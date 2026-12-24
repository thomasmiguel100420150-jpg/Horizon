"""Monta a ilha inteira e grava build/pecas.json"""
import json, math, os, random
import numpy as np
from shapely.geometry import Polygon, Point, LineString, MultiPolygon
from shapely.ops import unary_union
from pecas import *; from props import *
import pecas, layout as L
R = random.Random(11)
ILHA = Polygon(L.contorno()); AGUA = L.agua().intersection(ILHA); PLATO = Polygon(L.PLATO); AG2 = Polygon(L.AGUA_ALTA).intersection(PLATO)
def verde(m): 
    q = math.sin(m[0] * .045 + 1) * math.cos(m[2] * .05) * .09 + R.uniform(-.05, .07); return tom(GRAMA, q)

# ------------------------------------------------------------ ILHA
with g('Ilha'):
    with g('Chao'):
        terreno(ILHA.difference(AGUA).difference(PLATO.buffer(-3)).buffer(0), 0, verde, t=3, area=650, nome='Grama', sombra=False)
        leito = AGUA.buffer(.6, join_style='mitre').intersection(ILHA).simplify(.4); terreno(leito, -2, lambda m: tom('#f4d99a', R.uniform(-.06, .06)), t=1, area=900, ang=5, nome='LeitoDoLago')
        terreno(PLATO.difference(AG2).buffer(0), L.ALTO, lambda m: tom('#93e35a', R.uniform(-.05, .1)), t=3, area=480, nome='GramaPlato')
        terreno(AG2.buffer(.5, join_style='mitre').intersection(PLATO), L.ALTO - 1.8, lambda m: '#f4d99a', t=1.2, area=900, ang=5, nome='LeitoAlto')
        for pts in (L.OMBRO_L, L.OMBRO_O): terreno(Polygon(pts).difference(PLATO.buffer(-2)), L.ALTO_OMBRO, lambda m: tom('#8ce055', R.uniform(-.05, .08)), t=2.5, area=300, nome='GramaDegrau')
    with g('Penhascos'):
        c = np.array(L.contorno()); n = len(c); cx, cz = c.mean(axis=0)
        def an(s, y, jr, jy, fase=0):
            return [((x - cx) * s * (1 + R.uniform(-jr, jr)) + cx, y + R.uniform(-jy, jy), (z - cz) * s * (1 + R.uniform(-jr, jr)) + cz) for x, z in c]
        A0 = [(x, -2.9, z) for x, z in c]; A1 = an(.95, -10, .015, 1.6); A2 = an(.80, -27, .06, 3.5); A3 = an(.47, -50, .12, 6)
        k = dict(t=2.0, sombra=False); ctr = (cx, 10, cz)
        faixa(A0, A1, lambda m, i: tom('#c98a4b', R.uniform(-.1, .1)), ctr, nome='Terra', **k)
        faixa(A1, A2, lambda m, i: tom(ROCHA, R.uniform(-.13, .1)), ctr, nome='Rocha', **k)
        faixa(A2, A3, lambda m, i: tom('#786c9c', R.uniform(-.13, .1)), ctr, nome='Rocha', **k)
        leque(A3, (cx + 6, -82, cz - 4), lambda m, i: tom('#665b8a', R.uniform(-.12, .1)), None, nome='Rocha', **k)
        def parede(pts, y, cor1, cor2, pe, retos=()):
            q = Polygon(pts); T = [(x, y - 2.4, z) for x, z in pts]; cc = q.centroid; F = []; M = []
            for x, z in pts:
                d = np.array([x - cc.x, z - cc.y]); d /= np.linalg.norm(d); fr = 0 if any(math.dist((x, z), r) < .1 for r in retos) else 1
                e = pe * R.uniform(.75, 1.25) * fr; F.append((x + d[0] * e, -.6, z + d[1] * e)); M.append((x + d[0] * e * R.uniform(.2, .8), y * .48 + R.uniform(-1, 1), z + d[1] * e * R.uniform(.2, .8)))
            ct = (cc.x, y, cc.y); kk = dict(t=1.6, nome='Rocha')
            faixa(T, M, lambda m, i: tom(cor1, R.uniform(-.1, .1)), ct, **kk); faixa(M, F, lambda m, i: tom(cor2, R.uniform(-.12, .1)), ct, **kk)
        parede(L.PLATO, L.ALTO, '#b3a6d1', ROCHA, 2.6, L.LABIO + ((17, -76), (35, -76)))
        for q in (L.OMBRO_L, L.OMBRO_O): parede(q, L.ALTO_OMBRO + .6, '#b3a6d1', '#9c90bd', 1.2, ((35, -58), (35, -80), (17, -56), (17, -80)))
    with g('Agua'):
        ag = dict(col=False, sombra=False, tr=.22, nome='Agua')
        terreno(AGUA, -.6, lambda m: '#35b9ff', t=.06, area=9000, ang=0, **ag); terreno(AG2, L.ALTO - .5, lambda m: '#35b9ff', t=.06, area=9000, ang=0, **ag)
        def queda(p, q, topo, base, fatias, nome, some=False):
            """lençol de água + faixas de espuma que o script de efeitos anima"""
            mx, mz = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2; w_ = math.dist(p, q) - .6; d = (q[0] - p[0], q[1] - p[1]); nn = np.array([-d[1], d[0]], float); nn /= np.linalg.norm(nn)
            ct = ILHA.centroid if some else PLATO.centroid
            if nn @ np.array([mx - ct.x, mz - ct.y]) < 0: nn = -nn
            with g(nome, (mx + nn[0] * .7, 0, mz + nn[1] * .7), olhar((0, 0), nn)):
                H = topo - base
                b((w_, .5, 2.4), (0, topo, .5), '#7fd6ff', nome='Labio', col=False, sombra=False, tr=.1)
                for i in range(fatias): h = H / fatias; b((w_ - i * .5, h, .8), (0, topo - h * (i + .5), 0), '#4cc4ff', nome='Lencol', col=False, sombra=False, tr=.15 + (.7 * i / fatias if some else 0))
                for i in range(7):
                    h = R.uniform(3, 6); b((R.uniform(.5, 1.1), h, .3), (-w_ / 2 + w_ * (i + .5) / 7, R.uniform(base + h / 2 + (H * .4 if some else 0), topo - h / 2), -.6), '#eafaff', nome='Espuma', col=False, sombra=False, tr=.1, tags=('Espuma',), attrs=dict(Topo=float(topo), Base=float(base)))
                if not some:
                    for i in range(6): ball(R.uniform(2, 3.4), (-w_ / 2 + w_ * (i + .5) / 6, base + .1, -1.2 + R.uniform(-.5, .5)), '#f4fdff', nome='Respingo', col=False, sombra=False, tr=.12)
        queda(*L.LABIO, L.ALTO - .5, -.6, 1, 'CachoeiraGrande'); queda(*L.BOCA, -.55, -52, 5, 'CachoeiraDaBorda', True)
        for x, z in ((-30, -66), (-24, -61), (-37, -60)):
            with g('VitoriaRegia', (x, -.55, z), R.uniform(0, 360)): cil(R.uniform(2.6, 3.6), .2, (0, 0, 0), '#3fae58', nome='Folha', col=False, sombra=False); cil(1.1, .5, (.5, .3, 0), ROSA, nome='Flor', col=False, sombra=False)
    with g('Caminhos'):
        for nome, (pts, larg) in L.CAMINHOS.items():
            with g(nome):
                for p, q in zip(pts, pts[1:]):
                    d = math.dist(p, q); y = olhar(p, q); m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
                    b((larg, 1, d), (m[0], -.36, m[1]), '#ffe0a0', (0, y, 0), nome='Areia', sombra=False)
                for p in pts[1:-1]: cil(larg, 1, (p[0], -.362, p[1]), '#ffe0a0', nome='Areia', sombra=False)
                ls = LineString(pts); s = 3.0
                while s < ls.length - 2:
                    p, q = ls.interpolate(s - .1), ls.interpolate(s + .1); y = olhar((p.x, p.y), (q.x, q.y)); t = math.radians(y); par = int(s / 5) % 2
                    for u in ((-larg * .2, larg * .24) if par else (-larg * .27, larg * .17)):
                        b((larg * R.uniform(.34, .42), 1, R.uniform(3.2, 4.0)), (p.x + math.cos(t) * u, -.2, p.y - math.sin(t) * u), tom('#fff4d6', R.uniform(-.09, 0)), (0, y + R.uniform(-5, 5), 0), nome='Laje', sombra=False)
                    s += 5
OCUP = [(x, z, r) for x, z, r in (L.PRACA, L.TREINO, L.OVOS, L.LOJA)]       # (x, z, raio) reservados

# ------------------------------------------------------------ SPAWN
with g('Spawn'):
    with g('Praca'):
        cil(64, 1, (0, -.28, 0), PEDRA, nome='Borda', sombra=False)
        A = anel(16, 30.4, .36); leque(A, (0, .36, 0), lambda m, i: '#ffe9bd' if i % 2 else '#ffd38f', (0, 1, 0), t=.8, nome='Piso', sombra=False)
        cil(37, 1, (0, 0, 0), '#ff9f6b', nome='Anel', sombra=False); cil(34, 1, (0, .1, 0), '#fff0cf', nome='Anel', sombra=False)
    with g('Marco', (0, 0, -3)):
        with g('Fonte'):
            cil(21, 2, (0, .9, 0), PEDRA2, nome='Bacia'); cil(19, .3, (0, 2.0, 0), '#35b9ff', nome='Agua', sombra=False)
            for i in range(12):
                a = i * math.pi / 6; b((5.6, 1.1 + .16 * (i % 2), 1.5), (math.cos(a) * 9.9, 2.2, math.sin(a) * 9.9), PEDRA if i % 2 else BRANCO, (0, 90 - math.degrees(a), 0), nome='BordaDaBacia')
        with g('Pedestal'):
            for i, (r0, r1, y0, y1, c_) in enumerate(((5.2, 4.3, 1.8, 5, PEDRA2), (3.4, 2.7, 5, 15, '#8b5cf6'), (3.2, 6.0, 15, 18, OURO))):
                faixa(anel(8, r0, y0, .39), anel(8, r1, y1, .39), (lambda c_: lambda m, i: tom(c_, .12 if i % 2 else -.04))(c_), (0, (y0 + y1) / 2, 0), t=.8, nome='Pedestal')
            cil(9, .8, (0, 5.2, 0), OURO, nome='Aro'); cil(11, .6, (0, 18, 0), OURO2, nome='Aro')
        with g('*MoedaGigante', (0, 32.5, 0)): moeda(29, 3.6, estrela=False); cilz(20, 4.7, (0, 0, 0), '#ffdf5e', nome='Miolo')
        for i in range(12):                                                        # serrilhado da moeda
            a = i * math.pi / 6; b((2.2, 1.2, 4.4), (math.cos(a) * 14.4, 32.5 + math.sin(a) * 14.4, 0), OURO, (0, 0, math.degrees(a) + 90), nome='Serrilha')
        for lado, yaw in (('Sul', 180), ('Norte', 0)):
            with g('Cursor' + lado, (0, 0, 3.6 if yaw else -3.6), yaw):
                with g(None, (1.0, 33, 0)): cursor(.8, 2.4)
                for a in (75, 110, 145, 180, 40, 5):
                    t = math.radians(a); b((1, 3.2, .8), (1.0 + math.cos(t) * 4.2, 33.4 + math.sin(t) * 4.2, .2), '#ffffff', (0, 0, a - 90), mat='neon', nome='RaioDoClique', sombra=False)
    for i, a in enumerate((-33, -11, 11, 33)):
        t = math.radians(a); x, z = math.sin(t) * 23, math.cos(t) * 23
        with g(None, (x, 0, z), 0): peca('bloco', (7, .5, 7), (0, .5, 0), '#5ad1ff', nome=f'SpawnLocation{i + 1}', classe='SpawnLocation', sombra=False); b((7.8, .4, 7.8), (0, .42, 0), BRANCO, nome='Moldura', sombra=False)
    livres = (77, 112, 248, 295, 345, 12)
    cores = ('#ff7a59', '#5ad1ff', '#c77dff', '#ffd23f', '#ff4f8b', '#5ad1ff', '#ff7a59', '#c77dff')
    for i, a in enumerate(livres):
        t = math.radians(a); x, z = math.sin(t) * 28.4, -math.cos(t) * 28.4
        with g(f'Vaso{i + 1}', (x, .2, z)): vaso(R, cores[i])
    for i, a in enumerate((70, 160, 200, 256, 283, 21)):
        t = math.radians(a)
        with g(f'Poste{i + 1}', (math.sin(t) * 31, 0, -math.cos(t) * 31)): poste()
    for i, a in enumerate((125, 235, 311, 329)):
        t = math.radians(a); x, z = math.sin(t) * 27, -math.cos(t) * 27
        with g(f'Banco{i + 1}', (x, .3, z), olhar((x, z), (0, 0))): banco()

# ------------------------------------------------------------ TREINO
tx, tz, tr_ = L.TREINO
with g('Treino', (tx, 0, tz)):
    with g('Piso'):
        cil(62, 1, (0, -.3, 0), BRANCO, nome='Borda', sombra=False); cil(59, 1, (0, -.16, 0), '#ff8b6b', nome='Piso', sombra=False)
        cil(40, 1, (0, -.02, 0), '#ffb08f', nome='Anel', sombra=False); cil(36, 1, (0, .12, 0), '#ffd9c2', nome='Anel', sombra=False)
    with g('BotaoGigante'):
        cil(18, 1.2, (0, 1, 0), PEDRA2, nome='Base'); cil(16.4, 1.4, (0, 2.1, 0), BRANCO, nome='Base'); cil(13.4, 2, (0, 3.4, 0), TINTA, nome='Corpo'); cil(14.2, .8, (0, 4.4, 0), OURO, nome='Aro')
        cil(12, 2.6, (0, 5.6, 0), '#ff3b4e', nome='Botao', click=26, tags=('BotaoTreino',), attrs=dict(Moedas=1)); cil(9, .4, (0, 7, 0), '#ff6b78', nome='Brilho', sombra=False, col=False)
        with g('*CursorFlutuante', (3, 19, 0), olhar((0, 0), (1, 0))): cursor(.62, 1.8, col=False)
    cs = ('#ffe14d', '#5ad1ff', '#59e06b', '#ff5da2', '#b388ff', '#ff9f1a')
    for i in range(12):
        a = i * math.pi / 6 + math.pi / 12; 
        with g(f'Estacao{i + 1:02d}', (math.cos(a) * 23, .2, math.sin(a) * 23)): estacao(i, cs[i % 6])
    with g('Entrada', (29.5, 0, -.5), olhar((0, 0), (1, 0))): arco('TREINO', '#ff5a3c', 19)
    for i, a in enumerate((60, 120, 180, 240, 300)):
        t = math.radians(a)
        with g(f'PilhaDeMoedas{i + 1}', (math.cos(t) * 28.6, .3, math.sin(t) * 28.6)):
            for q in range(3):
                with g(None, (math.cos(q * 2.1) * 1.6, 0, math.sin(q * 2.1) * 1.4)):
                    h = (5, 3, 4)[q]
                    for e in range(h): cil(1.9, .45, (.12 * math.sin(e * 2), .24 + e * .46, .12 * math.cos(e * 2)), OURO if e % 2 else OURO2, nome='Moeda', sombra=False)

# ------------------------------------------------------------ LOJA
lx, lz, _ = L.LOJA
with g('Loja', (lx, 0, lz), olhar((lx, lz), (30, -20))):
    cil(37, 1, (0, -.32, 0), BRANCO, nome='Borda', sombra=False); cil(35, 1, (0, -.18, 0), '#ffb3cf', nome='Piso', sombra=False)
    with g('Barraca', (0, 0, 3)): loja()
    for s in (-1, 1):
        with g('Vaso' + 'ED'[s > 0], (s * 13, .2, -9)): vaso(R, '#ffd23f')

# ------------------------------------------------------------ REBIRTH
ax_, az, ar = L.ALTAR; E_ = L.ESCADA
with g('Rebirth'):
    with g('Escadaria'):
        n = L.ALTO; dz = (E_['z0'] - E_['z1']) / n
        for i in range(n):
            top = i + 1; z0 = E_['z0'] - dz * i; alt = min(top + .5, 4.5)
            b((E_['larg'], alt, dz + .5), (E_['x'], top - alt / 2, z0 - dz / 2 - .25), '#efe9fb' if i % 2 else '#d9cff0', nome='Degrau', sombra=False)
        for s in (-1, 1):                                                      # muretas: rampa de uma cunha + base
            x = E_['x'] + s * (E_['larg'] / 2 + .9); Lz = E_['z0'] - E_['z1'] + 1
            w((1.8, L.ALTO, Lz), (x, L.ALTO / 2 + 1.2, (E_['z0'] + E_['z1']) / 2), '#8b5cf6', (0, 180, 0), nome='Mureta'); b((1.8, 1.8, Lz), (x, .3, (E_['z0'] + E_['z1']) / 2), '#7446dd', nome='Mureta')
            for z, y in ((E_['z0'] + 1.1, 0), (E_['z1'] - 1.2, L.ALTO)):
                with g('Pilar', (x + s * .2, y, z)): b((2.8, 5, 2.8), (0, 2.2, 0), PEDRA2, nome='Pilar'); b((3.4, .7, 3.4), (0, 4.9, 0), OURO, nome='Aro'); 
                with g('Cristal', (x + s * .2, y + 5, z)): cristal(R, .95, 3, '#c77dff', n=5)
        with g('Entrada', (E_['x'], 0, E_['z0'] + 3.4), 180): arco('REBIRTH', '#8b5cf6', 19.5)
    with g('Altar', (ax_, L.ALTO, az)):
        for i, (d, c_) in enumerate(((38, PEDRA2), (32, '#e6dcfb'), (25, '#b794ff'), (17, '#fff0cf'))): cil(d, 1.6, (0, -.2 + i * .9, 0), c_, nome='Degrau')
        for i in range(8):
            a = math.pi / 8 + i * math.pi / 4
            if i in (1, 2): continue                                                 # frente livre
            with g(f'Obelisco{i + 1}', (math.cos(a) * 14.4, .9, math.sin(a) * 14.4)): b((2.6, 5.5, 2.6), (0, 2.5, 0), PEDRA, (0, -math.degrees(a), 0), nome='Pilar'); b((3.2, .8, 3.2), (0, 5.4, 0), OURO, (0, -math.degrees(a), 0), nome='Aro')
            with g(f'Obelisco{i + 1}', (math.cos(a) * 14.4, 6.6, math.sin(a) * 14.4)): cristal(R, 1.2, 4.4, '#c77dff' if i % 2 else '#5ad1ff')
        with g('AnelDeRenascer', (0, 15.5, 6 - 11)):
            for i in range(16):
                a = i * math.pi / 8; b((4.6, 2.2, 2.4 + .3 * (i % 2)), (math.cos(a) * 10.6, math.sin(a) * 10.6, 0), OURO if i % 2 else OURO2, (0, 0, math.degrees(a) + 90), nome='Anel')
            cilz(20, .5, (0, 0, 0), '#c77dff', nome='Portal', tr=.35, mat='neon', col=False, sombra=False); cilz(14, .7, (0, 0, 0), '#efd9ff', nome='Portal', tr=.45, mat='neon', col=False, sombra=False)
            for s in (-1, 1): b((3, 9, 3), (s * 7.6, -10, 0), PEDRA2, (0, 0, s * 14), nome='Suporte')
        with g('*CristalFlutuante', (0, 11, 1.5)):
            A = anel(6, 2.9, 0); k = dict(nome='Cristal', t=.12, sombra=False, col=False)
            leque(A, (0, 5.4, 0), lambda m, i: tom('#ff6fd0', .35 if i % 2 else .1), None, **k); leque(A, (0, -4.6, 0), lambda m, i: tom('#ff6fd0', .15 if i % 2 else -.1), None, **k)
        cil(6, .5, (0, 3.5, 1.5), OURO, nome='PontoDeRebirth')

# ------------------------------------------------------------ OVOS
ox, oz, _ = L.OVOS
with g('Ovos', (ox, 0, oz), olhar((ox, oz), (40, 9))):
    with g('Piso'): cil(50, 1, (0, -.3, 0), BRANCO, nome='Borda', sombra=False); cil(47, 1, (0, -.16, 0), '#cf9bff', nome='Piso', sombra=False); cil(30, 1, (0, -.02, 0), '#e6caff', nome='Anel', sombra=False)
    with g('Entrada', (0, 0, -23.6)): arco('OVOS', '#a24dff', 18)
    dados = (('COMUM', -14.5, 1, 7, '#8be36a', '#fff6c9', '#4fb84a'), ('RARO', 0, 6.5, 8.6, '#5ad1ff', '#ffffff', '#2f8fe0'), ('LENDÁRIO', 14.5, 1, 10.2, '#ffc52e', '#ff5da2', '#ff7a1a'))
    for nome, x, z, h, c1, c2, c3 in dados:
        with g('Ovo' + {'LENDÁRIO': 'Lendario'}.get(nome, nome.title()), (x, 0, z), olhar((x, z), (0, -20))):
            with g('Pedestal'):
                cil(10, 1.1, (0, .7, 0), PEDRA2, nome='Base'); cil(8.6, 1.1, (0, 1.7, 0), BRANCO, nome='Base'); cil(7.4, 1.4, (0, 2.9, 0), c3, nome='Base')
                for i in range(9):
                    a = i * 2 * math.pi / 9; b((2.8, 1.0, 1.2), (math.cos(a) * 3.1, 3.9, math.sin(a) * 3.1), '#e8b765' if i % 2 else '#c98f42', (0, 90 - math.degrees(a) + 14, R.uniform(-10, 10)), nome='Ninho', sombra=False)
                b((6.8, 2.2, .7), (0, 2.6, -4.75), TINTA, (14, 0, 0), nome='Placa', gui=[leg(nome)])
            with g('*Ovo', (0, 3.7, 0)): ovo(R, h, c1, c2)
    with g('Pets'):
        for i, (x, z, c, t, yy) in enumerate(((-9, 16.5, '#ff9f1a', 'gato', 18), (0, 19, '#d9b38c', 'cachorro', 0), (9, 16.5, '#fff1f7', 'coelho', -18))):
            with g(('PetGato', 'PetCachorro', 'PetCoelho')[i], (x, .3, z), yy):
                cil(5.4, 1, (0, .3, 0), BRANCO, nome='Base'); cil(4.8, .3, (0, .9, 0), ('#ffd23f', '#5ad1ff', '#ff8fc7')[i], nome='Base')
                with g(None, (0, 1, 0)): pet(c, t)

# ------------------------------------------------------------ PORTOES + ilhotas
TEMA = dict(Deserto=dict(t='DESERTO', pil='#f2b957', pil2='#d99236', cor='#ffb52e', chao='#ffd98a', terra='#e0a04e', roc='#c97b3f'),
            Neve=dict(t='NEVE', pil='#bfeaff', pil2='#86c9f2', cor='#4fb8ff', chao='#f7fdff', terra='#bfe3f7', roc='#7fa6cf'),
            Vulcao=dict(t='VULCÃO', pil='#5a4a63', pil2='#3d3147', cor='#ff4b2b', chao='#6b5566', terra='#54424f', roc='#3f3240'))
def ilhota(T, nome):
    A = anel(10, 19, 0, .2, .07, R); k = dict(sombra=False)
    leque(A, (0, 0, 0), lambda m, i: tom(T['chao'], R.uniform(-.06, .06)), (0, 1, 0), t=2.5, nome='Chao')
    B0 = [(x, -2.4, z) for x, y, z in A]; B1 = [(x * .8, -9 + R.uniform(-1.5, 1.5), z * .8) for x, y, z in A]
    faixa(B0, B1, lambda m, i: tom(T['terra'], R.uniform(-.1, .1)), (0, 4, 0), nome='Penhasco', t=1.5, **k); leque(B1, (1, -27, 1), lambda m, i: tom(T['roc'], R.uniform(-.12, .12)), None, nome='Penhasco', t=1.5, **k)
    if nome == 'Deserto':
        for i in range(3):
            s = 13 - i * 4.2; b((s, 3.4, s), (3, 1.6 + i * 3.3, 6), tom('#f0b652', .08 * i), (0, 20, 0), nome='Piramide')
        for y in (0, 90, 180, 270): w((4.6, 3.6, 2.3), (3 - math.sin(math.radians(y + 20)) * 1.15, 11.6, 6 - math.cos(math.radians(y + 20)) * 1.15), OURO, (0, y + 20, 0), nome='Ponta')
        for x, z, h in ((-9, -4, 7), (-6, 9, 5), (11, -7, 6)):
            with g('Cacto', (x, 0, z), R.uniform(0, 360)):
                b((1.7, h, 1.7), (0, h / 2 - .2, 0), '#4db85a', nome='Cacto')
                for s, q in ((-1, .45), (1, .62)): b((1.6, 1.1, 1.1), (s * 1.4, h * q, 0), '#4db85a', nome='Cacto'); b((1.1, 2.4, 1.1), (s * 2.3, h * q + .8, 0), '#5fcb69', nome='Cacto')
                ball(.9, (0, h, 0), ROSA, nome='Flor', col=False)
    elif nome == 'Neve':
        for x, z, s in ((-9, 4, .95), (9, 8, 1.15)):
            with g('Pinheiro', (x, 0, z)): pinheiro(R, s, '#5fc3b0', True)
        with g('BonecoDeNeve', (2, 0, 1)):
            ball(5, (0, 2, 0), BRANCO, nome='Neve'); ball(3.7, (0, 5.4, 0), BRANCO, nome='Neve'); ball(2.8, (0, 8, 0), BRANCO, nome='Neve')
            w((.4, .4, 1.6), (0, 8, -1.9), '#ff8a2b', nome='Nariz'); cil(2.9, .3, (0, 9.2, 0), TINTA, nome='Chapeu'); cil(1.9, 1.6, (0, 10, 0), TINTA, nome='Chapeu')
            for x in (-.5, .5): ball(.4, (x, 8.5, -1.25), TINTA, nome='Olho')
            cil(3.1, .6, (0, 6.95, 0), '#ff3b4e', nome='Cachecol')
        with g('Gelo', (-10, 0, -5)): cristal(R, 1.8, 6, '#86dcff')
    else:
        with g('Vulcao', (1, 0, 5)):
            faixa(anel(7, 10.5, -.4, 0, .06, R), anel(7, 3.8, 13, .2), lambda m, i: '#ff5a2b' if i == 5 else tom('#54414f', R.uniform(-.12, .1)), (0, 5, 0), nome='Vulcao', t=.8)
            cil(6.6, .8, (0, 12.4, 0), '#ff6a1f', mat='neon', nome='Lava')
            for q in range(4): ball(2.4 + q * .9, (q * 1.1, 16 + q * 3.2, -q * .5), tom('#6b6070', q * .16), nome='Fumaca', col=False, sombra=False, tr=.15)
        for x, z, d in ((-10, -5, 6), (10, -8, 4.5)): cil(d, .5, (x, .02, z), '#ff6a1f', mat='neon', nome='Lava')
        for x, z in ((-13, 6), (13, 2)):
            with g('Rocha', (x, 0, z)): rocha(R, 2.6, '#54414f', 1.2)
def portao(nome):
    T = TEMA[nome]
    for x in (-9.5, 9.5):
        b((5, 1.6, 5), (x, .6, 0), T['pil2'], nome='Base'); b((4.2, 1, 4.2), (x, 1.8, 0), T['pil'], nome='Base')
        b((3.2, 15, 3.2), (x, 9, 0), T['pil'], nome='Pilar'); b((3.7, 1, 3.7), (x, 6.5, 0), T['pil2'], nome='Faixa'); b((3.7, 1, 3.7), (x, 11.5, 0), T['pil2'], nome='Faixa')
        b((4.6, 1.4, 4.6), (x, 16.6, 0), T['pil2'], nome='Capitel')
    b((24.5, 2.6, 3.6), (0, 18.4, 0), T['pil'], nome='Viga'); b((25.6, 1, 4.4), (0, 20, 0), T['pil2'], nome='Viga')
    b((17, 5, 1.4), (0, 23, 0), TINTA, nome='Moldura'); b((16, 4, 1.9), (0, 23, 0), T['cor'], nome='Placa', gui=[leg(T['t']), leg(T['t'], face='Back')])
    if nome == 'Deserto':
        for x in (-9.5, 9.5):
            for y in (0, 180): w((3.6, 2.6, 1.8), (x, 21.8, -.9 if y == 0 else .9), OURO, (0, y, 0), nome='Ponta')
    elif nome == 'Neve':
        for x in (-9.5, 9.5): b((4.6, 1.1, 4.6), (x, 21, 0), BRANCO, (0, 0, 4), nome='Neve'); 
        for x in (-6.5, -4.2, 4.6, 6.8): w((.9, 2.2, .8), (x, 16.2, -.6), '#e3f7ff', (180, 0, 0), nome='Gelo', col=False)
        for x in (-9.5, 9.5):
            with g('Cristal', (x, 21.3, 0)): cristal(R, 1.1, 3.6, '#86dcff')
    else:
        for x in (-9.5, 9.5):
            for y in (4, 9, 14): b((.5, 3, 3.4), (x + .6 * (1 if y == 9 else -1), y, 0), '#ff6a1f', (0, 0, 18 if y == 9 else -18), mat='neon', nome='Lava', col=False)
            b((2.6, 1.6, 2.6), (x, 21.2, 0), '#ff6a1f', mat='neon', nome='Lava')
    with g('Bloqueio'):                                                         # apagar esta pasta abre a zona
        b((15.8, 16, .8), (0, 8.6, 0), T['cor'], nome='Barreira', tr=.45, sombra=False)
        for x in (-5.4, -1.8, 1.8, 5.4): b((.5, 16, 1.1), (x, 8.6, 0), BRANCO, nome='Grade', tr=.3, sombra=False)
        with g('Cadeado', (0, 8, -1.1)):
            b((5, 4.2, 1.2), (0, 0, 0), OURO, nome='Corpo'); b((5.4, .7, 1.4), (0, 1.9, 0), OURO2, nome='Corpo'); cilz(1.4, .3, (0, .2, -.65), TINTA, nome='Fechadura'); b((.6, 1.5, .3), (0, -.6, -.65), TINTA, nome='Fechadura')
            for x in (-1.5, 1.5): b((.7, 2.2, .7), (x, 3.1, 0), '#e6e2f2', nome='Argola')
            b((3.7, .7, .7), (0, 4.4, 0), '#e6e2f2', nome='Argola')
        b((8.4, 1.9, .5), (0, 3.6, -1.1), TINTA, nome='EmBreve', gui=[leg('EM BREVE', '#ffe14d')])
    with g('Ponte'):
        for i in range(16): b((13, .8, 2.25), (0, -.18 + .02 * (i % 2), 2.3 + i * 2.4), MAD3 if i % 2 else MAD, (0, R.uniform(-1.5, 1.5), 0), nome='Tabua', sombra=False)
        for x in (-5.5, 5.5): b((.9, .9, 40), (x, -1, 21), MAD2, nome='Viga', sombra=False)
        for x in (-6.8, 6.8):
            for z in (8, 16, 24, 32, 39): b((.8, 4.4, .8), (x, 1.6, z), MAD2, nome='Poste')
            for z in (12, 20, 28, 35.5): b((.35, .35, 8), (x, 3.2, z), '#f4dfb4', nome='Corda', sombra=False, col=False)
            b((.6, 34, 38), (x + (.9 if x > 0 else -.9), 16, 20), BRANCO, nome='ParedeInvisivel', tr=1.0, sombra=False)
    with g('Ilha' + nome, (0, 0, 57)): ilhota(T, nome)
CAM_PORT = {}
with g('Portoes'):
    for nome, (x, z) in L.PORTOES.items():
        with g('Portao' + nome, (x, 0, z), olhar((x, z), (0, 0))): portao(nome)
        OCUP.append((x, z, 13))

# ------------------------------------------------------------ NATUREZA (espalhada fora de caminhos, água e áreas)
CAM = unary_union([LineString(p).buffer(w_ / 2) for p, w_ in L.CAMINHOS.values()]); ESC = Polygon([(16, -36), (36, -36), (36, -78), (16, -78)])
OMB = unary_union([Polygon(L.OMBRO_L), Polygon(L.OMBRO_O)]); usados = []
def livre(x, z, r, onde='baixo'):
    p = Point(x, z)
    if onde == 'baixo':
        if not ILHA.buffer(-r * .55 - 2).contains(p) or PLATO.buffer(r * .75 + 2.5).contains(p) or OMB.buffer(r * .75 + 2).contains(p) or AGUA.distance(p) < r * .4 + 1: return False
        if any(math.hypot(x - a, z - c_) < q + r * .75 for a, c_, q in OCUP): return False
        if r > 3 and VISTA.distance(p) < r: return False
        if CAM.distance(p) < r * .7 + .8 or ESC.distance(p) < r + 1: return False
    elif onde == 'alto':
        if not PLATO.buffer(-r * .5 - 1).contains(p) or AG2.distance(p) < r * .4 + 1 or math.hypot(x - ax_, z - az) < ar + r * .8 or ESC.distance(p) < r + 3: return False
    else:
        if not OMB.buffer(-r * .3 - .8).contains(p) or PLATO.buffer(2).distance(p) < r * .45 or ESC.distance(p) < r * .8: return False
    return all(math.hypot(x - a, z - c_) > (r + q) * .8 for a, c_, q in usados)
VISTA = Polygon([(-6, -24), (-26, -20), (-52, -34), (-48, -56), (-14, -56)])      # vista da praça para a cachoeira: só plantas baixas
cont = {}
def ctx(f):
    with g(None, (R.uniform(-1.6, 1.6), 0, R.uniform(-1.6, 1.6))): f()
def por(nome, r, f, qtd, onde='baixo', area=None, tent=900):
    y = dict(baixo=0, alto=L.ALTO, ombro=L.ALTO_OMBRO)[onde]; bb = area or (ILHA.bounds if onde == 'baixo' else PLATO.bounds if onde == 'alto' else OMB.bounds); feitos = 0
    for _ in range(tent):
        if feitos >= qtd: break
        x, z = R.uniform(bb[0], bb[2]), R.uniform(bb[1], bb[3])
        if not livre(x, z, r, onde): continue
        usados.append((x, z, r)); feitos += 1; cont[nome] = cont.get(nome, 0) + 1
        with g(f'{nome}{cont[nome]:02d}', (x, y, z), R.uniform(0, 360)): f()
    return feitos
with g('Natureza'):
    with g('Arvores'):
        por('Arvore', 5.6, lambda: arvore(R, R.uniform(.95, 1.2)), 16); por('ArvoreRosa', 5.6, lambda: arvore(R, R.uniform(.9, 1.1), ROSA), 5)
        por('Pinheiro', 4.6, lambda: pinheiro(R, R.uniform(1.0, 1.35)), 12); por('Pinheiro', 3.8, lambda: pinheiro(R, R.uniform(.9, 1.1)), 5, 'alto'); por('ArvoreRosa', 4.4, lambda: arvore(R, .8, ROSA), 2, 'alto')
        por('Pinheiro', 3.4, lambda: pinheiro(R, R.uniform(.75, .95)), 4, 'ombro')
    with g('Rochas'):
        por('Rocha', 3.0, lambda: rocha(R, R.uniform(2.2, 3.5)), 9); por('Rocha', 2.4, lambda: rocha(R, 2.2), 3, 'alto')
        ext = AGUA.exterior; q = 2; i = 0
        while q < ext.length:                                                       # margem do lago
            p = ext.interpolate(q); q += R.uniform(4.5, 7.5)
            if PLATO.distance(p) < 2 or ILHA.exterior.distance(p) < 1.5: continue
            i += 1
            with g(f'Margem{i:02d}', (p.x, 0, p.y)): pedrinha(R, R.uniform(1.1, 2.1), '#b3a6d1')
        for i, (x, z) in enumerate((L.LABIO[0], L.LABIO[1])):
            with g(f'RochaCachoeira{i + 1}', (x + (-1.6 if i == 0 else 1.4), L.ALTO - .4, z - .4)): rocha(R, 2.4, '#b3a6d1', .9)
        por('Pedrinha', 1.2, lambda: pedrinha(R, R.uniform(.7, 1.3)), 18)
    with g('Arbustos'): por('Arbusto', 2.5, lambda: arbusto(R, R.uniform(.8, 1.15)), 11); por('Arbusto', 2, lambda: arbusto(R, .8), 2, 'alto')
    with g('Flores'):
        por('Flores', 1.6, lambda: [ctx(lambda: flor(R)) for _ in range(2)], 28); por('Flores', 1.4, lambda: [ctx(lambda: flor(R)) for _ in range(2)], 4, 'alto')
        por('Capim', 1.0, lambda: capim(R), 45)
with g('Nuvens'):
    for i, (x, y, z, s) in enumerate(((-150, 58, -120, 1.3), (-60, 74, -190, 1.6), (90, 66, -175, 1.5), (175, 52, -60, 1.2), (180, 60, 70, 1.3), (-185, 60, 20, 1.4), (-165, -30, -60, 1.6), (150, -34, -110, 1.7),
                                       (175, -30, 40, 1.5), (-150, -36, 90, 1.6), (60, -62, 175, 1.6), (-60, -66, 180, 1.5), (-20, -40, -185, 1.6))):
        with g(f'Nuvem{i + 1:02d}', (x, y, z), R.uniform(-30, 30)):
            for dx, dy, dz, d in ((0, 0, 0, 19), (-13, -3, 2, 13), (13, -2.4, -1, 15), (23, -4.6, 1, 9)): ball(d * s, (dx * s, dy * s, dz * s), '#ffffff', nome='Nuvem', col=False, sombra=False)
os.makedirs('build', exist_ok=True); json.dump(PARTS, open('build/pecas.json', 'w'))
from collections import Counter
print('TOTAL', len(PARTS), Counter(p['caminho'][0] for p in PARTS)); print(cont); print(Counter('/'.join(p['caminho'][:2]) for p in PARTS).most_common(14))
