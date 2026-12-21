#!/usr/bin/env python3
"""Gera a voz de todas as falas do Desconhecido (RP/sounds/desconhecido/*.ogg).

Usa o Piper (TTS que roda offline) com a voz brasileira "faber" (licenca CC0):
  pip install piper-tts sherpa-onnx numpy
  https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-pt_BR-faber-medium.tar.bz2

Cada fala e gravada algumas vezes. Se voce passar --whisper (pasta do
sherpa-onnx-whisper-small), um reconhecedor de voz escuta cada gravacao e fica
com a que da pra entender melhor; sem ele, fica a primeira.

  python gerar_vozes.py --modelo pt_BR-faber-medium.onnx --whisper sherpa-onnx-whisper-small

No fim ele registra os sons no pacote (sound_definitions.json) e escreve o texto
e a duracao de cada fala em BP/scripts/falas.js. Pra fazer so essa parte:

  python gerar_vozes.py --registro
"""
import argparse
import concurrent.futures as cf
import difflib
import json
import re
import subprocess
import tempfile
import unicodedata
from pathlib import Path

import numpy as np

AQUI = Path(__file__).resolve().parent
MOD = AQUI.parent
SAIDA = MOD / "RP" / "sounds" / "desconhecido"
TAXA = 44100

# velocidade (menor = mais rapido), variacao do tom, variacao do ritmo
JEITO = {
    "normal": dict(length_scale=1.02, noise_scale=0.60, noise_w_scale=0.75),
    "bravo": dict(length_scale=0.92, noise_scale=0.80, noise_w_scale=0.80),
    "monstro": dict(length_scale=1.10, noise_scale=0.66, noise_w_scale=0.70),
}

FIM = "loudnorm=I=-15:TP=-1.5:LRA=7,alimiter=limit=0.89"
FILTRO = {
    # voz limpa, so um pouquinho mais jovem que a original
    "normal": f"[0:a]highpass=f=80,rubberband=pitch=1.05:formant=preserved,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,{FIM}[o]",
    # mais na cara, com um tico de saturacao de quem ta gritando
    "bravo": f"[0:a]highpass=f=100,rubberband=pitch=1.08:formant=preserved,equalizer=f=2600:t=q:w=1.1:g=4,acompressor=threshold=-24dB:ratio=5:attack=3:release=60,volume=5dB,asoftclip=type=tanh,{FIM}[o]",
    # tres vozes juntas: uma grave na frente (da pra entender), um subgrave atras e uma rasgada bem baixinha
    "monstro": (
        "[0:a]highpass=f=50,asplit=3[a][b][c];"
        "[a]rubberband=pitch=0.76,equalizer=f=2400:t=q:w=0.9:g=6[a1];"
        "[b]rubberband=pitch=0.53,lowpass=f=1800,volume=0.40,adelay=12:all=1[b1];"
        "[c]rubberband=pitch=0.714,volume=8dB,asoftclip=type=atan,highpass=f=180,lowpass=f=3200,volume=0.15,adelay=24:all=1[c1];"
        "[a1][b1][c1]amix=inputs=3:duration=longest:normalize=0,"
        "aecho=0.9:0.5:60|125:0.15|0.08,bass=g=4:f=110,"
        f"{FIM}[o]"
    ),
}


def limpa(texto: str) -> str:
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if unicodedata.category(c) != "Mn")
    t = re.sub(r"[^a-z0-9 ]+", " ", t)
    # o reconhecedor escreve a forma culta do que a gente fala
    trocas = {"ta": "esta", "to": "estou", "tomas": "thomas", "pra": "para"}
    return " ".join(trocas.get(p, p) for p in t.split())


def parecido(a: str, b: str) -> float:
    return difflib.SequenceMatcher(None, limpa(a), limpa(b)).ratio()


def grava(modelo: str, falas: dict, semente: int) -> dict:
    """Uma rodada de gravacao de todas as falas (mesma semente = mesmo resultado)."""
    import onnxruntime
    from piper_tts import PiperVoice, SynthesisConfig

    onnxruntime.set_seed(1000 + semente)
    voz = PiperVoice.load(modelo)
    saida = {}
    for nome, fala in falas.items():
        partes = []
        jeito = dict(JEITO[fala["voz"]])
        jeito["length_scale"] *= fala.get("ritmo", 1)  # "ritmo" maior que 1 = fala mais devagar
        for pedaco in voz.synthesize(fala.get("leitura", fala["texto"]), SynthesisConfig(**jeito)):
            if partes:
                partes.append(np.zeros(int(pedaco.sample_rate * 0.16), dtype=np.float32))
            partes.append(pedaco.audio_float_array.astype(np.float32))
        saida[nome] = (np.concatenate(partes), pedaco.sample_rate)
    return saida


def apara(onda: np.ndarray, taxa: int) -> np.ndarray:
    """Tira o silencio das pontas."""
    forte = np.where(np.abs(onda) > 0.012)[0]
    if len(forte) == 0:
        raise SystemExit("gravacao muda!")
    ini = max(0, forte[0] - int(0.03 * taxa))
    fim = min(len(onda), forte[-1] + int(0.10 * taxa))
    return onda[ini:fim]


