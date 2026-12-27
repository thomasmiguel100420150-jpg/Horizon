import type { ActionId, AxisId, InputContext } from '../../contracts';
import { tr, type LText } from '../../core/i18n';

/** Physical keys (KeyboardEvent.code, so AZERTY works too), mouse buttons and wheel notches. */
export const BINDINGS: Readonly<Record<ActionId, readonly string[]>> = {
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC'], walk: ['AltLeft', 'AltRight'],
  aim: ['Mouse2'], fire: ['Mouse0'], reload: ['KeyR'], melee: ['KeyQ'],
  weapon_next: ['KeyX', 'WheelDown'], weapon_prev: ['KeyZ', 'WheelUp'],
  interact: ['KeyE'], enter: ['KeyF'], special: ['KeyT'],
  handbrake: ['Space'], horn: ['KeyH'], lookback: ['KeyB'], radio_next: ['KeyR', 'WheelDown'], radio_prev: ['KeyQ', 'WheelUp'],
  camera: ['KeyV'], lights: ['KeyL'], siren: ['KeyG'],
  map: ['KeyM'], pager: ['Tab'], pause: ['Escape', 'KeyP'], photo: ['KeyK'],
  confirm: ['Enter', 'NumpadEnter', 'Space'], back: ['Escape', 'Backspace'], skip: ['Space', 'Enter'],
  up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
  tab_next: ['KeyE'], tab_prev: ['KeyQ'],
};

export const ACTIONS_BY_CODE: ReadonlyMap<string, readonly ActionId[]> = (() => {
  const out = new Map<string, ActionId[]>();
  for (const [id, codes] of Object.entries(BINDINGS) as [ActionId, readonly string[]][])
    for (const code of codes) out.set(code, [...(out.get(code) ?? []), id]);
  return out;
})();

type Keys = readonly [plus: readonly string[], minus: readonly string[]];
const RIGHT = ['KeyD', 'ArrowRight'], LEFT = ['KeyA', 'ArrowLeft'], UP = ['KeyW', 'ArrowUp'], DOWN = ['KeyS', 'ArrowDown'];
const GROUND: Record<AxisId, Keys> = {
  move_x: [RIGHT, LEFT], move_y: [UP, DOWN], throttle: [UP, DOWN], steer: [RIGHT, LEFT],
  pitch: [['KeyC'], ['ShiftLeft', 'ShiftRight']], roll: [[], []], lift: [[], []],
};
const HELI: Record<AxisId, Keys> = {
  ...GROUND,
  steer: [['KeyD'], ['KeyA']], pitch: [UP, DOWN], roll: [['ArrowRight'], ['ArrowLeft']],
  lift: [['Space'], ['ShiftLeft', 'ShiftRight', 'KeyC']],
};
export const keyAxis = (held: ReadonlySet<string>, id: AxisId, context: InputContext): number => {
  const [plus, minus] = (context === 'heli' ? HELI : GROUND)[id];
  return (plus.some((k) => held.has(k)) ? 1 : 0) - (minus.some((k) => held.has(k)) ? 1 : 0);
};

/** Buttons of a standard gamepad by index. */
export type PadMap = Readonly<Record<number, readonly ActionId[]>>;
const PAD_FOOT: PadMap = {
  0: ['sprint', 'confirm', 'skip'], 1: ['reload', 'back'], 2: ['jump'], 3: ['enter'], 4: ['weapon_prev', 'tab_prev'], 5: ['weapon_next', 'tab_next'],
  6: ['aim'], 7: ['fire'], 8: ['camera'], 9: ['pause'], 10: ['crouch'], 11: ['melee'],
  12: ['pager', 'up'], 13: ['map', 'down'], 14: ['special', 'left'], 15: ['interact', 'right'],
};
const PAD_VEHICLE: PadMap = {
  0: ['handbrake', 'confirm', 'skip'], 1: ['lookback', 'back'], 2: ['horn'], 3: ['enter'], 4: ['tab_prev'], 5: ['handbrake', 'tab_next'],
  8: ['camera'], 9: ['pause'], 10: ['horn'], 11: ['lookback'],
  12: ['lights', 'up'], 13: ['siren', 'down'], 14: ['radio_prev', 'left'], 15: ['radio_next', 'interact', 'right'],
};
const PAD_MENU: PadMap = {
  0: ['confirm', 'skip'], 1: ['back'], 3: ['photo'], 4: ['tab_prev'], 5: ['tab_next'], 8: ['map'], 9: ['pause'],
  12: ['up'], 13: ['down'], 14: ['left'], 15: ['right'],
};
export const padMap = (context: InputContext): PadMap =>
  context === 'menu' ? PAD_MENU : context === 'vehicle' || context === 'boat' || context === 'heli' ? PAD_VEHICLE : PAD_FOOT;

const KEY_NAMES: Record<string, LText> = {
  Space: { pt: 'ESPAÇO', en: 'SPACE' }, ShiftLeft: 'SHIFT', AltLeft: 'ALT', Escape: 'ESC', Tab: 'TAB', Enter: 'ENTER', Backspace: '⌫',
  Mouse0: { pt: 'CLIQUE', en: 'CLICK' }, Mouse2: { pt: 'CLIQUE DIR.', en: 'R-CLICK' },
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};
const PAD_NAMES = ['Ⓐ', 'Ⓑ', 'Ⓧ', 'Ⓨ', 'LB', 'RB', 'LT', 'RT', '⧉', '☰', 'L3', 'R3', '✚↑', '✚↓', '✚←', '✚→'];

/** The short name of an action on the device in use: 'E', 'Ⓨ', '👆'. */
export const glyphFor = (id: ActionId, device: 'keyboard' | 'gamepad' | 'touch', context: InputContext): string => {
  if (device === 'touch') return '👆';
  if (device === 'gamepad') {
    for (const map of [padMap(context), PAD_FOOT, PAD_VEHICLE, PAD_MENU])
      for (const [button, ids] of Object.entries(map)) if (ids.includes(id)) return PAD_NAMES[+button];
  }
  const code = BINDINGS[id][0];
  return tr(KEY_NAMES[code] ?? code.replace(/^(Key|Digit)/, ''));
};
