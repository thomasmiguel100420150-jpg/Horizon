#!/usr/bin/env python3
"""Janela do One UI Downgrade."""
import os
import queue
import threading
import traceback
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox, scrolledtext, ttk

import core
from core import AppError

SETUP_HELP = (
    "Firmware gravado. No celular:\n"
    "1. Faça a configuração inicial (a primeira inicialização pode demorar uns 10 minutos).\n"
    "2. Configurações > Sobre o telefone > Informações do software: toque 7 vezes em Número de compilação.\n"
    "3. Configurações > Opções do desenvolvedor: ative Depuração USB e toque em Permitir.\n"
    "O app percebe sozinho e devolve o backup.")


class App:
    def __init__(self, root):
        self.root, self.fw, self.busy, self.stop = root, None, False, False
        self.events = queue.Queue()
        root.title("One UI Downgrade")
        root.geometry("760x620")
        root.minsize(620, 500)
        root.protocol("WM_DELETE_WINDOW", self.close)
        ttk.Style().theme_use("vista" if core.WINDOWS else "clam")
        main = ttk.Frame(root, padding=16)
        main.pack(fill="both", expand=True)
        ttk.Label(main, text="One UI Downgrade", font=("", 18, "bold")).pack(anchor="w")
        ttk.Label(main, text="Ative a Depuração USB no celular e ligue-o no PC pelo cabo.").pack(anchor="w", pady=(0, 12))
        self.choose = ttk.Button(main, text="1. Escolher arquivo do One UI (.zip ou .tar.md5)", command=self.pick)
        self.choose.pack(fill="x", ipady=6)
        self.summary = ttk.Label(main, text="Nenhum arquivo escolhido.", wraplength=700, justify="left")
        self.summary.pack(anchor="w", pady=10)
        self.go = ttk.Button(main, text="2. Reiniciar e instalar", command=self.start)
        self.restore = ttk.Button(main, text="Restaurar um backup já feito", command=self.pick_backup)
        self.restore.pack(fill="x")
        self.status = ttk.Label(main, text="Pronto.", wraplength=700, justify="left")
        self.status.pack(anchor="w", pady=(12, 4))
        self.bar = ttk.Progressbar(main, maximum=1)
        self.bar.pack(fill="x")
        self.text = scrolledtext.ScrolledText(main, height=12, state="disabled", wrap="word")
        self.text.pack(fill="both", expand=True, pady=(10, 0))
        root.after(100, self.pump)

    # --- comunicação entre a tarefa e a janela
    def pump(self):
        while not self.events.empty():
            self.events.get()()
        self.root.after(100, self.pump)

    def ui(self, fn, *args):
        self.events.put(lambda: fn(*args))

    def ask(self, fn, *args, **kw):
        """Mostra um diálogo na janela e espera a resposta na tarefa."""
        done, box = threading.Event(), []

        def show():
            try:
                box.append(fn(*args, parent=self.root, **kw))
            finally:
                done.set()
        self.events.put(show)
        done.wait()
        return box[0] if box else None

    def log(self, msg):
        def add():
            self.status["text"] = msg
            self.text["state"] = "normal"
            self.text.insert("end", msg + "\n")
            self.text.see("end")
            self.text["state"] = "disabled"
        self.events.put(add)

    def progress(self, f):
        self.ui(lambda: self.bar.configure(value=f))

    def set_busy(self, busy):
        self.busy = busy
        for b in (self.choose, self.go, self.restore):
            b["state"] = "disabled" if busy else "normal"

    def run(self, fn, *args):
        self.set_busy(True)
        self.stop = False

        def work():
            try:
                fn(*args)
            except AppError as e:
                self.log(f"Parado: {e}")
                self.ask(messagebox.showerror, "One UI Downgrade", str(e))
            except Exception as e:
                self.log(traceback.format_exc())
                self.ask(messagebox.showerror, "Erro inesperado", str(e))
            finally:
                self.ui(self.set_busy, False)
        threading.Thread(target=work, daemon=True).start()

    def close(self):
        if self.busy and not messagebox.askyesno(
                "Sair?", "Ainda há uma tarefa em andamento. Fechar durante a gravação pode deixar o "
                         "celular sem ligar. Fechar mesmo assim?", icon="warning", default="no"):
            return
        self.stop = True
        self.root.destroy()

    # --- ações
    def pick(self):
        paths = filedialog.askopenfilenames(
            title="Escolha o .zip, ou os arquivos BL, AP, CP e CSC juntos",
            filetypes=[("Firmware Samsung", "*.zip *.md5 *.tar"), ("Todos", "*.*")])
        if paths:
            self.fw = None
            self.go.pack_forget()
            self.run(self.load, paths)

    def load(self, paths):
        fw = core.load_firmware(paths, self.log, self.progress)
        device = self.adb().connect()
        warnings = core.check_compatible(device, fw)
        for slot, p in fw.files.items():
            self.log(f"Verificando {p.name}")
            if not core.verify_md5(p, self.progress):
                warnings.append(f"O arquivo {slot} não traz MD5, então não dá para conferir se está íntegro.")
        text = (f"Celular: {device.model}, One UI {device.oneui}, Android {device.android}, "
                f"versão {device.bootloader.text}\nVai instalar: {fw.version.text}")
        text += "".join(f"\nAviso: {w}" for w in warnings)

        def ready():
            self.fw = fw
            self.summary["text"] = text
            self.go.pack(fill="x", ipady=6, pady=(0, 8), before=self.restore)
        self.ui(ready)
        self.log("Arquivo compatível. Clique em Reiniciar e instalar.")

    def start(self):
        if not messagebox.askyesno(
                "Isto apaga o celular",
                "O app vai fazer o backup, reiniciar o celular, instalar o One UI escolhido e devolver o backup.\n\n"
                "NÃO entram no backup: dados e logins dentro dos apps, SMS, histórico de chamadas e Pasta Segura. "
                "Salve antes pelo Smart Switch e faça o backup do próprio WhatsApp.\n\n"
                "Você sabe o e-mail e a senha da conta Google e da conta Samsung do celular? "
                "Sem elas ele pode ficar bloqueado depois.\n\nContinuar?", icon="warning", default="no"):
            return
        root = filedialog.askdirectory(title="Onde guardar o backup?", initialdir=Path.home())
        if root:
            self.run(self.downgrade, root)

    def downgrade(self, root):
        flasher = self.flasher()
        adb = self.adb()
        device = adb.connect()
        core.check_compatible(device, self.fw)
        backup, problems = core.make_backup(adb, device, root, self.log, self.progress)
        if problems:
            self.log("Não copiados:\n" + "\n".join(problems))
            if not self.ask(messagebox.askyesno, "Backup com faltas",
                            f"{len(problems)} itens não foram copiados e serão PERDIDOS:\n\n" +
                            "\n".join(problems[:12]) + ("\n..." if len(problems) > 12 else "") +
                            "\n\nInstalar mesmo assim?", icon="warning", default="no"):
                raise AppError("Cancelado antes de apagar qualquer coisa. O backup foi mantido.")
        self.log("Reiniciando em Download Mode. Não desconecte o cabo.")
        adb.run("reboot", "download")
        self.flash(flasher)
        backup.info["etapa"] = "gravado"
        backup.save()
        self.finish(adb, backup)

    def flash(self, flasher):
        while True:
            try:
                if core.WINDOWS:
                    os.startfile(flasher)
                    if not self.ask(OdinGuide.ask, self.fw):
                        raise AppError("O Odin não terminou com PASS.")
                else:
                    core.flash_odin4(flasher, self.fw, core.wait_download_mode(flasher), self.log)
                return
            except (AppError, OSError) as e:
                self.log(f"Falha na gravação: {e}")
                if not self.ask(messagebox.askretrycancel, "Falha na gravação",
                                f"{e}\n\nSe o celular já estava gravando, coloque-o de novo em Download Mode "
                                "antes de tentar outra vez."):
                    raise AppError("Gravação cancelada. O backup está salvo; use 'Restaurar um backup já "
                                   "feito' quando o celular voltar a ligar.") from e

    def pick_backup(self):
        folder = filedialog.askdirectory(title="Escolha a pasta do backup", initialdir=Path.home())
        if folder:
            self.run(lambda: self.finish(self.adb(), core.Backup.load(folder)))

    def finish(self, adb, backup):
        if backup.info["etapa"] == "gravado":
            self.log(SETUP_HELP)
        else:
            self.log("Esperando o celular com a Depuração USB autorizada...")
        if not core.wait_android(adb, backup.info["serial"], lambda: self.stop):
            return
        problems = core.restore_backup(adb, backup, self.log, self.progress)
        if problems:
            self.log("Não voltaram:\n" + "\n".join(problems))
        self.log(f"Concluído, com {len(problems)} itens que não voltaram." if problems
                 else "Concluído. Todo o backup foi devolvido ao celular.")
        self.ask(messagebox.showinfo, "One UI Downgrade",
                 (f"{len(problems)} itens não voltaram (lista no registro).\n\n" if problems else "Tudo pronto!\n\n") +
                 "Para os contatos, abra Download/contatos.vcf no celular.\n"
                 f"O backup continua em {backup.folder}.")

    # --- ferramentas
    def adb(self):
        return core.Adb(core.find_tool("adb") or core.download_adb(self.log))

    def flasher(self):
        """Pedido antes do backup, para não parar no meio do processo."""
        name = "Odin3" if core.WINDOWS else "odin4"
        path = core.find_tool(name)
        if not path:
            path = self.ask(filedialog.askopenfilename, title=f"Onde está o {name}?")
        if not path:
            raise AppError(f"O {name} é necessário para gravar o firmware. Veja o LEIAME.")
        return path


