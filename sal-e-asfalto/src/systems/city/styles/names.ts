/** Invented shops, firms and posters of Santa Maré. Nothing here exists. */
import type { GeometrySink, SignSpec } from '../../../contracts/city';
import type { DistrictId } from '../../../contracts/world';
import type { Rng } from '../../../core/rng';
import { v } from './kit';

type Name = [text: string, sub: string];

export const SHOPS: Partial<Record<DistrictId, Name[]>> = {
  centro: [
    ['PADARIA MIOLO QUENTE', 'pão a toda hora'], ['ARMARINHO DONA FILÓ', 'linhas e botões'], ['SEBO TRAÇA FELIZ', 'livros usados'],
    ['RELOJOARIA PONTEIRO CERTO', ''], ['FOTO RELÂMPAGO', '3x4 na hora'], ['FARMÁCIA ALECRIM', 'aberta até tarde'],
    ['TECIDOS BICHO-DA-SEDA', ''], ['BARBEARIA NAVALHA MANSA', ''], ['SAPATARIA PASSO FIRME', 'consertos'], ['CHAVEIRO SEGREDO', ''],
    ['DISCOS CHIADO BOM', 'fitas e CDs'], ['VIDEOLOCADORA FITA MÁGICA', ''], ['ÓTICA VISTA CLARA', ''], ['BAR CAJU TORTO', 'petiscos'],
  ],
  orla: [
    ['SORVETERIA GEADA DOCE', '32 sabores'], ['SURFE ONDA TORTA', 'pranchas'], ['AÇAÍ MARÉ BOA', ''], ['BAR VENTO SUL', 'peixe frito'],
    ['PIZZARIA CONCHA', 'forno a lenha'], ['BOIAS BALEIA', 'aluguel'], ['CAFÉ SEREIA ROUCA', ''], ['CANGAS DA ROSA', ''],
  ],
  torres: [
    ['COSTA DOURADA SEGUROS', ''], ['SALMAR PARTICIPAÇÕES', ''], ['MARÍTIMA AURORA', 'cargas'], ['TELEPORTO SAL', ''],
    ['EDIFÍCIO AMPULHETA', ''], ['CAFÉ BONDE EXPRESSO', ''], ['CRÉDITO CARAMUJO', 'empréstimos'], ['CÂMBIO TRÊS MOEDAS', ''],
    ['AGÊNCIA ROTA AZUL', 'viagens'], ['ADVOCACIA PELICANO', ''], ['CARTÓRIO DO FAROL', ''], ['CONSÓRCIO BOA MARÉ', ''],
    ['INFORMÁTICA DISQUETE', ''], ['BOMBONIERE CENTAVO', ''],
  ],
  cais: [
    ['CORDOARIA NÓ CEGO', ''], ['GELO SERRA FRIA', 'barra e escama'], ['SALINEIRA MONTE BRANCO', ''], ['QUILHA TORTA', 'reparos navais'],
    ['TRANSPORTES JACARÉ', 'fretes'], ['PESCADOS REDE CHEIA', 'atacado'],
  ],
  operaria: [
    ['BORRACHARIA PNEU FELIZ', '24 horas'], ['MERCEARIA SEU DITO', ''], ['MARCENARIA SERROTE DE OURO', ''], ['TORNEARIA ROSCA FINA', ''],
    ['BAR ÚLTIMO TURNO', ''], ['SABÃO ESPUMARADA', 'fábrica'],
  ],
  bromelia: [
    ['FLORICULTURA JASMIM', ''], ['QUITANDA VOVÓ ZIZI', 'frutas'], ['SALÃO CACHO DOURADO', ''], ['DOCERIA QUINDIM', 'encomendas'],
    ['ATELIÊ ALINHAVO', 'costura'],
  ],
  morro: [['VENDA DA BIA', 'fiado só amanhã'], ['BAR DA LAJE', ''], ['GÁS E ÁGUA ZÉ LEVE', ''], ['SALÃO ESTRELA DO ALTO', '']],
  coroa: [['BOUTIQUE PÉROLA', ''], ['CLUBE NÁUTICO COROA', ''], ['JOIAS MARÉ ALTA', '']],
};

const POSTERS: Name[] = [
  ['BAILE DO CAIS', 'sábado, 22h'], ['CIRCO ESTRELINHA', 'só até domingo'], ['FEIRA DO PEIXE', 'toda quinta'], ['VIRADA 2000', 'na praia, 31/12'],
  ['FESTIVAL DA PIPA', 'Morro do Farol'], ['SUMIU O GATO XODÓ', 'recompensa'], ['AULA DE VIOLÃO', 'recado no orelhão'], ['BINGO DA MATRIZ', 'prêmio: um fogão'],
];
/** Painted adverts for things nobody can buy anywhere else. */
const ADVERTS: Name[] = [
  ['REFRESCO CAJUBOM', 'gelado é melhor'], ['PILHAS TROVÃO', 'duram o verão'], ['SABÃO ESPUMARADA', 'lava o sal'], ['CAFÉ GALO ROUCO', 'forte e cheiroso'],
  ['COLCHÕES NUVEM MANSA', 'durma bem'],
];

const BOARDS = [[0xf2b632, 0x14202b], [0xd8382b, 0xf4ead2], [0x1f8a7d, 0xf4ead2], [0xf4ead2, 0x14202b], [0x2f6f9f, 0xf4ead2], [0x14202b, 0xf2b632], [0x7a1f3d, 0xf4ead2]] as const;
const NEONS = [0xff5a3c, 0x45e0c0, 0xffc53d, 0x9dff6a, 0x6fc8ff] as const;

/** A shop sign of the district centred at (x, y, z), facing the street. */
export const shopSign = (s: GeometrySink, district: DistrictId, rng: Rng, x: number, y: number, z: number, width: number, height = 0.85): void => {
  const [text, sub] = rng.pick(SHOPS[district] ?? SHOPS.centro!);
  const neon = rng.chance(district === 'orla' ? 0.45 : 0.2);
  const [bg, fg] = rng.pick(BOARDS);
  const spec: SignSpec = neon
    ? { text, width, height, bg: 0x14181f, fg: rng.pick(NEONS), style: 'neon' }
    : { text, sub: sub && height > 0.7 ? sub : undefined, width, height, bg, fg, style: rng.chance(0.75) ? 'painted' : 'plate' };
  s.sign(v(x, y, z), 0, spec);
};

/** Two or three street posters pasted on a wall at the plane z. */
export const posters = (s: GeometrySink, rng: Rng, x: number, y: number, z: number, count: number): void => {
  if (s.lod) return;
  for (let i = 0; i < count; i++) {
    const [text, sub] = rng.pick(POSTERS);
    const [bg, fg] = rng.pick([[0xf4ead2, 0x14202b], [0xf2b632, 0x14202b], [0xd8382b, 0xf4ead2]] as const);
    s.sign(v(x + (i - (count - 1) / 2) * 0.95, y + rng.range(-0.06, 0.06), z + i * 0.004), 0, { text, sub, width: 0.9, height: 1.25, bg, fg, style: 'poster' });
  }
};

/** A big painted advert on a blank wall. */
export const advert = (s: GeometrySink, rng: Rng, x: number, y: number, z: number, heading: number, width: number): void => {
  const [text, sub] = rng.pick(ADVERTS);
  const [bg, fg] = rng.pick(BOARDS);
  s.sign(v(x, y, z), heading, { text, sub, width, height: width * 0.36, bg, fg, style: 'painted' });
};
