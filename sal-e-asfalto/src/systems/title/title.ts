import type { GameContext, MenuItem, SaveSlotInfo, UiService } from '../../contracts';
import { formatMoney, onLangChange, tr } from '../../core/i18n';
import { pauseMenu } from '../ui/menus';

const CSS = `
.w11-logo{position:absolute;right:calc(3vw + var(--r));top:50%;translate:0 -52%;width:min(50vw,620px);container-type:inline-size;rotate:-2.5deg;filter:drop-shadow(8px 10px 0 rgba(20,32,43,.5));animation:sa-paste .3s ease-out both}
.w11-logo>div{padding:4cqw 3cqw 3.4cqw;text-align:center;background:var(--yellow);clip-path:var(--torn)}
.w11-logo h1{font:400 17.5cqw/.9 'Bowlby One',Impact,sans-serif;color:var(--ink);text-shadow:.7cqw .7cqw 0 var(--red),-.4cqw -.3cqw 0 var(--sea)}
.w11-logo h1 span{display:block}
.w11-logo h1 i{font-style:normal;color:var(--red);text-shadow:.7cqw .7cqw 0 var(--ink)}
.w11-logo p{display:inline-block;margin-top:2cqw;padding:.8cqw 3cqw 1cqw;background:var(--ink);color:var(--paper);font:400 4.4cqw 'Anton',Impact,sans-serif;letter-spacing:.14em;text-transform:uppercase;rotate:1deg}
.w11-title-menu .sa-x{display:none}
.w11-title-menu .sa-poster{width:clamp(230px,36vw,340px)}
@media (orientation:portrait){.w11-logo{right:auto;left:50%;top:calc(20px + var(--t));translate:-50% 0;width:88vw}.w11-title-menu.left{align-items:flex-end;justify-content:center;padding:0 14px calc(8vh + var(--b))}}
`;
/** Where the attract camera circles: the beach front reads better than a back street. */
const VIEW = 'quiosque_cida';

/** The opening screen: the city goes by behind a poster with the name and three choices. */
export class Title {
  private on = false;
  private logo: HTMLElement | null = null;
  private off: (() => void) | null = null;

  constructor(private ctx: GameContext) {}

  frame(): void {
    const titled = this.ctx.flow.state === 'title';
    if (titled !== this.on) { if (titled) this.show(); else this.hide(); }
    // Closed by the back button: it has nowhere to go back to.
    const ui = this.ctx.tryGet('ui');
    if (titled && ui && !ui.menuOpen) this.menu(ui);
  }

  private show(): void {
    this.on = true;
    // Golden hour is the city's best side.
    this.ctx.tryGet('time')?.set(17.2, 0);
    this.ctx.tryGet('weather')?.set('clear', 0);
    const spot = this.ctx.tryGet('world')?.tryPoi(VIEW);
    if (spot) this.ctx.tryGet('player')?.teleport(spot.pos, spot.heading);
    const ui = this.ctx.tryGet('ui'), layer = ui?.layer('panel');
    if (!layer) return;
    ui!.css('w11-title', CSS);
    this.logo = layer.appendChild(document.createElement('div'));
    this.logo.className = 'w11-logo';
    this.draw();
    this.off = onLangChange(() => this.draw());
  }

  private draw(): void {
    if (!this.logo) return;
    this.logo.innerHTML = '<div><h1><span>SAL <i>&amp;</i></span><span>ASFALTO</span></h1><p></p></div>';
    this.logo.querySelector('p')!.textContent = tr({ pt: 'Santa Maré · dezembro de 1999', en: 'Santa Maré · December 1999' });
  }

  hide(): void {
    this.on = false;
    this.off?.();
    this.off = null;
    this.logo?.remove();
    this.logo = null;
  }

  private menu(ui: UiService): void {
    ui.open({
      id: 'title', title: { pt: 'Jogar', en: 'Play' }, side: 'left',
      items: () => this.items(ui),
    });
    const screen = ui.layer('menu')?.lastElementChild;
    screen?.classList.add('w11-title-menu');
    // The poster sits on the menu's own screen, or the backdrop would dim it.
    if (screen && this.logo) screen.appendChild(this.logo);
  }

  private items(ui: UiService): MenuItem[] {
    const save = this.ctx.tryGet('save'), saved = save?.slots()[0] ?? null;
    const settings = this.ctx.tryGet('settings') && pauseMenu(this.ctx, ui, () => {}).items;
    const open = Array.isArray(settings) ? settings.find((i) => i.id === 'settings') : undefined;
    return [
      { id: 'continue', label: { pt: 'Continuar', en: 'Continue' }, note: saved ? this.summary(saved) : undefined, disabled: () => !saved, onSelect: () => this.play(false) },
      {
        id: 'new', label: { pt: 'Novo jogo', en: 'New game' },
        onSelect: () => (saved ? ui.confirm({ pt: 'Apagar o jogo salvo e começar de novo?', en: 'Erase the saved game and start over?' }, () => this.play(true)) : this.play(true)),
      },
      { id: 'settings', label: { pt: 'Ajustes', en: 'Settings' }, disabled: () => !open, onSelect: () => open?.onSelect?.() },
    ];
  }

  private summary(s: SaveSlotInfo): string {
    return [s.mission, `${s.completion}%`, formatMoney(s.cash)].filter(Boolean).join(' · ');
  }

  private play(fresh: boolean): void {
    this.ctx.tryGet('audio')?.resume();
    const save = this.ctx.tryGet('save');
    if (fresh) save?.newGame();
    else if (!save?.load(0)) return;
    this.ctx.flow.to('playing');
    this.ctx.tryGet('ui')?.close('title');
    this.hide();
  }
}
