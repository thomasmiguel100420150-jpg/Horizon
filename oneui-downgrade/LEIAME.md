# One UI Downgrade (PC)

Em desenvolvimento: testado só com um celular simulado, nunca em um Samsung real.

App de PC que confere o firmware, faz o backup pelo adb, reinicia em Download Mode,
grava o One UI e devolve o backup. Gravar apaga o celular.

- Abrir: `python3 app.py` (precisa de Python 3.11+ com tkinter).
- Linux: grava com o `odin4`, que precisa estar instalado.
- Windows: a gravação é feita por você no Odin3, com os caminhos mostrados pelo app.
- Não entram no backup: dados e logins dos apps, SMS, chamadas e Pasta Segura.
- Firmware com binário menor que o do celular é bloqueado pela Samsung.

Testes: `python3 -m unittest discover -s tests`
