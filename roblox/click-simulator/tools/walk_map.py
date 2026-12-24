"""Anda pelo mapa peça por peça: degrau de até 2 studs, corpo de 5 studs de altura e 1 de raio.

    python3 tools/walk_map.py peças.json      # peças.json sai do gen_map.py
"""
import json
import math
import sys

import numpy as np

parts = [p for p in json.load(open(sys.argv[1])) if p["solid"] and p["name"] != "Barrier"]
C = np.array([p["pos"] for p in parts])
R = np.array([p["rot"] for p in parts])
H = np.array([p["size"] for p in parts]) / 2
KIND = np.array([p["shape"] for p in parts])
REACH = np.linalg.norm(H, axis=1)


def spans(x, z):
    """Intervalos (y baixo, y alto) que a reta vertical em (x, z) atravessa em cada peça."""
    near = np.hypot(C[:, 0] - x, C[:, 2] - z) <= REACH
    out = []
    for c, r, h, kind in zip(C[near], R[near], H[near], KIND[near]):
        o, d = r.T @ (np.array([x, 0, z]) - c), r.T @ np.array([0.0, 1, 0])
        planes = [(s * np.eye(3)[i], h[i]) for i in range(3) for s in (1, -1)]
        if kind == "wedge":  # rampa: alta atrás (+Z)
            planes.append((np.array([0, h[2], -h[1]]) / math.hypot(h[1], h[2]), 0))
        if kind == "cyl":
            planes = planes[:2] + [(np.array([0, math.cos(a), math.sin(a)]), h[1]) for a in np.arange(0, 2 * math.pi, math.pi / 12)]
        lo, hi = -1e9, 1e9
        for n, limit in planes:
            a, b = n @ d, limit - n @ o
            if abs(a) < 1e-9:
                if b < 0:
                    lo = 1e9
            elif a > 0:
                hi = min(hi, b / a)
            else:
                lo = max(lo, b / a)
        if lo < hi:
            out.append((lo, hi))
    return out


def walk(name, points, goal):
    y, travelled = 0.8, 0
    for (x1, z1), (x2, z2) in zip(points, points[1:]):
        n = max(1, int(math.hypot(x2 - x1, z2 - z1) / 0.5))
        for i in range(n + 1):
            x, z = x1 + (x2 - x1) * i / n, z1 + (z2 - z1) * i / n
            tops = [hi for _, hi in spans(x, z) if hi <= y + 2]
            if not tops or max(tops) < y - 4:
                return print(f"FALHA {name}: buraco em ({x:.0f}, {z:.0f})") or False
            y = max(tops)
            for dx, dz in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
                if any(lo < y + 5 and hi > y + 2.1 for lo, hi in spans(x + dx, z + dz)):
                    return print(f"FALHA {name}: parede em ({x:.0f}, {z:.0f}), altura {y:.1f}") or False
            travelled += 0.5
    ok = abs(y - goal) < 2
    print("ok   " if ok else "FALHA", f"{name}: {travelled:.0f} studs, chega na altura {y:.1f}")
    return ok


ring = lambda a, r=20: (r * math.cos(math.radians(a)), -r * math.sin(math.radians(a)))
around = lambda a, b: [ring(a + (b - a) * i / 12) for i in range(13)]
start = ring(232, 28)
sx, sz = 0.6, -0.8
stair = lambda t: (62 + sx * t, -52 + sz * t)
routes = {
    "treino": ([start, *around(232, 156), (-33, -14.5), (-68, -35), (-80, -42)], 0.8),
    "rebirth": ([start, *around(232, 404), (27, -26), stair(-5), stair(20), stair(45), stair(66)], 29.5),
    "loja": ([start, *around(232, 363), (38, -2), (108, -5), (118, -4)], 0.6),
    "ovos": ([start, *around(232, 317), (28, 26), (66, 57.5), (85, 72)], 0.6),
    "portão deserto": ([start, *around(232, 277), (4, 38), (13, 143)], 0),
    "portão neve": ([start, (-24, 30), (-91, 110)], 0),
    "portão vulcão": ([start, *around(232, 194), (-37, 8), (-158, 21)], 0),
}
results = [walk(name, *route) for name, route in routes.items()]
sys.exit(not all(results))
