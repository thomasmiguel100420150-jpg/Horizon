import { world, system, GameMode, ItemStack, EquipmentSlot, Player, ScriptEventSource } from "@minecraft/server";
import { DIM, FINAIS, GRAVATA, ITEM, VERSAO } from "./config.js";
import { sorteia, GRAVATA as FALAS_GRAVATA } from "./falas.js";
import { pedir } from "./ui.js";
import { entrar, iniciarJogo, ouvir, soltarPreso } from "./jogo.js";

system.beforeEvents.startup.subscribe((ev) => ev.dimensionRegistry.registerCustomDimension(DIM));
world.afterEvents.worldLoad.subscribe(iniciarJogo);

// o pacote opcional de chat manda as falas por aqui
system.afterEvents.scriptEventReceive.subscribe(({ id, message, sourceType }) => {
  if (id !== "nate:chat" || sourceType !== ScriptEventSource.Server) return;
  const { jogador, texto } = JSON.parse(message), p = world.getEntity(jogador);
  if (p instanceof Player) ouvir(p, texto);
}, { namespaces: ["nate"] });

function caderno(p) {
  const feitos = p.getDynamicProperty("nate:finais") ?? 0;
  const linhas = Object.values(FINAIS).map((f) => (feitos & (1 << f.n)
    ? `§a${f.n}. ${f.nome}${f.morte ? " §4(morte)" : ""}\n§7${f.texto}` : `§8${f.n}. ???\n§8Dica: ${f.dica}`));
  return pedir(p, "Finais", linhas.join("\n\n"), ["Fechar"]);
}

world.afterEvents.itemUse.subscribe(({ itemStack, source: p }) => {
  if (itemStack.typeId === GRAVATA) return p.sendMessage(`§8[Nate] §f${sorteia(FALAS_GRAVATA)}`);
  if (itemStack.typeId !== ITEM) return;
  if (p.isSneaking) return void caderno(p);
  if (p.dimension.id === DIM) return;
  if (!entrar(p)) return;
  if (p.getGameMode() === GameMode.Creative) return;
  const mao = p.getComponent("minecraft:equippable").getEquipmentSlot(EquipmentSlot.Mainhand);
  if (mao.typeId !== ITEM) return;
  if (mao.amount > 1) mao.amount--; else mao.setItem(undefined);
});

world.afterEvents.playerSpawn.subscribe(({ player: p, initialSpawn }) => {
  if (initialSpawn) soltarPreso(p);
  if (!initialSpawn || p.getDynamicProperty("nate:ja_veio")) return;
  p.setDynamicProperty("nate:ja_veio", true);
  p.getComponent("minecraft:inventory").container.addItem(new ItemStack(ITEM, 1));
  system.runTimeout(() => p.isValid && p.sendMessage(`§8[Nate Hand Gesture - mod de fã ${VERSAO}]\n§7Um §cBotão de Elevador§7 apareceu no seu inventário. Use pra chamar o elevador. Agachado, ele mostra os finais.`), 60);
});
