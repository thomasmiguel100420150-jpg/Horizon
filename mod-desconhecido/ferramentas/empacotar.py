#!/usr/bin/env python3
"""Junta BP e RP no Desconhecido.mcaddon, que é o arquivo que o Minecraft abre.

Uso: python3 ferramentas/empacotar.py
"""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

RAIZ = Path(__file__).resolve().parent.parent
SAIDA = RAIZ / "Desconhecido.mcaddon"
PASTAS = {"BP": "Desconhecido_BP", "RP": "Desconhecido_RP"}

with ZipFile(SAIDA, "w", ZIP_DEFLATED, compresslevel=9) as pacote:
    for pasta, nome in PASTAS.items():
        for arquivo in sorted((RAIZ / pasta).rglob("*")):
            if arquivo.is_file():
                # data fixa: se nada mudou, o arquivo sai igualzinho
                dentro = ZipInfo(f"{nome}/{arquivo.relative_to(RAIZ / pasta).as_posix()}", (2026, 1, 1, 0, 0, 0))
                dentro.compress_type = ZIP_DEFLATED
                dentro.external_attr = 0o644 << 16
                pacote.writestr(dentro, arquivo.read_bytes())

print(f"{SAIDA} ({SAIDA.stat().st_size / 1e6:.1f} MB)")
