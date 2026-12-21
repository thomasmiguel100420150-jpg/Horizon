// @minecraft/server-ui de mentira: quem responde é o jogador do teste.
import { system, valida } from "./minecraft_falso.mjs";

export const FormCancelationReason = { UserBusy: "UserBusy", UserClosed: "UserClosed" };

class Janela {
  dados = { tipo: this.constructor.name, botoes: [], campos: [] };

  title(texto) {
    this.dados.titulo = valida.texto(texto);
    return this;
  }

  async show(jogador) {
    valida.podeEscrever();
    if (!jogador.isValid) throw new Error("jogador invalido");
    if (jogador.ocupadoAte > system.currentTick || !jogador.vivo) {
      return { canceled: true, cancelationReason: FormCancelationReason.UserBusy };
    }
    jogador.janelas.push(this.dados);
    const resposta = await jogador.aoVerJanela(this.dados);
    await system.waitTicks(jogador.demora);
    if (!jogador.isValid) throw new Error("PlayerQuit");
    if (resposta === undefined) return { canceled: true, cancelationReason: FormCancelationReason.UserClosed };
    return { canceled: false, ...this.responde(resposta) };
  }
}

export class ActionFormData extends Janela {
  body(texto) {
    this.dados.corpo = valida.texto(texto);
    return this;
  }
  button(texto) {
    this.dados.botoes.push(valida.texto(texto));
    return this;
  }
  responde(comeco) {
    const selection = this.dados.botoes.findIndex((botao) => botao.startsWith(comeco));
    if (selection < 0) throw new Error(`nao tem o botao "${comeco}" em ${this.dados.botoes}`);
    return { selection };
  }
}

export class ModalFormData extends Janela {
  textField(pergunta, exemplo, opcoes) {
    if (opcoes !== undefined && typeof opcoes !== "object") throw new Error("opcoes do textField tem que ser objeto");
    const pronto = opcoes?.defaultValue;
    this.dados.campos.push({ pergunta: valida.texto(pergunta), exemplo: valida.texto(exemplo), pronto });
    return this;
  }
  submitButton(texto) {
    this.dados.enviar = valida.texto(texto);
    return this;
  }
  responde(texto) {
    return { formValues: [texto] };
  }
}
