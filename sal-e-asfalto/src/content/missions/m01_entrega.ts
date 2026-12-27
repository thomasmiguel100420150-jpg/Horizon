import { FIXED_DT } from '../../contracts';
import { dist2, headingOf } from '../../core/math';
import type { ChapterApi, StoryMission } from '../../systems/missions/types';
import { carShot, facing, portrait } from './shared';

const PAINT = 0xf2b632;
const BACK = { pt: 'Volte para o seu Marreco', en: 'Get back in your Marreco' };

export const m01: StoryMission = {
  id: 'm01_entrega', kind: 'story', order: 1, act: 1, day: 0,
  title: { pt: 'Entrega Atrasada', en: 'Late Delivery' },
  brief: { pt: 'Uma caixa na Estação das Barcas, um galpão no cais e nenhuma pergunta.', en: 'A box at the ferry station, a warehouse on the docks and no questions.' },
  start: 'casa_jo', giver: 'cida',
  call: { via: 'marker', from: 'cida', text: { pt: 'Lúcia, tem uma caixa na Estação das Barcas. Pagam bem. Corre antes que fechem!', en: 'Lúcia, there is a box at the Ferry Station. Good money. Run before they close!' } },
  reward: { cash: 300 },
  stages: [
    {
      id: 'coleta', start: { at: 'casa_jo', hour: 17 },
      *run(api) {
        const m = api as ChapterApi;
        yield* m.playAs('lucia');
        const car = m.own('ride', 'marreco', 'casa_jo', { paint: PAINT });
        yield* m.talk([
          { who: 'jason', text: { pt: 'Entrega agora? O sol já tá indo embora.', en: 'A delivery now? The sun is already leaving.' } },
          { who: 'lucia', text: { pt: 'Sol não paga boleto. Dona Cida disse que é coisa rápida.', en: "The sun doesn't pay bills. Dona Cida says it's a quick one." } },
          { who: 'jason', text: { pt: '"Coisa rápida" foi o que me disseram no último emprego.', en: '"A quick one" is what they told me at my last job.' } },
        ]);
        yield* m.enter(car, { pt: 'Entre no seu Marreco', en: 'Get in your Marreco' });
        m.hint({ pt: '{action:drive} acelera e freia. A linha no mapa mostra o caminho.', en: '{action:drive} speeds up and brakes. The line on the map shows the way.' }, 9);
        m.chatter([
          { who: 'jason', text: { pt: '♪ Meu coração é um barco sem remoooo... ♪', en: '♪ My heart is a boat with no oaaars... ♪' }, mood: 'happy' },
          { who: 'lucia', text: { pt: 'O remo eu arrumo. Pra bater em você.', en: "I'll find you that oar. To hit you with." } },
          { who: 'jason', text: { pt: 'Na chuva do chuveiro isso soa muito melhor.', en: 'It sounds way better in the shower.' } },
        ]);
        yield* m.goTo('estacao_barcas', { pt: 'Vá até a Estação das Barcas', en: 'Drive to the Ferry Station' }, { vehicle: car, radius: 12, stop: true });
        const counter = m.place('estacao_barcas');
        const clerk = m.npc('despachante', { x: counter.x, y: counter.y, z: counter.z + 1.3 });
        facing(clerk, counter);
        yield* m.use('estacao_barcas', { pt: 'Desça e pegue a caixa no balcão', en: 'Get out and pick up the box at the counter' }, { pt: 'Pegar a caixa', en: 'Take the box' }, { hold: 0.8 });
        yield* m.talk([
          { who: 'civil', text: { pt: 'Caixa 31. Sem nome, sem remetente. Só pediram pra não abrir.', en: "Box 31. No name, no sender. Just: don't open it." } },
          { who: 'lucia', text: { pt: 'Ótimo. Adoro surpresa que não é minha.', en: "Great. I love surprises that aren't mine." } },
          { who: 'civil', text: { pt: 'Galpão 7, no Cais do Ferro. E vai logo.', en: 'Warehouse 7, on the Iron Docks. And hurry.' } },
        ]);
      },
    },
    {
      id: 'galpao', start: { at: 'estacao_barcas', vehicle: 'marreco' },
      *run(api) {
        const m = api as ChapterApi;
        yield* m.playAs('lucia');
        const car = m.own('ride', 'marreco', 'estacao_barcas', { paint: PAINT });
        yield* m.enter(car, BACK);
        m.chatter([
          { who: 'jason', text: { pt: 'Caixa sem nome, pagamento bom, galpão vazio. O que pode dar errado?', en: 'No name, good money, empty warehouse. What could go wrong?' } },
          { who: 'lucia', text: { pt: 'Se você cantar de novo, muita coisa.', en: 'If you sing again, plenty.' } },
        ]);
        yield* m.goTo('porto_galpao', { pt: 'Leve a caixa ao Galpão 7', en: 'Take the box to Warehouse 7' }, { vehicle: car, radius: 16 });

        // The Firma got there first.
        const poi = m.ctx.get('world').poi('porto_galpao'), dock = poi.park.pos, h = poi.park.heading;
        const at = (ahead: number, side: number) => ({ x: dock.x + Math.sin(h) * ahead + Math.cos(h) * side, y: dock.y, z: dock.z + Math.cos(h) * ahead - Math.sin(h) * side });
        const wine = m.vehicle('gaivota', { at: at(19, 0), heading: headingOf(-Math.sin(h), -Math.cos(h)), paint: 0x7a1f3d });
        const boss = m.npc('firma', at(12, 1.6)), muscle = m.npc('firma', at(12.5, -1.6));
        for (const g of [boss, muscle]) facing(g, car.position);
        muscle.playGesture('point', { seconds: 20 });
        car.controls.handbrake = 1;
        yield* m.scene([portrait(boss)], [
          { who: 'firma', text: { pt: 'Boa tarde. Essa caixa é da casa.', en: 'Good evening. That box belongs to the house.' } },
          { who: 'lucia', text: { pt: 'Que casa?', en: 'What house?' } },
          { who: 'firma', text: { pt: 'A que sempre ganha.', en: 'The one that always wins.' }, mood: 'angry' },
          { who: 'jason', text: { pt: 'Lúcia, eu conheço esse blazer. É do Cassino Miragem. Acelera!', en: 'Lúcia, I know that blazer. Miragem Casino. Step on it!' }, mood: 'worried' },
        ]);
        boss.enter(wine, 0, { instant: true });
        m.think(boss, { kind: 'drive', vehicle: wine, plan: { kind: 'chase', target: car } });
        m.music('chase');
        m.hint({ pt: 'Curva fechada? Puxe o freio de mão: {action:handbrake}.', en: 'Tight corner? Pull the handbrake: {action:handbrake}.' }, 8);
        let pinned = 0;
        const caught = m.failIf(() => {
          pinned = dist2(wine.position, car.position) < 7 && Math.abs(car.speed) < 2 ? pinned + FIXED_DT : 0;
          return pinned > 4;
        }, { pt: 'Os seguranças pegaram a caixa.', en: 'The guards got the box.' });
        m.failIf(() => car.wrecked, { pt: 'O Marreco já era.', en: 'The Marreco is wrecked.' });
        yield* m.shake([wine], 90, { pt: 'Despiste os seguranças', en: 'Shake off the guards' });
        caught();
        m.think(boss, { kind: 'drive', vehicle: wine, plan: { kind: 'cruise' } });
        m.music(null);
        yield* m.talk([
          { who: 'jason', text: { pt: 'Sumiram. Pode respirar.', en: 'They are gone. You can breathe.' } },
          { who: 'lucia', text: { pt: 'Galpão 7 nunca mais. Essa caixa a gente abre em casa.', en: "Never Warehouse 7 again. We're opening this box at home." } },
        ]);
      },
    },
    {
      id: 'casa', start: { at: 'telefone_4', vehicle: 'marreco' },
      *run(api) {
        const m = api as ChapterApi;
        const car = m.own('ride', 'marreco', 'telefone_4', { paint: PAINT });
        yield* m.enter(car, BACK);
        m.failIf(() => car.wrecked, { pt: 'O Marreco já era.', en: 'The Marreco is wrecked.' });
        yield* m.goTo('casa_jo', { pt: 'Leve a caixa pra casa', en: 'Take the box home' }, { vehicle: car, radius: 14, stop: true });
        car.controls.handbrake = 1;
        yield* m.scene([carShot(car)], [
          { who: 'jason', text: { pt: 'Abre logo.', en: 'Just open it.' } },
          { who: 'lucia', text: { pt: 'Uma fita cassete... e um bilhete.', en: 'A cassette tape... and a note.' } },
          { who: 'lucia', text: { pt: '"31 do doze, meia-noite. O bug é nosso."', en: '"December 31st, midnight. The bug is ours."' }, mood: 'whisper' },
          { who: 'jason', text: { pt: 'Bug? O bug do milênio?', en: 'Bug? The millennium bug?' }, mood: 'worried' },
          { who: 'lucia', text: { pt: 'Alguém quer que o mundo acabe com hora marcada.', en: 'Somebody wants the world to end on schedule.' } },
        ]);
        car.controls.handbrake = 0;
      },
    },
  ],
};
