"""Mini biblioteca pra montar modelo Bedrock por codigo: cubos + textura pintada junto.

Coordenadas do arquivo de geometria: 16 unidades = 1 bloco, frente = -Z,
lado direito do personagem = -X, chao = Y 0.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

DENS = 8  # pixels de textura por unidade do modelo (a skin normal do Minecraft usa 1)
FACES = ("north", "south", "east", "west", "up", "down")


def tam_face(face, tam):
    x, y, z = tam
    return {"north": (x, y), "south": (x, y), "east": (z, y), "west": (z, y), "up": (x, z), "down": (x, z)}[face]


class Retalho:
    """Pedaco pintado da textura. A posicao so e decidida na hora de salvar."""
    def __init__(self, img):
        self.img, self.h, self.w = img, img.shape[0], img.shape[1]
        self.x = self.y = None

    def parte(self, dx, dy, w, h):
        return (self, dx, dy, w, h)


class Modelo:
    def __init__(self, ident, larg, alt, caixa, desloc, dens=DENS):
        self.ident, self.larg, self.alt, self.dens = ident, larg, alt, dens
        self.caixa, self.desloc = caixa, desloc
        self.ossos = {}
        self.retalhos = {}
        self.pendentes = []  # (dicionario do uv, retalho, dx, dy, w, h)

    # ---------------------------------------------------------------- textura
    def cola(self, img):
        """Guarda uma pintura (pinturas iguais dividem o mesmo pedaco)."""
        return self.retalhos.setdefault((img.shape, img.tobytes()), Retalho(img))

    def arruma_textura(self):
        """Encaixa os retalhos em prateleiras, com 1 px de borda pra nao vazar cor."""
        tex = np.zeros((self.alt, self.larg, 4), np.uint8)
        prateleiras, y_livre = [], 0
        for r in sorted(self.retalhos.values(), key=lambda r: (-r.h, -r.w)):
            W, H = r.w + 2, r.h + 2
            serve = [p for p in prateleiras if p["alt"] >= H and p["x"] + W <= self.larg]
            if serve:
                p = min(serve, key=lambda p: (p["alt"], self.larg - p["x"]))
            else:
                if y_livre + H > self.alt or W > self.larg:
                    raise SystemExit(f"textura de {self.ident} cheia")
                p = {"y": y_livre, "alt": H, "x": 0}
                prateleiras.append(p)
                y_livre += H
            r.x, r.y = p["x"] + 1, p["y"] + 1
            p["x"] += W
            tex[r.y - 1:r.y + r.h + 1, r.x - 1:r.x + r.w + 1] = np.pad(r.img, ((1, 1), (1, 1), (0, 0)), mode="edge")
        for uv, r, dx, dy, w, h in self.pendentes:
            uv["uv"], uv["uv_size"] = [arred(r.x + dx), arred(r.y + dy)], [arred(w), arred(h)]
        self.usado = y_livre
        return tex

    # -------------------------------------------------------------- geometria
    def osso(self, nome, pivo, pai=None, rot=None):
        self.ossos[nome] = {"name": nome, **({"parent": pai} if pai else {}), "pivot": list(pivo),
                            **({"rotation": list(rot)} if rot else {}), "cubes": []}
        return nome

    def cubo(self, osso, origem, tam, pinta, rot=None, pivo=None, infla=0, faces=FACES):
        """pinta: funcao(face, w, h) -> imagem RGBA, ou um pedaco de um retalho ja guardado."""
        uv = {}
        for f in faces:
            fw, fh = tam_face(f, tam)
            if fw <= 0 or fh <= 0:
                continue
            r = pinta(f, max(1, round(fw * self.dens)), max(1, round(fh * self.dens)))
            if r is None:
                continue
            if not isinstance(r, tuple):
                r = self.cola(r)
                r = r.parte(0, 0, r.w, r.h)
            uv[f] = {}
            self.pendentes.append((uv[f], *r))
        pivo = pivo or [o + t / 2 for o, t in zip(origem, tam)]
        c = {"origin": [arred(v) for v in origem], "size": [arred(v) for v in tam]}
        if infla:
            c["inflate"] = infla
        if rot:
            c["pivot"] = [arred(v) for v in pivo]
            c["rotation"] = [arred(v) for v in rot]
        c["uv"] = uv
        self.ossos[osso]["cubes"].append(c)

    def tubo(self, osso, pontos, raios, pinta, n=8, sobra=1.18, lado=1):
        """Sequencia de caixas seguindo uma curva que passa pelos pontos. Devolve ponto(t), raio(t)."""
        ponto, raio = trilha(pontos, raios, lado)
        for i in range(n):
            a, b = ponto(i / n), ponto((i + 1) / n)
            r, c = raio((i + 0.5) / n), float(np.linalg.norm(b - a)) * sobra
            self.cubo(osso, (a[0] - r, a[1] - c, a[2] - r), (2 * r, c, 2 * r), pinta((i + 0.5) / n), gira_pra(b - a), tuple(a))
        return ponto, raio

    def fatia(self, osso, inicio, direcao, r, comp, pinta, tampas=True):
        """Pedaco de cano de 8 lados, do inicio pra direcao dada: 4 caixas cruzadas, uma pra cada par de lados.

        pinta(normal) -> funcao(face, w, h), pra cada lado poder ter o brilho dele.
        """
        q = r * math.tan(math.pi / 8)
        for k in range(4):
            R = base(direcao, 45 * k)
            lados = {"west": pinta(R[:, 0]), "east": pinta(-R[:, 0]), "up": pinta(R[:, 1]), "down": pinta(-R[:, 1])}
            self.cubo(osso, (inicio[0] - r, inicio[1] - comp, inicio[2] - q), (2 * r, comp, 2 * q), lambda f, w, h, L=lados: L[f](f, w, h),
                      euler(R), tuple(inicio), faces=("east", "west", "up", "down") if tampas else ("east", "west"))

    def tubo_redondo(self, osso, pontos, raios, pinta, n=12, sobra=1.12, lado=1):
        """Igual ao tubo, mas de 8 lados. pinta(t, normal) -> funcao(face, w, h)."""
        ponto, raio = trilha(pontos, raios, lado)
        for i in range(n):
            a, b, t = ponto(i / n), ponto((i + 1) / n), (i + 0.5) / n
            self.fatia(osso, a, b - a, raio(t), float(np.linalg.norm(b - a)) * sobra, lambda normal: pinta(t, normal))
        return ponto, raio

    def fita(self, osso, pontos, larg, img, n=6, centro=(0, 28.4, 0), quina=0.34, sobra=1.14):
        """Mecha de cabelo em 3D: fita dobrada no meio, com a quina pra fora, seguindo a curva.

        img e a mecha inteira pintada (raiz em cima), com a ponta recortada na transparencia.
        """
        ponto, _ = trilha(pontos, (1, 1))
        r = self.cola(img)
        w2, alto = larg / 2, quina * larg / 2
        lw = math.hypot(w2, alto)
        for i in range(n):
            a, b = ponto(i / n), ponto((i + 1) / n)
            c = float(np.linalg.norm(b - a))
            T = (b - a) / c
            N = (a + b) / 2 - np.array(centro, float)
            N -= N.dot(T) * T
            N /= np.linalg.norm(N)
            B, p = np.cross(T, N), a + N * alto
            for q in (-1, 1):
                fora = (N * w2 + q * B * alto) / lw
                R = np.stack([np.cross(-T, fora), -T, fora], 1)
                self.cubo(osso, (p[0] - (lw if q > 0 else 0), p[1] - c * sobra, p[2]), (lw, c * sobra, 0),
                          lambda f, _w, _h, q=q, i=i: r.parte(r.w / 2 if q > 0 else 0, r.h * i / n, r.w / 2, r.h / n), euler(R), tuple(p), faces=("south",))

    # ----------------------------------------------------------------- salvar
    def salva(self, geo: Path, png: Path):
        tex = self.arruma_textura()
        dados = {"format_version": "1.12.0", "minecraft:geometry": [{
            "description": {"identifier": self.ident, "texture_width": self.larg, "texture_height": self.alt,
                            "visible_bounds_width": self.caixa[0], "visible_bounds_height": self.caixa[1],
                            "visible_bounds_offset": list(self.desloc)},
            "bones": [{k: v for k, v in o.items() if k != "cubes" or v} for o in self.ossos.values()]}]}
        geo.parent.mkdir(parents=True, exist_ok=True)
        png.parent.mkdir(parents=True, exist_ok=True)
        geo.write_text(json_compacto(dados) + "\n", "utf-8")
        Image.fromarray(tex, "RGBA").save(png, optimize=True)
        n = sum(len(o["cubes"]) for o in self.ossos.values())
        print(f"{self.ident}: {n} cubos, textura {self.larg}x{self.alt} ({self.usado}/{self.alt} usada)")


def arred(v):
    v = round(float(v), 3)
    return int(v) if v == int(v) else v


def json_compacto(d, nivel=0):
    """JSON legivel, com listas de numeros e cubos numa linha so."""
    ident = "  " * nivel
    if isinstance(d, dict):
        curto = json.dumps(d, ensure_ascii=False)
        if len(curto) < 110 or "origin" in d:
            return curto
        return "{\n" + ",\n".join(f"{ident}  {json.dumps(k, ensure_ascii=False)}: {json_compacto(v, nivel + 1)}" for k, v in d.items()) + f"\n{ident}}}"
    if isinstance(d, list) and d and not all(isinstance(x, (int, float, str)) for x in d):
        return "[\n" + ",\n".join(f"{ident}  {json_compacto(x, nivel + 1)}" for x in d) + f"\n{ident}]"
    return json.dumps(d, ensure_ascii=False)


def trilha(pontos, raios, lado=1):
    """Curva suave (Catmull-Rom) que passa pelos pontos: ponto(t) e raio(t), com t de 0 a 1."""
    def ponto(t):
        k = t * (len(pontos) - 1)
        i = min(int(k), len(pontos) - 2)
        f, P = k - i, lambda q: np.array(pontos[max(0, min(len(pontos) - 1, q))], float)
        p0, p1, p2, p3 = P(i - 1), P(i), P(i + 1), P(i + 2)
        return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3) * np.array([lado, 1, 1])

    def raio(t):
        return float(np.interp(t, np.linspace(0, 1, len(raios)), raios))
    return ponto, raio


def gira_pra(d):
    """Rotacao que faz uma caixa pendurada (apontando pra baixo) apontar pra direcao d."""
    n = math.sqrt(sum(v * v for v in d))
    dx, dy, dz = (v / n for v in d)
    rx = math.acos(max(-1, min(1, -dy)))
    ry = math.atan2(dx, -dz) if math.hypot(dx, dz) > 1e-6 else 0.0
    return (-math.degrees(rx), -math.degrees(ry), 0)


def base(d, giro=0.0):
    """Eixos de uma caixa pendurada na direcao d, sempre de frente pro -Z e girada em volta dela mesma."""
    d = np.asarray(d, float) / np.linalg.norm(d)
    frente = np.array([0, 0, -1.0])
    frente = frente - frente.dot(d) * d
    frente /= np.linalg.norm(frente)
    R = np.stack([np.cross(d, frente), -d, -frente], 1)
    c, s = math.cos(math.radians(giro)), math.sin(math.radians(giro))
    return R @ np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def euler(R):
    """Matriz -> angulos do arquivo de geometria (o jogo gira X, depois Y, depois Z, com X e Z invertidos)."""
    b = math.asin(max(-1, min(1, -R[2, 0])))
    c, a = math.atan2(R[2, 1], R[2, 2]), math.atan2(R[1, 0], R[0, 0])
    return (-math.degrees(c), math.degrees(b), -math.degrees(a))


# ---------------------------------------------------------------------- pintura
def rgba(rgb, a=255):
    rgb = np.clip(np.asarray(rgb, float), 0, 255)
    al = np.full(rgb.shape[:2] + (1,), a, float) if np.isscalar(a) else np.asarray(a, float)[..., None]
    return np.concatenate([rgb, al], 2).round().astype(np.uint8)


def liso(cor, w, h, ruido=3, semente=0):
    r = np.random.default_rng(semente)
    return np.asarray(cor, float) + r.normal(0, ruido, (h, w, 1))


def redim(a, w, h):
    im = Image.fromarray(np.clip(a, 0, 255).round().astype(np.uint8))
    return np.asarray(im.resize((max(1, w), max(1, h)), Image.LANCZOS), float)


def sombra(a, cima=1.0, baixo=1.0, lados=1.0):
    """Escurece as bordas de leve pra dar volume."""
    h, w = a.shape[:2]
    y = np.linspace(cima, baixo, h)[:, None, None]
    x = (1 - (1 - lados) * np.abs(np.linspace(-1, 1, w)) ** 3)[None, :, None]
    a = a.copy()
    a[..., :3] *= y * x
    return a


def desenho(w, h, funcao, sup=8):
    """Desenha com antisserrilhado. funcao(draw, escala) recebe coordenadas em pixels finais * escala."""
    im = Image.new("RGBA", (w * sup, h * sup), (0, 0, 0, 0))
    funcao(ImageDraw.Draw(im), sup)
    return im.resize((w, h), Image.BOX)


def recorte_duro(im, corte=110):
    """Transparencia tudo-ou-nada (o jogo descarta pixel meio transparente)."""
    a = np.asarray(im).astype(float)
    al = a[..., 3:4]
    cor = np.where(al > 0, a[..., :3], 0)
    return np.concatenate([cor, np.where(al >= corte, 255, 0)], 2).round().astype(np.uint8)


def traco(d, pts, larg, cor, e):
    pts = [(x * e, y * e) for x, y in pts]
    d.line(pts, fill=cor, width=max(1, round(larg * e)), joint="curve")
    r = larg * e / 2
    for x, y in (pts[0], pts[-1]):
        d.ellipse([x - r, y - r, x + r, y + r], fill=cor)


def curva(p0, p1, p2, n=24):
    return [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c for a, b, c in zip(p0, p1, p2)) for t in np.linspace(0, 1, n)]
