import math, layout as L
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Polygon as MP, Rectangle, FancyArrow
from shapely.geometry import LineString
from matplotlib import font_manager as fm; import glob, os
for f in glob.glob(os.path.expanduser('~/checar/node_modules/**/*redoka*.ttf'), recursive=True): fm.fontManager.addfont(f); plt.rcParams['font.family'] = fm.FontProperties(fname=f).get_name()
fig, ax = plt.subplots(figsize=(12, 13)); fig.patch.set_facecolor('#8fd6ff'); ax.set_facecolor('#8fd6ff')
def poly(p, c, **k): ax.add_patch(MP(p, closed=True, fc=c, **k))
poly(L.contorno(), '#7ed64b', ec='#a8713d', lw=7)
poly(list(L.agua().exterior.coords), '#38b6ff')
for p in (L.OMBRO_L, L.OMBRO_O): poly(p, '#9be36a', ec='#9a8fb5', lw=4)
poly(L.PLATO, '#b4ef7e', ec='#8579a3', lw=6); poly(L.AGUA_ALTA, '#38b6ff')
for pts, w in L.CAMINHOS.values():
    g = LineString(pts).buffer(w / 2); poly(list(g.exterior.coords), '#ffe3a6')
E = L.ESCADA; ax.add_patch(Rectangle((E['x'] - 7, E['z1']), 14, 36, fc='#e9e4f5', ec='#8579a3'))
for k in range(1, 18): ax.plot([E['x'] - 7, E['x'] + 7], [E['z0'] - 2 * k] * 2, c='#8579a3', lw=.8)
def area(c, cor, t, sub, dy=0):
    ax.add_patch(Circle(c[:2], c[2], fc=cor, ec='white', lw=4))
    ax.text(c[0], c[1] + dy, t, ha='center', va='center', fontsize=19, color='white', path_effects=pe)
    ax.text(c[0], c[1] + dy + 8, sub, ha='center', va='center', fontsize=10.5, color='white', path_effects=pe2)
import matplotlib.patheffects as P
pe = [P.withStroke(linewidth=5, foreground='#2b2350')]; pe2 = [P.withStroke(linewidth=3, foreground='#2b2350')]
area(L.PRACA, '#ffd9a0', 'SPAWN', '4 pontos de nascer', 14)
ax.add_patch(Circle((0, -3), 9, fc='#ffc52e', ec='#d98b00', lw=4)); ax.text(0, -3, 'MARCO\nmoeda gigante', ha='center', va='center', fontsize=9, color='white', path_effects=pe2)
area(L.TREINO, '#ff7a59', 'TREINO', '12 botões', -3)
for k in range(12):
    a = k * math.pi / 6 + .26; ax.add_patch(Circle((L.TREINO[0] + 23 * math.cos(a), L.TREINO[1] + 23 * math.sin(a)), 2.2, fc='#ffe14d', ec='#2b2350'))
area(L.OVOS, '#c77dff', 'OVOS', '3 ovos + pets', -3); area(L.LOJA, '#ff4f8b', 'LOJA', 'barraquinha', -3)
area(L.ALTAR, '#8b5cf6', 'REBIRTH', f'platô {L.ALTO} studs acima', -3)
for (n, (x, z)), c in zip(L.PORTOES.items(), ('#f2b33d', '#a6e6ff', '#ff4b2b')):
    d = math.hypot(x, z); u, v = x / d, z / d
    ax.plot([x, x + u * 40], [z, z + v * 40], c='#b07a45', lw=11, zorder=0)
    ax.add_patch(Circle((x + u * 57, z + v * 57), 19, fc=c, ec='#a8713d', lw=4))
    ax.text(x + u * 57, z + v * 57, {'Vulcao': 'VULCÃO'}.get(n, n.upper()) + '\n(futura)', ha='center', va='center', fontsize=12, color='white', path_effects=pe)
    ax.plot([x - v * 10, x + v * 10], [z + u * 10, z - u * 10], c='#2b2350', lw=9); ax.text(x - u * 9, z - v * 9, 'PORTÃO', ha='center', va='center', fontsize=10, color='white', path_effects=pe2)
ax.text(-43, -80, 'CACHOEIRA\ne lago', ha='center', fontsize=12, color='white', path_effects=pe2); ax.text(-103, -99, 'cai da ilha', ha='center', fontsize=10, color='white', path_effects=pe2)
def seg(pts, extra=0): return (sum(math.dist(a, b) for a, b in zip(pts, pts[1:])) + extra) / L.ANDAR
N = L.NASCER
T = {'Treino': (L.TREINO, 0), 'Ovos': (L.OVOS, 0), 'Loja': (L.LOJA, 0)}
for n, (pts, w) in L.CAMINHOS.items():
    fim = {'Treino': L.TREINO[:2], 'Ovos': L.OVOS[:2], 'Loja': L.LOJA[:2], 'Rebirth': L.ALTAR[:2]}.get(n) or L.PORTOES[n]
    t = seg([N] + pts + [fim]); m = pts[1]; ax.text(m[0], m[1], f'{t:.0f} s', ha='center', va='center', fontsize=12, color='#2b2350'); print(n, round(t, 1))
ax.plot([-150, -100], [168, 168], c='#2b2350', lw=4); ax.text(-125, 164, '50 studs', ha='center', fontsize=11, color='#2b2350')
ax.annotate('N', (140, -148), (140, -124), ha='center', fontsize=16, color='#2b2350', arrowprops=dict(arrowstyle='->', lw=3, color='#2b2350'))
ax.set_title('Ilha dos Cliques: planta vista de cima (tempo andando a partir do spawn)', fontsize=17, color='#2b2350')
ax.set_xlim(-160, 160); ax.set_ylim(190, -150); ax.set_aspect('equal'); ax.axis('off'); fig.tight_layout(); fig.savefig('../imagens/00_planta.png', dpi=110)
