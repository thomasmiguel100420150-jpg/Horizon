import { ORDER, type EconomyService, type GameContext, type GameSystem, type Json } from '../../contracts';
import { tr, type LText } from '../../core/i18n';

/** A courier's savings on 20 December. */
export const STARTING_CASH = 150;

export class Wallet implements EconomyService {
  cash = STARTING_CASH;

  constructor(private ctx: GameContext) {}

  add(amount: number, reason: LText): void {
    const value = Math.round(amount);
    if (!Number.isFinite(value) || value === 0) return;
    this.change(Math.max(0, this.cash + value), reason);
  }

  spend(amount: number, reason: LText): boolean {
    const value = Math.round(amount);
    if (!(value >= 0) || value > this.cash) return false;
    if (value) this.change(this.cash - value, reason);
    return true;
  }

  private change(to: number, reason: LText): void {
    const from = this.cash;
    if (to === from) return;
    this.cash = to;
    this.ctx.tryGet('progress')?.bump(to > from ? 'earned' : 'spent', Math.abs(to - from));
    this.ctx.events.emit('money:changed', { from, to, reason: tr(reason) });
  }

  save(): Json { return { cash: this.cash }; }
  load(data: Json | undefined): void {
    const cash = (data as { cash?: unknown } | undefined)?.cash;
    this.cash = typeof cash === 'number' && Number.isFinite(cash) && cash >= 0 ? Math.round(cash) : STARTING_CASH;
  }
}

const system: GameSystem = {
  id: 'economy',
  order: ORDER.MISSIONS - 3,
  provides: ['economy'],
  uses: ['progress', 'save'],
  init(ctx) {
    const wallet = new Wallet(ctx);
    ctx.provide('economy', wallet);
    ctx.tryGet('save')?.register('economy', { save: () => wallet.save(), load: (d) => wallet.load(d) });
  },
};
export default system;
