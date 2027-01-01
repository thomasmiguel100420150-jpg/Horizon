// Única parte que abre janelas. Os testes trocam este arquivo por um jogador robô.
import { system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";

export const espera = (ticks) => new Promise((ok) => system.runTimeout(() => ok(undefined), ticks));

/** Mostra uma pergunta. Devolve o número do botão, ou undefined se a pessoa fechou a janela. */
export async function pedir(p, titulo, corpo, botoes) {
  const f = new ActionFormData().title(titulo).body(corpo);
  for (const b of botoes) typeof b === "string" ? f.button(b) : f.button(b.nome, b.icone);
  for (let i = 0; i < 40 && p.isValid; i++) {
    const r = await f.show(p);
    if (!r.canceled) return r.selection;
    if (r.cancelationReason !== FormCancelationReason.UserBusy) return undefined;
    await espera(10); // chat ou outra tela aberta: tenta de novo
  }
  return undefined;
}

/** Caixa de texto. Devolve o que a pessoa escreveu, ou undefined se fechou. */
export async function escrever(p, titulo, rotulo, exemplo) {
  const r = await new ModalFormData().title(titulo).textField(rotulo, exemplo).show(p);
  return r.canceled ? undefined : String(r.formValues?.[0] ?? "").trim();
}
