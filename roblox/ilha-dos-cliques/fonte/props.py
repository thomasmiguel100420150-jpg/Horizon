"""Objetos do mapa. Origem = centro da base, frente = -Z."""
import math, random
import numpy as np
from pecas import *
TINTA = '#2b2350'; OURO = '#ffc52e'; OURO2 = '#ff9f1a'; BRANCO = '#ffffff'; PEDRA = '#c9c3dc'; PEDRA2 = '#a79fc4'; ROCHA = '#8f84b0'
MAD = '#b8743f'; MAD2 = '#8f5530'; MAD3 = '#d99a5b'; GRAMA = '#7ed64b'; CREME = '#ffe9bd'
FOLHAS = ['#4fbf4a', '#62cf4d', '#3fae58', '#86d93f']; ROSA = '#ff8fc7'
CURSOR = [(0, 0), (0, -17), (4, -13.3), (6.7, -19.4), (9.4, -18.2), (6.8, -12.2), (12.2, -12.2)]
def leg(t, cor=BRANCO, borda=TINTA, face='Front', esp=4): return dict(t=t, cor=cor, borda=borda, face=face, esp=esp)

def cursor(s, esp, cor=BRANCO, borda=TINTA, **k):
    from shapely.geometry import Polygon
    P = [(-x * s, y * s) for x, y in CURSOR]                       # espelhado: visto de -Z aponta para cima e para a esquerda
    fora = list(Polygon(P).buffer(.95 * s, join_style='mitre', mitre_limit=1.6).exterior.coords)[:-1]
    prisma(fora, -esp * .36, esp * .36, borda, nome='Contorno', **k); prisma(P, -esp / 2, esp / 2, cor, nome='Seta', **k)

def moeda(d, esp, face=OURO, aro=OURO2, estrela=True, **k):
    cilz(d, esp, (0, 0, 0), aro, nome='Aro', **k); cilz(d * .84, esp * 1.18, (0, 0, 0), face, nome='Face', **k)
    if estrela:
        pts = [(math.sin(i * math.pi / 5) * d * (.3 if i % 2 == 0 else .135), math.cos(i * math.pi / 5) * d * (.3 if i % 2 == 0 else .135)) for i in range(10)]
        prisma(pts, -esp * .72, esp * .72, '#fff0a0', nome='Estrela', **k)

def arvore(rnd, s=1.0, cor=None):
    cor = cor or rnd.choice(FOLHAS); n = 5; h = 6.2 * s; r = 5.4 * s
    b((1.7 * s, h + 2, 1.7 * s), (0, h / 2 - .2, 0), MAD, (0, rnd.uniform(0, 90), 0), nome='Tronco')
    def copa(cx, cy, cz, r, alt, c):
        f = rnd.uniform(0, 6); A = [(x + cx, y, z + cz) for x, y, z in anel(n, r, cy, f, .08, rnd, .3)]
        B = [(x + cx, y, z + cz) for x, y, z in anel(n, r * .72, cy + alt * .62, f + .5, .06, rnd, .25)]
        k = dict(col=False, nome='Folhas', t=.5)
        faixa(A, B, lambda m, i: tom(c, rnd.uniform(-.09, .09)), (cx, cy + alt * .2, cz), **k)
        leque(B, (cx + rnd.uniform(-.4, .4), cy + alt, cz), lambda m, i: tom(c, rnd.uniform(.08, .24)), (0, 1, 0), **k)
        cil(r * 1.38, .5, (cx, cy + .25, cz), tom(c, -.28), col=False, nome='Folhas', sombra=False)
    copa(0, h, 0, r, 6.4 * s, cor)
def pinheiro(rnd, s=1.0, cor=None, neve=False):
    cor = cor or rnd.choice(['#2fa36b', '#38b06a', '#279463']); b((1.5 * s, 5 * s, 1.5 * s), (0, 1.6 * s, 0), MAD2, nome='Tronco')
    y = 3.4 * s; r = 5.0 * s; f = rnd.uniform(0, 6)
    for k in range(3):
        A = anel(5, r, y, f + k * .63, .05, rnd); alt = r * 1.25
        leque(A, (0, y + alt, 0), lambda m, i: tom(BRANCO if neve and k == 2 else cor, rnd.uniform(-.1, .1) + (.05 * k if not neve else 0)), None, t=.4, col=False, nome='Folhas')
        cil(r * 1.36, .4, (0, y + .2, 0), tom(cor, -.3), col=False, nome='Folhas', sombra=False)
        y += alt * .48; r *= .78
