import { FIXED_DT } from '../../contracts';
import { dist2 } from '../../core/math';
import type { ChapterApi, StoryMission } from '../../systems/missions/types';
import { facing, portrait } from './shared';
import { KEY_SPOT, buildYard } from './yard';

const PAINT = 0xf4ead2;
const YARD_GATE = { x: 630, y: 0, z: 159 };

export const m04: StoryMission = {
  id: 'm04_balde', kind: 'story', order: 4, act: 1, day: 3,
  title: { pt: 'Caranguejo no Balde', en: 'Crabs in a Bucket' },
  brief: { pt: 'Os Caranguejos pegaram a chave do barco da Iara. Traga de volta sem ser visto.', en: "The Crabs took Iara's boat key. Get it back without being seen." },
  start: 'porto_patio', giver: 'iara', requires: ['m03_antenas'],
  call: { via: 'pager', from: 'iara', text: { pt: 'Os Caranguejos pegaram a chave do meu barco. Sem barco não tem golpe! Pátio do cais.', en: 'The Crabs took my boat key. No boat, no job! The yard at the docks.' } },
  reward: { cash: 450 },
  stages: [
    {
      id: 'patio', start: { at: 'porto_patio', hour: 21 },
      *run(api) {
        const m = api as ChapterApi;
        const yard = buildYard(m);
        yield* m.playAs('jason');
        yield* m.talk([
          { who: 'iara', text: { pt: 'Eu ia lá buscar, mas terra firme me dá enjoo.', en: "I'd get it myself, but dry land makes me seasick." } },
          { who: 'jason', text: { pt: 'Fui segurança. Sei pra onde segurança olha: pra qualquer lugar, menos o certo.', en: 'I was a guard. I know where guards look: anywhere but the right place.' }, mood: 'whisper' },
        ]);
        m.hint({ pt: 'Os cones mostram o que eles veem. Com {action:crouch}, eles enxergam menos.', en: 'The cones show what they see. With {action:crouch}, they see less.' }, 12);
        m.bar({ pt: 'Alerta', en: 'Alert' }, () => yard.alert);
        yield* m.use(KEY_SPOT, { pt: 'Pegue a chave do barco sem ser visto', en: 'Get the boat key without being seen' }, { pt: 'Pegar a chave', en: 'Take the key' },
          { hold: 1.2, radius: 2.4, safe: () => !yard.watched(KEY_SPOT.x, KEY_SPOT.z) });
        yard.stop();
        yield* m.talk([{ who: 'crab', text: { pt: 'Ô! Cadê a chave que tava aqui?!', en: "Oi! Where's the key that was here?!" }, mood: 'angry' }]);
      },
    },
    {
      id: 'fuga', start: { at: 'porto_patio', vehicle: 'gaivota' },
      *run(api) {
        const m = api as ChapterApi;
        const who = m.ctx.get('player').character;
        const car = m.own('ride', 'gaivota', 'porto_patio', { paint: PAINT });
        const mob = m.squad('crab', 'crabs', YARD_GATE, 2, 4);
        for (const c of mob) m.think(c, { kind: 'attack', target: who });
        let held = 0;
        const caught = m.failIf(() => {
          held = !who.vehicle && mob.some((c) => dist2(c.position, who.position) < 1.5) ? held + FIXED_DT : 0;
          return held > 0.8;
        }, { pt: 'Os Caranguejos te pegaram.', en: 'The Crabs got you.' });
        m.failIf(() => car.wrecked, { pt: 'O carro já era.', en: 'The car is wrecked.' });
        m.music('chase');
        yield* m.enter(car, { pt: 'Corra pro carro!', en: 'Run for the car!' });
        const h = car.heading;
        const truck = m.vehicle('jumento', { at: { x: car.position.x - Math.sin(h) * 34, y: car.position.y, z: car.position.z - Math.cos(h) * 34 }, heading: h, paint: 0xf07b20 });
        m.chauffeur(truck, 'crab', { kind: 'chase', target: car });
        m.chatter([{ who: 'iara', text: { pt: 'Pegou? Traz pro Estaleiro Velho, e não traz visita!', en: 'Got it? Bring it to the Old Shipyard, and bring no company!' } }]);
        const there = { pt: 'Leve a chave pra Iara no Estaleiro Velho', en: 'Take the key to Iara at the Old Shipyard' };
        yield* m.goTo('estaleiro', there, { vehicle: car, radius: 20 });
        if (dist2(truck.position, car.position) < 45) {
          yield* m.shake([truck], 45, { pt: 'Despiste a picape antes de chegar na Iara', en: 'Lose the pickup before you reach Iara' }, 3);
          yield* m.goTo('estaleiro', there, { vehicle: car, radius: 20 });
        }
        caught();
        m.music(null);
      },
    },
    {
      id: 'cais', start: { at: 'estaleiro', vehicle: 'gaivota' },
      *run(api) {
        const m = api as ChapterApi;
        const car = m.own('ride', 'gaivota', 'estaleiro', { paint: PAINT });
        car.controls.handbrake = 1;
        const h = car.heading;
        const iara = m.npc('iara', { x: car.position.x - Math.cos(h) * 3.4, y: car.position.y, z: car.position.z + Math.sin(h) * 3.4 });
        facing(iara, car.position);
        iara.playGesture('wave', { seconds: 3 });
        yield* m.scene([portrait(iara)], [
          { who: 'iara', text: { pt: 'Minha chave! Você é um anjo de bermuda.', en: 'My key! You are an angel in shorts.' }, mood: 'happy' },
          { who: 'jason', text: { pt: 'Um anjo que quer carona de barco no dia 31.', en: 'An angel who needs a boat ride on the 31st.' } },
          { who: 'iara', text: { pt: 'Anota: meia-noite, cais velho, motor quente.', en: 'Write it down: midnight, old quay, engine warm.' } },
          { who: 'iara', text: { pt: 'E traz a Lúcia. Alguém tem que mandar nesse plano.', en: 'And bring Lúcia. Somebody has to run this plan.' } },
        ]);
        car.controls.handbrake = 0;
      },
    },
  ],
};
