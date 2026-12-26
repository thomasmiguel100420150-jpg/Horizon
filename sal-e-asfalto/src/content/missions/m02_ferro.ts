import type { ChapterApi, StoryMission } from '../../systems/missions/types';
import { carShot, facing, nearestPhone, portrait } from './shared';

export const m02: StoryMission = {
  id: 'm02_ferro', kind: 'story', order: 2, act: 1, day: 1,
  title: { pt: 'Ferro-Velho', en: 'Scrap Run' },
  brief: { pt: 'Há um gravador antigo dentro de uma picape morta. Leve a picape inteira ao Bigorna.', en: 'There is an old tape deck inside a dead pickup. Get the whole pickup to Bigorna.' },
  start: 'telefone_2', giver: 'bigorna', requires: ['m01_entrega'],
  call: { via: 'phone', from: 'bigorna', text: { pt: 'Me liga de um orelhão. É sobre a fita. E não conta pra ninguém!', en: "Call me from a street phone. It's about the tape. And tell no one!" } },
  reward: { cash: 400 },
  stages: [
    {
      id: 'ligacao', start: { at: 'telefone_2', hour: 10 },
      *run(api) {
        const m = api as ChapterApi;
        m.ctx.get('player').character.playGesture('phone', { seconds: 4 });
        yield* m.talk([{ who: 'bigorna', text: { pt: 'Alô? Chama o Jason aí, que é assunto de picape.', en: "Hello? Put Jason on, this is pickup business." } }]);
        yield* m.playAs('jason');
        yield* m.talk([
          { who: 'bigorna', text: { pt: 'Essa fita é de um gravador de quatro canais. Toca-fitas comum mastiga ela.', en: 'That is a four-track tape. A normal deck will chew it up.' } },
          { who: 'jason', text: { pt: 'E onde a gente arruma um gravador desses?', en: 'And where do we get one of those?' } },
          { who: 'bigorna', text: { pt: 'Tinha um numa picape lá no ferro-velho. Se a ferrugem não comeu, tá lá.', en: "There was one in a pickup at the scrapyard. If the rust hasn't eaten it, it's still there." } },
          { who: 'bigorna', text: { pt: 'Traz ela inteira. Juro pelo café da minha mãe: se desmontar no caminho, eu choro.', en: "Bring her in one piece. I swear on my mum's coffee: if she falls apart, I'll cry." } },
        ]);
        const phone = nearestPhone(m);
        m.own('loaner', 'gaivota', phone);
        m.hint({ pt: 'A Dona Cida deixou um Gaivota ali na calçada. Use se quiser.', en: 'Dona Cida left a Gaivota at the kerb. Use it if you like.' });
        yield* m.goTo('ferro_velho', { pt: 'Vá até o ferro-velho', en: 'Get to the scrapyard' }, { radius: 18 });
      },
    },
    {
      id: 'sucata', start: { at: 'ferro_velho' },
      *run(api) {
        const m = api as ChapterApi;
        yield* m.playAs('jason');
        const wreck = m.own('ride', 'jumento', 'ferro_velho', { paint: 0x8a5a33 });
        if (wreck.health === wreck.maxHealth) wreck.health = wreck.maxHealth * 0.6;
        yield* m.enter(wreck, { pt: 'Entre na picape velha', en: 'Get in the old pickup' });
        yield* m.talk([
          { who: 'jason', text: { pt: 'Pegou. Não acredito que o motor pegou.', en: 'It started. I cannot believe it started.' }, mood: 'happy' },
          { who: 'jason', text: { pt: 'Calma, senhora. Devagar e sem buraco.', en: 'Easy, old girl. Slowly, and no potholes.' } },
        ]);
        m.bar({ pt: 'Lataria', en: 'Bodywork' }, () => wreck.health / wreck.maxHealth);
        const falls = m.failIf(() => wreck.wrecked || wreck.health < wreck.maxHealth * 0.2, { pt: 'A picape desmontou no caminho.', en: 'The pickup fell apart on the way.' });
        m.chatter([
          { who: 'jason', text: { pt: 'A Firma vigia a Avenida Salineira. Vou dar a volta pelo cais.', en: 'The Firm is watching Salineira Avenue. I will go round by the docks.' } },
        ]);
        m.hint({ pt: 'Bater amassa a lataria. Na curva, um toque de {action:handbrake} ajuda.', en: 'Crashes hurt the bodywork. In a bend, a tap of {action:handbrake} helps.' }, 10);
        yield* m.goTo('subestacao_3', { pt: 'Dê a volta pelo cais', en: 'Go round by the docks' }, { vehicle: wreck, radius: 20 });
        m.chatter([{ who: 'jason', text: { pt: 'Ninguém na cola. Agora é só chegar.', en: 'Nobody on my tail. Now just get there.' } }]);
        yield* m.goTo('oficina', { pt: 'Leve a picape à oficina do Bigorna', en: "Take the pickup to Bigorna's workshop" }, { vehicle: wreck, radius: 12, stop: true });
        falls();
      },
    },
    {
      id: 'oficina', start: { at: 'oficina', vehicle: 'jumento' },
      *run(api) {
        const m = api as ChapterApi;
        const wreck = m.own('ride', 'jumento', 'oficina', { paint: 0x8a5a33 });
        wreck.controls.handbrake = 1;
        const door = m.place('oficina');
        const bigorna = m.npc('bigorna', 'oficina');
        facing(bigorna, m.ctx.get('player').position);
        bigorna.playGesture('wave', { seconds: 3 });
        m.blip('bigorna', door, 'Bigorna');
        yield* m.scene([portrait(bigorna, 7), carShot(wreck)], [
          { who: 'bigorna', text: { pt: 'Olha só ela... e o gravador ainda tá aqui dentro!', en: 'Look at her... and the deck is still in there!' }, mood: 'happy' },
          { who: 'bigorna', text: { pt: 'Vamos ver o que essa fita canta.', en: "Let's hear what this tape sings." } },
          { who: 'marlene', text: { pt: '"...quando o relógio virar, metade das cadernetas zera. Depois a gente diz que foi o bug."', en: '"...when the clock turns, half the savings books hit zero. Then we say it was the bug."' } },
          { who: 'anselmo', text: { pt: '"E se alguém reclamar, reclama comigo."', en: '"And if anyone complains, they complain to me."' } },
          { who: 'jason', text: { pt: 'É a Marlene. E o delegado.', en: "That's Marlene. And the police chief." }, mood: 'worried' },
          { who: 'bigorna', text: { pt: 'Meu dinheiro tá nesse banco. O da minha mãe também.', en: "My money's in that bank. My mum's too." }, mood: 'angry' },
        ]);
        wreck.controls.handbrake = 0;
      },
    },
  ],
};