def rocha(rnd, s=2.0, cor=ROCHA, alt=.8):
    f = rnd.uniform(0, 6); A = anel(5, s, -.4, f, .18, rnd); B = anel(5, s * .62, s * alt, f + .4, .15, rnd, s * .14)
    faixa(A, B, lambda m, i: tom(cor, rnd.uniform(-.12, .1)), (0, 0, 0), t=.5, nome='Rocha'); leque(B, (0, s * alt * 1.12, 0), lambda m, i: tom(cor, .22), (0, 1, 0), t=.5, nome='Rocha')
def pedrinha(rnd, s=1.0, cor=ROCHA):
    b((s * 1.6, s, s * 1.3), (0, s * .3, 0), tom(cor, rnd.uniform(-.05, .15)), (rnd.uniform(-14, 14), rnd.uniform(0, 180), rnd.uniform(-14, 14)), nome='Pedrinha', col=False)
    b((s * 1.15, s * .9, s * 1.5), (s * .1, s * .42, 0), tom(cor, rnd.uniform(.05, .2)), (rnd.uniform(-20, 20), rnd.uniform(30, 60), rnd.uniform(-20, 20)), nome='Pedrinha', col=False)
def arbusto(rnd, s=1.0, cor=None):
    cor = cor or rnd.choice(FOLHAS); f = rnd.uniform(0, 6); A = anel(5, 2.3 * s, -.2, f, .1, rnd); B = anel(5, 1.6 * s, 1.5 * s, f + .6, .1, rnd)
    k = dict(col=False, nome='Folhas', t=.4, sombra=False)
    faixa(A, B, lambda m, i: tom(cor, rnd.uniform(-.1, .06)), (0, 0, 0), **k); leque(B, (0, 2.2 * s, 0), lambda m, i: tom(cor, .18), (0, 1, 0), **k)
def flor(rnd):
    c = rnd.choice(['#ff6fb5', '#ffd23f', '#ffffff', '#ff7a59', '#b388ff']); h = rnd.uniform(1, 1.7); k = dict(col=False, sombra=False)
    b((.22, h, .22), (0, h / 2, 0), '#3fae58', nome='Caule', **k); cil(1.3, .25, (0, h, 0), c, nome='Petalas', **k); cil(.5, .4, (0, h + .05, 0), OURO2 if c != '#ffd23f' else BRANCO, nome='Miolo', **k)
def capim(rnd):
    for q in range(2): w((.35, rnd.uniform(1, 1.7), .9), (rnd.uniform(-.5, .5), .5, rnd.uniform(-.5, .5)), tom('#5cc043', rnd.uniform(-.05, .15)), (0, rnd.uniform(0, 360), 0), nome='Capim', col=False, sombra=False)
def cristal(rnd, r, h, cor, col=True, mat='smooth', n=5):
    f = rnd.uniform(0, 6); A = anel(n, r * .8, -.3, f); B = anel(n, r, h * .62, f); k = dict(col=col, mat=mat, nome='Cristal', t=.12, sombra=False)
    for i in range(n):                                               # faces retas: 1 bloco por lado sairia torto; usa triângulos
        j = (i + 1) % n; c = tom(cor, rnd.uniform(-.1, .2)); m = np.mean([A[i], A[j], B[i]], axis=0); tri(A[i], A[j], B[i], m * (1, 0, 1), c, **k); tri(A[j], B[j], B[i], m * (1, 0, 1), c, **k)
    leque(B, (0, h, 0), lambda m, i: tom(cor, rnd.uniform(.1, .45)), None, **k)
