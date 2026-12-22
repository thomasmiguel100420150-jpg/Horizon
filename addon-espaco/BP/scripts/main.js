import { world, system } from "@minecraft/server";
import { VERSAO } from "./config.js";
import { registrarDimensoes, iniciarMundo } from "./mundo.js";
import { iniciarFoguete } from "./foguete.js";
import { apertar, iniciarBuraco } from "./buraco.js";
import { iniciarQuarta } from "./quarta.js";
import { iniciarVoo } from "./voo.js";

system.beforeEvents.startup.subscribe((ev) => {
  registrarDimensoes(ev.dimensionRegistry);
  ev.blockComponentRegistry.registerCustomComponent("horizon:botao_buraco_negro", {
    onPlayerInteract: ({ player }) => { if (player) apertar(player); },
  });
});

world.afterEvents.worldLoad.subscribe(() => {
  iniciarMundo();
  iniciarFoguete();
  iniciarBuraco();
  iniciarQuarta();
  iniciarVoo();
});

// mostra a versão ao entrar: um mundo antigo continua na versão antiga até trocarem o pacote nas configurações dele
world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (initialSpawn) system.runTimeout(() => player.isValid && player.sendMessage(`§b[Horizon Espaço ${VERSAO}] §7Use o §eMapa Estelar§7 pra viajar, até pro §5Buraco Negro§7.`), 60);
});
