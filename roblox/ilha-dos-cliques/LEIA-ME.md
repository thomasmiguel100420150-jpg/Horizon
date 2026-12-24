# Ilha dos Cliques

`IlhaDosCliques.rbxlx` abre no Roblox Studio com dois cliques. O mapa fica em `Workspace > Mapa`.

Para refazer depois de editar as fontes (`fonte/`):

    python3 mapa.py && python3 exportar.py
    blender -b --factory-startup --python testar.py
    blender -b --factory-startup --python ver.py -- saida geral spawn

`layout.py` guarda as posições, `props.py` os objetos, `mapa.py` a montagem e `src/` os scripts do jogo.
