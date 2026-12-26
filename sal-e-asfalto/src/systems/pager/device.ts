import { tr, type LText } from '../../core/i18n';

const CSS = `
.w11-pager{position:absolute;left:50%;top:calc(96px + var(--t));translate:-50% 0;width:min(330px,62vw);pointer-events:auto;padding:8px 10px 10px;text-align:left;background:linear-gradient(#2c3a47,#14202b);color:var(--ink);border:3px solid var(--ink);border-radius:16px;box-shadow:5px 6px 0 rgba(20,32,43,.5);animation:sa-paste .25s ease-out both}
.w11-pager small{display:flex;justify-content:space-between;padding:0 4px 5px;font:400 12px 'Anton',Impact,sans-serif;letter-spacing:.2em;color:var(--yellow)}
.w11-pager div{padding:6px 10px 8px;background:#a9c6a0;border-radius:7px;box-shadow:inset 0 2px 5px rgba(20,32,43,.5);font:700 calc(15px*var(--fs))/1.2 'Barlow Condensed',sans-serif}
.w11-pager b{display:block;font-weight:700;text-transform:uppercase;letter-spacing:.08em}
.w11-bip{position:absolute;right:calc(12px + var(--r));top:calc(112px + var(--t));pointer-events:auto;min-width:52px;padding:6px 8px 7px;font:400 15px 'Anton',Impact,sans-serif!important;letter-spacing:.08em;background:var(--ink);color:var(--paper);border:3px solid var(--paper);border-radius:12px;box-shadow:3px 3px 0 rgba(20,32,43,.5)}
.w11-bip i{position:absolute;right:-8px;top:-9px;min-width:20px;padding:0 4px;font:400 13px/20px 'Anton',Impact,sans-serif;font-style:normal;border-radius:10px;background:var(--red);color:var(--paper)}
`;
const SHOWN = 7;

/** The pager on screen: the pop-up when it beeps and the button that opens the list. */
export class Device {
  private popup: HTMLElement | null = null;
  private button: HTMLButtonElement | null = null;
  private left = 0;
  private count = -1;

  constructor(private layer: HTMLElement, css: (id: string, text: string) => void, private open: () => void) {
    css('w11-pager', CSS);
    this.button = layer.appendChild(document.createElement('button'));
    this.button.className = 'w11-bip';
    this.button.hidden = true;
    this.button.addEventListener('click', () => this.open());
  }

  show(from: LText, text: LText): void {
    this.popup?.remove();
    const el = (this.popup = this.layer.appendChild(document.createElement('div')));
    el.className = 'w11-pager';
    el.innerHTML = '<small><span>BIP BIP</span><span>SALCOM 99</span></small><div><b></b><span></span></div>';
    el.querySelector('b')!.textContent = tr(from);
    el.querySelector(':scope > div > span')!.textContent = tr(text);
    el.addEventListener('click', () => this.open());
    this.left = SHOWN;
  }

  frame(dt: number, visible: boolean, unread: number): void {
    if (this.popup) {
      this.popup.hidden = !visible;
      if (visible && (this.left -= dt) <= 0) this.hide();
    }
    const b = this.button!;
    b.hidden = !visible;
    if (unread === this.count) return;
    this.count = unread;
    b.textContent = 'BIP';
    if (unread) b.appendChild(document.createElement('i')).textContent = String(unread);
  }

  hide(): void { this.popup?.remove(); this.popup = null; }
  dispose(): void { this.hide(); this.button?.remove(); }
}