def poste():
    cil(2.4, .9, (0, .45, 0), PEDRA2, nome='Base'); cil(1.7, .7, (0, 1.2, 0), PEDRA, nome='Base'); b((.8, 8.6, .8), (0, 5.2, 0), TINTA, nome='Haste')
    b((2.2, .4, 2.2), (0, 9.5, 0), OURO, nome='Aro'); b((1.7, 2.1, 1.7), (0, 10.7, 0), '#fff3b0', mat='neon', nome='Luz')
    for y in (0, 90, 180, 270): w((2.6, 1.2, 1.3), (-math.sin(math.radians(y)) * .65, 12.3, -math.cos(math.radians(y)) * .65), TINTA, (0, y, 0), nome='Telhado')
    ball(.8, (0, 13, 0), OURO, nome='Ponta')
def banco():
    for x in (-2.6, 2.6): b((.7, 1.5, 2), (x, .7, 0), PEDRA2, nome='Pe')
    for k in range(3): b((7, .35, .62), (0, 1.6, -.72 + k * .72), MAD3 if k % 2 else MAD, nome='Assento')
    for k in range(2): b((7, .75, .3), (0, 2.5 + k * .9, 1.15 + k * .16), MAD3 if k else MAD, (10, 0, 0), nome='Encosto')
    for x in (-2.6, 2.6): b((.45, 2.6, .4), (x, 2.3, 1.35), MAD2, (10, 0, 0), nome='Encosto')
def vaso(rnd, cor):
    cil(4.6, 1.5, (0, .7, 0), cor, nome='Vaso'); cil(5.1, .5, (0, 1.6, 0), BRANCO, nome='Borda'); cil(4.3, .2, (0, 1.82, 0), MAD2, nome='Terra')
    with g(None, (0, 1.8, 0)): arbusto(rnd, .78)
    for a in range(4):
        with g(None, (1.75 * math.cos(a * 1.57 + .5), 1.7, 1.75 * math.sin(a * 1.57 + .5))): flor(rnd)
def barril(cor=MAD):
    cil(2.7, 3.2, (0, 1.6, 0), cor, nome='Barril')
    for y in (.5, 2.7): cil(2.9, .35, (0, y, 0), TINTA, nome='Aro')
def pocao(cor):
    k = dict(col=False, sombra=False); ball(1.4, (0, .7, 0), cor, nome='Pocao', **k); cil(.55, .8, (0, 1.5, 0), '#e8fbff', nome='Gargalo', **k); cil(.7, .3, (0, 1.95, 0), MAD, nome='Rolha', **k)
def pilha(n):
    for i in range(n): cil(1.5, .3, (.1 * math.sin(i * 2.1), .16 + i * .32, .1 * math.cos(i * 1.7)), OURO if i % 2 else OURO2, nome='Moeda', col=False, sombra=False)
def presente(c, s=1.5):
    k = dict(col=False, sombra=False); b((s, s, s), (0, s / 2, 0), c, nome='Caixa', **k); b((s + .1, s + .1, .3), (0, s / 2, 0), BRANCO, nome='Fita', **k); b((.3, s + .1, s + .1), (0, s / 2, 0), BRANCO, nome='Fita', **k)

def arco(texto, cor, larg=17, alt=11.5, icone=None):
    """portal de entrada de área com placa dos dois lados"""
    for x in (-larg / 2, larg / 2):
        cil(3.6, 1.4, (x, .6, 0), PEDRA2, nome='Base'); cil(2.9, .8, (x, 1.6, 0), PEDRA, nome='Base')
        b((1.6, alt, 1.6), (x, alt / 2 + 1, 0), MAD, nome='Pilar'); b((2.1, .6, 2.1), (x, alt * .55, 0), cor, nome='Faixa'); b((2.4, .8, 2.4), (x, alt + 1.6, 0), MAD2, nome='Capitel')
        for y in (0, 180): w((2.4, 1.1, 1.2), (x, alt + 2.5, -.6 if y == 0 else .6), cor, (0, y, 0), nome='Ponta')
    b((larg + 1.4, 1.1, 1.1), (0, alt - .3, 0), MAD2, nome='Viga')
    for sx in (-1, 1): b((.3, 1.2, .3), (sx * larg * .3, alt + .5, 0), TINTA, nome='Corrente')
    b((larg - 3.6, 4.4, 1.0), (0, alt + 2.3, 0), TINTA, nome='Moldura'); b((larg - 4.4, 3.6, 1.3), (0, alt + 2.3, 0), cor, nome='Placa', gui=[leg(texto), leg(texto, face='Back')])
    if icone:
        with g(None, (0, alt + 6.1, 0)): icone()

