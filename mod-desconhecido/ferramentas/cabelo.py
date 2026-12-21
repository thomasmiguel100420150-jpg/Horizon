"""Cabelo do avatar: a base pintada igual skin de jogador e, por cima, as mechas em 3D.

Base: a cabeca e pintada aberta, no mesmo desenho da skin do Minecraft: a volta
tem 32 x 8 unidades (lado direito, frente, lado esquerdo, costas) e o topo 8 x 8,
com a borda de baixo encostada na frente. Sai em duas camadas: a de baixo e
pintada direto na pele e a de cima e o "chapeu" da skin, com as pontas recortadas.

Mechas: fitas curvas (Modelo.fita) que usam a mesma pintura e soltam as pontas da cabeca.
"""
import numpy as np
from PIL import Image, ImageFilter

S = 16    # pixels por unidade na textura
SUP = 3   # pinta maior e diminui, pra borda sair lisa
PARTES = 6  # pedacos de cada mecha 3D (mais pedacos = curva mais lisa)


class Tela:
    def __init__(self, larg, alt, brilho, volta=False):
        """larg e alt em unidades (o tamanho final em pixels tem que dar inteiro)."""
        self.larg, self.alt, self.volta = larg, alt, volta
        self.brilho = brilho  # brilho(x, y, desvio): o anel de luz que atravessa o cabelo todo
        self.v = np.zeros((round(alt * S) * SUP, round(larg * S) * SUP))
        self.a = np.zeros_like(self.v)

    def mecha(self, pts, larg, claro=1.0, semente=0):
        """Uma mecha pontuda: pts = 3 pontos (raiz, meio, ponta) em unidades, larg = meia largura."""
        for dx in ((-self.larg, 0, self.larg) if self.volta else (0,)):
            self._mecha(np.array(pts, float) + (dx, 0), larg, claro, semente)

    def _mecha(self, p, larg, claro, semente):
        e = S * SUP
        H, W = self.v.shape
        t = np.linspace(0, 1, 56)
        eixo = ((1 - t) ** 2)[:, None] * p[0] + (2 * t * (1 - t))[:, None] * (2 * p[1] - (p[0] + p[2]) / 2) + (t ** 2)[:, None] * p[2]
        x0, y0 = np.floor((eixo.min(0) - larg - 0.1) * e).astype(int)
        x1, y1 = np.ceil((eixo.max(0) + larg + 0.1) * e).astype(int)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        if x0 >= x1 or y0 >= y1:
            return
        X, Y = np.meshgrid((np.arange(x0, x1) + 0.5) / e, (np.arange(y0, y1) + 0.5) / e)
        tg = np.gradient(eixo, axis=0)
        tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-9
        d2 = (X[..., None] - eixo[:, 0]) ** 2 + (Y[..., None] - eixo[:, 1]) ** 2
        i = d2.argmin(2)
        lado = (tg[i, 0] * (Y - eixo[i, 1]) - tg[i, 1] * (X - eixo[i, 0]))
        # largura: raiz estreita, barriga no primeiro terco e ponta afiada
        perfil = np.interp(t, (0, 0.12, 0.34, 0.6, 0.82, 1), (0.80, 0.94, 1.0, 0.80, 0.42, 0.0)) * larg
        w = perfil[i]
        dentro = (np.abs(lado) <= w) & ~((i == 0) & (d2.min(2) > (0.80 * larg) ** 2))
        s, tt = lado / np.maximum(w, 1e-3), t[i]
        r = np.random.default_rng(semente)
        f1, f2, f3, sobe = *r.uniform(0, 6.28, 3), r.uniform(-1, 1)
        fios = 0.5 * np.sin(s * 9 + f1 + 1.5 * tt) + 0.5 * np.sin(s * 17 + f2 - tt) + 0.35 * np.sin(s * 29 + f3)
        v = 41 + 4.2 * fios + 5.5 * s - 13 * tt ** 3
        v += self.brilho(X, Y, sobe + 0.55 * s + 0.35 * fios) * (1 - 0.55 * np.abs(s) ** 2.5)
        v -= 19 * np.clip((-s - 0.72) / 0.28, 0, 1) ** 1.3 + 9 * np.clip((s - 0.86) / 0.14, 0, 1)
        reg = (slice(y0, y1), slice(x0, x1))
        self.v[reg] = np.where(dentro, np.clip(v * claro, 9, 140), self.v[reg])
        self.a[reg] = np.where(dentro, 1.0, self.a[reg])

    def fundo(self, limite, tom=20):
        """Preenche de escuro tudo que fica acima da linha limite(x), por baixo das mechas."""
        H, W = self.v.shape
        x = (np.arange(W) + 0.5) / (S * SUP)
        y = ((np.arange(H) + 0.5) / (S * SUP))[:, None]
        m = y < np.array([limite(q) for q in x])[None, :]
        self.v[m], self.a[m] = tom, 1.0

    def pronta(self):
        """(valor, alfa) no tamanho final."""
        h, w = self.v.shape[0] // SUP, self.v.shape[1] // SUP
        corta = lambda q: q.reshape(h, SUP, w, SUP).mean((1, 3))
        a = corta(self.a)
        return corta(self.v * self.a) / np.maximum(a, 1e-6), a


