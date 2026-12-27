import type { EconomyService, HeatService } from '../contracts';
import type { Sandbox } from './types';

/**
 * The interface over the real city: ?sandbox=w7. Police and money do not exist yet, so small stand-ins
 * feed the lamps and the cash. `__w7.drive()` puts the player at the wheel.
 */
const sandbox: Sandbox = {
  systems: ['render', 'sky', 'city', 'ui', 'hud', 'settings', 'input', 'camera', 'player', 'characters', 'vehicles', 'interact', 'world'],
  flat: false,
  setup(game) {
    const heat: HeatService = { level: 3, seen: true, cooling: 0, lastKnown: null, sensitivity: 1, crime() {}, set() {}, clear() {}, lock() {} };
    let cash = 1250;
    const economy: EconomyService = {
      get cash() { return cash; },
      add(amount) { cash += amount; },
      spend(amount) { if (amount > cash) return false; cash -= amount; return true; },
    };
    game.provide('heat', heat);
    game.provide('economy', economy);

    const world = game.get('world'), map = game.get('map'), ui = game.get('ui'), player = game.get('player');
    map.set({ id: 'favour', at: world.poi('mercado').pos, icon: 'side', sticky: true });
    map.set({ id: 'shop', at: world.poi('oficina').pos, icon: 'mission', sticky: true, label: { pt: 'Oficina do Bigorna', en: "Bigorna's shop" } });
    map.set({ id: 'goal', at: world.poi('quiosque_cida').pos, icon: 'objective', route: true, marker: true, label: { pt: 'Quiosque da Cida', en: "Cida's kiosk" } });
    ui.objective({ pt: 'Leve a encomenda ao quiosque da Dona Cida', en: "Take the parcel to Dona Cida's kiosk" });
    game.get('interact').add({ id: 'bell', at: player.position.clone(), radius: 4, hold: 1.5, label: { pt: 'Tocar a campainha', en: 'Ring the bell' }, onUse() {} });

    Object.assign(window, {
      __w7: {
        talk(): void {
          ui.help({ pt: '{action:move} anda, {action:sprint} corre e {action:jump} pula.', en: '{action:move} walks, {action:sprint} runs and {action:jump} jumps.' });
          ui.subtitle({ who: 'cida', text: { pt: 'Cuidado com essa caixa, menina. Ela é mais velha que a sua moto.', en: 'Careful with that box, girl. It is older than your bike.' } });
          ui.toast({ pt: 'Pager: nova mensagem', en: 'Pager: new message' });
        },
        drive(): void {
          const at = player.position;
          const pose = world.randomRoadPose(game.rng.fork('w7'), at, 0, 60);
          if (!pose) return;
          const car = game.get('vehicles').spawn('gaivota', { pos: pose.pos, heading: pose.heading, engineOn: true });
          player.character.enter(car, 0, { instant: true });
          game.get('camera').reset();
        },
      },
    });
  },
};
export default sandbox;
