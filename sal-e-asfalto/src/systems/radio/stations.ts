/** The dial: six invented stations, their songs, what their hosts mutter, and the mission score. */
import type { RadioStationDef } from '../../contracts';
import type { Style } from './composer';

export interface Song { title: string; artist: string; style: Style }
export interface Station { def: RadioStationDef; songs: Song[]; say?: readonly string[] }

const surf: Style = {
  bpm: 158, scale: 'surf', prog: [[0, 0, 3, 0], [3, 3, 1, 0]], fill: true,
  drums: { kick: 'x.......x.x.....', snare: '....x.......x..o', hat: 'x.x.x.x.x.x.x.x.' },
  bass: { inst: 'bass', pattern: 'R.R.R.R.R.R.R.R.' },
  comp: { inst: 'organ', pattern: '....x-......x-..', gain: 0.6 },
  lead: { inst: 'twang', rhythms: ['xxxxxxxxx-x-x---', 'x-x-xxxxx---x-x-', 'xxxxx-x-xxxxx-x-'], gain: 0.95, octave: 1 },
};
const garage: Style = {
  bpm: 144, scale: 'minor', prog: [[0, 2, 3, 4], [5, 3, 0, 4]], fill: true,
  drums: { kick: 'x.....x.x.x.....', snare: '....x.......x...', openhat: 'x.x.x.x.x.x.x.x.' },
  bass: { inst: 'bass', pattern: 'R.RRR.R.R.RRF.T.' },
  comp: { inst: 'twang', pattern: 'x.x.x.x.x.x.x.x.', gain: 0.45 },
  lead: { inst: 'organ', rhythms: ['x---x---x-x-x---', 'x-x-x---x-------', '....x-x-x---x---'], gain: 0.9, octave: 2 },
};
const sambaFunk: Style = {
  bpm: 106, scale: 'dorian', swing: 0.14, prog: [[0, 0, 3, 3], [1, 4, 0, 0]], fill: true,
  drums: {
    surdo: 'o...x...o...x...', kick: 'x..x..x.x..x....', rim: '....x..o.o..x...', tamborim: 'x.x..x.x.x.x..x.', agogo: '..x...x...x.....', shaker: 'x.o.x.o.x.o.x.o.',
  },
  bass: { inst: 'bass', pattern: 'R..R..O.R.F..T..' },
  comp: { inst: 'epiano', pattern: '..x..x.x..x.....', gain: 0.65 },
  lead: { inst: 'brass', rhythms: ['x.x..x..x-......', '....x.x.x..x-...', 'x--.x.x...x.x---'], gain: 0.8, octave: 1 },
};
const brega: Style = {
  bpm: 152, scale: 'major', prog: [[0, 4, 5, 3], [3, 4, 2, 5]], fill: true,
  drums: { kick: 'x...x...x...x...', clap: '....x.......x...', openhat: '..x...x...x...x.' },
  bass: { inst: 'chipbass', pattern: 'R.O.R.O.R.O.R.O.' },
  comp: { inst: 'chip', pattern: 'aaaaaaaaaaaaaaaa', gain: 0.35 },
  lead: { inst: 'chip', rhythms: ['x-x-x-xxx---x---', 'x..x..x.x-x-x---', 'xx.xx.x-....x.x.'], gain: 0.95, octave: 2 },
};
const electro: Style = {
  bpm: 127, scale: 'minor', prog: [[0, 0, 0, 0], [5, 5, 6, 6]],
  drums: { boom: 'x..x......x..x..', clap: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', cowbell: '..........x.....' },
  bass: { inst: 'sub', pattern: 'R--...R..R--F...' },
  comp: { inst: 'chip', pattern: '...x......x.....', gain: 0.45 },
  lead: { inst: 'lead', rhythms: ['x..x..x.........', '........x.x.x-..', 'x---....x.x.....'], gain: 0.7, octave: 1 },
  pad: 0.35,
};
const breaks: Style = {
  bpm: 133, scale: 'minor', prog: [[0, 0, 5, 4], [3, 3, 4, 4]], fill: true,
  drums: { boom: 'x.....x..x......', snare: '....x..o....x...', hat: 'xoxoxoxoxoxoxoxo' },
  bass: { inst: 'reese', pattern: 'R-....R.R-..T-..' },
  comp: { inst: 'organ', pattern: '......x.......x.', gain: 0.5 },
  lead: { inst: 'chip', rhythms: ['x.x.....x.x.....', '....xxx.....x...'], gain: 0.6, octave: 2 },
};
const bossa: Style = {
  bpm: 126, scale: 'major', prog: [[1, 4, 0, 5], [3, 2, 1, 4]],
  drums: { rim: 'x..x..x...x..x..', shaker: 'oooooooooooooooo', kick: 'o..oo..oo..oo..o' },
  bass: { inst: 'bass', pattern: 'R-----.FR-----.F' },
  comp: { inst: 'nylon', pattern: '..x-.x-...x-.x-.', gain: 0.75, notes: 4 },
  lead: { inst: 'vibes', rhythms: ['x---..x.x.x-....', '....x-x-x---x---', '..x.x.x-----....'], gain: 0.85, octave: 1 },
};
const lounge: Style = {
  bpm: 96, scale: 'dorian', swing: 0.3, prog: [[0, 3, 0, 4], [2, 5, 1, 4]],
  drums: { ride: 'x...x.x.x...x.x.', rim: '....o.......o...', kick: 'o.......o.......' },
  bass: { inst: 'bass', pattern: 'R---T---F---T---' },
  comp: { inst: 'epiano', pattern: '......x-.....x-.', gain: 0.7, notes: 4 },
  lead: { inst: 'epiano', rhythms: ['x-.x-.x---......', '....x.x.x-.x----', 'x---....x-.x-...'], gain: 0.8, octave: 1 },
};
const ballad: Style = {
  bpm: 74, scale: 'minor', prog: [[0, 5, 2, 6], [3, 0, 3, 4]],
  drums: { kick: 'x.......x.x.....', rim: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' },
  bass: { inst: 'sub', pattern: 'R-------R---F---' },
  comp: { inst: 'epiano', pattern: 'a.a.a.a.a.a.a.a.', gain: 0.55, notes: 4 },
  lead: { inst: 'lead', rhythms: ['x-------x---x---', '....x---x-x-----', 'x---..x-x-------'], gain: 0.7, octave: 1 },
  pad: 0.8,
};
const drift: Style = {
  bpm: 82, scale: 'dorian', prog: [[0, 0, 3, 3], [5, 4, 0, 0]],
  drums: { boom: 'x.........x.....', clap: '....o.......x...' },
  bass: { inst: 'sub', pattern: 'R----------.F---' },
  comp: { inst: 'vibes', pattern: 'a..a..a...a.....', gain: 0.6 },
  lead: { inst: 'organ', rhythms: ['x-------x-------', '....x-------x---'], gain: 0.55, octave: 1 },
  pad: 0.9,
};
const dnb: Style = {
  bpm: 172, scale: 'minor', prog: [[0, 0, 5, 5], [3, 3, 4, 4]], fill: true,
  drums: { kick: 'x.........x.....', snare: '....x..o.o..x..o', hat: 'x.x.x.x.x.x.x.x.' },
  bass: { inst: 'reese', pattern: 'R-------..R---F-' },
  comp: { inst: 'epiano', pattern: 'x-------........', gain: 0.55, notes: 4 },
  lead: { inst: 'vibes', rhythms: ['x-------x---x---', '....x---x-------'], gain: 0.7, octave: 1 },
  pad: 0.7,
};
const techno: Style = {
  bpm: 134, scale: 'surf', prog: [[0, 0, 0, 0], [0, 0, 1, 1]],
  drums: { kick: 'x...x...x...x...', openhat: '..x...x...x...x.', clap: '....x.......x...', hat: 'oo.ooo.ooo.ooo.o' },
  bass: { inst: 'sub', pattern: '.RR..RR..RR..RR.' },
  lead: { inst: 'lead', rhythms: ['x.xx..x.x.xx..x.', 'xx..x.x...xx.x..'], gain: 0.55, octave: 1 },
  pad: 0.5,
};

const station = (
  id: string, name: string, freq: string, color: number, slogan: [string, string], songs: [string, string, Style][], extra: Partial<Station> & { host?: RadioStationDef['host'] } = {},
): Station => ({
  def: { id, name, freq, color, slogan: { pt: slogan[0], en: slogan[1] }, songs: songs.map((s) => s[0]), host: extra.host },
  songs: songs.map(([title, artist, style]) => ({ title, artist, style })),
  say: extra.say,
});

/** In the order of the dial. */
export const STATIONS: readonly Station[] = [
  station('ressaca', 'Ressaca', '93,5 FM', 0x1f8a7d, ['Guitarra com gosto de sal', 'Guitar with a taste of salt'], [
    ['Prancha Torta', 'Os Mariscos Elétricos', surf], ['Areia no Carburador', 'Trio Ferrugem', garage], ['Maré de Sizígia', 'Os Mariscos Elétricos', surf],
  ]),
  station('onda', 'Onda Tropical', '96,7 FM', 0xf2b632, ['Ferveu, tocou', 'If it boils, we play it'], [
    ['Suingue do Armazém Sete', 'Conjunto Maresia', sambaFunk], ['Amor de Fliperama', 'Glória Pixel e os Bytes', brega],
    ['Feira de Sábado', 'Conjunto Maresia', sambaFunk], ['Modem do Coração', 'Glória Pixel e os Bytes', brega],
  ]),
  station('pirata', 'Pirata', '99,9 FM', 0xd8382b, ['Ninguém autorizou', 'Nobody signed off on this'], [
    ['Grave no Porta-Malas', 'Equipe Baleia', electro], ['Fio Desencapado', 'Curto da Vila', breaks], ['Rede Baixa', 'Equipe Baleia', electro],
  ], {
    host: 'tarrafa',
    say: [
      'Aqui é o Tarrafa, na Pirata, noventa e nove ponto nove!', 'Segura esse grave, meu povo!', 'Se a fiscalização perguntar, essa rádio não existe.',
      'Alô, pessoal do cais! Aumenta, que é de graça!', 'Recado pro dono do fusível: devolve, é emprestado.',
    ],
  }),
  station('sal', 'Sal FM', '101,1 FM', 0x4fb3a5, ['Devagar também chega', 'Slow still gets there'], [
    ['Varanda às Cinco', 'Quarteto Alísio', bossa], ['Gelo no Copo', 'Sexteto Meia-Luz', lounge], ['Lagoa Cor-de-Rosa', 'Quarteto Alísio', bossa],
  ]),
  station('caixa', 'Caixa-Preta', '105,3 FM', 0x3b3a3c, ['Tudo fica gravado', 'Everything is on record'], [
    ['Turbulência', 'Setor Sete', dnb], ['Piloto Automático', 'Frequência Zero', techno], ['Altímetro', 'Setor Sete', dnb],
  ]),
  station('madrugada', 'Madrugada', 'AM 870', 0x2f4a7a, ['Pra quem não dorme', 'For those still awake'], [
    ['Farol Apagado', 'Nélio Vazante', ballad], ['Última Balsa', 'Vera Lume', drift], ['Chuva no Zinco', 'Vera Lume', ballad],
  ], {
    host: 'radio',
    say: [
      'Madrugada, oitocentos e setenta. Pra quem ainda está acordado...', 'A cidade dorme. O rádio, não.', 'Ligou um ouvinte: disse que o mar anda falando sozinho.',
      'Falta pouco pro ano dois mil. Guarde suas pilhas.', 'São altas horas. Dirija como quem leva bolo no colo.',
    ],
  }),
];

/** Mission score, by mood. */
export const MOODS: Readonly<Record<string, Style>> = {
  calm: {
    bpm: 76, scale: 'major', prog: [[0, 3, 5, 4], [3, 0, 1, 4]],
    drums: { shaker: 'o...o...o...o...' },
    bass: { inst: 'sub', pattern: 'R---------------' },
    comp: { inst: 'nylon', pattern: 'a...a...a...a...', gain: 0.6 },
    lead: { inst: 'vibes', rhythms: ['x-------....x---', '....x---x-------'], gain: 0.55, octave: 1 },
    pad: 0.7,
  },
  tense: {
    bpm: 96, scale: 'surf', prog: [[0, 0, 0, 1], [0, 1, 0, 1]],
    drums: { kick: 'x.......x.......', rim: '......x.......x.', hat: 'o.o.o.o.o.o.o.o.' },
    bass: { inst: 'sub', pattern: 'R..R..R.R..R..R.' },
    comp: { inst: 'vibes', pattern: '..........a..a..', gain: 0.4 },
    pad: 0.9,
  },
  chase: {
    bpm: 156, scale: 'minor', prog: [[0, 0, 5, 6], [3, 4, 5, 6]], fill: true,
    drums: { kick: 'x...x.x.x...x.x.', snare: '....x.......x...', hat: 'xoooxoooxoooxooo' },
    bass: { inst: 'bass', pattern: 'RRORRRORRRORRFRO' },
    comp: { inst: 'brass', pattern: '....x.......x.x.', gain: 0.5 },
    lead: { inst: 'lead', rhythms: ['x-x-x-x-x-x-xxxx', 'x---x---xxxx----'], gain: 0.6, octave: 1 },
  },
  fight: {
    bpm: 132, scale: 'minor', prog: [[0, 0, 0, 1], [5, 5, 4, 4]], fill: true,
    drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', surdo: 'x...x...x...x...', tom: 'o.....o.....oo..' },
    bass: { inst: 'reese', pattern: 'R..R..R.R..R.F..' },
    comp: { inst: 'brass', pattern: 'x.......x..x....', gain: 0.7 },
  },
  triumph: {
    bpm: 112, scale: 'major', prog: [[0, 3, 4, 0], [5, 3, 4, 4]], fill: true,
    drums: { kick: 'x...x...x...x...', snare: '....x..x....x.xx', surdo: 'o...x...o...x...', agogo: '..x...x...x...x.' },
    bass: { inst: 'bass', pattern: 'R...F...R...F...' },
    comp: { inst: 'brass', pattern: 'x---....x---....', gain: 0.6 },
    lead: { inst: 'brass', rhythms: ['x--xx---x-x-x---', 'x-x-x---x-------'], gain: 0.9, octave: 2 },
    pad: 0.6,
  },
  night: {
    bpm: 70, scale: 'dorian', prog: [[0, 3, 0, 4], [5, 4, 3, 0]],
    drums: { hat: 'o...o...o...o...' },
    bass: { inst: 'sub', pattern: 'R-------F-------' },
    comp: { inst: 'epiano', pattern: 'x-------........', gain: 0.45, notes: 4 },
    lead: { inst: 'vibes', rhythms: ['........x---x---', 'x---------------'], gain: 0.5, octave: 1 },
    pad: 0.7,
  },
};