def borra(a, raio, volta=False):
    n = int(raio * 4) + 2
    p = np.pad(a, ((n, n), (n, n)), mode="edge")
    if volta:
        p[:, :n], p[:, -n:] = p[:, -2 * n:-n], p[:, n:2 * n]
    im = Image.fromarray((np.clip(p, 0, 1) * 255).round().astype(np.uint8)).filter(ImageFilter.GaussianBlur(raio))
    return np.asarray(im, float)[n:-n, n:-n] / 255


def limpa(dura, minimo=14):
    """Tira pixel solto: apaga os pedacinhos separados do resto da mecha."""
    m = dura.copy()
    visto = np.zeros_like(m)
    for y0, x0 in zip(*np.where(m)):
        if visto[y0, x0]:
            continue
        pilha, grupo = [(y0, x0)], []
        visto[y0, x0] = True
        while pilha:
            y, x = pilha.pop()
            grupo.append((y, x))
            for ny in range(max(0, y - 1), min(m.shape[0], y + 2)):
                for nx in range(max(0, x - 1), min(m.shape[1], x + 2)):
                    if m[ny, nx] and not visto[ny, nx]:
                        visto[ny, nx] = True
                        pilha.append((ny, nx))
        if len(grupo) < minimo:
            for y, x in grupo:
                m[y, x] = False
    return m


def linha(pares):
    xs, ys = zip(*pares)
    return lambda x: float(np.interp(x, xs, ys))


# ate onde o cabelo desce em cada ponto da volta (0 = topo da cabeca, 8 = queixo)
DESCE = linha(((0, 6.5), (2, 6.0), (4, 5.0), (5.6, 4.6), (7, 5.2), (8, 5.4), (9.4, 5.0), (10.6, 3.6), (11.2, 1.9), (12.9, 1.9),
               (13.6, 3.6), (14.6, 5.0), (16, 5.4), (17, 5.2), (18.4, 4.6), (20, 5.0), (22, 6.0), (24, 6.5), (26, 6.9), (28, 7.4), (30, 6.9), (32, 6.5)))


