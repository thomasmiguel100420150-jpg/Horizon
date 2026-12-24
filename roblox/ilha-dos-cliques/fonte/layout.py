"""Traçado da ilha (studs; X leste, Z sul, Y cima). Tudo que é posição mora aqui."""
import math, random
from shapely.geometry import Polygon, LineString, Point
ANDAR = 16.0                       # WalkSpeed padrão
PRACA = (0, 0, 32)
NASCER = (0, 20)
TREINO = (-86, 6, 31)
OVOS = (86, 14, 25)
LOJA = (74, -48, 18)
ALTAR = (27, -102, 20)
ALTO = 18                          # altura do platô do altar
ESCADA = dict(x=26, z0=-40, z1=-76, larg=14)
PORTOES = {'Deserto': (66, 88), 'Neve': (0, 111), 'Vulcao': (-66, 88)}

PLATO = [(-30, -84), (-13, -78), (2, -74), (17, -76), (35, -76), (48, -79), (57, -90), (58, -106), (49, -120),
         (28, -127), (3, -125), (-19, -118), (-33, -103)]
LABIO = ((-30, -84), (-13, -78))    # borda por onde a cachoeira cai
OMBRO_L = [(35, -58), (49, -66), (62, -78), (70, -95), (64, -110), (49, -112), (44, -86), (35, -80)]
OMBRO_O = [(17, -56), (17, -80), (2, -80), (-7, -76), (-9, -68), (3, -58)]
ALTO_OMBRO = 8

def contorno():
    """borda da ilha: raio por ângulo (0 = norte, horário) com irregularidade; boca do rio reta"""
    rnd = random.Random(5); base = {0: 136, 20: 135, 45: 121, 70: 120, 95: 121, 120: 116, 143: 118, 165: 115, 180: 119, 195: 115,
                                    217: 118, 240: 118, 265: 124, 290: 122, 340: 131, 360: 136}
    ks = sorted(base); pts = []
    for i in range(30):
        a = i * 12
        if 303 < a < 325: continue
        lo = max(k for k in ks if k <= a); hi = min(k for k in ks if k > a) if a < 360 else 360
        r = base[lo] + (base[hi] - base[lo]) * (a - lo) / (hi - lo) + rnd.uniform(-2.5, 2.5)
        aa = math.radians(a); pts.append((a, r * math.sin(aa), -r * math.cos(aa)))
    pts += [(312.5, BOCA[0][0], BOCA[0][1]), (318, BOCA[1][0], BOCA[1][1])]
    return [(x, z) for a, x, z in sorted(pts)]
BOCA = ((-90, -82), (-81, -91))     # onde o rio cai pra fora da ilha
RIO = [(-25, -78), (-31, -64), (-46, -62), (-62, -69), (-76, -79), (-92, -93)]
def agua():
    lago = Polygon([(-31.6, -84), (-11.5, -77), (-14, -64), (-21, -54), (-34, -50), (-46, -55), (-45, -67), (-36, -74)])
    w = 5.2; f = [(-45, -55), (-52, -57.5), (-66, -64), (-78, -72), BOCA[0], BOCA[1], (-72, -84), (-58, -76), (-45, -68)]
    return lago.union(Polygon(f)).buffer(0)
AGUA_ALTA = [(-30, -84), (-13, -78), (-11, -90), (-6, -104), (-13, -112), (-24, -108), (-26, -96)]

CAMINHOS = {                        # nome: (pontos, largura)
    'Treino': ([(-29, 1), (-43, 5), (-57, 6)], 12),
    'Ovos': ([(29, 3), (46, 11), (63, 14)], 12),
    'Loja': ([(26, -16), (44, -31), (60, -41)], 11),
    'Rebirth': ([(17, -25), (25, -33), (26, -41)], 13),
    'Deserto': ([(19, 24), (42, 52), (65.4, 87.2)], 11),
    'Neve': ([(0, 30), (-3, 62), (0, 110.5)], 11),
    'Vulcao': ([(-19, 24), (-40, 54), (-65.4, 87.2)], 11),
}
