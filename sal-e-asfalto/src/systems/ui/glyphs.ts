import type { ActionId, InputService } from '../../contracts';
import { tr, type LText } from '../../core/i18n';

/** What the thumb controls are called, for texts read on a phone. */
const THUMB: Record<string, LText> = {
  move: { pt: 'ALAVANCA', en: 'STICK' }, drive: { pt: 'PEDAIS', en: 'PEDALS' },
  jump: { pt: 'PULO', en: 'JUMP' }, sprint: { pt: 'CORRE', en: 'RUN' }, fire: { pt: 'SOCO', en: 'HIT' }, aim: { pt: 'MIRA', en: 'AIM' },
  crouch: { pt: 'AGACHA', en: 'CROUCH' }, reload: { pt: 'RECARGA', en: 'RELOAD' }, weapon_next: { pt: 'ARMA', en: 'WEAPON' },
  enter: { pt: 'ENTRAR', en: 'GET IN' }, interact: { pt: 'USAR', en: 'USE' }, special: { pt: 'TROCAR', en: 'SWAP' },
  handbrake: { pt: 'DE MÃO', en: 'DRIFT' }, horn: { pt: 'BUZINA', en: 'HORN' }, lookback: { pt: 'OLHAR ATRÁS', en: 'LOOK BACK' },
  radio_next: { pt: 'RÁDIO', en: 'RADIO' }, camera: { pt: 'CÂMERA', en: 'CAMERA' }, siren: { pt: 'SIRENE', en: 'SIREN' },
  map: { pt: 'MAPA', en: 'MAP' }, pause: { pt: 'PAUSA', en: 'PAUSE' }, skip: { pt: 'PULAR', en: 'SKIP' },
};

/** The name of an action on the device in use. `move` and `drive` stand for the whole stick or pedals. */
export const glyph = (id: string, input?: InputService): string => {
  const device = input?.device ?? 'keyboard';
  if (device === 'touch') return tr(THUMB[id] ?? id.toUpperCase());
  if (id === 'move') return device === 'gamepad' ? tr({ pt: 'ANALÓGICO', en: 'STICK' }) : 'WASD';
  if (id === 'drive') return device === 'gamepad' ? 'RT · LT' : 'WASD';
  return input?.glyph(id as ActionId) ?? id.toUpperCase();
};

const SLOT = /\{action:(\w+)\}/;

/** The text with every {action:x} replaced, for logs and plain labels. */
export const plain = (text: string, input?: InputService): string =>
  text.split(SLOT).map((part, i) => (i % 2 ? glyph(part, input) : part)).join('');

/** Writes the text into an element, with a key cap for every {action:x}. */
export const fill = (el: HTMLElement, text: string, input?: InputService): void => {
  el.replaceChildren(...text.split(SLOT).map((part, i) => {
    if (!(i % 2)) return el.ownerDocument.createTextNode(part);
    const key = el.ownerDocument.createElement('kbd');
    key.textContent = glyph(part, input);
    return key;
  }));
};