def pinta_volta():
    r = np.random.default_rng(12)
    j = lambda q: float(r.uniform(-q, q))
    n = lambda: int(r.integers(1 << 30))

    def brilho(x, y, desvio):
        centro = 1.75 + 0.35 * np.cos((x - 12) * np.pi / 8) + 0.34 * desvio
        return 66 * np.exp(-np.abs((y - centro) / 0.60) ** 2.4) + 11 * np.exp(-((y - centro - 1.7) / 0.5) ** 2)
    T = Tela(32, 8, brilho, volta=True)
    T.fundo(lambda x: DESCE(x) - 1.3, 24)

    def cai(x):
        """Pra que lado a mecha escorre: nos lados vai pra tras, nas costas fecha no meio."""
        if x < 8:
            return -0.24 * min(1.0, (8.4 - x) / 3)
        if x > 24:
            return 0.10 * (28 - x) / 4
        return 0.24 * min(1.0, (x - 15.6) / 3)

    def fila(y0, sobe, passo, larg, claro, bagunca):
        """Uma fileira de mechas nos lados e nas costas (a frente e desenhada uma por uma)."""
        xs = [x for x in np.arange(0, 32, passo) if not 8.3 < x < 15.7]
        ordem = list(range(len(xs)))
        r.shuffle(ordem)
        for k in ordem:
            x = xs[k] + j(0.12)
            y1 = DESCE(x % 32) - sobe + (0.42 if k % 2 else -0.36) * bagunca + j(0.22)
            ya, d = y0 + j(0.2), cai(x % 32)
            xf = x + d * (y1 - max(ya, 0)) + j(0.12)
            T.mecha(((x, ya), ((x + xf) / 2 - 0.20 * np.sign(d or 1), (ya + y1) / 2), (xf, y1)), larg * r.uniform(0.85, 1.15), claro * r.uniform(0.92, 1.06), n())

    fila(0.6, 0.0, 0.80, 0.62, 0.80, 1.0)
    fila(-1.2, 0.75, 1.28, 0.86, 1.0, 1.2)

    # franja: comprida dos lados e aberta no meio, sem tampar os olhos
    for x0, y0, xm, ym, x1, y1, w, c in (
            (8.2, 0.4, 7.95, 3.2, 8.2, 5.8, 0.50, 0.78), (9.5, 0.4, 9.05, 3.1, 9.15, 5.2, 0.50, 0.80), (10.6, 0.3, 10.0, 2.8, 9.95, 5.05, 0.46, 0.80),
            (15.8, 0.4, 16.05, 3.2, 15.8, 5.9, 0.50, 0.78), (14.5, 0.4, 15.0, 3.1, 14.9, 5.35, 0.50, 0.80), (13.5, 0.3, 14.1, 2.8, 14.1, 5.15, 0.46, 0.80),
            (11.1, 0.0, 10.5, 2.1, 10.62, 3.95, 0.40, 0.88), (13.0, 0.0, 13.6, 2.1, 13.45, 3.95, 0.40, 0.88),
            (12.0, -0.6, 12.0, 0.6, 12.05, 1.75, 0.46, 0.92),
            (9.0, -1.2, 8.35, 1.8, 8.7, 4.7, 0.78, 1.0), (10.3, -1.2, 9.4, 1.6, 9.6, 4.3, 0.74, 1.02), (11.2, -1.2, 10.45, 0.9, 10.75, 2.95, 0.58, 1.05),
            (15.1, -1.2, 15.75, 1.8, 15.35, 4.8, 0.78, 1.0), (13.9, -1.2, 14.75, 1.6, 14.45, 4.4, 0.74, 1.02), (12.9, -1.2, 13.55, 0.9, 13.2, 2.95, 0.58, 1.05),
            (11.6, -1.2, 11.2, 0.2, 11.35, 2.05, 0.44, 1.02), (12.1, -1.3, 12.55, 0.1, 13.0, 2.0, 0.48, 1.02), (11.3, -1.4, 11.75, 0.0, 12.35, 1.85, 0.50, 1.06),
            (12.6, -1.4, 13.6, 0.5, 14.0, 3.1, 0.62, 1.08), (10.4, -1.4, 10.55, 0.2, 11.0, 2.3, 0.56, 1.05)):
        T.mecha(((x0, y0), (xm, ym), (x1, y1)), w, c, n())
    return T.pronta()


