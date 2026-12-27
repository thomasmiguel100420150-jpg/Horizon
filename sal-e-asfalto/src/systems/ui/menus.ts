import type { GameContext, MenuDef, MenuItem, QualityTier, UiService } from '../../contracts';
import { tr, type LText } from '../../core/i18n';
import type { Prefs, Settings } from '../settings/store';

const ON: LText = { pt: 'Ligado', en: 'On' }, OFF: LText = { pt: 'Desligado', en: 'Off' };

/** A setting that steps through a list; a tap goes to the next one. */
const choice = <K extends keyof Prefs>(settings: Settings, key: K, label: LText, options: ReadonlyArray<readonly [Prefs[K], LText]>): MenuItem => ({
  id: key, label,
  value: () => tr(options.find(([v]) => v === settings.data[key])?.[1] ?? String(settings.data[key])),
  onAdjust: (dir) => {
    const i = options.findIndex(([v]) => v === settings.data[key]);
    settings.set(key, options[(i + dir + options.length) % options.length][0]);
  },
});
const toggle = (settings: Settings, key: 'vibration' | 'invertY' | 'subtitles' | 'bigText' | 'reduceFlashes', label: LText): MenuItem =>
  choice(settings, key, label, [[true, ON], [false, OFF]]);

type NumberKey = 'volMaster' | 'volMusic' | 'volSfx' | 'volVoice' | 'sensMouse' | 'sensPad' | 'sensTouch';
/** A setting moved by the arrows in tenths. A tap on the row does nothing. */
const slider = (settings: Settings, key: NumberKey, label: LText, show: (v: number) => string = (v) => `${Math.round(v * 100)}%`): MenuItem => ({
  id: key, label,
  value: () => show(settings.data[key]),
  onAdjust: (dir) => settings.set(key, Math.round((settings.data[key] + dir * 0.1) * 10) / 10),
  onSelect: () => {},
});

const sub = (ui: UiService, id: string, label: LText, menu: () => MenuDef): MenuItem => ({ id, label: { pt: `${tr(label)} ▸`, en: `${tr(label)} ▸` }, onSelect: () => ui.open(menu()) });

const soundMenu = (settings: Settings): MenuDef => ({
  id: 'sound', title: { pt: 'Som', en: 'Sound' }, side: 'left', items: [
    slider(settings, 'volMaster', { pt: 'Geral', en: 'Master' }),
    slider(settings, 'volMusic', { pt: 'Música', en: 'Music' }),
    slider(settings, 'volSfx', { pt: 'Efeitos', en: 'Effects' }),
    slider(settings, 'volVoice', { pt: 'Vozes', en: 'Voices' }),
  ],
});

const controlsMenu = (ctx: GameContext, settings: Settings): MenuDef => {
  const device = ctx.tryGet('input')?.device ?? 'keyboard';
  const sens: NumberKey = device === 'touch' ? 'sensTouch' : device === 'gamepad' ? 'sensPad' : 'sensMouse';
  return {
    id: 'controls', title: { pt: 'Controles', en: 'Controls' }, side: 'left', items: [
      choice(settings, 'touchLayout', { pt: 'Botões do toque', en: 'Touch buttons' }, [['right', { pt: 'Na direita', en: 'On the right' }], ['left', { pt: 'Na esquerda', en: 'On the left' }]]),
      toggle(settings, 'vibration', { pt: 'Vibração', en: 'Vibration' }),
      slider(settings, sens, { pt: 'Câmera', en: 'Camera speed' }, (v) => `${v.toFixed(1)}×`),
      toggle(settings, 'invertY', { pt: 'Inverter eixo Y', en: 'Invert Y' }),
    ],
  };
};

const screenMenu = (settings: Settings): MenuDef => ({
  id: 'screen', title: { pt: 'Tela', en: 'Display' }, side: 'left', items: [
    choice(settings, 'hud', 'HUD', [['full', { pt: 'Completo', en: 'Full' }], ['minimal', { pt: 'Mínimo', en: 'Minimal' }], ['off', OFF]]),
    toggle(settings, 'subtitles', { pt: 'Legendas', en: 'Subtitles' }),
    toggle(settings, 'bigText', { pt: 'Texto grande', en: 'Large text' }),
    toggle(settings, 'reduceFlashes', { pt: 'Menos piscadas', en: 'Fewer flashes' }),
    choice(settings, 'units', { pt: 'Velocidade', en: 'Speed' }, [['kmh', 'km/h'], ['mph', 'mph']]),
  ],
});

