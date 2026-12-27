# Device Manager (Flask)

Servidor web local com um botão que chama `/api/build`.

## Rodar
```bash
cd device-manager
pip install -r requirements.txt
python app.py
```
Abra http://localhost:5000 e clique em **Executar**.

Observação: é um servidor Python, não roda dentro do navegador sozinho.
Como está, o código só monta um blob de bytes de exemplo e o salva — não contém exploit.
