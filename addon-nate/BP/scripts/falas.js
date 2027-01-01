// Tudo que a Nate fala. Textos originais deste mod.
export const sorteia = (l) => l[Math.floor(Math.random() * l.length)];

export const CHEGADA = [
  "O elevador parou num andar que não existe no painel. Tem uma mesa. Tem alguém do outro lado dela.\n\n§f\"Senta. Eu estava ficando entediada.\"",
  "As portas abrem sem fazer barulho. A sala é pequena demais pro silêncio que tem aqui.\n\n§f\"Você demorou. A gente ia jogar, lembra?\"",
];
export const VOLTOU = "§f\"De novo esse rosto. Você lembra de mim ou só finge que não?\"";
export const REGRAS = "§f\"Pedra, papel e tesoura. Regra simples, ninguém discute.\n\nVocê ganha 3 rodadas: eu realizo um pedido.\nVocê perde 2: eu fico com um dedo.\n\nRepara na minha mão antes de escolher. Às vezes ela me entrega.\"";

// Dica do gesto que vem aí (nem sempre é verdade)
export const DICAS = {
  1: ["Os dedos dela se fecham devagar.", "Você ouve os nós dos dedos dela estalando.", "Ela aperta a mão, como se segurasse algo."],
  2: ["A mão dela relaxa, aberta sobre a mesa.", "Ela alisa a mesa com a palma da mão.", "Ela estica todos os dedos, um por um."],
  3: ["Dois dedos dela tremem de leve.", "Ela bate dois dedos na mesa, no ritmo do relógio.", "Ela ajeita a gravata com dois dedos."],
};
export const GANHOU = ["\"Sorte.\"", "\"Hm. Essa foi sua.\"", "\"Gostei. Faz de novo.\"", "\"Você olhou pra minha mão, né?\""];
export const PERDEU = ["\"Previsível.\"", "\"Você pensa muito alto.\"", "\"Essa é minha.\"", "\"Cuidado com a contagem.\""];
export const EMPATE = ["\"Igualzinho. Que fofo.\"", "\"Empate não conta. De novo.\"", "\"Saia da minha cabeça.\""];

