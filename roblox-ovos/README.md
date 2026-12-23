# Foge com o Ovo!

Jogo de Roblox do gênero "quebre, pegue e fuja". Quebre ovos com o martelo, corra com o bicho na cabeça enquanto o
guardião persegue, e deixe ele rendendo dinheiro na sua base. Bichos, nomes, mapa e código são originais.

- **Jogar/editar:** abra `FogeComOOvo.rbxlx` no Roblox Studio (PC) e aperte Play.
- **Robux:** crie os passes e produtos no Creator Hub e cole os IDs em `ReplicatedStorage > Config`. Com ID 0 a compra é grátis no Studio e bloqueada no jogo publicado.
- **Salvar progresso no Studio:** publique e ligue *Game Settings > Security > Enable Studio Access to API Services*.
- **Máximo de players:** 8 (são 8 bases). Ajuste em *Game Settings*.
- **Mudar bichos, zonas, preços e chances:** tudo em `src/comum/Config.luau`.

## Remontar e testar (precisa do [lune](https://lune-org.github.io/docs))

    lune run montar/montar      # gera o .rbxlx
    sh testes/todos.sh          # joga duas partidas simuladas (PC e celular) e mede o ritmo
