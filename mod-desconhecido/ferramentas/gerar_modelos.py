#!/usr/bin/env python3
"""Gera os modelos 3D e as texturas do mod (RP/models e RP/textures).

A roupa e a imagem do icone vem das fotos da pasta recortes/; cabelo, chifres,
mochila, monstro e icone sao montados aqui por codigo.

  pip install pillow numpy
  python gerar_modelos.py
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image

import cabelo
from modelagem import Modelo, base, curva, desenho, gira_pra, liso, recorte_duro, redim, rgba, sombra, traco

AQUI = Path(__file__).resolve().parent
RP = AQUI.parent / "RP"
GEO, TEX = RP / "models" / "entity", RP / "textures" / "entity" / "desconhecido"

PELE = (216, 216, 211)
PRETO = (17, 17, 19)
OURO = (226, 184, 82)
PRATA = (176, 178, 180)
LUZ = np.array([0.0, 0.42, -0.91])  # de onde vem o brilho pintado nos chifres


# ------------------------------------------------------------------------ roupa
def foto(nome, x0=0.0, y0=0.0, x1=1.0, y1=1.0, espelha=False):
    """Recorte da roupa, clareado (as fotos do Roblox sao bem escuras)."""
    im = Image.open(AQUI / "recortes" / f"{nome}.png").convert("RGB")
    w, h = im.size
    a = np.asarray(im.crop((round(x0 * w), round(y0 * h), round(x1 * w), round(y1 * h))), float) / 255
    a = np.clip(a * 1.08, 0, 1) ** 0.76 * 255
    return a[:, ::-1] if espelha else a


def nitido(a, forca=0.55):
    """Realca os detalhes depois de diminuir a foto."""
    p = np.pad(a, ((1, 1), (1, 1), (0, 0)), mode="edge")
    borrado = sum(p[1 + dy:p.shape[0] - 1 + dy, 1 + dx:p.shape[1] - 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9
    return a + (a - borrado) * forca


def emenda(partes, w, h, mistura=5):
    """Empilha pedacos (imagem, fracao da altura) com uma transicao suave."""
    alturas = [f for _, f in partes]
    y, saida, peso = 0.0, np.zeros((h, w, 3)), np.zeros((h, 1, 1))
    for i, (im, f) in enumerate(partes):
        a, b = y * h, (y + f / sum(alturas)) * h
        y += f / sum(alturas)
        ia, ib = max(0, round(a - (mistura if i else 0))), min(h, round(b + (mistura if i < len(partes) - 1 else 0)))
        p = np.ones((ib - ia, 1, 1))
        if i:
            p[:2 * mistura, 0, 0] = np.linspace(0.02, 1, 2 * mistura)
        if i < len(partes) - 1:
            p[-2 * mistura:, 0, 0] = np.linspace(1, 0.02, 2 * mistura)
        saida[ia:ib] += redim(im, w, ib - ia) * p
        peso[ia:ib] += p
    return saida / peso


def pinta_manga(lado, luz=1.0):
    outro = "esq" if lado == "dir" else "dir"

    def pinta(face, w, h):
        if face == "up":
            return rgba(redim(foto("ombro"), w, h) * luz)
        if face == "down":
            return rgba(liso(PRETO, w, h, 2, 1))
        fora = "east" if lado == "dir" else "west"
        fonte = {"north": f"manga_frente_{lado}", "south": f"manga_costas_{lado}"}.get(face, f"manga_lado_{lado if face == fora else outro}")
        a = nitido(redim(foto(fonte), w, h)) * luz
        a = sombra(a, 1.05, 0.95, 0.80)
        a[-7:] *= np.linspace(0.85, 0.45, 7)[:, None, None]  # barra da manga
        return rgba(a if face in ("north", "south", fora) else a * 0.8)
    return pinta


def pinta_calca(lado, luz=1.0):
    outro = "esq" if lado == "dir" else "dir"
    fora = "east" if lado == "dir" else "west"

    def pinta(face, w, h):
        if face == "up":
            return rgba(liso((44, 44, 50), w, h, 3, 2))
        if face == "down":
            return rgba(liso(PRETO, w, h, 2, 3))
        if face == "north":
            partes = [(foto(f"calca_frente_{lado}"), 5.3), (foto(f"calca_lado_{outro}", y0=0.32), 4.7)]
        elif face == "south":
            partes = [(foto(f"calca_costas_{lado}"), 5.8), (foto(f"calca_lado_{lado}", y0=0.4), 4.2)]
        else:
            certo = lado if face == fora else outro
            partes = [(foto(f"calca_lado_{certo}"), 5.8), (foto(f"calca_frente_{certo}", y0=0.25, espelha=True), 4.2)]
        bota = round(h * 1.9 / 12)
        a = sombra(nitido(emenda(partes, w, h - bota)), 1.0, 0.85, 0.82) * luz * (1.0 if face in ("north", "south", fora) else 0.8)
        b = liso((30, 30, 33), w, bota, 2.5, 5) * np.linspace(1.25, 0.8, bota)[:, None, None]
        b[0] = b[1] * 0.45
        b[-3:] = (13, 13, 14)
        return rgba(np.concatenate([a, b]))
    return pinta


def pinta_corpo(luz=1.0):
    def pinta(face, w, h):
        if face == "up":
            return rgba(redim(foto("ombro"), w, h) * luz)
        if face == "down":
            return rgba(liso(PRETO, w, h, 2, 4))
        cos = round(h * 2 / 12)
        fonte = {"north": "jaqueta_frente", "south": "jaqueta_costas", "east": "manga_lado_dir", "west": "manga_lado_esq"}[face]
        a = nitido(redim(foto(fonte), w, h - cos)) * luz
        if face in ("east", "west"):
            a = a * 0.8
        return rgba(np.concatenate([sombra(a, 1.0, 0.95, 0.88), liso((38, 38, 43), w, cos, 3, 6)]))
    return pinta


def pinta_cinto(face, w, h):
    if face in ("up", "down"):
        return rgba(liso((40, 40, 42), w, h, 2, 7))
    fonte = {"north": "cinto_frente", "south": "cinto_costas", "east": "cinto_lado_dir", "west": "cinto_lado_esq"}[face]
    return rgba(nitido(redim(foto(fonte), w, h), 0.9) * 1.18)


def cor(c, ruido=4, cima=1.12, baixo=0.82, semente=0):
    def pinta(face, w, h):
        a = sombra(liso(c, w, h, ruido, semente + len(face)), cima, baixo, 0.9)
        return rgba(a * (1.1 if face == "up" else 0.7 if face == "down" else 1.0))
    return pinta


def pinta_foto_atras(nome, x0, y0, x1, y1, resto, luz=1.0):
    """Foto na face de tras (mochila) e tecido escuro nas outras."""
    def pinta(face, w, h):
        if face == "south":
            return rgba(sombra(nitido(redim(foto(nome, x0, y0, x1, y1), w, h), 0.8) * luz, 1.05, 0.92, 0.72))
        return cor(resto, 3)(face, w, h)
    return pinta


# ---------------------------------------------------------------------- chifres
def pinta_chifre(t, normal, lado):
    """Preto lustrado: ranhuras finas em volta e um brilho mais forte no lado virado pra frente."""
    frente = max(0.0, float(normal @ LUZ)) ** 2.2
    volta = max(0.0, float(normal @ np.array([0.55 * lado, 0.1, 0.83]))) ** 3

    def pinta(face, w, h):
        w, h = max(3, round(w * 1.5)), max(4, round(h * 1.5))
        y = np.linspace(0, 1, h, endpoint=False)[:, None]
        x = np.abs(np.linspace(-1, 1, w))[None, :]
        ranhura = 0.5 + 0.5 * np.cos(2 * np.pi * (2 * y + 0.06 * x))
        v = 17 + (15 + 74 * frente + 30 * volta) * (0.42 + 0.58 * ranhura ** 0.7) * (1 - 0.18 * x ** 2) * (1.08 - 0.35 * t)
        return rgba(np.stack([v, v * 0.97, v * 1.07], 2))
    return pinta


def ouro(face, w, h):
    """Ouro com a luz pintada: claro em cima e na frente, escuro embaixo."""
    tom = {"up": 1.12, "north": 1.0, "west": 0.92, "east": 0.92, "south": 0.84, "down": 0.6}[face]
    y = np.linspace(1.10, 0.86, max(2, h))[:, None, None]
    return rgba(np.full((max(2, h), max(2, w), 3), (255, 208, 92), float) * y * tom)


def chifre(m, osso, lado):
    """Chifre do avatar: grosso embaixo, abre pra fora, fecha numa ponta fina, com fio de ouro em espiral."""
    pts = ((3.35, 31.0, 0.7), (3.95, 32.9, 0.8), (4.35, 34.8, 1.0), (4.15, 36.7, 1.3), (3.4, 38.35, 1.5), (2.35, 39.7, 1.6))
    raios = (1.32, 1.24, 1.06, 0.80, 0.46, 0.05)
    ponto, raio = m.tubo_redondo(osso, pts, raios, lambda t, n: pinta_chifre(t, n, lado), 17, 1.14, lado)

    def fio(t):
        """Ponto da espiral: comeca atras, embaixo, e da tres voltas ate perto da ponta."""
        R = base(ponto(min(1, t + 0.02)) - ponto(t - 0.02), 0)
        q = lado * (2 * math.pi * 3.0 * (t - 0.17) + 0.5)
        return ponto(t) + (R[:, 0] * math.cos(q) + R[:, 2] * math.sin(q)) * (raio(t) * 1.045 + 0.05)
    ts = np.linspace(0.17, 0.93, 46)
    for t0, t1 in zip(ts, ts[1:]):
        a, b = fio(t0), fio(t1)
        g, c = 0.13 - 0.05 * t0, float(np.linalg.norm(b - a)) * 1.25
        m.cubo(osso, (a[0] - g, a[1] - c, a[2] - g), (2 * g, c, 2 * g), ouro, gira_pra(b - a), tuple(a))

    # cruz pendurada do lado de fora, na primeira volta do fio
    a = ponto(0.23)
    cruz(m, osso, a[0] + lado * (raio(0.23) + 0.28), a[1] + 0.15, a[2])
    # correntinha caindo por dentro, perto da ponta
    a = ponto(0.90)
    x, y = a[0] - lado * (raio(0.90) + 0.12), a[1] + 0.05
    for i in range(4):
        fino, largo = (0.10, 0.24) if i % 2 else (0.24, 0.10)
        m.cubo(osso, (x - fino / 2, y - 0.34 * (i + 1), a[2] - largo / 2), (fino, 0.36, largo), ouro)
    m.cubo(osso, (x - 0.17, y - 1.72, a[2] - 0.17), (0.34, 0.38, 0.34), ouro)


def cruz(m, osso, x, y, z, t=1.0):
    """Cruz de brinco: argola, haste e braco."""
    for ox, oy, lx, ly, lz in ((0, 0.02, 0.18, 0.40, 0.18), (0, -1.85, 0.34, 1.90, 0.24), (0, -0.92, 1.14, 0.34, 0.24)):
        m.cubo(osso, (x + (ox - lx / 2) * t, y + oy * t, z - lz / 2 * t), (lx * t, ly * t, lz * t), ouro)


# ------------------------------------------------------------------------ rosto
def camada(m, osso, z, img, origem, larg_alt):
    """Desenho chapado na frente do rosto (olhos e bocas que trocam), so do tamanho da parte pintada."""
    img = recorte_duro(img)
    ys, xs = np.where(img[..., 3] > 0)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    px = larg_alt[0] / img.shape[1]
    # na face da frente a textura vai do lado direito dele (-X) pro esquerdo (+X)
    m.cubo(osso, (origem[0] + x0 * px, origem[1] + larg_alt[1] - y1 * px, z), ((x1 - x0) * px, (y1 - y0) * px, 0),
           lambda f, _w, _h: img[y0:y1, x0:x1], faces=("north",))


def rosto_px(funcao, w=8, h=8, dens=16):
    return desenho(w * dens, h * dens, lambda d, e: funcao(d, e * dens))


def modelo_normal():
    m = Modelo("geometry.desconhecido", 1024, 512, (4, 4), (0, 1.5, 0))
    m.osso("root", (0, 0, 0))
    m.osso("waist", (0, 12, 0), "root")
    m.osso("body", (0, 24, 0), "waist")
    m.osso("head", (0, 24, 0), "body")
    m.osso("hat", (0, 24, 0), "head")
    m.osso("rightArm", (-5, 22, 0), "body")
    m.osso("leftArm", (5, 22, 0), "body")
    m.osso("rightLeg", (-1.9, 12, 0), "root")
    m.osso("leftLeg", (1.9, 12, 0), "root")

    # corpo de player com a roupa
    m.cubo("body", (-4, 12, -2), (8, 12, 4), pinta_corpo())
    m.cubo("rightArm", (-8, 12, -2), (4, 12, 4), pinta_manga("dir"))
    m.cubo("leftArm", (4, 12, -2), (4, 12, 4), pinta_manga("esq"))
    m.cubo("rightLeg", (-4, 0, -2), (4, 12, 4), pinta_calca("dir"))
    m.cubo("leftLeg", (0, 0, -2), (4, 12, 4), pinta_calca("esq"))

    # cinto de tachinhas com a fivela de asa
    m.cubo("body", (-4, 12, -2), (8, 2, 4), pinta_cinto, infla=0.27)

    def fivela(face, w, h):
        if face == "north":
            return rgba(nitido(redim(foto("cinto_frente", 80 / 301, 0, 224 / 301, 1), w, h), 0.9) * 1.32)
        return cor((96, 96, 94))(face, w, h)
    m.cubo("body", (-1.9, 11.95, -2.72), (3.8, 2.1, 0.5), fivela)

    # mochila
    esc = (34, 34, 36)
    m.osso("mochila", (0, 22, 2), "body")
    m.cubo("mochila", (-3.2, 13.4, 1.9), (6.4, 8.4, 2.3), pinta_foto_atras("jaqueta_costas", 0.19, 0.12, 0.83, 0.9, esc))
    m.cubo("mochila", (-2.95, 18.9, 4.0), (5.9, 3.1, 0.7), pinta_foto_atras("jaqueta_costas", 0.20, 0.13, 0.80, 0.45, esc, 1.12))
    m.cubo("mochila", (0.45, 13.5, 4.0), (3.0, 3.9, 0.95), pinta_foto_atras("jaqueta_costas", 0.10, 0.47, 0.43, 0.89, esc, 1.12))
    m.cubo("mochila", (-3.45, 13.5, 4.0), (3.0, 3.9, 0.95), pinta_foto_atras("jaqueta_costas", 0.60, 0.47, 0.93, 0.89, esc, 1.12))
    m.cubo("mochila", (-0.9, 21.7, 2.6), (1.8, 0.9, 0.5), cor((26, 26, 28)))
    for x, y, w, h in ((-0.55, 18.35, 1.1, 0.9), (1.72, 15.6, 0.6, 1.3), (-2.32, 15.6, 0.6, 1.3)):
        m.cubo("mochila", (x, y, 4.55), (w, h, 0.62), cor(PRATA, 12))
    for s in (-1, 1):  # alcas por cima do ombro e descendo no peito
        tira = cor((20, 20, 22), 3)
        m.cubo("mochila", (s * 2.25 - 0.5, 23.85, -2.3), (1.0, 0.4, 4.8), tira)
        m.cubo("mochila", (s * 2.25 - 0.5, 18.4, -2.32), (1.0, 5.7, 0.36), tira, (0, 0, s * -4.5), (s * 2.25, 24.1, -2.1))
        m.cubo("mochila", (s * 2.68 - 0.48, 15.3, -2.31), (0.96, 3.6, 0.36), tira, (0, 0, s * -23), (s * 2.68, 18.9, -2.1))

    # cabeca 8x8x8 de jogador, com o cabelo pintado: na pele e na camada de "chapeu" da skin
    pele, chapeu = cabelo.camadas(PELE, [(4 + s * 3.4, 4.8, 1.35) for s in (-1, 1)])
    m.cubo("head", (-4, 24, -4), (8, 8, 8), lambda face, w, h: pele[face])
    m.cubo("hat", (-4, 24, -4), (8, 8, 8), lambda face, w, h: chapeu.get(face), infla=0.22)
    cabelo.mechas(m, "hat")

    olho = PRETO + (255,)
    # medidas tiradas da foto da frente (rosto = 8x8 unidades, Y de cima pra baixo)
    olhos = lambda d, e: [d.ellipse([(x - 0.27) * e, 2.0 * e, (x + 0.27) * e, 3.12 * e], fill=olho) for x in (3.24, 4.70)]
    sorriso = curva((2.55, 5.42), (4.0, 7.55), (5.45, 5.42))
    m.osso("olhos", (0, 28, -4), "head")
    camada(m, "olhos", -4.03, rosto_px(olhos), (-4, 24), (8, 8))
    m.osso("olhos_bravo", (0, 28, -4), "head")

    def olhos_bravo(d, e):
        for s, x in ((-1, 3.15), (1, 4.85)):
            d.ellipse([(x - 0.42) * e, 2.05 * e, (x + 0.42) * e, 3.2 * e], fill=(120, 6, 6, 255))
            d.ellipse([(x - 0.27) * e, 2.25 * e, (x + 0.27) * e, 3.05 * e], fill=(255, 44, 30, 255))
    camada(m, "olhos_bravo", -4.03, rosto_px(olhos_bravo), (-4, 24), (8, 8))
    m.osso("sobrancelha", (0, 28, -4), "head")

    def sobrancelha(d, e):
        traco(d, [(2.3, 1.55), (3.75, 2.25)], 0.34, olho, e)
        traco(d, [(5.7, 1.55), (4.25, 2.25)], 0.34, olho, e)
    camada(m, "sobrancelha", -4.06, rosto_px(sobrancelha), (-4, 24), (8, 8))

    m.osso("boca_feliz", (0, 26, -4), "head")
    camada(m, "boca_feliz", -4.04, rosto_px(lambda d, e: traco(d, sorriso, 0.24, olho, e)), (-4, 24), (8, 8))
    m.osso("boca_seria", (0, 26, -4), "head")
    camada(m, "boca_seria", -4.04, rosto_px(lambda d, e: traco(d, [(2.8, 6.1), (5.2, 6.1)], 0.26, olho, e)), (-4, 24), (8, 8))
    m.osso("boca_brava", (0, 26, -4), "head")

    def brava(d, e):
        pts = curva((2.4, 6.75), (4.0, 4.55), (5.6, 6.75)) + curva((5.6, 6.75), (4.0, 5.95), (2.4, 6.75))
        d.polygon([(x * e, y * e) for x, y in pts], fill=(38, 8, 8, 255))
        for i in range(6):  # dentes cerrados
            x = 2.95 + i * 0.42
            y = 6.75 - 1.05 * (1 - ((x - 4) / 1.6) ** 2)
            d.polygon([(x * e, y * e), ((x + 0.36) * e, y * e), ((x + 0.18) * e, (y + 0.42) * e)], fill=(236, 236, 228, 255))
        traco(d, pts + pts[:1], 0.16, olho, e)
    camada(m, "boca_brava", -4.04, rosto_px(brava), (-4, 24), (8, 8))
    m.osso("boca_falando", (0, 26, -4), "head")

    def falando(d, e):
        d.pieslice([2.75 * e, 4.35 * e, 5.25 * e, 7.35 * e], 0, 180, fill=(30, 8, 10, 255), outline=olho, width=round(0.2 * e))
        d.ellipse([3.35 * e, 6.45 * e, 4.65 * e, 7.2 * e], fill=(176, 62, 66, 255))
        d.rectangle([3.0 * e, 5.86 * e, 5.0 * e, 6.12 * e], fill=(240, 240, 236, 255))
    camada(m, "boca_falando", -4.05, rosto_px(falando), (-4, 24), (8, 8))

    for s, nome in ((-1, "chifre_dir"), (1, "chifre_esq")):
        m.osso(nome, (s * 3.0, 32, 0.7), "hat")
        chifre(m, nome, s)
    m.salva(GEO / "desconhecido.geo.json", TEX / "normal.png")
    return m


# ---------------------------------------------------------------------- monstro
BREU = (7, 7, 8)


def breu(face, w, h):
    """Corpo preto que nem sombra: quase sem detalhe de proposito."""
    return rgba(liso(BREU, max(2, w // 3), max(2, h // 3), 1.2, w * 7 + h)).repeat(3, 0).repeat(3, 1)[:h, :w] if min(w, h) >= 6 else rgba(liso(BREU, w, h, 0.8, 1))


def osso_velho(semente, claro=1.0):
    """Osso amarronzado e manchado."""
    def pinta(face, w, h):
        r = np.random.default_rng(semente + ord(face[0]) + len(face))
        g, m_ = r.normal(0, 1, (h, w, 1)), redim((r.random((max(2, h // 7), max(2, w // 7), 1)) * 255).repeat(3, 2), w, h)[..., :1] / 255
        a = np.array([188, 170, 153]) * (1 - 0.34 * m_ ** 2) + np.array([26, 8, -6]) * (m_ - 0.5) + g * 7
        a = sombra(a, 1.06, 0.90, 0.86) * claro
        return rgba(a * {"up": 1.05, "down": 0.6, "south": 0.7}.get(face, 1.0))
    return pinta


def manchas_osso(semente):
    """Manchas do cranio inteiro, aberto em volta (coluna = angulo) e de cima pra baixo (linha = altura)."""
    r = np.random.default_rng(semente)
    soma = np.zeros((192, 256))
    for lado, forca in ((6, 1.0), (14, 0.6), (40, 0.45)):
        g = np.pad(r.random((lado, lado)), ((0, 0), (0, 1)), mode="wrap")
        soma += forca * redim((g * 255)[..., None].repeat(3, 2), 256, 192)[..., 0] / 255
    return (soma - soma.min()) / np.ptp(soma)


def pinta_cranio(manchas, normal, y1, y2):
    """Osso continuo de uma fatia pra outra; em cima e embaixo compensa a luz do jogo, pra nao aparecer degrau."""
    ang = math.degrees(math.atan2(normal[0], -normal[2]))

    def pinta(face, w, h):
        if face in ("up", "down"):
            linhas, colunas = np.full(h, (9.6 - (y1 if face == "up" else y2)) / 11.2), np.linspace(0, 1, w)
        else:
            linhas, colunas = (9.6 - np.linspace(y1, y2, h)) / 11.2, (ang + np.linspace(22.5, -22.5, w)) / 360 % 1
        n = manchas[np.clip(linhas * 191, 0, 191).astype(int)][:, np.clip(colunas * 255, 0, 255).astype(int)][..., None]
        grao = np.random.default_rng(int(ang * 7 + y1 * 100) % 9973).normal(0, 5, (h, w, 1))
        tom = (np.array([206, 186, 168]) * (1 - n) + np.array([136, 108, 88]) * n) * (1.06 - 0.20 * linhas[:, None, None]) + grao
        return rgba(tom * {"up": 0.74, "down": 1.1}.get(face, 1.0))
    return pinta


def modelo_monstro():
    m = Modelo("geometry.desconhecido.monstro", 512, 512, (10, 8), (0, 2.5, 0), dens=6)
    m.osso("root", (0, 0, 0))
    m.osso("waist", (0, 30, 3), "root")
    m.osso("body", (0, 30, 3), "waist", (20, 0, 0))
    m.osso("chest", (0, 40, 3), "body", (30, 0, 0))
    m.osso("neck", (0, 51, 1), "chest", (22, 0, 0))
    m.osso("head", (0, 62, 0), "neck", (-62, 0, 0))
    m.osso("jaw", (0, 62.6, -0.5), "head")

    # ---- corpo corcunda, preto que nem sombra
    m.cubo("body", (-2.6, 28.5, 0.8), (5.2, 7.5, 4.4), breu)
    m.cubo("body", (-3.3, 34.5, 0.2), (6.6, 7.5, 5.6), breu)
    m.cubo("chest", (-4.6, 38.5, -0.8), (9.2, 8.5, 7.6), breu)
    m.cubo("chest", (-5.6, 44.5, -1.0), (11.2, 6.2, 7.2), breu)
    m.cubo("chest", (-3.8, 42.0, 5.4), (7.6, 8.0, 2.4), breu, (-14, 0, 0))  # corcova
    m.cubo("chest", (-3.2, 49.0, -0.6), (6.4, 3.4, 5.6), breu)
    m.tubo("neck", ((0, 50, 1.4), (0, 54, 0.4), (0, 58.5, 0.2), (0, 63, 0.4)), (2.5, 1.9, 1.6, 1.7), lambda t: breu, 6, 1.35)

    for s, n in ((-1, "right"), (1, "left")):
        # pernas finas de joelho dobrado e pe de raiz
        x = s * 2.4
        perna, canela, pe = m.osso(f"{n}Leg", (x, 30, 3), "root"), m.osso(f"{n}Shin", (x, 15.5, 1.5), f"{n}Leg"), m.osso(f"{n}Foot", (x, 1.5, 3), f"{n}Shin")
        m.tubo(perna, ((x, 31, 3), (x + s * 0.7, 23, 1.6), (x, 15, 1.5)), (2.1, 1.75, 1.35), lambda t: breu, 5, 1.3)
        m.tubo(canela, ((x, 16, 1.5), (x, 8.5, 3.2), (x, 1.2, 3.0)), (1.4, 1.0, 1.05), lambda t: breu, 5, 1.3)
        for dx in (-1.5, 0, 1.5):
            m.tubo(pe, ((x + dx * 0.3, 1.4, 3.0), (x + dx * 0.8, 0.7, 0), (x + dx * 1.3, 0.25, -3.4)), (0.8, 0.5, 0.2), lambda t: breu, 3, 1.25)

        # bracos compridos, feitos de galho torcido
        bx = s * 6.2
        braco, ante, mao = m.osso(f"{n}Arm", (bx, 48.5, 2), "chest", (-50, 0, 0)), m.osso(f"{n}Forearm", (bx + s, 32, 2), f"{n}Arm"), m.osso(f"{n}Hand", (bx + s, 13.5, 2), f"{n}Forearm")
        m.tubo(braco, ((bx - s * 0.6, 49.5, 2), (bx + s * 0.9, 44, 1.6), (bx + s * 0.3, 38, 2.3), (bx + s, 31.5, 2)), (2.1, 1.45, 1.05, 1.0), lambda t: breu, 7, 1.3)
        m.tubo(ante, ((bx + s, 32.5, 2), (bx + s * 2.2, 26.5, 1.4), (bx + s * 1.8, 20, 2.4), (bx + s, 13, 2)), (0.95, 0.62, 0.62, 0.8), lambda t: breu, 6, 1.25)
        m.tubo(ante, ((bx + s, 32.5, 2), (bx - s * 0.2, 27, 2.6), (bx + s * 0.4, 20.5, 1.4), (bx + s, 13, 2)), (0.85, 0.6, 0.5, 0.7), lambda t: breu, 6, 1.25)
        r = np.random.default_rng(31 if s < 0 else 57)
        for k in range(5):  # dedos compridos e tortos
            a = (k - 2) / 2
            pts, larg = [(bx + s, 14.2, 2)], a * 1.2
            for i, y in enumerate((11.2, 8.2, 5.0, 1.6, -1.8)):
                larg = a * (1.2 + 1.05 * (i + 1)) + r.normal(0, 0.55)
                pts.append((bx + s + larg, y + abs(a) * 0.9, 2 + r.normal(0, 0.55) - 0.25 * i))
            m.tubo(mao, pts, (0.5, 0.36, 0.3, 0.26, 0.2, 0.12), lambda t: breu, 8, 1.25)

    # ---- cranio redondo, que nem um ovo: fatias de 8 lados empilhadas
    y0, zf = 62.0, -5.6  # base do cranio e frente do rosto
    alturas = np.linspace(9.6, -1.6, 17)
    manchas = manchas_osso(21)
    for y1, y2 in zip(alturas, alturas[1:]):
        meio = (y1 + y2) / 2
        k = (meio - 4.6) / (5.1 if meio > 4.6 else 6.3)
        r = 4.25 * math.sqrt(max(0.02, 1 - k * k))
        m.fatia("head", (0, y0 + y1, zf + 4.2 - 0.45 * (4.25 - r)), (0, -1, 0), r, y1 - y2 + 0.06, lambda normal, y1=y1, y2=y2: pinta_cranio(manchas, normal, y1, y2))
    for s in (-1, 1):  # olhos: dois buracos pretos, meio deitados
        for lx, ly in ((2.7, 1.35), (2.2, 1.95), (1.4, 2.35)):
            m.cubo("head", (-lx / 2, y0 + 4.9 - ly / 2, zf + 4.2 - 4.66), (lx, ly, 1.2), breu, (0, s * -31, 0), (0, y0 + 4.9, zf + 4.2))

        # chifre fino: sobe pra fora e engancha pra tras e pra baixo; depois da curva fica preto
        nome = m.osso("chifre_dir" if s < 0 else "chifre_esq", (s * 2.8, y0 + 8, -2.2), "head")

        def cor_chifre(t):
            if t > 0.62:
                return breu
            claro = osso_velho(9, 0.80 - 0.12 * t)
            return lambda f, w, h: breu(f, w, h) if f == "south" else claro(f, w, h)
        pts = tuple((x, y0 + y, z) for x, y, z in ((2.7, 6.9, -2.2), (4.7, 10.6, -2.8), (7.2, 14.6, -2.7), (9.6, 16.8, -1.3), (10.8, 15.6, 1.4), (10.6, 11.8, 3.0), (9.8, 8.4, 3.4)))
        m.tubo(nome, pts, (0.95, 0.88, 0.8, 0.7, 0.55, 0.4, 0.15), cor_chifre, 14, 1.2, lado=s)

    # ---- mandibula esticada: moldura fina de osso, breu por dentro, dentes de agulha
    trilho = osso_velho(12, 0.72)
    comp = 13.5
    for s in (-1, 1):
        m.tubo("jaw", ((4.0, y0 + 2.6, -1.8), (3.9, y0 - 1.5, -3.2), (2.9, y0 - 7, -4.4), (1.5, y0 - 11.8, -5.0), (0, y0 - comp, -5.1)), (0.55, 0.46, 0.42, 0.42, 0.45), lambda t: trilho, 9, 1.2, lado=s)
    for i in range(8):
        a, b = i / 8, (i + 1) / 8
        y1, y2 = y0 + 0.4 - a * (comp - 0.2), y0 + 0.4 - b * (comp - 0.2)
        meia = float(np.interp((a + b) / 2, (0, 0.2, 0.6, 0.9, 1), (3.75, 3.5, 2.5, 1.35, 0.6)))
        frente = float(np.interp((a + b) / 2, (0, 0.25, 0.6, 1), (-2.6, -3.5, -4.5, -4.95)))
        m.cubo("jaw", (-meia, y2, frente), (2 * meia, y1 - y2 + 0.05, 2.6 - 1.6 * a), breu)

    def agulhas(sem, n):
        """Uma fileira de dentinhos finos, um separado do outro."""
        def pinta(face, w, h):
            r = np.random.default_rng(sem)
            a = np.zeros((h, w, 4), np.uint8)
            for i in range(n):
                x, y = int((i + 0.5) * w / n), int(r.integers(0, max(1, h // 5)))
                tom = int(r.uniform(165, 225))
                a[y:h - int(r.integers(0, max(1, h // 5))), x] = (tom, tom - 5, tom - 14, 255)
            return a
        return pinta
    for i, (y, meia, z) in enumerate(((-2.1, 2.9, -4.75), (-3.8, 2.75, -4.95), (-5.4, 2.4, -5.15))):  # tres fileiras em cima, tres embaixo
        m.cubo("head", (-meia, y0 + y - 0.75, z), (2 * meia, 1.5, 0), agulhas(5 + i, 11 - i), faces=("north",))
    for i, (y, meia) in enumerate(((-8.6, 1.35), (-10.0, 1.1), (-11.4, 0.8))):
        m.cubo("jaw", (-meia, y0 + y - 0.6, -5.15 - 0.03 * i), (2 * meia, 1.2, 0), agulhas(8 + i, 6 - i), faces=("north",))
    m.salva(GEO / "desconhecido_monstro.geo.json", TEX / "monstro.png")
    return m


# ------------------------------------------------------------- icone do comeco
def modelo_icone():
    """Quadrado inclinado com um furo quadrado no meio e a imagem da ilha la dentro, em 3D."""
    m = Modelo("geometry.desconhecido.icone", 512, 512, (3, 4), (0, 1, 0), dens=8)
    m.osso("root", (0, 0, 0))
    m.osso("icone", (0, 16, 0), "root")
    m.osso("inclinado", (0, 16, 0), "icone", (0, 0, 15.1))
    lado, furo, fundo, moldura = 24.0, 13.0, 5.0, 1.2
    ilha = rgba(np.asarray(Image.open(AQUI / "recortes" / "ilha.png").convert("RGB"), float))

    def placa(face, w, h):
        if face in ("north", "south"):  # placa inteira de uma vez, com o furo recortado na transparencia
            x, y = (np.arange(w)[None, :] + 0.5) / w, (np.arange(h)[:, None] + 0.5) / h
            v = 255 - 26 * y - 10 * x
            buraco = (np.abs(x - 0.5) < furo / lado / 2) & (np.abs(y - 0.5) < furo / lado / 2)
            return rgba(np.stack([v, v, v + 2], 2), np.where(buraco, 0, 255))
        return parede(face, w, h)

    def parede(face, w, h):
        t = {"up": 226, "down": 140, "east": 176, "west": 176}[face]
        return rgba(np.full((h, w, 3), t, float) * np.array([0.98, 0.99, 1.03]))
    m.cubo("inclinado", (-lado / 2, 16 - lado / 2, -fundo / 2), (lado, lado, fundo), placa)
    m.cubo("inclinado", (-furo / 2, 16 - furo / 2, -fundo / 2), (furo, furo, fundo), parede, faces=("up", "down", "east", "west"))
    m.cubo("inclinado", (-furo / 2, 16 - furo / 2, moldura - fundo / 2), (furo, furo, fundo - 2 * moldura), lambda *_: ilha, faces=("north", "south"))
    m.salva(GEO / "desconhecido_icone.geo.json", TEX / "icone.png")
    return m


if __name__ == "__main__":
    modelo_normal()
    modelo_monstro()
    modelo_icone()
