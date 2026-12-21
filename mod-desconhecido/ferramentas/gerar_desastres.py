#!/usr/bin/env python3
"""Gera o visual dos desastres do Natural Disaster:

  RP/models/entity e RP/textures/entity     o meteoro e o tornado
  RP/textures/particle/desastres.png        as figurinhas das particulas
  RP/particles                              fogo, chuva, neve, faisca, poeira...
  RP/fogs                                   a cor do ar em cada desastre

  pip install pillow numpy
  python gerar_desastres.py
"""
import json
import math
from itertools import permutations
from pathlib import Path

import numpy as np
from PIL import Image

from modelagem import Modelo, desenho, rgba

RP = Path(__file__).resolve().parent.parent / "RP"
GEO, TEX = RP / "models" / "entity", RP / "textures" / "entity" / "desconhecido"


# --------------------------------------------------------------------- meteoro
def modelo_meteoro():
    """Bola de pedra rachada, com fogo saindo pelas rachaduras."""
    m = Modelo("geometry.desconhecido.meteoro", 256, 256, (5, 5), (0, 1, 0), dens=1.25)
    m.osso("root", (0, 0, 0))
    m.osso("pedra", (0, 16, 0), "root")
    sorteio = np.random.default_rng(7)

    def pinta(face, w, h):
        y, x = np.mgrid[0:h, 0:w]
        pontos = sorteio.uniform((-2, -2), (h + 2, w + 2), (max(5, w * h // 60), 2))
        d = np.sort(np.hypot(y[..., None] - pontos[:, 0], x[..., None] - pontos[:, 1]), axis=2)
        racha = np.clip(1 - (d[..., 1] - d[..., 0]) / 2.2, 0, 1)[..., None] ** 1.5
        pedra = np.array((118, 58, 30), float) * (0.75 + 0.5 * sorteio.random((h, w, 1)))
        fogo = np.array((255, 214, 92), float) * racha + np.array((236, 92, 18), float) * (1 - racha)
        return rgba(pedra * (1 - np.sqrt(racha)) + fogo * np.sqrt(racha))

    for tam in sorted({*permutations((32, 12, 12)), *permutations((27, 19, 12)), (21, 21, 21)}):
        m.cubo("pedra", (-tam[0] / 2, 16 - tam[1] / 2, -tam[2] / 2), tam, pinta)
    m.salva(GEO / "desconhecido_meteoro.geo.json", TEX / "meteoro.png")


# --------------------------------------------------------------------- tornado
ALTURA, ANEIS, LADOS = 21.0, 10, 12


def raio(alto):
    """Fininho embaixo, bem aberto em cima (tudo em blocos)."""
    return 0.8 + 6.0 * (alto / ALTURA) ** 1.7


def modelo_tornado():
    """Um funil de aneis de vento. Cada anel e um osso, pra girar no ritmo dele."""
    m = Modelo("geometry.desconhecido.tornado", 512, 512, (18, 26), (0, 12, 0))
    m.osso("root", (0, 0, 0))
    sorteio = np.random.default_rng(3)
    passo = ALTURA / ANEIS
    for i in range(ANEIS):
        base, topo = i * passo, (i + 1.12) * passo
        for camada, aperto in (("", 1.0), ("_dentro", 0.72)):
            nome = m.osso(f"anel{i}{camada}", (0, base * 16, 0), "root")
            r0, r1 = raio(base) * 16 * aperto, raio(min(topo, ALTURA)) * 16 * aperto
            faixa = m.cola(vento(sorteio, 20 * LADOS, 26, i / (ANEIS - 1), escuro=bool(camada)))
            alto = (topo - base) * 16
            comp = math.hypot(alto, r1 - r0)
            aberto = math.degrees(math.atan2(r1 - r0, alto))
            meio = (r0 + r1) / 2
            larg = 2 * math.pi * max(r0, r1) / LADOS * 1.02
            for k in range(LADOS):
                # a placa nasce na frente (z negativo), deita pra fora e roda ate o lugar dela
                m.cubo(nome, (-larg / 2, base * 16 + alto / 2 - comp / 2, -meio), (larg, comp, 0),
                       lambda f, _w, _h, k=k: faixa.parte(20 * k, 0, 20, 26),
                       rot=(aberto, 0, 0), pivo=(0, base * 16 + alto / 2, -meio), faces=("north", "south"))
                m.ossos[nome]["cubes"][-1]["_giro"] = 360 / LADOS * k
    gira_placas(m)
    m.salva(GEO / "desconhecido_tornado.geo.json", TEX / "tornado.png")
    grava(RP / "animations" / "desconhecido_tornado.animation.json", {"format_version": "1.8.0", "animations": {
        "animation.desconhecido_tornado.gira": {"loop": True, "bones": {
            f"anel{i}{camada}": {
                "rotation": [0, f"query.life_time * {round((430 - 24 * i) * ritmo)}", 0],
                "position": [f"{0.9 * i:.1f} * math.sin(query.life_time * 95 - {26 * i})", 0,
                             f"{0.9 * i:.1f} * math.cos(query.life_time * 80 - {26 * i})"],
            } for i in range(ANEIS) for camada, ritmo in (("", 1), ("_dentro", 1.35))}}}})


def gira_placas(m):
    """Um cubo so aceita um pivo: junta as duas rotacoes (deitar e rodar em volta do funil) numa so."""
    from modelagem import euler
    for osso in m.ossos.values():
        for c in osso["cubes"]:
            giro = math.radians(c.pop("_giro"))
            deita = math.radians(-c["rotation"][0])
            rx = np.array([[1, 0, 0], [0, math.cos(deita), -math.sin(deita)], [0, math.sin(deita), math.cos(deita)]])
            ry = np.array([[math.cos(giro), 0, math.sin(giro)], [0, 1, 0], [-math.sin(giro), 0, math.cos(giro)]])
            pivo = np.array(c["pivot"], float)
            novo = ry @ pivo
            c["origin"] = [round(float(v), 3) for v in np.array(c["origin"]) + novo - pivo]
            c["pivot"] = [round(float(v), 3) for v in novo]
            c["rotation"] = [round(float(v), 3) for v in euler(ry @ rx)]


def vento(sorteio, w, h, alto, escuro):
    """Riscos de vento deitados, com vao entre eles. Embaixo e cor de poeira, em cima cor de nuvem."""
    a = np.zeros((h, w, 4))
    poeira, nuvem = np.array((150, 132, 110), float), np.array((206, 212, 220), float)
    cor = (poeira * (1 - alto) + nuvem * alto) * (0.62 if escuro else 1)
    for y in range(h):
        x = int(sorteio.integers(0, w))
        fim = x + w
        while x < fim:
            comp = int(sorteio.integers(14, 70))
            if sorteio.random() < (0.72 if escuro else 0.55):
                a[y, np.arange(x, x + comp) % w] = [*(cor * sorteio.uniform(0.84, 1.12)), 255]
            x += comp + int(sorteio.integers(2, 12))
    return np.clip(a, 0, 255).astype(np.uint8)


# ------------------------------------------------------------------ figurinhas
FOLHA = (64, 64)


def folha():
    """As figurinhas das particulas, todas em branco: quem da a cor e a particula."""
    im = Image.new("RGBA", FOLHA, (0, 0, 0, 0))
    y, x = np.mgrid[0:16, 0:16] + 0.5
    longe = np.hypot(x - 8, y - 8) / 8
    # 0,0: fumacinha macia
    im.paste(borrao(np.clip(1 - longe, 0, 1) ** 1.2), (0, 0))
    # 16,0: labareda, quadradinha mas com a borda mole
    im.paste(borrao(np.clip(1.25 - np.maximum(abs(x - 8), abs(y - 8)) / 6.4, 0, 1)), (16, 0))
    # 32,0: o alvo do meteoro
    def alvo(d, e):
        for r, larg in ((15.4, 2.2), (8.6, 1.3)):
            d.ellipse([(16 - r) * e, (16 - r) * e, (16 + r) * e, (16 + r) * e], outline=(255,) * 4, width=round(larg * e))
        for a, b in (((16, 0.5), (16, 6)), ((16, 26), (16, 31.5)), ((0.5, 16), (6, 16)), ((26, 16), (31.5, 16))):
            d.line([a[0] * e, a[1] * e, b[0] * e, b[1] * e], fill=(255,) * 4, width=round(2.2 * e))
        d.ellipse([14 * e, 14 * e, 18 * e, 18 * e], fill=(255,) * 4)
    im.paste(desenho(32, 32, alvo), (32, 0))
    # 0,16: gota comprida
    gota = np.zeros((16, 2))
    gota[:, :] = np.linspace(0.1, 1, 16)[:, None]
    im.paste(borrao(gota), (0, 16))
    # 8,16: floco
    floco = np.zeros((7, 7))
    floco[3, :] = floco[:, 3] = 1
    floco[[1, 1, 5, 5], [1, 5, 1, 5]] = 0.8
    im.paste(borrao(floco), (8, 16))
    # 16,16: faisca
    im.paste(desenho(16, 16, lambda d, e: d.polygon([(x * e, y * e) for x, y in ((9, 0), (3, 8.6), (7, 8.6), (5, 16), (13, 6.2), (8.8, 6.2), (12, 0))],
                                                    fill=(255,) * 4)), (16, 16))
    # 0,32: espuma
    def espuma(d, e):
        for cx, cy, r in ((5, 9, 4.2), (10, 7, 4.6), (11, 12, 3.2)):
            d.ellipse([(cx - r) * e, (cy - r) * e, (cx + r) * e, (cy + r) * e], fill=(255,) * 4)
    im.paste(desenho(16, 16, espuma), (0, 32))
    (RP / "textures" / "particle").mkdir(exist_ok=True)
    im.save(RP / "textures" / "particle" / "desastres.png", optimize=True)


def borrao(forca):
    a = np.full((*forca.shape, 4), 255, np.uint8)
    a[..., 3] = (forca * 255).round()
    return Image.fromarray(a, "RGBA")


FIGURAS = {"fumaca": (0, 0, 16, 16), "fogo": (16, 0, 16, 16), "alvo": (32, 0, 32, 32), "gota": (0, 16, 2, 16),
           "floco": (8, 16, 7, 7), "faisca": (16, 16, 16, 16), "espuma": (0, 32, 16, 16)}


# ------------------------------------------------------------------ particulas
def particula(nome, figura, tamanho, vida, cores, quantas=1, ritmo=None, forma=None, rapidez=0, puxa=(0, 0, 0), freio=0,
              brilha=False, olha="lookat_xyz", bate=False, gira=True):
    """cores: {momento da vida de 0 a 1: (r, g, b, a)}. Com `ritmo` ela sai sem parar, senao e um estouro so."""
    idade = "v.particle_age / v.particle_lifetime"
    partes = {
        **({"minecraft:emitter_rate_steady": {"spawn_rate": ritmo, "max_particles": round(ritmo * 3)},
            "minecraft:emitter_lifetime_looping": {"active_time": 10}} if ritmo else
           {"minecraft:emitter_rate_instant": {"num_particles": quantas}, "minecraft:emitter_lifetime_once": {"active_time": 0.1}}),
        **(forma or {"minecraft:emitter_shape_point": {}}),
        "minecraft:particle_lifetime_expression": {"max_lifetime": vida},
        "minecraft:particle_initial_speed": rapidez,
        "minecraft:particle_motion_dynamic": {"linear_acceleration": list(puxa), "linear_drag_coefficient": freio},
        **({"minecraft:particle_initial_spin": {"rotation": "math.random(0, 360)", "rotation_rate": "math.random(-90, 90)"}} if gira else {}),
        **({"minecraft:particle_motion_collision": {"collision_radius": 0.05, "expire_on_contact": True}} if bate else {}),
        "minecraft:particle_appearance_billboard": {
            "size": [t.replace("IDADE", idade) if isinstance(t, str) else t for t in tamanho],
            "facing_camera_mode": olha,
            "uv": {"texture_width": FOLHA[0], "texture_height": FOLHA[1], "uv": list(FIGURAS[figura][:2]), "uv_size": list(FIGURAS[figura][2:])}},
        "minecraft:particle_appearance_tinting": {"color": {"interpolant": idade, "gradient": {f"{t:.2f}": list(cor) for t, cor in cores.items()}}},
    }
    grava(RP / "particles" / f"{nome}.json", {"format_version": "1.10.0", "particle_effect": {
        "description": {"identifier": f"desconhecido:{nome}", "basic_render_parameters": {
            "material": "particles_add" if brilha else "particles_blend", "texture": "textures/particle/desastres"}},
        "components": partes}})


def bola(r, centro=0, fora="outwards"):
    return {"minecraft:emitter_shape_sphere": {"offset": [0, centro, 0], "radius": r, "direction": fora}}


def nuvem(meia, rumo):
    """Uma chapa la em cima, de onde a chuva cai."""
    return {"minecraft:emitter_shape_box": {"half_dimensions": [meia, 0.5, meia], "direction": list(rumo)}}


def particulas():
    # presas no meteoro, por isso o centro fica um bloco acima do pe dele
    particula("rastro", "fogo", ("1.5 * (1 - 0.85 * IDADE)",) * 2, "math.random(0.35, 0.8)",
              {0: (1, 0.92, 0.55, 1), 0.35: (1, 0.55, 0.12, 0.9), 1: (0.8, 0.12, 0.02, 0)}, ritmo=70, forma=bola(0.7, 1),
              rapidez="math.random(0, 1.2)", brilha=True)
    particula("rastro_fumaca", "fumaca", ("0.8 + 1.5 * IDADE",) * 2, "math.random(1, 1.9)",
              {0: (0.25, 0.16, 0.1, 0), 0.25: (0.2, 0.17, 0.15, 0.55), 1: (0.3, 0.3, 0.3, 0)}, ritmo=26, forma=bola(0.5, 1),
              rapidez=0.3, puxa=(0, 0.4, 0))
    particula("alvo", "alvo", ("3.2 - 0.5 * IDADE",) * 2, 0.5, {0: (1, 0.1, 0.05, 0.5), 0.4: (1, 0.15, 0.05, 1), 1: (1, 0.1, 0.05, 0.35)},
              olha="emitter_transform_xz", gira=False)
    chuva = dict(figura="gota", vida=1.7, gira=False, olha="lookat_y", bate=True)
    particula("chuva", tamanho=(0.022, 0.55), quantas=85, forma=nuvem(15, (0.12, -1, 0.06)), rapidez=24,
              cores={0: (0.62, 0.74, 0.95, 0.75), 1: (0.62, 0.74, 0.95, 0.75)}, **chuva)
    particula("chuva_acida", tamanho=(0.03, 0.5), quantas=85, forma=nuvem(15, (0.05, -1, 0.05)), rapidez=20,
              cores={0: (0.55, 1, 0.15, 0.9), 1: (0.55, 1, 0.15, 0.9)}, **chuva)
    particula("neve", "floco", ("0.07 + 0.05 * v.particle_random_1",) * 2, 2.4, {0: (1, 1, 1, 0.95), 1: (1, 1, 1, 0.95)}, quantas=70,
              forma=nuvem(17, (0.6, -1, 0.3)), rapidez="math.random(11, 15)", bate=True)
    particula("poeira", "fumaca", ("0.35 + 0.6 * IDADE",) * 2, "math.random(0.5, 1.1)",
              {0: (0.55, 0.4, 0.28, 0.85), 1: (0.6, 0.48, 0.36, 0)}, quantas=9, forma=bola(0.5), rapidez="math.random(0.5, 2)", puxa=(0, 1, 0), freio=2)
    particula("faisca", "faisca", ("0.22 * (1 - IDADE) + 0.06",) * 2, "math.random(0.2, 0.45)",
              {0: (1, 1, 0.75, 1), 1: (0.75, 0.6, 1, 0.2)}, quantas=16, forma=bola(1.2), rapidez="math.random(1, 4)", brilha=True)
    particula("espuma", "espuma", ("0.5 + 0.5 * IDADE",) * 2, "math.random(0.5, 1)",
              {0: (0.92, 0.97, 1, 0.95), 1: (0.85, 0.94, 1, 0)}, quantas=10, forma=bola(1.6), rapidez="math.random(1, 4)", puxa=(0, -7, 0))
    particula("acido", "fumaca", ("0.2 + 0.4 * IDADE",) * 2, "math.random(0.5, 1)",
              {0: (0.55, 0.95, 0.2, 0.9), 1: (0.5, 0.7, 0.3, 0)}, quantas=7, forma=bola(0.4), rapidez=0.6, puxa=(0, 1.4, 0), freio=1)
    # presa no pe do tornado
    particula("redemoinho", "fumaca", ("0.7 + 1.3 * IDADE",) * 2, "math.random(0.7, 1.4)",
              {0: (0.55, 0.47, 0.38, 0), 0.2: (0.55, 0.47, 0.38, 0.7), 1: (0.6, 0.55, 0.48, 0)}, ritmo=45,
              forma={"minecraft:emitter_shape_disc": {"radius": 3.2, "direction": "outwards"}}, rapidez="math.random(1, 4)", puxa=(0, 5, 0), freio=0.5)


# -------------------------------------------------------------------- nevoas
# nome: (onde comeca, onde fecha, cor), em blocos
NEVOAS = {
    "ilha": (55, 125, "#7EC4F2"),
    "fogo": (28, 105, "#A8715A"),
    "tempestade": (14, 82, "#46515F"),
    "acida": (12, 84, "#7C9A45"),
    "nevasca": (3, 46, "#E2EBF2"),
    "ventania": (22, 92, "#9A8D78"),
}


def nevoas():
    (RP / "fogs").mkdir(exist_ok=True)
    for nome, (perto, longe, cor) in NEVOAS.items():
        ar = {"fog_start": perto, "fog_end": longe, "fog_color": cor, "render_distance_type": "fixed"}
        agua = {"fog_start": 0, "fog_end": 32, "fog_color": "#1F6FC4", "render_distance_type": "fixed"}
        grava(RP / "fogs" / f"{nome}.json", {"format_version": "1.16.100", "minecraft:fog_settings": {
            "description": {"identifier": f"desconhecido:{nome}"}, "distance": {"air": ar, "weather": ar, "water": agua}}})


def grava(arquivo, dados):
    arquivo.write_text(json.dumps(dados, indent=2, ensure_ascii=False) + "\n", "utf-8")


if __name__ == "__main__":
    modelo_meteoro()
    modelo_tornado()
    folha()
    particulas()
    nevoas()
