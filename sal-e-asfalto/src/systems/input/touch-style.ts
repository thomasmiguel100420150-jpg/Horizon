/** Lambe-lambe thumb controls: flat paper, ink line, hard shadow. Sizes in px scaled by --k. */
export const TOUCH_CSS = `
.tc{position:absolute;inset:0;pointer-events:none;--k:1;font:11px/1 'Anton',Impact,sans-serif;color:#14202b;letter-spacing:.06em;user-select:none;-webkit-user-select:none}
.tc[hidden],.tc [hidden]{display:none!important}
.tc-b{position:absolute;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;pointer-events:auto;touch-action:none;-webkit-touch-callout:none;
 width:calc(var(--w,var(--s))*var(--k));height:calc(var(--h,var(--s))*var(--k));right:calc(var(--r)*var(--k) + env(safe-area-inset-right,0px));bottom:calc(var(--b)*var(--k) + env(safe-area-inset-bottom,0px));
 border:3px solid #14202b;border-radius:50%;background:rgba(244,234,210,.84);box-shadow:3px 3px 0 rgba(20,32,43,.7)}
.tc-b svg{width:52%;height:52%;flex:none;fill:none;stroke:#14202b;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.tc-b span{pointer-events:none;white-space:nowrap}
.tc-b.named svg{width:42%;height:42%}
.tc-b.on{background:#f2b632;transform:translate(2px,2px);box-shadow:1px 1px 0 rgba(20,32,43,.7)}
.tc-pedal{border-radius:20px 20px 12px 12px}
.tc-pedal::after{content:'';position:absolute;left:18%;right:18%;bottom:7px;height:8px;border-block:2px solid rgba(20,32,43,.5)}
.tc-gas,.tc-up{background:rgba(31,138,125,.88);color:#f4ead2}
.tc-brake,.tc-down{background:rgba(216,56,43,.88);color:#f4ead2}
.tc-gas svg,.tc-up svg,.tc-brake svg,.tc-down svg{stroke:#f4ead2}
.tc-pedal.on,.tc-up.on,.tc-down.on{background:#f2b632;color:#14202b}
.tc-pedal.on svg,.tc-up.on svg,.tc-down.on svg{stroke:#14202b}
.tc.mirror .tc-b:not(.tc-top){right:auto;left:calc(var(--r)*var(--k) + env(safe-area-inset-left,0px))}
.tc-top{bottom:auto;top:calc(var(--t)*var(--k) + env(safe-area-inset-top,0px));box-shadow:2px 2px 0 rgba(20,32,43,.7)}
.tc-pause{--s:40px;--t:8px;--r:10px}
.tc-map{--s:40px;--t:8px;--r:58px}
.tc-camera{--s:40px;--t:8px;--r:106px}
.tc-jump{--s:74px;--r:22px;--b:80px}
.tc-attack{--s:72px;--r:104px;--b:30px}
.tc-sprint{--s:58px;--r:20px;--b:12px}
.tc-aim{--s:56px;--r:110px;--b:114px}
.tc-enter{--s:66px;--r:188px;--b:20px;background:#f2b632}
.tc-interact{--s:62px;--r:28px;--b:166px;background:#f2b632}
.tc-crouch{--s:48px;--r:192px;--b:100px}
.tc-reload{--s:48px;--r:180px;--b:158px}
.tc-swap{--s:54px;--r:104px;--b:184px}
.tc-weapon{--s:46px;--r:24px;--b:240px}
.tc-gas{--w:84px;--h:122px;--r:20px;--b:20px}
.tc-brake{--w:82px;--h:94px;--r:118px;--b:20px}
.tc-handbrake{--s:62px;--r:30px;--b:158px}
.tc-horn{--s:54px;--r:112px;--b:132px}
.tc-exit{--s:56px;--r:216px;--b:22px}
.tc-lookback{--s:46px;--r:184px;--b:104px}
.tc-radio{--s:46px;--r:38px;--b:234px}
.tc-siren{--s:48px;--r:112px;--b:202px}
.tc[data-mode=vehicle] .tc-interact{--s:58px;--r:216px;--b:152px}
.tc-up{--w:84px;--h:92px;--r:20px;--b:124px}
.tc-down{--w:84px;--h:92px;--r:20px;--b:20px}
.tc[data-mode=heli] .tc-exit{--r:122px}
.tc-skip{--s:66px;--r:24px;--b:24px}
.tc-stick{position:absolute;box-sizing:border-box;width:calc(128px*var(--k));height:calc(128px*var(--k));translate:-50% -50%;border:3px solid #14202b;border-radius:50%;background:rgba(244,234,210,.26);box-shadow:0 0 0 2px rgba(244,234,210,.5)}
.tc-stick i{position:absolute;box-sizing:border-box;left:27%;top:27%;width:46%;height:46%;border-radius:50%;background:#f4ead2;border:3px solid #14202b;box-shadow:3px 3px 0 rgba(20,32,43,.7)}
.tc-stick.idle{opacity:.5}
.tc-stick.over i{background:#f2b632}
`;

