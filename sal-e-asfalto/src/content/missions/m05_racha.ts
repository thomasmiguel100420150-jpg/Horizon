import { rightOf } from '../../core/math';
import type { ChapterApi, StoryMission } from '../../systems/missions/types';
import { carShot } from './shared';

/** A lap of the dirt tracks between the salt pans, anticlockwise from the start line. */
const GATES = [[993, -520], [996, -683], [986, -838], [838, -846], [692, -838], [688, -684], [694, -518], [838, -522]].map(([x, z]) => ({ x, y: 0, z }));
const FEE = 200;

export const m05: StoryMission = {
  id: 'm05_racha', kind: 'story', order: 5, act: 1, day: 4,
  title: { pt: 'Racha no Sal', en: 'Salt Flat Showdown' },
  brief: { pt: 'Um golpe precisa de orçamento. Os Caranguejos apostam alto nas salinas.', en: 'A heist needs a budget. The Crabs bet big out on the salt flats.' },
  start: 'telefone_1', giver: 'cida', requires: ['m04_balde'],
  call: { via: 'phone', from: 'cida', text: { pt: 'Me liga de um orelhão. Tem dinheiro na areia branca, se você for rápida.', en: "Call me from a street phone. There's money on the white sand, if you're quick." } },
  reward: { cash: 1000 },
  stages: [
    {
      id: 'ligacao', start: { at: 'telefone_1', hour: 16.5 },
      *run(api) {
        const m = api as ChapterApi;
        yield* m.playAs('lucia');
        m.ctx.get('player').character.playGesture('phone', { seconds: 6 });
        yield* m.talk([
          { who: 'cida', text: { pt: 'Os Caranguejos correm no sal hoje. Aposta alta, leva quem chegar primeiro.', en: 'The Crabs are racing on the salt today. Big bets, winner takes it all.' } },
          { who: 'lucia', text: { pt: 'E a gente precisa de dinheiro pra roubar dinheiro?', en: 'So we need money to steal money?' } },
          { who: 'cida', text: { pt: 'Menina, todo golpe bom tem orçamento.', en: 'Honey, every good heist has a budget.' } },
          { who: 'bigorna', text: { pt: 'Deixei o Tucunaré da minha mãe na largada. Cuidado com ele!', en: "I left my mum's Tucunaré at the start line. Look after it!" } },
        ]);
        yield* m.goTo('pista_sal', { pt: 'Vá até a largada nas salinas', en: 'Get to the start line on the salt flats' }, { radius: 30 });
      },
    },
    {
      id: 'largada', start: { at: 'pista_sal', vehicle: 'tucunare' },
      *run(api) {
        const m = api as ChapterApi;
        yield* m.playAs('lucia');
        const car = m.own('ride', 'tucunare', 'pista_sal', { paint: 0x1f8a7d });
        yield* m.enter(car, { pt: 'Entre no Tucunaré', en: 'Get in the Tucunaré' });
        m.failIf(() => car.wrecked, { pt: 'O Tucunaré já era.', en: 'The Tucunaré is wrecked.' });
        const clear = m.ctx.tryGet('population')?.clearArea({ x: 840, y: 1, z: -682 }, 240);
        if (clear) m.onCleanup(clear);
        const h = car.heading, right = rightOf(h);
        const beside = (side: number, back: number) => ({ x: car.position.x + right.x * side - Math.sin(h) * back, y: car.position.y, z: car.position.z + right.z * side - Math.cos(h) * back });
        const rivals = [
          m.vehicle('gaivota', { at: beside(3.6, 0), heading: h, paint: 0xf07b20 }),
          m.vehicle('jumento', { at: beside(-3.6, 0), heading: h, paint: 0xf07b20 }),
        ];
        // The stake: Dona Cida covers it when the wallet cannot.
        if (!m.memo.paid) {
          m.memo.paid = true;
          if (!m.ctx.tryGet('economy')?.spend(FEE, { pt: 'Aposta no sal', en: 'Salt flat stake' })) m.hint({ pt: 'Sem grana pra aposta? A Dona Cida banca.', en: 'Short on the stake? Dona Cida covers it.' });
        }
        m.music('tense');
        yield* m.talk([
          { who: 'crab', text: { pt: 'Essa lata não passa de segunda!', en: "That tin can won't get out of second!" }, mood: 'angry' },
          { who: 'lucia', text: { pt: 'Então olha bem a traseira dela.', en: 'Then take a good look at its back end.' } },
        ]);
        const place = yield* m.race(GATES, rivals, { radius: 18 });
        if (place !== 1) m.fail({ pt: 'Chegou atrás. No sal, só o primeiro leva.', en: 'You came in behind. On the salt, only first takes it.' });
        car.controls.handbrake = 1;
        yield* m.scene([carShot(car)], [
          { who: 'bigorna', text: { pt: 'Primeiro! Minha mãe vai fazer café pra você!', en: 'First! My mum is making you coffee!' }, mood: 'happy' },
          { who: 'lucia', text: { pt: 'Guarda o café. A gente tem um cofre pra abrir.', en: 'Save the coffee. We have a vault to open.' } },
        ]);
        car.controls.handbrake = 0;
      },
    },
  ],
};