def pinta_topo(chifres=()):
    r = np.random.default_rng(5)
    cx, cy = 4.3, 2.7  # redemoinho, um pouco pra tras

    def brilho(x, y, desvio):
        d = np.hypot(x - cx, (y - cy) * 0.9)
        return 56 * np.exp(-np.abs((d - 2.3 - 0.35 * desvio) / 0.75) ** 2.4) * (0.75 + 0.25 * np.sin(np.arctan2(y - cy, x - cx)))
    T = Tela(8, 8, brilho)
    T.fundo(lambda x: 9, 30)
    for r0, r1, passo, larg, claro in ((1.2, 8.0, 17, 0.95, 0.92), (0.0, 5.6, 27, 0.98, 1.0)):
        angs = np.arange(0, 360, passo) + r.uniform(-4, 4, len(np.arange(0, 360, passo)))
        r.shuffle(angs)
        for a in angs:
            q = np.radians(a)
            p = lambda raio, giro: (cx + raio * np.cos(q + giro), cy + raio * np.sin(q + giro))
            fim = r1 * r.uniform(0.86, 1.14)
            T.mecha((p(r0, 0), p((r0 + fim) / 2, -0.20), p(fim, -0.62)), larg * r.uniform(0.85, 1.15), claro * r.uniform(0.92, 1.07), int(r.integers(1 << 30)))
    v, a = T.pronta()
    y, x = np.mgrid[0:v.shape[0], 0:v.shape[1]] / S
    for hx, hy, raio in chifres:  # sombra onde o chifre nasce
        d = np.hypot(x - hx, y - hy) / raio
        v = v * (1 - 0.75 * np.clip(1.55 - d, 0, 1) ** 1.2)
    return v, a


def colore(v):
    return np.stack([v * 0.985, v * 0.99, v * 1.065], 2)


def camadas(pele, chifres=()):
    """Devolve (base, chapeu): dicionarios face -> imagem RGBA."""
    vv, va = pinta_volta()
    tv, ta = pinta_topo(chifres)
    base, chapeu = {}, {}
    h = vv.shape[0]
    # camada de baixo: a mesma pintura, mais escura, com a sombra caindo na pele
    grao = np.random.default_rng(3).normal(0, 1.2, (h, vv.shape[1], 1))
    y = np.linspace(0, 1, h)[:, None, None]
    som = np.zeros_like(va)
    som[round(0.55 * S):] = va[:-round(0.55 * S)]
    som = borra(som, 0.33 * S, volta=True)[..., None]
    pel = (np.asarray(pele, float) + grao) * (1 - 0.07 * y) * (1 - 0.42 * som)
    va_b = va[..., None]
    volta_b = pel * (1 - va_b) + colore(vv * 0.72) * va_b
    # camada de cima: so o cabelo, com transparencia tudo-ou-nada
    dura = np.where(limpa(va >= 0.5), 255, 0)[..., None]
    volta_c = np.concatenate([np.clip(colore(np.maximum(vv, 10)) * (1.04 - 0.10 * y), 0, 255) * (dura > 0), dura], 2)
    for i, f in enumerate(("east", "north", "west", "south")):
        f_ = slice(i * 8 * S, (i + 1) * 8 * S)
        base[f] = np.concatenate([np.clip(volta_b[:, f_], 0, 255), np.full((h, 8 * S, 1), 255.0)], 2).round().astype(np.uint8)
        chapeu[f] = volta_c[:, f_].round().astype(np.uint8)
    topo = np.concatenate([np.clip(colore(tv) * 1.05, 0, 255), np.full(tv.shape + (1,), 255.0)], 2).round().astype(np.uint8)
    base["up"] = chapeu["up"] = topo
    g = np.random.default_rng(4).normal(0, 1.2, (8 * S, 8 * S, 1))
    base["down"] = np.concatenate([(np.asarray(pele, float) + g) * 0.7, np.full((8 * S, 8 * S, 1), 255.0)], 2).round().astype(np.uint8)
    return base, chapeu