const TIERS: Record<QualityTier, LText> = { low: { pt: 'Baixo', en: 'Low' }, medium: { pt: 'Médio', en: 'Medium' }, high: { pt: 'Alto', en: 'High' }, ultra: 'Ultra' };

/** On automatic, the value also names the level the renderer settled on. */
const graphics = (ctx: GameContext, settings: Settings): MenuItem => {
  const item = choice(settings, 'quality', { pt: 'Gráficos', en: 'Graphics' }, [['auto', 'Auto'], ...(Object.entries(TIERS) as [QualityTier, LText][])]);
  return {
    ...item,
    value: () => {
      const tier = ctx.tryGet('render')?.quality.tier;
      return settings.data.quality === 'auto' && tier ? `Auto · ${tr(TIERS[tier])}` : item.value!();
    },
  };
};

const settingsMenu = (ctx: GameContext, ui: UiService, settings: Settings): MenuDef => ({
  id: 'settings', title: { pt: 'Ajustes', en: 'Settings' }, side: 'left', items: () => [
    choice(settings, 'lang', { pt: 'Idioma', en: 'Language' }, [['pt', 'Português'], ['en', 'English']]),
    graphics(ctx, settings),
    sub(ui, 'sound', { pt: 'Som', en: 'Sound' }, () => soundMenu(settings)),
    sub(ui, 'controls', { pt: 'Controles', en: 'Controls' }, () => controlsMenu(ctx, settings)),
    sub(ui, 'screen', { pt: 'Tela', en: 'Display' }, () => screenMenu(settings)),
  ],
});

const HOW_TO: ReadonlyArray<readonly [id: string, label: LText, note: LText]> = [
  ['walk', { pt: 'A pé', en: 'On foot' }, {
    pt: '{action:move} anda. {action:sprint} corre, {action:jump} pula e sobe em muros baixos, {action:fire} dá um soco.',
    en: '{action:move} walks. {action:sprint} runs, {action:jump} jumps and climbs low walls, {action:fire} throws a punch.',
  }],
  ['drive', { pt: 'Ao volante', en: 'Driving' }, {
    pt: '{action:enter} entra e sai. {action:drive} acelera e freia. {action:handbrake} puxa o freio de mão, {action:horn} buzina.',
    en: '{action:enter} gets in and out. {action:drive} speeds up and brakes. {action:handbrake} pulls the handbrake, {action:horn} honks.',
  }],
  ['pair', { pt: 'Lúcia e Jason', en: 'Lúcia and Jason' }, {
    pt: 'Com os dois a pé, {action:special} troca quem você controla.',
    en: 'With both on foot, {action:special} swaps who you control.',
  }],
  ['heat', { pt: 'Calor', en: 'Heat' }, {
    pt: 'Crime visto acende as sirenes. Fuja da vista da polícia até todas apagarem.',
    en: 'A crime that is seen lights the sirens. Stay out of police sight until they all go dark.',
  }],
  ['map', { pt: 'Mapa', en: 'Map' }, {
    pt: '{action:map} abre o mapa. Marque um ponto e siga a linha vermelha na bússola.',
    en: '{action:map} opens the map. Mark a spot and follow the red line on the compass.',
  }],
];
const howToMenu = (): MenuDef => ({
  id: 'howto', title: { pt: 'Como jogar', en: 'How to play' }, side: 'left',
  items: HOW_TO.map(([id, label, note]) => ({ id, label, note })),
});

export const pauseMenu = (ctx: GameContext, ui: UiService, openMap: () => void): MenuDef => {
  const settings = ctx.tryGet('settings') as Settings | undefined;
  return {
    id: 'pause', title: { pt: 'Pausa', en: 'Paused' }, sub: ctx.tryGet('time')?.dateLabel() ?? { pt: 'Santa Maré, 1999', en: 'Santa Maré, 1999' }, side: 'left',
    items: [
      { id: 'resume', label: { pt: 'Continuar', en: 'Resume' }, onSelect: () => ui.close('pause') },
      { id: 'map', label: { pt: 'Mapa', en: 'Map' }, disabled: () => !ctx.tryGet('map'), onSelect: openMap },
      { id: 'settings', label: { pt: 'Ajustes', en: 'Settings' }, disabled: () => !settings, onSelect: () => ui.open(settingsMenu(ctx, ui, settings!)) },
      { id: 'howto', label: { pt: 'Como jogar', en: 'How to play' }, onSelect: () => ui.open(howToMenu()) },
    ],
  };
};