// r: [resposta, mudança no humor, reação]
export const CONVERSAS = [
  { q: "\"Você está com medo de mim?\"", r: [["Um pouco, sim.", 1, "\"Honestidade. Isso é raro aqui embaixo.\""], ["De você? Nem um pouco.", -1, "\"Seu coração discorda. Eu escuto ele daqui.\""], ["Tenho medo é da prova de matemática.", 1, "Por um segundo, os olhos dela quase sorriem."]] },
  { q: "\"Gostou da minha gravata?\"", r: [["Combina com você.", 1, "Ela ajeita o nó, satisfeita."], ["Tá torta.", -1, "Ela não ajeita. Ela só olha."], ["Prefiro não opinar.", 0, "\"Covarde. Mas educado.\""]] },
  { q: "\"Quanto tempo você acha que está aqui?\"", r: [["Uns cinco minutos?", 0, "\"O relógio da parede também acha.\""], ["Tempo demais. Me solta.", -1, "\"Ninguém te amarrou. Ainda.\""], ["Nem vi o tempo passar.", 1, "\"Que bom. Eu vi cada segundo.\""]] },
  { q: "\"Se eu deixasse você trapacear uma vez, você trapacearia?\"", r: [["Não. Perde a graça.", 1, "\"Exatamente.\""], ["Claro que sim!", -1, "\"Obrigada por avisar.\""], ["Você trapaceia?", 0, "\"Só quando me irritam.\""]] },
  { q: "\"Alguém está te esperando lá em cima?\"", r: [["Minha família.", 1, "Ela fica em silêncio. Parece respeito."], ["Não te interessa.", -1, "\"Tudo aqui me interessa.\""], ["Meu cachorro.", 1, "\"...Qual o nome dele?\" Ela parece querer saber de verdade."]] },
  { q: "\"O que você vê quando olha pro meu rosto?\"", r: [["Dois olhos bonitos.", 1, "Ela pisca. Você não sabia que ela piscava."], ["Nada. Não tem nada aí.", -1, "As luzes ficam mais fracas."], ["Alguém cansada.", 1, "Ela demora a responder. \"...Joga.\""]] },
  { q: "\"Os outros choraram. Por que você não chora?\"", r: [["Que outros?", 0, "\"Conta os riscos na parede, depois.\""], ["Porque eu vou ganhar.", 0, "\"Todos disseram isso também.\""], ["Chorar não muda a pedra.", 1, "\"Boa. Vou roubar essa frase.\""]] },
  { q: "\"Quer trocar de lugar comigo?\"", r: [["Deus me livre.", -1, "\"Foi o que eu disse, também.\""], ["Você ficaria sozinha de novo?", 1, "\"...Pergunta perigosa.\""], ["Depende do salário.", 1, "Um som estranho. Foi uma risada?"]] },
];
export const BEIJO = ["\"...Isso não estava nas regras.\"", "Os olhos dela somem por um segundo. Ela fechou eles.", "\"Você é muito estranho. Joga logo.\" Ela olha pro lado.", "\"Gelado, né? Desculpa.\""];
export const BEIJO_NAO = ["\"A gente mal se conhece.\"", "\"Conversa comigo primeiro.\"", "\"Não. Senta.\""];
// Gaguejando: [texto, rosto (1 = corada, 2 = vermelha), gesto, pausa]
export const GAGUEJA = [
  ["\"O... o q-quê?!\"", 3, 7, 35],
  ["\"N-n-namo... namora... n-namorada?! E-eu?!\"", 1, 8, 50],
  ["\"V-v-você n-não p-pode falar i-isso assim d-do nada!\"", 2, 8, 50],
  ["Ela abre a boca três vezes. Não sai nenhuma palavra.", 2, 8, 50],
  ["\"É q-que... n-ninguém n-nunca... e-eu n-nem sei o-o que se d-diz...\"", 2, 8, 55],
  ["\"...S-s-sim. E-eu q-quero. A-agora p-para de o-olhar pra m-mim!\"", 2, 8, 60],
];
export const NAMORO_NAO = ["\"Namorada? Você nem sabe que chá eu tomo.\"", "\"Pergunta de novo quando eu estiver interessada.\"", "\"Engraçado. Próxima rodada.\""];
export const JA_NAMORA = ["\"E-eu já disse que s-sim! Não m-me faz repetir!\"", "\"D-de novo isso? ...S-sim. Ainda s-sim.\""];
export const NAMORADA_OI = "§f\"O-oi. Você voltou. E-eu não estava esperando nem nada.\"";
export const NAO_ENTENDI = ["\"Hm.\"", "\"E o que eu faço com essa informação?\"", "\"Você fala. Eu escuto. Agora joga.\"", "\"Anotado.\""];
/** A frase é um pedido de namoro? Aceita sem acento, maiúscula ou pontuação. */
export function pedeNamoro(texto) {
  const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /\bnamor(ar|ada|a)\b/.test(t) && /\b(quer|queres|qr|aceita|topa|vira|bora|vamos)\b/.test(t) && !/\bnao quer/.test(t);
}
export const QUEM = [
  "\"Eu era a pergunta que ninguém respondia. Aí me deram uma mesa.\"",
  "\"Nate. O resto do nome caiu em algum andar entre o seu e o meu.\"",
  "\"Sou quem aperta o botão do elevador quando você não aperta nenhum.\"",
];
export const HUMOR = (h) => (h <= -2 ? "§4furiosa" : h < 0 ? "§cirritada" : h === 0 ? "§7entediada" : h < 3 ? "§ainteressada" : "§bencantada");
export const SUSSURROS = ["Ainda estou com as suas mãos na cabeça.", "Não olha pra trás.", "Gastou tudo? Eu não esqueci.", "Pedra, papel...", "Que céu grande. Não gostei."];
export const GRAVATA = ["\"Não perde isso.\"", "\"Aperta o botão quando quiser jogar.\"", "\"O chá esfriou. Volta logo.\"", "\"Como está o cachorro?\""];
