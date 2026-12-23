# Horizonte Estelar (Roblox)

Abra `HorizonteEstelar.rbxlx` no Roblox Studio e aperte F5.

- **Mudar preço, planeta, nave ou minério:** `ReplicatedStorage > Config`.
- **Ligar os Robux:** publique o jogo, crie os passes e produtos no Creator Hub e cole os IDs no `Config` (campos `passe` e `produto`). Com o ID em 0, a compra é grátis no Studio e fica bloqueada no jogo publicado.
- **Salvar no teste do Studio:** só com o jogo publicado e o acesso do Studio às APIs ligado nas configurações de segurança.

Pra remontar o arquivo a partir de `src/` (precisa do [lune](https://github.com/lune-org/lune)):

    lune run montar/montar
    LUNE=lune sh testes/todos.sh   # joga uma partida simulada
    lune run testes/economia       # tempo até comprar cada nave
