"""Usa um celular simulado: um adb falso que executa os comandos numa pasta."""
import hashlib
import io
import os
import sys
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import core

CUR = "S911BXXU3BWK5"

FAKE_ADB = r'''#!/bin/bash
P="@PHONE@"
[ "$1" = -s ] && shift 2
c="$1"; shift
case "$c" in
 devices) printf 'List of devices attached\nSER1\tdevice\n\n';;
 shell|exec-out) s="${1//\/data\/local\/tmp/$P/tmp}"; PATH="$P/bin:$PATH" bash -c "${s//\/sdcard/$P/sdcard}";;
 push) d="${2//\/data\/local\/tmp/$P/tmp}"; cp "$1" "${d//\/sdcard/$P/sdcard}";;
 pull) cp "$P/apk$1" "$2";;
 install-multiple) [ "$P" ] && echo "$@" >> "$P/installed"; case "$*" in *com.bad*) echo "Failure [INSTALL_FAILED_OLDER_SDK]" >&2; exit 1;; esac;;
esac
'''
STUBS = {
    "getprop": '''case "$1" in ro.product.manufacturer) echo samsung;; ro.product.model) echo SM-S911B;;
 ro.boot.bootloader) echo %s;; ro.build.version.oneui) echo 80500;; ro.build.version.release) echo 16;;
 sys.boot_completed) echo 1;; esac''' % CUR,
    "dumpsys": "echo '  level: 80'",
    "pm": '''if [ "$1" = list ]; then echo package:com.good; echo package:com.bad; else
 echo package:/$2/base.apk; echo package:/$2/split_pt.apk; fi''',
    "content": '''if [ "$1" = query ]; then echo "Row: 0 lookup=0r1-AB"; echo "Row: 1 lookup=0r2-CD"; else
 printf 'BEGIN:VCARD\\r\\nEND:VCARD\\r\\nBEGIN:VCARD\\r\\nEND:VCARD\\r\\n'; fi''',
    "am": ":",
}


def script(path, body):
    path.write_text(body)
    path.chmod(0o755)


def quiet(*_):
    pass


def tar_md5(path, corrupt=False):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w") as t:
        info = tarfile.TarInfo("boot.img")
        info.size = 5000
        t.addfile(info, io.BytesIO(os.urandom(5000)))
    data = buf.getvalue()
    md5 = hashlib.md5(data).hexdigest()
    if corrupt:
        data = b"X" + data[1:]
    path.write_bytes(data + f"{md5}  {path.stem}\n".encode())
    return path