def trata(onda: np.ndarray, taxa: int, voz: str, destino: Path) -> float:
    onda = apara(onda, taxa)
    sobra = 0.45 if voz == "monstro" else 0.06
    onda = np.concatenate([onda, np.zeros(int(sobra * taxa), dtype=np.float32)])
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(taxa), "-ac", "1", "-i", "-",
         "-filter_complex", FILTRO[voz], "-map", "[o]", "-ar", str(TAXA), "-ac", "1",
         "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact",
         "-c:a", "libvorbis", "-q:a", "4", str(destino)],
        input=onda.astype("<f4").tobytes(), check=True)
    return duracao(destino)


def duracao(arq: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(arq)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout)


_ouvido = None


def escuta(args):
    """Reconhece a fala de um arquivo (roda em processo separado)."""
    global _ouvido
    arq, pasta = args
    if _ouvido is None:
        import sherpa_onnx
        p = Path(pasta)
        _ouvido = sherpa_onnx.OfflineRecognizer.from_whisper(
            encoder=str(next(p.glob("*encoder.int8.onnx"))), decoder=str(next(p.glob("*decoder.int8.onnx"))),
            tokens=str(next(p.glob("*tokens.txt"))), language="pt", task="transcribe", num_threads=1, tail_paddings=800)
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", arq, "-ar", "16000", "-ac", "1", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    # um segundo de silencio de cada lado, senao o reconhecedor corta as falas curtinhas
    vazio = np.zeros(16000, dtype=np.float32)
    s = _ouvido.create_stream()
    s.accept_waveform(16000, np.concatenate([vazio, np.frombuffer(pcm, dtype=np.float32), vazio]))
    _ouvido.decode_stream(s)
    return arq, s.result.text.strip()


def registra(falas: dict):
    """Conta pro jogo onde estao os sons, e pro script o texto e a duracao de cada fala."""
    sons = {f"desconhecido.{nome}": {"category": "hostile" if f["voz"] == "monstro" else "neutral", "min_distance": 6.0, "max_distance": 48.0,
                                     "sounds": [{"name": f"sounds/desconhecido/{nome}", "load_on_low_memory": True}]} for nome, f in falas.items()}
    (MOD / "RP" / "sounds" / "sound_definitions.json").write_text(
        '{\n  "format_version": "1.20.20",\n  "sound_definitions": {\n'
        + ",\n".join(f"    {json.dumps(k)}: {json.dumps(v)}" for k, v in sons.items()) + "\n  }\n}\n", "utf-8")
    linhas = [f"  {nome}: {{ texto: {json.dumps(f['texto'], ensure_ascii=False)}, segundos: {duracao(SAIDA / f'{nome}.ogg'):.2f} }}," for nome, f in falas.items()]
    (MOD / "BP" / "scripts" / "falas.js").write_text(
        "// Gerado por ferramentas/gerar_vozes.py a partir do falas.json: nao edite na mao.\n"
        "// O som de cada fala e desconhecido.<nome>.\n"
        "export const FALAS = {\n" + "\n".join(linhas) + "\n};\n", "utf-8")
    print(f"{len(falas)} falas registradas")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--modelo")
    ap.add_argument("--whisper")
    ap.add_argument("--tentativas", type=int, default=3)
    ap.add_argument("--processos", type=int, default=4)
    ap.add_argument("--so", nargs="*", help="regravar so estas falas")
    ap.add_argument("--registro", action="store_true", help="nao grava nada, so registra o que ja existe")
    a = ap.parse_args()

    todas = falas = json.loads((AQUI / "falas.json").read_text("utf-8"))["falas"]
    if a.registro:
        return registra(todas)
    if not a.modelo:
        ap.error("falta o --modelo (ou use --registro)")
    if a.so:
        falas = {k: falas[k] for k in a.so}
    SAIDA.mkdir(parents=True, exist_ok=True)
    tentativas = a.tentativas if a.whisper else 1

    with tempfile.TemporaryDirectory() as tmp, cf.ProcessPoolExecutor(a.processos) as pool:
        tmp = Path(tmp)
        rodadas = list(pool.map(grava, [a.modelo] * tentativas, [falas] * tentativas, range(tentativas)))
        with cf.ThreadPoolExecutor(a.processos) as fios:
            tarefas = {}
            for k, rodada in enumerate(rodadas):
                for nome, (onda, taxa) in rodada.items():
                    arq = tmp / f"{nome}.{k}.ogg"
                    tarefas[(nome, k)] = (arq, fios.submit(trata, onda, taxa, falas[nome]["voz"], arq))
            tempos = {ch: t.result() for ch, (_, t) in tarefas.items()}

        ouvi = {}
        if a.whisper:
            ouvi = dict(pool.map(escuta, [(str(arq), a.whisper) for arq, _ in tarefas.values()], chunksize=4))

        ruins = []
        for nome, fala in falas.items():
            nota = {k: parecido(ouvi.get(str(tarefas[(nome, k)][0]), fala["texto"]), fala["texto"]) for k in range(tentativas)}
            k = max(nota, key=lambda i: (round(nota[i], 2), -i))
            arq = tarefas[(nome, k)][0]
            (SAIDA / f"{nome}.ogg").write_bytes(arq.read_bytes())
            print(f"{nota[k]:4.0%} {tempos[(nome, k)]:5.2f}s {nome:18} {fala['texto']!r} -> {ouvi.get(str(arq), '-')!r}")
            if nota[k] < 0.8:
                ruins.append(nome)
        print("\nFalas dificeis de entender:", ", ".join(ruins) or "nenhuma")
    registra(todas)


if __name__ == "__main__":
    main()
