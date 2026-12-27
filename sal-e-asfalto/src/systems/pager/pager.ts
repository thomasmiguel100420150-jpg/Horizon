import type { CastId, GameContext, Json, MenuItem, PagerService } from '../../contracts';
import { tr, type LText } from '../../core/i18n';
import { SPEAKERS } from '../ui/messages';

export interface PagerMessage { from: CastId; text: LText; day: number; hours: number; read: boolean }
/** A pager forgets: the oldest messages fall off. */
const KEPT = 20;
const stamp = (m: PagerMessage): string => {
  const min = Math.floor((m.hours % 1) * 60);
  return `${tr({ pt: 'Dia', en: 'Day' })} ${m.day + 1} · ${String(Math.floor(m.hours)).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
};

export class Pager implements PagerService {
  messages: PagerMessage[] = [];
  /** Set by the system when there is a screen. */
  onMessage?: (from: LText, text: LText) => void;

  constructor(private ctx: GameContext) {}

  get unread(): number { return this.messages.reduce((n, m) => n + (m.read ? 0 : 1), 0); }

  message(from: CastId, text: LText): void {
    const time = this.ctx.tryGet('time');
    this.messages.push({ from, text, day: time?.day ?? 0, hours: time?.hours ?? 0, read: false });
    if (this.messages.length > KEPT) this.messages.shift();
    this.ctx.tryGet('audio')?.play('pager_beep', { bus: 'ui' });
    this.onMessage?.(SPEAKERS[from] || 'BIP', text);
  }

  /** The list of messages; the game waits while it is read. */
  open(): void {
    const ui = this.ctx.tryGet('ui'), flow = this.ctx.flow;
    if (!ui || ui.menuOpen || flow.state !== 'playing') return;
    flow.to('paused');
    const newest = [...this.messages].reverse();
    for (const m of this.messages) m.read = true;
    ui.open({
      id: 'pager', title: 'Bip', side: 'left',
      sub: newest.length ? undefined : { pt: 'Nenhum recado', en: 'No messages' },
      items: [
        { id: 'close', label: { pt: 'Guardar', en: 'Put it away' }, onSelect: () => ui.close('pager') },
        ...newest.map((m, i): MenuItem => {
          const who = tr(SPEAKERS[m.from]) || 'BIP';
          return { id: `msg${i}`, label: `${who} · ${stamp(m)}`, note: m.text };
        }),
        ...(this.ctx.tryGet('missions')?.active ? [{
          id: 'quit', label: { pt: 'Desistir da missão', en: 'Give up the mission' },
          onSelect: () => { ui.close('pager'); this.ctx.tryGet('missions')?.abort(); },
        }] : []),
      ],
      onClose: () => { if (flow.state === 'paused') flow.to('playing'); },
    });
  }

  save(): Json { return { messages: this.messages.map((m) => ({ ...m })) as unknown as Json }; }
  load(data: Json | undefined): void {
    const saved = (data as { messages?: PagerMessage[] } | undefined)?.messages;
    this.messages = Array.isArray(saved) ? saved.filter((m) => m && m.from in SPEAKERS && m.text).slice(-KEPT) : [];
  }
}
