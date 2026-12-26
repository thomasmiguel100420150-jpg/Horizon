import { achievements } from '../../contracts';

achievements.add(
  { id: 'primeira_entrega', name: { pt: 'Primeira entrega', en: 'First delivery' }, desc: { pt: 'Termine a primeira missão.', en: 'Finish the first mission.' }, test: (p) => p.has('done:m01_entrega') },
  { id: 'pe_de_chumbo', name: { pt: 'Pé de chumbo', en: 'Lead foot' }, desc: { pt: 'Passe de 150 km/h.', en: 'Go faster than 150 km/h.' }, test: (p) => p.stat('top_speed') > 150 / 3.6 },
  { id: 'rainha_do_sal', name: { pt: 'Rainha do sal', en: 'Queen of the salt' }, desc: { pt: 'Ganhe o racha nas salinas.', en: 'Win the salt flat race.' }, test: (p) => p.has('done:m05_racha') },
  { id: 'capitulo_1', name: { pt: 'Capítulo 1', en: 'Chapter 1' }, desc: { pt: 'Termine o primeiro capítulo.', en: 'Finish the first chapter.' }, test: (p) => ['m01_entrega', 'm02_ferro', 'm03_antenas', 'm04_balde', 'm05_racha'].every((m) => p.has(`done:${m}`)) },
);