# --------------------------------------------------------------------- mechas 3D
def pinta_mecha(larg, comp, semente, claro=1.0, n=PARTES):
    """Uma mecha reta, com uma ou duas pontinhas menores do lado."""
    r = np.random.default_rng(semente)
    larg, comp = 2 * round(larg * S / 2) / S, n * round(comp * S / n) / S  # divide certinho nas partes da fita

    def brilho(x, y, desvio):
        t = y / comp
        return 62 * np.exp(-np.abs((t - 0.36 - 0.05 * desvio) / 0.15) ** 2.2) + 9 * np.exp(-((t - 0.70) / 0.12) ** 2)
    T, m = Tela(larg, comp, brilho), larg / 2
    lado = r.choice((-1, 1))
    for q, fim, w, k in ((lado, r.uniform(0.74, 0.84), 0.50, 0.84), (-lado, r.uniform(0.58, 0.70), 0.46, 0.88), (0, 0.995, 0.80, 1.0)):
        x0 = m + q * m * (1 - w)
        T.mecha(((x0, -0.35), (x0 + q * 0.05 * larg, comp * fim * 0.5), (x0 + (q * 0.10 + r.uniform(-0.10, 0.10)) * larg, comp * fim)), m * w, claro * k, int(r.integers(1 << 30)))
    v, a = T.pronta()
    dura = np.where(limpa(a >= 0.45), 255.0, 0)[..., None]
    return np.concatenate([np.clip(colore(np.maximum(v, 10)), 0, 255) * (dura > 0), dura], 2).round().astype(np.uint8)


def casca(ang, y, folga):
    """Ponto em volta da cabeca: ang 0 = frente, 90 = lado esquerdo dele, 180 = costas; folga = distancia da pele."""
    s, c = np.sin(np.radians(ang)), np.cos(np.radians(ang))
    r = (4 + folga) / (abs(s) ** 5 + abs(c) ** 5) ** 0.2
    return (r * s, y, -r * c)


