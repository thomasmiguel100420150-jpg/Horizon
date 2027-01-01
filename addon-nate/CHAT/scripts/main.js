// Pacote opcional: lê o chat (API beta) e avisa o mod da Nate. Fica separado pra o mod principal não depender de experimento.
import { world, system } from "@minecraft/server";
world.beforeEvents.chatSend.subscribe(({ sender, message }) => {
  if (sender.dimension.id !== "nate:sala" || !/namor/i.test(message)) return;
  const dados = JSON.stringify({ jogador: sender.id, texto: message.slice(0, 200) });
  system.run(() => system.sendScriptEvent("nate:chat", dados));
});