class Base(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.dir = Path(t.name)

    def firmware(self, binary="3", model="S911B"):
        return [tar_md5(self.dir / n) for n in (
            f"BL_{model}XXU{binary}AWH1_REV00_user_low_ship.tar.md5",
            f"AP_{model}XXU{binary}AWH1_REV00_user_low_ship_meta.tar.md5",
            f"CP_{model}XXU{binary}AWH1_CP123.tar.md5",
            f"CSC_OXM_{model}OXM{binary}AWH1_REV00.tar.md5")]


class FirmwareTest(Base):
    def device(self, battery=80):
        return core.Device("SER1", "SM-S911B", core.parse_version(CUR), "8.5", "16", battery)

    def test_versions(self):
        for text, model, binary in (("S911BXXU3AWK1", "S911B", 3), ("S918U1UEU1AWBD", "S918U1", 1),
                                    ("A515FXXUAHXF1", "A515F", 10)):
            v = core.parse_version(f"AP_{text}_X.tar.md5")
            self.assertEqual((v.model, v.binary), (model, binary))

    def test_compatibility(self):
        fw = core.load_firmware(self.firmware(), quiet)
        self.assertEqual(core.check_compatible(self.device(), fw), [])
        with self.assertRaisesRegex(core.AppError, "Bateria"):
            core.check_compatible(self.device(10), fw)
        with self.assertRaisesRegex(core.AppError, "Downgrade impossível"):
            core.check_compatible(self.device(), core.load_firmware(self.firmware("2"), quiet))
        with self.assertRaisesRegex(core.AppError, "outro modelo"):
            core.check_compatible(self.device(), core.load_firmware(self.firmware(model="S918B"), quiet))
        up = core.load_firmware(self.firmware("4"), quiet)
        self.assertIn("não tem volta", core.check_compatible(self.device(), up)[0])

    def test_home_csc_refused(self):
        files = self.firmware()
        home = files.pop().rename(self.dir / "HOME_CSC_OXM_S911BOXM3AWH1_REV00.tar.md5")
        with self.assertRaisesRegex(core.AppError, "HOME_CSC"):
            core.load_firmware([*files, home], quiet)

    def test_md5(self):
        self.assertTrue(core.verify_md5(tar_md5(self.dir / "a.tar.md5")))
        with self.assertRaisesRegex(core.AppError, "corrompido"):
            core.verify_md5(tar_md5(self.dir / "b.tar.md5", corrupt=True))
        whole = (self.dir / "a.tar.md5").read_bytes()
        (self.dir / "c.tar.md5").write_bytes(whole[:4000])
        with self.assertRaises(core.AppError):
            core.verify_md5(self.dir / "c.tar.md5")

    def test_zip_stays_in_folder(self):
        z = self.dir / "fw.zip"
        with zipfile.ZipFile(z, "w") as f:
            for p in self.firmware():
                f.write(p, "../../" + p.name)
        fw = core.load_firmware([z], quiet)
        self.assertEqual({p.parent for p in fw.files.values()}, {self.dir / "fw_extraido"})


@unittest.skipIf(core.WINDOWS, "o celular simulado usa bash")
class PhoneTest(Base):
    def setUp(self):
        super().setUp()
        self.phone = self.dir / "phone"
        for d in ("bin", "sdcard/Android", "sdcard/DCIM", "apk/com.good", "apk/com.bad", "tmp", "sdcard/Download"):
            (self.phone / d).mkdir(parents=True)
        for app in ("com.good", "com.bad"):
            for apk in ("base.apk", "split_pt.apk"):
                (self.phone / "apk" / app / apk).write_bytes(b"apk")
        for name, body in STUBS.items():
            script(self.phone / "bin" / name, "#!/bin/bash\n" + body + "\n")
        self.sd = self.phone / "sdcard"
        self.files = {"DCIM/foto é: 1.jpg": os.urandom(300_000), "DCIM/" + "n" * 180 + ".bin": b"\r\n\0" * 999,
                      "vazio": b"", ".oculto": b"x", "duas\nlinhas": b"y"}
        for n, d in self.files.items():
            (self.sd / n).write_bytes(d)
            os.utime(self.sd / n, (1_600_000_000, 1_600_000_000))
        script(self.dir / "adb", FAKE_ADB.replace("@PHONE@", str(self.phone)))
        self.adb = core.Adb(str(self.dir / "adb"))

    def wipe(self):
        for n in self.files:
            (self.sd / n).unlink()
        (self.sd / "DCIM").rmdir()

    def test_backup_wipe_restore(self):
        device = self.adb.connect()
        self.assertEqual((device.oneui, device.bootloader.text), ("8.5", CUR))
        b, problems = core.make_backup(self.adb, device, self.dir / "bk", quiet)
        self.assertEqual(problems, [])
        self.wipe()
        self.assertTrue(core.wait_android(self.adb, "SER1", interval=0))
        b = core.Backup.load(b.folder)
        sent = []
        original = core._send_part
        core._send_part = lambda *a: (sent.append(1), original(*a))
        self.addCleanup(setattr, core, "_send_part", original)
        core.restore_files(self.adb, b, quiet, part_size=1000)
        self.assertGreater(len(sent), 1)
        problems = core.restore_backup(self.adb, b, quiet)
        for n, d in self.files.items():
            self.assertEqual((self.sd / n).read_bytes(), d)
            self.assertEqual((self.sd / n).stat().st_mtime, 1_600_000_000)
        self.assertEqual(len(problems), 1)
        self.assertIn("com.bad (Failure [INSTALL_FAILED_OLDER_SDK])", problems[0])
        self.assertTrue((self.sd / "Download/contatos.vcf").read_bytes().startswith(b"BEGIN:VCARD\r\n"))

    def test_missing_file_is_reported(self):
        script(self.phone / "bin" / "tar", '#!/bin/bash\n/usr/bin/tar --exclude=vazio "$@"\n')
        _, problems = core.make_backup(self.adb, self.adb.connect(), self.dir / "bk", quiet)
        self.assertEqual(problems, ["arquivo: ./vazio"])

    def test_truncated_backup_is_refused(self):
        script(self.phone / "bin" / "tar", '#!/bin/bash\n/usr/bin/tar "$@" | head -c 100000\n')
        with self.assertRaisesRegex(core.AppError, "incompleto|corrompido"):
            core.make_backup(self.adb, self.adb.connect(), self.dir / "bk", quiet)

    def test_odin4_command(self):
        odin = self.dir / "odin4"
        script(odin, f'''#!/bin/bash
case "$1" in -l) echo /dev/bus/usb/001/002;; -h) echo "--reboot";; *) echo "$@" > {self.dir}/args; exit ${{RC:-0}};; esac
''')
        fw = core.load_firmware(self.firmware(), quiet)
        core.flash_odin4(str(odin), fw, core.wait_download_mode(str(odin)), quiet)
        self.assertEqual((self.dir / "args").read_text().split(), [
            "-b", str(fw.files["BL"]), "-a", str(fw.files["AP"]), "-c", str(fw.files["CP"]),
            "-s", str(fw.files["CSC"]), "-d", "/dev/bus/usb/001/002", "--reboot"])
        os.environ["RC"] = "3"
        self.addCleanup(os.environ.pop, "RC")
        with self.assertRaisesRegex(core.AppError, "código 3"):
            core.flash_odin4(str(odin), fw, "/dev/x", quiet)


if __name__ == "__main__":
    unittest.main()
