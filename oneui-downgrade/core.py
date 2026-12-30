"""Lógica do One UI Downgrade (sem interface): firmware, adb, backup, gravação."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import time
import urllib.parse
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

WINDOWS = os.name == "nt"
NO_WINDOW = {"creationflags": 0x08000000} if WINDOWS else {}
SLOTS = ("BL", "AP", "CP", "CSC")
CHUNK = 4 * 1024 * 1024
RESTORE_PART = 1024 ** 3
REMOTE_TMP = "/data/local/tmp/oneui_downgrade"
DATA_DIR = Path.home() / "OneUI-Downgrade"
PACKAGE_RE = re.compile(r"[A-Za-z0-9_.]+")
VERSION_RE = re.compile(r"[A-Z]{1,3}\d{2,4}[A-Z0-9]{0,3}[A-Z][A-Z0-9]{2}[0-9A-Z][A-Z]{2}[0-9A-Z]{2}")


class AppError(Exception):
    """Erro com mensagem pronta para mostrar ao usuário."""


def gb(n):
    return f"{n / 1024 ** 3:.1f} GB"


def need_space(folder, size):
    free = shutil.disk_usage(folder).free
    if free < size:
        raise AppError(f"Falta espaço no PC em {folder}: precisa de {gb(size)}, há {gb(free)}.")


# ---------------------------------------------------------------- firmware

@dataclass(frozen=True)
class Version:
    """Ex.: S911BXXU3AWK1 = modelo S911B, bootloader (binário) 3."""
    text: str

    @property
    def model(self):
        return self.text[:-8]

    @property
    def binary(self):
        return int(self.text[-5], 36)

    @property
    def build(self):
        return self.text[-4:]


def parse_version(text):
    for token in re.split(r"[_.\s]", text.upper()):
        if VERSION_RE.fullmatch(token):
            return Version(token)
    return None


def slot_of(name):
    m = re.match(r"(HOME_CSC|BL|AP|CP|CSC)_.*\.tar(\.md5)?$", name, re.I)
    return m.group(1).upper() if m else None


@dataclass
class Firmware:
    files: dict
    versions: dict

    @property
    def version(self):
        return self.versions["BL"]


def extract_zip(path, log=print, progress=lambda f: None):
    """Extrai só os pacotes do Odin, sempre pelo nome simples (sem caminhos do zip)."""
    dest = path.with_name(path.stem + "_extraido")
    try:
        with zipfile.ZipFile(path) as z:
            wanted = [i for i in z.infolist() if slot_of(Path(i.filename).name) in SLOTS]
            if not wanted:
                raise AppError("Esse .zip não contém arquivos BL/AP/CP/CSC de firmware Samsung.")
            if any(i.flag_bits & 1 for i in wanted):
                raise AppError("Esse .zip tem senha. Extraia-o primeiro e escolha os arquivos .tar.md5.")
            dest.mkdir(exist_ok=True)
            todo = []
            for i in wanted:
                out = dest / Path(i.filename).name
                if not (out.exists() and out.stat().st_size == i.file_size):
                    todo.append((i, out))
            total = sum(i.file_size for i, _ in todo)
            need_space(dest, total)
            done = 0
            for i, out in todo:
                log(f"Extraindo {out.name} ({gb(i.file_size)})")
                part = out.with_name(out.name + ".part")
                with z.open(i) as src, open(part, "wb") as dst:
                    while block := src.read(CHUNK):
                        dst.write(block)
                        done += len(block)
                        progress(done / total)
                part.replace(out)
    except (zipfile.BadZipFile, zipfile.LargeZipFile, EOFError) as e:
        raise AppError(f"O .zip está corrompido ou incompleto: {e}") from e
    return [dest / Path(i.filename).name for i in wanted]


def load_firmware(paths, log=print, progress=lambda f: None):
    files = {}
    paths = [Path(p) for p in paths]
    if any(p.suffix.lower() == ".zip" for p in paths):
        if len(paths) != 1:
            raise AppError("Escolha um único .zip, ou então só os arquivos .tar.md5.")
        paths = extract_zip(paths[0], log, progress)
    home = False
    for p in paths:
        slot = slot_of(p.name)
        if slot == "HOME_CSC":
            home = True
        elif slot is None:
            raise AppError(f"Arquivo não reconhecido: {p.name}. O nome deve começar com BL_, AP_, CP_ ou CSC_.")
        elif slot in files:
            raise AppError(f"Há dois arquivos {slot}. Escolha apenas um.")
        else:
            files[slot] = p
    missing = [s for s in ("BL", "AP", "CSC") if s not in files]
    if missing:
        extra = " O HOME_CSC não serve para downgrade: use o CSC normal." if home and "CSC" in missing else ""
        raise AppError("Faltam arquivos do firmware: " + ", ".join(missing) + "." + extra)
    versions = {}
    for slot, p in files.items():
        versions[slot] = parse_version(p.name)
        if versions[slot] is None:
            raise AppError(f"Não consegui ler a versão no nome {p.name}. Use o arquivo com o nome original.")
    if len({v.model for v in versions.values()}) != 1:
        raise AppError("Os arquivos são de modelos diferentes: " +
                       ", ".join(f"{s}={v.model}" for s, v in versions.items()))
    if "CP" not in files:
        log("Aviso: sem arquivo CP (modem). Isso só é normal em tablets apenas Wi-Fi.")
    return Firmware(files, versions)


def verify_md5(path, progress=lambda f: None):
    """.tar.md5 = tar + linha 'md5  nome'. Retorna False se o arquivo não traz MD5."""
    size = path.stat().st_size
    with open(path, "rb") as f:
        f.seek(max(0, size - 1024))
        trailer = f.read().rsplit(b"\0", 1)[-1]
        m = re.match(rb"([0-9a-fA-F]{32})\s", trailer)
        if not m:
            if path.name.lower().endswith(".md5"):
                raise AppError(f"{path.name} está incompleto (sem o MD5 no final). Baixe de novo.")
            return False
        left = body = size - len(trailer)
        digest = hashlib.md5()
        f.seek(0)
        while left:
            block = f.read(min(CHUNK, left))
            if not block:
                break
            digest.update(block)
            left -= len(block)
            progress(1 - left / body)
    if digest.hexdigest() != m.group(1).decode().lower():
        raise AppError(f"{path.name} está corrompido (MD5 não confere). Baixe de novo.")
    return True


# ---------------------------------------------------------------- adb

@dataclass
class Device:
    serial: str
    model: str
    bootloader: Version
    oneui: str
    android: str
    battery: int


def find_tool(name):
    exe = name + (".exe" if WINDOWS else "")
    for p in (DATA_DIR / "platform-tools" / exe, DATA_DIR / exe):
        if p.is_file():
            return str(p)
    return shutil.which(name)


def download_adb(log=print):
    system = "windows" if WINDOWS else "linux"
    url = f"https://dl.google.com/android/repository/platform-tools-latest-{system}.zip"
    log("Baixando o adb oficial do Google...")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    archive = DATA_DIR / "platform-tools.zip"
    try:
        with urllib.request.urlopen(url, timeout=60) as r, open(archive, "wb") as f:
            shutil.copyfileobj(r, f)
        with zipfile.ZipFile(archive) as z:
            z.extractall(DATA_DIR)
    except (OSError, zipfile.BadZipFile) as e:
        raise AppError(f"Não consegui baixar o adb: {e}") from e
    finally:
        archive.unlink(missing_ok=True)
    adb = DATA_DIR / "platform-tools" / ("adb.exe" if WINDOWS else "adb")
    if not WINDOWS:
        adb.chmod(0o755)
    return str(adb)


class Adb:
    def __init__(self, exe, serial=None):
        self.exe, self.serial = exe, serial

    def _cmd(self, args):
        return [self.exe, *(["-s", self.serial] if self.serial else []), *map(str, args)]

    def run(self, *args, check=True, timeout=None):
        try:
            r = subprocess.run(self._cmd(args), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                               stderr=subprocess.PIPE, timeout=timeout, **NO_WINDOW)
        except subprocess.TimeoutExpired as e:
            raise AppError("O celular parou de responder. Confira o cabo.") from e
        r.stdout = r.stdout.decode("utf-8", "replace")
        r.stderr = r.stderr.decode("utf-8", "replace")
        if check and r.returncode:
            raise AppError((r.stderr or r.stdout).strip() or f"O adb falhou: {args[0]}")
        return r

    def shell(self, cmd, check=True):
        return self.run("shell", cmd, check=check)

    def stream(self, cmd, sink):
        """Saída binária pura. exec-out junta stderr, então ele vai para um arquivo no celular."""
        p = subprocess.Popen(self._cmd(["exec-out", f"{{ {cmd}; }} 2>{REMOTE_TMP}/err"]),
                             stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.DEVNULL, **NO_WINDOW)
        with p.stdout:
            while block := p.stdout.read(CHUNK):
                sink(block)
        if p.wait():
            raise AppError("A conexão USB caiu durante a cópia.")

    def read(self, cmd):
        buf = bytearray()
        self.stream(cmd, buf.extend)
        return bytes(buf)

    def prepare(self):
        self.shell(f"mkdir -p {REMOTE_TMP}")

    def prop(self, name):
        return self.shell(f"getprop {name}").stdout.strip()

    def devices(self):
        out = Adb(self.exe).run("devices").stdout.splitlines()[1:]
        return [tuple(line.split("\t")[:2]) for line in out if "\t" in line]

    def connect(self):
        """Exige exatamente um aparelho, para nunca agir no celular errado."""
        found = self.devices()
        if not found:
            raise AppError("Nenhum celular encontrado. Ligue o cabo e ative a Depuração USB.")
        if len(found) > 1:
            raise AppError("Há mais de um aparelho conectado. Deixe só o celular do downgrade.")
        serial, state = found[0]
        if state == "unauthorized":
            raise AppError("Desbloqueie o celular e toque em Permitir na depuração USB.")
        if state != "device":
            raise AppError(f"O celular está no estado '{state}'. Reconecte o cabo.")
        self.serial = serial
        if self.prop("ro.product.manufacturer").lower() != "samsung":
            raise AppError("Este aparelho não é Samsung.")
        boot = self.prop("ro.boot.bootloader") or self.prop("ro.bootloader")
        version = parse_version(boot)
        if version is None:
            raise AppError(f"Não consegui ler a versão do bootloader ('{boot}'). Por segurança, parei aqui.")
        raw = self.prop("ro.build.version.oneui")
        oneui = f"{int(raw) // 10000}.{int(raw) // 100 % 100}" if raw.isdigit() else "?"
        level = re.search(r"level:\s*(\d+)", self.shell("dumpsys battery").stdout)
        return Device(serial, self.prop("ro.product.model"), version, oneui,
                      self.prop("ro.build.version.release"), int(level.group(1)) if level else 0)


def check_compatible(device, fw):
    """Bloqueia o que falharia ou estragaria o aparelho; retorna avisos."""
    cur = device.bootloader
    if fw.version.model != cur.model:
        raise AppError(f"Firmware de outro modelo: o arquivo é {fw.version.model} e o celular é {cur.model}.")
    for slot, v in fw.versions.items():
        if v.binary < cur.binary:
            raise AppError(
                f"Downgrade impossível com este arquivo: o {slot} é binário {v.text[-5]} e o celular já está "
                f"no binário {cur.text[-5]}. A Samsung bloqueia isso no hardware (SW REV CHECK FAIL). "
                f"Procure um One UI antigo com binário {cur.text[-5]}.")
    if device.battery < 50:
        raise AppError(f"Bateria em {device.battery}%. Carregue até pelo menos 50%.")
    warnings = []
    if fw.version.binary > cur.binary:
        warnings.append(f"O binário vai subir de {cur.text[-5]} para {fw.version.text[-5]}, e isso não tem volta.")
    if fw.version.build >= cur.build:
        warnings.append("Este firmware não é mais antigo que o atual, então não é um downgrade.")
    return warnings


# ---------------------------------------------------------------- backup

@dataclass
class Backup:
    folder: Path
    info: dict = field(default_factory=dict)

    @property
    def tar(self):
        return self.folder / "arquivos.tar"

    def save(self):
        tmp = self.folder / "backup.json.part"
        tmp.write_text(json.dumps(self.info, indent=2, ensure_ascii=False), "utf-8")
        tmp.replace(self.folder / "backup.json")

    @classmethod
    def load(cls, folder):
        try:
            info = json.loads((Path(folder) / "backup.json").read_text("utf-8"))
        except (OSError, ValueError) as e:
            raise AppError("Essa pasta não tem um backup completo deste app.") from e
        return cls(Path(folder), info)


def phone_files(adb):
    out = adb.read("cd /sdcard && find . -type f -print0")
    return {n.decode("utf-8", "surrogateescape") for n in out.split(b"\0") if n}


def normal(name):
    return "./" + name.removeprefix("./")


def tar_files(path):
    """Lê o tar inteiro por cabeçalhos; falha se estiver cortado."""
    try:
        with open(path, "rb") as f:
            f.seek(-1024, os.SEEK_END)
            if f.read().strip(b"\0"):
                raise AppError("O backup dos arquivos ficou incompleto.")
        with tarfile.open(path, "r:") as t:
            return {normal(m.name) for m in t if not m.isdir()}
    except (tarfile.TarError, OSError) as e:
        raise AppError(f"O backup dos arquivos está corrompido: {e}") from e


def backup_contacts(adb, out):
    rows = adb.read("content query --uri content://com.android.contacts/contacts --projection lookup")
    keys = re.findall(r"lookup=(\S+)", rows.decode("utf-8", "replace"))
    data = bytearray()
    for i in range(0, len(keys), 40):
        joined = urllib.parse.quote(":".join(keys[i:i + 40]), safe="")
        data += adb.read(f"content read --uri content://com.android.contacts/contacts/as_multi_vcard/{joined}")
    out.write_bytes(data)
    return data.count(b"BEGIN:VCARD"), len(keys)


def make_backup(adb, device, root, log=print, progress=lambda f: None):
    """Copia arquivos, APKs e contatos. Retorna (Backup, lista do que não foi copiado)."""
    folder = Path(root) / f"{device.bootloader.model}_{time.strftime('%Y-%m-%d_%H-%M-%S')}"
    folder.mkdir(parents=True)
    b = Backup(folder)
    problems = []
    adb.prepare()

    du = adb.shell("du -sk /sdcard/ 2>/dev/null", check=False).stdout.split()
    total = int(du[0]) * 1024 if du and du[0].isdigit() else 0
    need_space(folder, int(total * 1.05) + 2 * 1024 ** 3)
    log(f"Copiando fotos, vídeos e arquivos ({gb(total)})...")
    done = 0
    with open(b.tar, "wb") as f:
        def sink(block):
            nonlocal done
            f.write(block)
            done += len(block)
            if total:
                progress(min(done / total, 1))
        adb.stream("cd /sdcard && tar -cf - .", sink)
    log("Conferindo a cópia...")
    saved = tar_files(b.tar)
    present = phone_files(adb)
    if not present:
        raise AppError("Não consegui listar os arquivos do celular para conferir o backup.")
    problems += [f"arquivo: {n}" for n in sorted(present - saved)]

    pkgs = sorted(l[8:].strip() for l in adb.shell("pm list packages -3").stdout.splitlines()
                  if l.startswith("package:"))
    pkgs = [p for p in pkgs if PACKAGE_RE.fullmatch(p)]
    log(f"Copiando {len(pkgs)} aplicativos...")
    apps = []
    for n, pkg in enumerate(pkgs, 1):
        dest = folder / "apps" / pkg
        dest.mkdir(parents=True)
        paths = [l[8:].strip() for l in adb.shell(f"pm path {pkg}", check=False).stdout.splitlines()
                 if l.startswith("package:")]
        ok = bool(paths)
        for remote in paths:
            ok = adb.run("pull", remote, dest / Path(remote).name, check=False).returncode == 0 and ok
        if ok:
            apps.append(pkg)
        else:
            shutil.rmtree(dest)
            problems.append(f"aplicativo: {pkg}")
        progress(n / len(pkgs))

    log("Copiando contatos...")
    got, expected = backup_contacts(adb, folder / "contatos.vcf")
    if got < expected:
        problems.append(f"contatos: {got} de {expected} copiados")

    b.info = {"serial": device.serial, "modelo": device.model, "bootloader": device.bootloader.text,
              "aplicativos": apps, "arquivos": len(saved), "contatos": got,
              "nao_copiados": problems, "etapa": "copiado"}
    b.save()
    log(f"Backup pronto: {len(saved)} arquivos, {len(apps)} aplicativos, {got} contatos em {folder}")
    return b, problems


def _send_part(adb, part, log):
    remote = f"{REMOTE_TMP}/parte.tar"
    adb.run("push", part, remote)
    r = adb.shell(f"cd /sdcard && tar -xof {remote}", check=False)
    adb.shell(f"rm -f {remote}")
    if r.returncode:
        log("Aviso do celular ao desempacotar: " + (r.stderr or r.stdout).strip()[-300:])


def restore_files(adb, backup, log=print, progress=lambda f: None, part_size=RESTORE_PART):
    """Desempacota no celular em partes, para não exigir o dobro do espaço."""
    size = backup.tar.stat().st_size
    with tempfile.TemporaryDirectory(dir=backup.folder) as tmp, tarfile.open(backup.tar, "r:") as src:
        part = Path(tmp) / "parte.tar"
        out, used = None, 0
        for m in src:
            if out is None:
                out, used = tarfile.open(part, "w", format=tarfile.GNU_FORMAT), 0
            if m.isreg():
                data = src.extractfile(m)
                m.type, m.sparse = tarfile.REGTYPE, None
                out.addfile(m, data)
                used += m.size
            else:
                out.addfile(m)
            if used >= part_size:
                out.close()
                _send_part(adb, part, log)
                out = None
                progress(min(src.offset / size, 1))
        if out is not None:
            out.close()
            _send_part(adb, part, log)
    progress(1)


def restore_backup(adb, backup, log=print, progress=lambda f: None):
    """Devolve tudo ao celular e confere. Retorna o que não voltou."""
    if adb.serial != backup.info["serial"]:
        raise AppError("Este não é o celular de onde o backup foi feito.")
    problems = []
    adb.prepare()
    expected = tar_files(backup.tar)
    log("Desempacotando fotos, vídeos e arquivos no celular...")
    restore_files(adb, backup, log, progress)
    problems += [f"arquivo: {n}" for n in sorted(expected - phone_files(adb))]

    apps = backup.info["aplicativos"]
    log(f"Reinstalando {len(apps)} aplicativos...")
    for n, pkg in enumerate(apps, 1):
        apks = sorted((backup.folder / "apps" / pkg).glob("*.apk"))
        r = adb.run("install-multiple", "-r", *apks, check=False)
        if r.returncode:
            why = (r.stderr or r.stdout).strip().splitlines()
            problems.append(f"aplicativo: {pkg} ({why[-1] if why else 'erro'})")
        progress(n / len(apps))

    if backup.info["contatos"]:
        adb.run("push", backup.folder / "contatos.vcf", "/sdcard/Download/contatos.vcf")
        log("Contatos: no celular, abra Download/contatos.vcf e toque em Importar.")
    adb.shell("am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard", check=False)
    adb.shell(f"rm -rf {REMOTE_TMP}", check=False)
    backup.info.update(etapa="restaurado", nao_restaurados=problems)
    backup.save()
    return problems


# ---------------------------------------------------------------- gravação

def odin4_list(odin):
    r = subprocess.run([odin, "-l"], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=30)
    return re.findall(r"/dev/\S+", r.stdout)


def wait_download_mode(odin, timeout=120):
    end = time.time() + timeout
    while time.time() < end:
        found = odin4_list(odin)
        if len(found) > 1:
            raise AppError("Há mais de um aparelho em Download Mode. Deixe só um.")
        if found:
            return found[0]
        time.sleep(2)
    raise AppError("O celular não apareceu em Download Mode. Confira o cabo e a permissão USB (regra udev).")


def flash_odin4(odin, fw, path, log=print):
    usage = subprocess.run([odin, "-h"], stdin=subprocess.DEVNULL, capture_output=True, text=True)
    cmd = [odin]
    for slot, flag in (("BL", "-b"), ("AP", "-a"), ("CP", "-c"), ("CSC", "-s")):
        if slot in fw.files:
            cmd += [flag, str(fw.files[slot])]
    cmd += ["-d", path]
    if "--reboot" in usage.stdout + usage.stderr:
        cmd.append("--reboot")
    p = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                         stderr=subprocess.STDOUT, text=True, errors="replace")
    with p.stdout:
        for line in p.stdout:
            if line.strip():
                log("odin4: " + line.strip())
    if p.wait():
        raise AppError(f"O odin4 falhou (código {p.returncode}). Veja o registro.")


def wait_android(adb, serial, stop=lambda: False, interval=5):
    """Espera o mesmo celular voltar com depuração USB autorizada. False = usuário parou."""
    adb.serial = None
    while not stop():
        if (serial, "device") in adb.devices():
            adb.serial = serial
            ready = adb.shell("getprop sys.boot_completed; ls -d /sdcard/Android", check=False)
            if ready.returncode == 0 and ready.stdout.startswith("1"):
                return True
            adb.serial = None
        time.sleep(interval)
    return False