def boneco(camisa, calca, pele='#ffcf9e', cabelo='#6b3b22'):
    k = dict(nome='Vendedor')
    for x in (-.5, .5): b((.96, 2, 1), (x, 1, 0), calca, **k)
    b((2, 2, 1), (0, 3, 0), camisa, **k); b((1.3, 1.7, .2), (0, 2.8, -.55), BRANCO, **k)
    b((1, 2, 1), (-1.5, 3, 0), pele, **k); b((1, 2, 1), (1.5, 3.55, -.5), pele, (125, 0, 0), **k)
    b((1.35, 1.25, 1.25), (0, 4.65, 0), pele, **k); b((1.42, .5, 1.4), (0, 5.35, .1), cabelo, **k); b((1.6, .35, 1.9), (0, 5.45, -.3), camisa, **k)
    for x in (-.3, .3): b((.2, .36, .1), (x, 4.75, -.65), TINTA, **k)
    b((.5, .12, .1), (0, 4.35, -.65), TINTA, **k)

def loja():
    L, D = 21, 12
    b((L + 5, 1, D + 6), (0, .1, 0), PEDRA2, nome='Piso'); b((L + 3.6, .5, D + 4.6), (0, .6, 0), '#ffd9e6', nome='Piso')
    for k in range(7): b((2.9, 3.6, 2.6), (-8.7 + k * 2.9, 2.6, -3.4), '#ff4f8b' if k % 2 else BRANCO, nome='Balcao')
    b((L + .6, .7, 3.6), (0, 4.7, -3.4), MAD3, nome='Tampo'); b((L + .8, .3, 3.8), (0, 4.3, -3.4), MAD2, nome='Tampo')
    b((L, 11, .8), (0, 6.2, D / 2 - .4), '#ffb3d1', nome='Fundo')
    for x in (-L / 2 + .3, L / 2 - .3):
        b((.8, 11, 5), (x, 6.2, 3.6), '#ff9cc2', nome='Lateral')
        for z in (-D / 2 + .8, D / 2 - .6): b((1.2, 12, 1.2), (x, 6.6, z), MAD, nome='Pilar')
    for y in (6.3, 9.3): b((L - 2, .4, 2), (0, y, D / 2 - 1.8), MAD, nome='Prateleira')
    itens = [lambda: pocao('#ff5da2'), lambda: pilha(4), lambda: presente('#5ad1ff'), lambda: pocao('#59e06b'), lambda: pilha(6), lambda: presente('#ffb02e'), lambda: pocao('#8b5cf6')]
    for j, y in enumerate((6.5, 9.5)):
        for k in range(7):
            with g(None, (-8.1 + k * 2.7, y, D / 2 - 1.9)): itens[(k + j * 3) % 7]()
    for x, f in ((-7.6, 0), (7.8, 5), (4.6, 4)):
        with g(None, (x, 5.05, -3.2)): itens[f]()
    with g('*CursorDourado', (-3.8, 8.2, -3.2)): cursor(.17, .7, OURO, col=False, sombra=False)
    n = 8; lw = (L + 3) / n                                           # toldo listrado
    for k in range(n):
        c = '#ff4f8b' if k % 2 == 0 else BRANCO; x = -(L + 3) / 2 + lw * (k + .5)
        b((lw, .6, 8.6), (x, 13.4, -4.2), c, (-20, 0, 0), nome='Toldo'); b((lw, .6, 7.6), (x, 13.5, 3.5), tom(c, -.05), (18, 0, 0), nome='Toldo')
        cilz(lw * .98, .5, (x, 11.55, -8.2), c, nome='Toldo', col=False)
    b((L + 3.6, .8, 1.2), (0, 14.95, -.1), TINTA, nome='Cumeeira')
    b((15, 5.2, 1), (0, 17.6, -.4), TINTA, nome='Moldura'); b((14, 4.2, 1.4), (0, 17.6, -.4), '#ff4f8b', nome='Placa', gui=[leg('LOJA'), leg('LOJA', face='Back')])
    for s in (-1, 1):
        with g(None, (s * 9.3, 17.6, -.4)): moeda(4.2, .8)
    b((4, 1.5, 3), (1.2, 1.55, .6), MAD2, nome='Estrado')
    with g('*Vendedor', (1.2, 2.3, .4)): boneco('#7c4dff', '#33408f')
    with g(None, (-L / 2 - 3.6, 0, -4)): barril()
    with g(None, (-L / 2 - 3.8, 0, -.4)): barril('#d9863f')
    with g(None, (L / 2 + 3.6, 0, -3.6)): b((3, 3, 3), (0, 1.5, 0), MAD3, (0, 14, 0), nome='Caixote'); b((3.2, .5, 3.2), (0, 3, 0), MAD2, (0, 14, 0), nome='Caixote'); b((3.2, .5, 3.2), (0, .3, 0), MAD2, (0, 14, 0), nome='Caixote')
    with g(None, (L / 2 + 3.6, 3.2, -3.6)): pilha(5)

