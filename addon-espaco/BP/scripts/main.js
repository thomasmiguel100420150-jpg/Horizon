import { world, system } from "@minecraft/server";
import { registrarDimensoes, iniciarMundo } from "./mundo.js";
import { iniciarFoguete } from "./foguete.js";
import { apertar, iniciarBuraco } from "./buraco.js";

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
});
