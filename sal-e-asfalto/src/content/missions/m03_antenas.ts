import type { ChapterApi, StoryMission } from '../../systems/missions/types';
import { facing, portrait, verge } from './shared';

const PAINT = 0xf2b632;
/** Roadside spots up the lighthouse hill. */
const LOW = { x: -702, y: 0, z: 330 }, HIGH = { x: -987, y: 0, z: 163 };
const FIT = { pt: 'Instalar antena', en: 'Fit the antenna' };

export const m03: StoryMission = {
  id: 'm03_antenas', kind: 'story', order: 3, act: 1, day: 2,
  title: { pt: 'Frequência Pirata', en: 'Pirate Frequency' },
  brief: { pt: 'Três antenas no Morro do Farol e o Válvula escuta a cidade inteira.', en: 'Three antennas on Lighthouse Hill and Válvula can hear the whole city.' },
  start: 'radio_valvula', giver: 'valvula', requires: ['m02_ferro'],
  call: { via: 'marker', from: 'valvula', text: { pt: 'Venham à loja. Preciso de antenas e de pernas.', en: 'Come to the shop. I need antennas and legs.' } },
  reward: { cash: 350 },
  stages: [
    {
      id: 'loja', start: { at: 'radio_valvula', hour: 15 },
      *run(api) {
        const m = api as ChapterApi;
        yield* m.playAs('lucia');
        const shop = m.place('radio_valvula');
        const valvula = m.npc('valvula', { x: shop.x, y: shop.y, z: shop.z + 0.2 });
        facing(valvula, m.ctx.get('player').position);
        yield* m.scene([portrait(valvula)], [
          { who: 'valvula', text: { pt: 'Shhh... a válvula três tá falando. Não é com você, querida, é com ela.', en: "Shhh... valve three is talking. Not to you, dear. To her." }, mood: 'whisper' },
          { who: 'valvula', text: { pt: 'Avisei o banco em 97. Me mandaram consertar rádio. Tô consertando.', en: "I warned the bank in '97. They told me to go fix radios. So I'm fixing one." } },
          { who: 'lucia', text: { pt: 'E o que a gente precisa fazer?', en: 'So what do we need to do?' } },
          { who: 'valvula', text: { pt: 'Três antenas no morro. Aí eu escuto até o bigode do delegado crescer.', en: "Three antennas on the hill. Then I'll hear the chief's moustache growing." } },
        ]);
        m.own('ride', 'marreco', 'radio_valvula', { paint: PAINT });
      },
    },
    {
      id: 'antenas', start: { at: 'radio_valvula', vehicle: 'marreco' },
      *run(api) {
        const m = api as ChapterApi;
        yield* m.playAs('lucia');
        const car = m.own('ride', 'marreco', 'radio_valvula', { paint: PAINT });
        yield* m.enter(car, { pt: 'Entre no Marreco', en: 'Get in the Marreco' });
        m.chatter([
          { who: 'pardal', text: { pt: 'Fala, Lúcia! Aqui é o Pardal, da laje. Daqui eu vejo tudo.', en: "Hey, Lúcia! Pardal here, up on the roof. I can see everything from here." }, mood: 'happy' },
          { who: 'pardal', text: { pt: 'Sobe a ladeira que eu te digo onde o vento é bom.', en: "Drive up the hill road and I'll tell you where the wind is good." } },
        ]);
        yield* m.use(verge(m, LOW.x, LOW.z), { pt: 'Instale a primeira antena na subida do morro', en: 'Fit the first antenna on the way up the hill' }, FIT, { hold: 1.6, radius: 6 });
        m.chatter([{ who: 'pardal', text: { pt: 'Primeira no ar! Agora mais pro alto.', en: "First one's on air! Higher now." }, mood: 'happy' }]);
        yield* m.use(verge(m, HIGH.x, HIGH.z), { pt: 'Instale a segunda antena na curva do mar', en: 'Fit the second antenna at the sea bend' }, FIT, { hold: 1.6, radius: 6 });
        yield* m.talk([{ who: 'valvula', text: { pt: 'Chiado bom... chiado de primeira.', en: 'Lovely static... first-class static.' } }]);
      },
    },
    {
      id: 'farol', start: { at: HIGH, vehicle: 'marreco' },
      *run(api) {
        const m = api as ChapterApi;
        const car = m.own('ride', 'marreco', HIGH, { paint: PAINT });
        yield* m.enter(car, { pt: 'Volte para o Marreco', en: 'Get back in the Marreco' });
        m.chatter([
          { who: 'valvula', text: { pt: 'Ih... a Firma tá varrendo as frequências. Eles vão achar o sinal!', en: "Uh-oh... the Firm is sweeping the frequencies. They'll find the signal!" }, mood: 'worried' },
          { who: 'pardal', text: { pt: 'Voa pro farol! A última antena tem que pegar antes!', en: 'Fly to the lighthouse! The last antenna has to be up first!' } },
        ]);
        const sweep = m.timer(120, { pt: 'Varredura', en: 'Sweep' });
        m.music('tense');
        yield* m.use('farol', { pt: 'Corra até o farol e instale a última antena', en: 'Race to the lighthouse and fit the last antenna' }, FIT, { hold: 1.6, radius: 6 });
        sweep.stop();
        m.music(null);
        const who = m.ctx.get('player').character;
        yield* m.scene([portrait(who)], [
          { who: 'valvula', text: { pt: 'Pegou! Escutem isso.', en: 'Got it! Listen to this.' }, mood: 'happy' },
          { who: 'anselmo', text: { pt: '"O meu pessoal corta a luz às onze e cinquenta e nove."', en: '"My people cut the power at eleven fifty-nine."' } },
          { who: 'marlene', text: { pt: '"E o meu cofre recebe à meia-noite. Cuide do bigode, delegado. Do resto cuido eu."', en: '"And my vault receives at midnight. Mind your moustache, Chief. I will mind the rest."' } },
          { who: 'lucia', text: { pt: 'Então a gente vai buscar antes.', en: 'Then we get there first.' } },
          { who: 'pardal', text: { pt: '"A gente" quem? Eu topo!', en: '"We" who? I am in!' }, mood: 'happy' },
        ]);
      },
    },
  ],
};