def mechas(m, osso):
    r = np.random.default_rng(23)
    j = lambda q: float(r.uniform(-q, q))
    fios = {}

    def poe(pts, larg, comp, claro):
        """Escolhe uma das 4 pinturas daquele tamanho e pendura a mecha."""
        chave = (larg, comp, claro)
        if chave not in fios:
            fios[chave] = [pinta_mecha(larg, comp, 100 * len(fios) + k, claro) for k in range(4)]
        m.fita(osso, pts, larg * (1 + j(0.08)), fios[chave][int(r.integers(4))], PARTES)

    # em volta, de baixo pra cima: cada andar comeca mais alto e solta a ponta mais pra fora
    def andar(angs, alturas, folgas, cai, larg, comp, claro):
        for a in angs:
            a += j(3)
            lado = np.sin(np.radians(a))
            gira = cai * (lado if abs(a) < 125 else 0.35 * lado)  # nos lados a mecha escorre pra tras
            tras = max(0.0, -np.cos(np.radians(a)))
            solta = j(0.35)
            pts = [casca(a + gira * k / 3, y - (0.75 * tras + solta) * (k / 3) ** 1.5, f + (j(0.12) if k else 0)) for k, (y, f) in enumerate(zip(alturas, folgas))]
            poe(pts, larg, comp, claro)
    volta = lambda n, desvio, abre: [-180 + 360 * (i + desvio) / n for i in range(n) if abs(-180 + 360 * (i + desvio) / n) > abre]
    andar(volta(17, 0.0, 48), (30.8, 29.4, 28.0, 26.3), (0.25, 0.42, 0.50, 0.85), 12, 1.9, 4.6, 0.88)
    andar(volta(15, 0.5, 46), (32.5, 31.4, 29.8, 28.0), (-0.5, 0.62, 0.80, 1.35), 16, 2.2, 5.0, 1.0)

    # franja: comprida dos lados, aberta no meio e jogada pro lado esquerdo dele
    for x0, x1, x2, x3, y3, z3, larg, comp in (
            (-3.4, -3.9, -4.1, -3.9, 26.3, -4.75, 1.7, 5.4), (-2.6, -3.1, -3.3, -3.0, 26.9, -4.85, 1.7, 5.4), (-1.9, -2.2, -2.45, -2.1, 27.3, -4.85, 1.5, 5.0),
            (3.4, 3.9, 4.15, 3.9, 26.2, -4.75, 1.7, 5.4), (2.5, 3.1, 3.4, 3.1, 26.8, -4.85, 1.7, 5.4), (1.7, 2.2, 2.55, 2.2, 27.2, -4.85, 1.5, 5.0)):
        poe(((x0, 32.6, -2.6), (x1, 32.0, -4.45), (x2, 29.6, -4.75), (x3, y3, z3)), larg, comp, 0.92)
    for x0, x1, x2, x3, y2, y3, larg, comp in ((-0.9, -0.75, -0.95, -0.75, 31.2, 30.0, 1.2, 3.4), (0.1, 0.35, 0.45, 0.75, 31.2, 30.1, 1.2, 3.4),
                                               (-1.3, -1.5, -1.75, -1.55, 30.6, 28.6, 1.4, 4.2), (0.9, 1.3, 1.75, 1.75, 30.5, 28.5, 1.4, 4.2)):
        poe(((x0, 33.0, -2.4), (x1, 32.5, -4.55), (x2, y2, -4.95), (x3, y3, -5.0)), larg, comp, 1.0)

    # em cima: sai do redemoinho, cobre o topo e cai por fora
    cx, cz = 0.2, 0.9
    for i in range(15):
        a = -180 + 24 * i + j(5)
        s, c = np.sin(np.radians(a)), np.cos(np.radians(a))
        x, y, z = casca(a + 14, 32.35 + j(0.15), 0.35)
        ponta = casca(a + 24, 30.7 + j(0.4) + (0.5 if abs(a) < 50 else 0), 1.15 + j(0.2))
        poe(((cx + 0.3 * s, 33.0, cz - 0.3 * c), ((cx + x) / 2, 33.35, (cz + z) / 2), (x, y, z), ponta), 2.4, 5.6, 1.06)
    # topete jogado pro lado, que nem na foto
    for x0, z0, x3, y3, z3, alto in ((-2.4, -1.6, 2.6, 33.7, -3.9, 33.5), (-2.2, -0.2, 3.3, 34.1, -2.3, 33.9), (-1.6, 1.0, 3.0, 34.2, -0.4, 34.0), (-2.9, -2.6, 0.9, 33.3, -4.9, 33.2), (-1.2, 2.2, 2.6, 33.8, 2.2, 33.7)):
        poe(((x0, 32.7, z0), (x0 + (x3 - x0) * 0.36, alto, z0 + (z3 - z0) * 0.3), (x0 + (x3 - x0) * 0.70, alto + 0.15, z0 + (z3 - z0) * 0.65), (x3, y3, z3)), 2.0, 5.2, 1.12)


if __name__ == "__main__":  # mostra a cabeca aberta, pra conferir
    import sys
    b, c = camadas((216, 216, 211))
    tela = Image.new("RGBA", (32 * S, 34 * S), (120, 150, 200, 255))
    for k, d in enumerate((b, c)):
        im = np.concatenate([d[f] for f in ("east", "north", "west", "south")], 1)
        im = Image.fromarray(im, "RGBA")
        tela.alpha_composite(im, (0, (8 + k * 17) * S))
        tela.alpha_composite(Image.fromarray(d["up"], "RGBA"), (8 * S, k * 17 * S))
    tela.resize((tela.width * 2, tela.height * 2), Image.NEAREST).save(sys.argv[1])
