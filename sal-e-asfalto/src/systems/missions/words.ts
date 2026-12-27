import type { Vehicle, VehicleClass } from '../../contracts';
import type { LText } from '../../core/i18n';

/** Everything the mission system itself says. Mission texts live with their missions. */
export const SAY = {
  done: { pt: 'FEITO!', en: 'DONE!' },
  failed: { pt: 'DEU RUIM', en: 'WENT SOUTH' },
  retry: { pt: 'Tentar de novo', en: 'Try again' },
  retryNote: { pt: 'Volta para o começo desta parte', en: 'Back to the start of this part' },
  skipStage: { pt: 'Pular esta parte', en: 'Skip this part' },
  skipNote: { pt: 'Está difícil? A história continua', en: 'Too hard? The story goes on' },
  giveUp: { pt: 'Desistir', en: 'Give up' },
  giveUpNote: { pt: 'A missão continua te esperando no mapa', en: 'The mission will wait for you on the map' },
  aborted: { pt: 'Missão cancelada', en: 'Mission cancelled' },
  crash: { pt: 'A história engasgou. Tente de novo.', en: 'The story hiccuped. Try again.' },
  down: { pt: 'Você apagou.', en: 'You were knocked out cold.' },
  busted: { pt: 'Você foi em cana.', en: 'You got locked up.' },
  time: { pt: 'O tempo acabou.', en: 'Time ran out.' },
  skip: { pt: 'Pular', en: 'Skip' },
  findVehicle: { pt: 'Arranje um veículo', en: 'Find a vehicle' },
  getOut: { pt: 'Desça e siga a pé', en: 'Get out and walk' },
  stopHere: { pt: 'Pare aqui', en: 'Stop here' },
  loseHeat: { pt: 'Despiste a polícia', en: 'Lose the police' },
  heatFirst: { pt: 'Despiste a polícia antes de começar.', en: 'Lose the police before you start.' },
  targetGone: { pt: 'O alvo já era.', en: 'The target is gone.' },
  tooFar: { pt: 'Você está ficando para trás!', en: 'You are falling behind!' },
  tooClose: { pt: 'Perto demais! Abra distância.', en: 'Too close! Drop back.' },
  lostTarget: { pt: 'Você perdeu o alvo de vista.', en: 'You lost sight of the target.' },
  spotted: { pt: 'Você chegou perto demais e foi visto.', en: 'You got too close and were spotted.' },
  distance: { pt: 'Distância', en: 'Distance' },
  leftRace: { pt: 'Você abandonou a corrida.', en: 'You walked out of the race.' },
  go: { pt: 'JÁ!', en: 'GO!' },
  lap: { pt: 'Volta', en: 'Lap' },
  gate: { pt: 'Portão', en: 'Gate' },
  of: { pt: 'de', en: 'of' },
  start: { pt: 'Começar', en: 'Start' },
  answer: { pt: 'Atender o orelhão', en: 'Answer the street phone' },
} satisfies Record<string, LText>;

/** Portuguese article and preposition need the gender; English needs to know if you get in or on. */
interface Noun { pt: string; g: 'o' | 'a'; en: string; on?: boolean }
const CAR: Noun = { pt: 'carro', g: 'o', en: 'car' };
const NOUNS: Record<VehicleClass, Noun> = {
  compact: CAR, sedan: CAR, sports: CAR, classic: CAR, emergency: CAR,
  pickup: { pt: 'picape', g: 'a', en: 'pickup' },
  van: { pt: 'van', g: 'a', en: 'van' },
  truck: { pt: 'caminhão', g: 'o', en: 'truck' },
  bus: { pt: 'ônibus', g: 'o', en: 'bus' },
  buggy: { pt: 'bugue', g: 'o', en: 'buggy' },
  moped: { pt: 'motoneta', g: 'a', en: 'moped', on: true },
  motorcycle: { pt: 'moto', g: 'a', en: 'bike', on: true },
  bicycle: { pt: 'bicicleta', g: 'a', en: 'bicycle', on: true },
  boat: { pt: 'barco', g: 'o', en: 'boat' },
  jetski: { pt: 'moto aquática', g: 'a', en: 'water scooter', on: true },
  heli: { pt: 'helicóptero', g: 'o', en: 'helicopter' },
};
const noun = (v: Vehicle): Noun => (v.spec.taxi ? { pt: 'táxi', g: 'o', en: 'taxi' } : NOUNS[v.spec.class] ?? CAR);
const Big = (g: 'o' | 'a'): string => g.toUpperCase();

export const getBack = (v: Vehicle): LText => {
  const n = noun(v);
  return { pt: `Volte para ${n.g} ${n.pt}`, en: `Get back ${n.on ? 'on' : 'in'} the ${n.en}` };
};
export const wrecked = (v: Vehicle): LText => { const n = noun(v); return { pt: `${Big(n.g)} ${n.pt} já era.`, en: `The ${n.en} is wrecked.` }; };
export const sunk = (v: Vehicle): LText => { const n = noun(v); return { pt: `${Big(n.g)} ${n.pt} afundou.`, en: `The ${n.en} sank.` }; };

const EN_ORDINAL = ['th', 'st', 'nd', 'rd'];
export const ordinal = (n: number): LText => {
  const r = n % 100;
  return { pt: `${n}º`, en: `${n}${EN_ORDINAL[(r - 20) % 10] ?? EN_ORDINAL[r] ?? 'th'}` };
};