class OdinGuide(tk.Toplevel):
    """No Windows o Odin não aceita comandos: mostra o que colocar em cada campo."""

    def __init__(self, parent, fw):
        super().__init__(parent)
        self.title("Gravar com o Odin")
        self.result = False
        self.transient(parent)
        box = ttk.Frame(self, padding=16)
        box.pack(fill="both", expand=True)
        ttk.Label(box, justify="left", text=(
            "1. Se o celular pedir, aperte Volume + para entrar em Download Mode.\n"
            "2. No Odin, espere aparecer COM em azul.\n"
            "3. Clique em cada botão do Odin e cole o caminho abaixo. O AP demora para carregar.\n"
            "4. Em Options, deixe só Auto Reboot e F. Reset Time. Nunca marque Re-Partition.\n"
            "5. Clique em Start e espere PASS. Não mexa no cabo.")).grid(columnspan=3, sticky="w", pady=(0, 10))
        for row, (slot, path) in enumerate(fw.files.items(), 1):
            ttk.Label(box, text=slot).grid(row=row, column=0, sticky="w")
            entry = ttk.Entry(box, width=70)
            entry.insert(0, os.path.normpath(path))
            entry["state"] = "readonly"
            entry.grid(row=row, column=1, padx=8, pady=3)
            ttk.Button(box, text="Copiar", command=lambda p=path: self.copy(p)).grid(row=row, column=2)
        ttk.Button(box, text="Apareceu PASS", command=self.passed).grid(row=9, column=1, sticky="e", pady=(12, 0))
        ttk.Button(box, text="Deu FAIL", command=self.destroy).grid(row=9, column=2, pady=(12, 0))

    def copy(self, path):
        self.clipboard_clear()
        self.clipboard_append(os.path.normpath(path))

    def passed(self):
        self.result = True
        self.destroy()

    @classmethod
    def ask(cls, fw, parent):
        win = cls(parent, fw)
        parent.wait_window(win)
        return win.result


if __name__ == "__main__":
    root = tk.Tk()
    App(root)
    root.mainloop()