const path = (d: string): string => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
export const ICONS = {
  jump: path('M12 17V4M6.5 9.5 12 4l5.5 5.5M5 21h14'),
  fist: path('M6 13V8.6a1.7 1.7 0 0 1 3.4 0V11M9.4 10V7a1.7 1.7 0 0 1 3.4 0v3M12.8 10V7.4a1.7 1.7 0 0 1 3.4 0V11M16.2 10.4a1.6 1.6 0 0 1 3.2.1V14c0 4.2-2.7 7-6.7 7S6 18.6 6 15v-2h5.5a2 2 0 0 1 0 4H10'),
  aim: path('M12 2.5V7M12 17v4.500M2.500 12H7M17 12h4.500M12 5.500a6.500 6.500 0 1 0 .01 0M12 12h.01'),
  run: path('M4.500 6 10.500 12l-6 6M12.500 6l6 6-6 6'),
  crouch: path('M6 6.500 12 12.500l6-6M5 19h14'),
  reload: path('M19 12a7 7 0 1 1-2.100-5M19 3.500V8h-4.500'),
  weapon: path('M3 8h17v4.500h-6l-1 2h-3.500l-.5-2H8l-1.500 7H3.500L5 12.500H3z'),
  car: path('M3 17v-5l2.500-5h11L20 12h1v5H3zM5 12h14M7 17v2.500M17 17v2.500'),
  hand: path('M9 13V5.500a1.500 1.500 0 0 1 3 0V11V9.500a1.500 1.500 0 0 1 3 0V11v-.8a1.500 1.500 0 0 1 3 0V15c0 3.500-2.400 6-6 6-2.600 0-3.900-1.300-5.200-3.600L4 14.200a1.600 1.600 0 0 1 2.700-1.700L9 15'),
  swap: path('M4 8.500h14M14 4.500l4 4-4 4M20 16H6M10 12l-4 4 4 4'),
  handbrake: path('M12 6a6 6 0 1 0 .01 0M12 9v3.500M12 15h.01M4 5.500a10.500 10.500 0 0 0 0 13M20 5.500a10.500 10.500 0 0 1 0 13'),
  horn: path('M3.500 10v4H7l9 5V5l-9 5H3.500zM19.500 9.500c1.200 1.500 1.200 3.500 0 5'),
  exit: path('M13 4h6.500v16H13M3 12h11M10.500 8 14.500 12l-4 4'),
  uturn: path('M7 8.500h8.500a5.250 5.250 0 0 1 0 10.500H11M11 4.500 7 8.500l4 4'),
  radio: path('M3.500 9h17v11h-17zM7 9l10-5M15.500 12a2.500 2.500 0 1 0 .01 0M6.500 13h4M6.500 16.500h4'),
  siren: path('M7 18v-6a5 5 0 0 1 10 0v6M4.500 19h15M12 2.500V4M4 6l1.500 1.500M20 6l-1.500 1.500'),
  up: path('M5 15l7-7 7 7'),
  down: path('M5 9l7 7 7-7'),
  camera: path('M3 8h4.500L9 5.500h6L16.500 8H21v11H3zM12 10.500a3 3 0 1 0 .01 0'),
  pause: path('M8.500 5v14M15.500 5v14'),
  map: path('M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20zM9 4v13.500M15 6.500V20'),
  skip: path('M4.500 6l7.500 6-7.500 6zM12.500 6 20 12l-7.500 6z'),
} as const;
