export type Lang = 'pt' | 'en';
/** Player-visible text. Portuguese (Brazil) is the primary language. A bare string is language-neutral (names, numbers). */
export type LText = string | { pt: string; en: string };

let current: Lang = 'pt';
const listeners = new Set<(l: Lang) => void>();
export const getLang = (): Lang => current;
export const setLang = (l: Lang): void => { if (l !== current) { current = l; listeners.forEach((f) => f(l)); } };
export const onLangChange = (f: (l: Lang) => void): (() => void) => { listeners.add(f); return () => listeners.delete(f); };
/** Resolve to the current language. `vars` fills {name} placeholders. */
export const tr = (t: LText, vars?: Record<string, string | number>): string => {
  let s = typeof t === 'string' ? t : t[current];
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, String(vars[k]));
  return s;
};
/** Money in game style: R$ 1.250 */
export const formatMoney = (v: number): string =>
  `${v < 0 ? '-' : ''}R$ ${Math.abs(Math.round(v)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