def ovo(rnd, h, cor, pinta, n=7):
    r = h * .37; k = dict(nome='Ovo', t=.35)
    Rg = [anel(n, r * q, h * y, i * math.pi / n) for i, (q, y) in enumerate([(.55, .03), (.97, .27), (.88, .58), (.5, .86)])]
    for q in range(3): faixa(Rg[q], Rg[q + 1], (lambda q: lambda m, i: (pinta if (q == 1 and rnd.random() < .5) or (q != 1 and i % 3 == q % 2) else tom(cor, rnd.uniform(-.05, .14))))(q), (0, h * .42, 0), **k)
    leque(Rg[3], (0, h, 0), lambda m, i: tom(cor, .25), None, **k)
def pet(cor, tipo, claro=None):
    claro = claro or tom(cor, .55); k = dict(nome='Pet')
    b((2.6, 2, 3), (0, 1.7, .5), cor, **k); b((1.8, 1.2, .3), (0, 1.5, -1.1), claro, **k)
    for x in (-.8, .8):
        for z in (-.5, 1.4): b((.8, 1, .9), (x, .45, z), tom(cor, -.12), **k)
    b((3.2, 2.7, 2.6), (0, 3.6, -1.3), cor, **k); b((1.6, 1.0, .5), (0, 3.0, -2.75), claro, **k); b((.5, .35, .3), (0, 3.35, -3.0), '#ff6f91', **k)
    for x in (-.95, .95): b((.55, .8, .2), (x, 3.95, -2.65), TINTA, **k); b((.22, .28, .1), (x + .1, 4.15, -2.78), BRANCO, sombra=False, **k)
    if tipo == 'gato':
        for x in (-1, 1): w((.9, 1.3, 1), (x, 5.5, -1.3), cor, (0, 90 * x, 0), **k)
        b((.5, 2.6, .5), (0, 3.2, 2.4), cor, (25, 0, 0), **k)
    elif tipo == 'coelho':
        for x in (-.8, .8): b((.8, 2.6, .6), (x, 6.0, -1.2), cor, (0, 0, -8 * x), **k); b((.4, 1.8, .1), (x, 6.0, -1.55), '#ff9cc2', (0, 0, -8 * x), sombra=False, **k)
        b((1, 1, 1), (0, 2.2, 2.3), BRANCO, (30, 30, 0), **k)
    else:
        for x in (-1.75, 1.75): b((.5, 1.9, 1.2), (x, 4.0, -1.2), tom(cor, -.3), (0, 0, 8 * x / 1.75), **k)
        b((.5, 1.7, .5), (0, 3, 2.2), cor, (35, 0, 0), **k)

def estacao(i, cor):
    """pedestal com botão gigante clicável + moeda girando em cima"""
    cil(6, .7, (0, .45, 0), PEDRA2, nome='Base'); cil(5, .8, (0, 1.1, 0), BRANCO, nome='Base'); cil(3.9, 1.5, (0, 2.1, 0), TINTA, nome='Corpo'); cil(4.4, .5, (0, 2.9, 0), OURO, nome='Aro')
    cil(3.5, 1.1, (0, 3.5, 0), cor, nome='Botao', click=14, tags=('BotaoTreino',), attrs=dict(Moedas=1)); 
    with g('*MoedaGirando', (0, 7.6, 0)): moeda(2.8, .5, col=False, sombra=False)
