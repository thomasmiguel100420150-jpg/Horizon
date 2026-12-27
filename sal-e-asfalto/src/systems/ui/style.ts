/** Ragged top and bottom of a pasted sheet, the same on every run. */
const torn = (teeth: number, depth: number): string => {
  let s = 1999;
  const bite = (): string => (((s = (s * 16807) % 2147483647) % 1000) / 1000 * depth).toFixed(1);
  const top = Array.from({ length: teeth + 1 }, (_, i) => `${((i / teeth) * 100).toFixed(1)}% ${bite()}px`);
  const bottom = Array.from({ length: teeth + 1 }, (_, i) => `${(100 - (i / teeth) * 100).toFixed(1)}% calc(100% - ${bite()}px)`);
  return `polygon(${[...top, ...bottom].join(',')})`;
};
export const TORN = torn(34, 5);

/** Lambe-lambe: flat paper, heavy wood type, ink, a little out of register. */
export const UI_CSS = `
.sa-ui{position:absolute;inset:0;overflow:hidden;pointer-events:none;--fs:1;--ink:#14202b;--paper:#f4ead2;--yellow:#f2b632;--red:#d8382b;--sea:#1f8a7d;
 --l:env(safe-area-inset-left,0px);--r:env(safe-area-inset-right,0px);--t:env(safe-area-inset-top,0px);--b:env(safe-area-inset-bottom,0px);
 font:500 calc(16px*var(--fs))/1.2 'Barlow Condensed','Arial Narrow',sans-serif;color:var(--ink);letter-spacing:.01em}
.sa-ui.big{--fs:1.2}
.sa-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.sa-ui [hidden]{display:none!important}
.sa-ui h1,.sa-ui h2,.sa-ui p{margin:0}
.sa-ui button{font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.sa-ui kbd{display:inline-block;min-width:1.1em;margin:0 .12em;padding:.06em .42em .1em;font:400 .84em/1.25 'Anton',Impact,sans-serif;text-align:center;letter-spacing:.04em;
 color:var(--paper);background:var(--ink);border-radius:5px;box-shadow:0 2px 0 rgba(20,32,43,.35);white-space:nowrap}

.sa-goal{position:absolute;top:calc(8px + var(--t));left:max(12px,min(250px,22vw));right:max(12px,min(250px,22vw));text-align:center}
.sa-goal>span{display:inline-block;padding:4px 14px 5px 12px;font-weight:700;font-size:calc(17px*var(--fs));line-height:1.15;background:var(--paper);
 border-left:9px solid var(--sea);box-shadow:3px 3px 0 rgba(20,32,43,.55);rotate:-.4deg;text-wrap:balance}

.sa-stack{position:absolute;top:calc(56px + var(--t));left:50%;translate:-50%;width:min(340px,42vw);display:flex;flex-direction:column;align-items:center;gap:6px}
.sa-toast{display:flex;align-items:center;gap:7px;padding:5px 13px 6px 11px;font-weight:700;background:var(--paper);border-left:7px solid var(--red);
 box-shadow:3px 3px 0 rgba(20,32,43,.55);animation:sa-paste .22s ease-out both}
.sa-toast:nth-child(even){rotate:.6deg}
.sa-toast b{font-weight:400;font-family:'Anton',Impact,sans-serif}
.sa-corner{position:absolute;left:calc(16px + var(--l));bottom:calc(16px + var(--b));max-width:min(360px,34vw)}
.sa-help{padding:8px 13px 9px;text-align:left;font-size:calc(16px*var(--fs));background:var(--yellow);border:3px solid var(--ink);box-shadow:4px 4px 0 rgba(20,32,43,.5);animation:sa-paste .25s ease-out both}
.sa-stack .sa-help{max-width:100%;box-sizing:border-box}

.sa-sub{position:absolute;bottom:calc(14px + var(--b));left:20%;right:20%;text-align:center}
.sa-sub p{display:inline-block;max-width:100%;padding:5px 12px 6px;font-weight:700;font-size:calc(18px*var(--fs));background:rgba(244,234,210,.95);box-shadow:3px 3px 0 rgba(20,32,43,.55)}
.sa-sub b{font:400 .9em 'Anton',Impact,sans-serif;color:var(--red);text-transform:uppercase;margin-right:.5em;letter-spacing:.04em}

.sa-banner:not([hidden])~.sa-prompt{visibility:hidden}
.sa-prompt{position:absolute;bottom:22%;left:20%;right:20%;display:flex;justify-content:center}
.sa-prompt>div{display:flex;align-items:center;gap:9px;padding:4px 16px 4px 5px;background:var(--paper);border:3px solid var(--ink);border-radius:999px;box-shadow:3px 3px 0 rgba(20,32,43,.55)}
.sa-prompt i{position:relative;display:grid;place-items:center;min-width:40px;height:40px;font-style:normal}
.sa-prompt svg{position:absolute;inset:0;margin:auto;width:40px;height:40px;rotate:-90deg;fill:none;stroke:var(--red);stroke-width:5;stroke-dasharray:106.8;stroke-dashoffset:var(--hold,106.8);opacity:0}
.sa-prompt.holding svg{opacity:1}
.sa-prompt i span kbd{font-size:13px}
.sa-prompt p{font-weight:700;font-size:calc(18px*var(--fs))}

.sa-banner{position:absolute;top:50%;left:12%;right:12%;translate:0 -50%;container-type:inline-size;text-align:center}
.sa-bill{filter:drop-shadow(6px 8px 0 rgba(20,32,43,.5));animation:sa-slam .3s cubic-bezier(.2,1.5,.4,1) both}
.sa-bill>div{padding:16px 18px 18px;background:var(--yellow);color:var(--ink);clip-path:var(--torn)}
.sa-bill h1{font:400 calc(52px*var(--fs))/.95 'Bowlby One',Impact,sans-serif;font-size:min(calc(92px*var(--fs)),14.5cqw);letter-spacing:.005em;text-shadow:3px 3px 0 rgba(216,56,43,.8)}
.sa-bill p{margin-top:6px;font:400 calc(20px*var(--fs))/1.2 'Anton',Impact,sans-serif;font-size:clamp(15px,4.2cqw,calc(24px*var(--fs)));letter-spacing:.05em;text-transform:uppercase}
.sa-bill.good>div{background:var(--sea);color:var(--paper)}
.sa-bill.good h1{text-shadow:3px 3px 0 var(--ink)}
.sa-bill.bad>div{background:var(--red);color:var(--paper)}
.sa-bill.bad h1{text-shadow:3px 3px 0 var(--ink)}

.sa-fade{position:absolute;inset:0;background:#05080c}

.sa-screen{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:auto;padding:calc(8px + var(--t)) calc(14px + var(--r)) calc(8px + var(--b)) calc(14px + var(--l));
 box-sizing:border-box;background:radial-gradient(rgba(20,32,43,.3) 30%,transparent 36%) 0 0/6px 6px,rgba(20,32,43,.42)}
.sa-screen.left{justify-content:flex-start;padding-left:calc(5vw + var(--l))}
.sa-screen.right{justify-content:flex-end;padding-right:calc(5vw + var(--r))}
.sa-poster{position:relative;display:flex;width:min(390px,100%);max-height:100%;filter:drop-shadow(7px 9px 0 rgba(20,32,43,.55));rotate:-.5deg;animation:sa-paste .2s ease-out both}
.sa-paper{flex:1;display:flex;flex-direction:column;min-height:0;padding:13px 14px 14px;clip-path:var(--torn);
 background:radial-gradient(circle at 16% 22%,rgba(150,112,52,.13),transparent 46%),radial-gradient(circle at 88% 78%,rgba(150,112,52,.16),transparent 40%),var(--paper)}
.sa-poster::before,.sa-poster::after{content:'';position:absolute;z-index:1;width:62px;height:19px;background:rgba(255,248,214,.62);box-shadow:0 1px 3px rgba(20,32,43,.22)}
.sa-poster::before{left:-20px;top:4px;rotate:-38deg}
.sa-poster::after{right:-18px;bottom:6px;rotate:-36deg}
.sa-paper header{padding-right:40px}
.sa-paper h2{font:400 calc(34px*var(--fs))/1 'Bowlby One',Impact,sans-serif;text-transform:uppercase;text-shadow:2px 2px 0 rgba(216,56,43,.75)}
.sa-paper header p{font-weight:700;color:var(--sea);letter-spacing:.14em;text-transform:uppercase}
.sa-paper header p:empty{display:none}
.sa-x{position:absolute;z-index:2;top:9px;right:9px;width:38px;height:38px;border:3px solid var(--ink);border-radius:50%;background:var(--yellow);color:var(--ink);font-size:17px!important;font-weight:700}
.sa-items{margin-top:8px;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;scrollbar-width:thin;border-top:4px solid var(--ink)}
.sa-item{padding:5px 8px 5px 10px;border-bottom:2px solid rgba(20,32,43,.22);cursor:pointer}
.sa-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:30px;font:400 calc(20px*var(--fs))/1.1 'Anton',Impact,sans-serif;letter-spacing:.03em;text-transform:uppercase}
.sa-item.sel{background:var(--yellow);box-shadow:inset 7px 0 0 var(--red)}
.sa-item.off{opacity:.42;cursor:default}
.sa-pick{display:flex;align-items:center;gap:2px;white-space:nowrap}
.sa-pick button{width:36px;height:32px;padding:0;border:0;background:none;color:var(--ink);font-size:14px!important}
.sa-val{min-width:5.2em;text-align:center;font-family:'Barlow Condensed',sans-serif;font-weight:700}
.sa-note{display:none;margin-top:2px;font-size:calc(15px*var(--fs));line-height:1.3;text-transform:none}
.sa-item.sel .sa-note,.sa-item.info .sa-note{display:block}

.sa-screen.dialog .sa-poster{width:min(420px,100%)}
.sa-screen.dialog header{padding:0;text-align:center}
.sa-screen.dialog h2{font:400 calc(23px*var(--fs))/1.2 'Anton',Impact,sans-serif;text-transform:none;text-shadow:none;text-wrap:balance}
.sa-screen.dialog .sa-items{display:flex;justify-content:center;gap:14px;margin-top:12px;border:0;overflow:visible}
.sa-screen.dialog .sa-item{min-width:112px;border:3px solid var(--ink);box-shadow:3px 3px 0 rgba(20,32,43,.55)}
.sa-screen.dialog .sa-item.sel{box-shadow:3px 3px 0 var(--red)}
.sa-screen.dialog .sa-row{justify-content:center}

.sa-ui.menu-open .sa-goal,.sa-ui.menu-open .sa-prompt,.sa-ui.menu-open .sa-corner,.sa-ui.menu-open .sa-sub,.sa-ui.menu-open .sa-banner,.sa-ui.menu-open .sa-stack .sa-help,
.sa-ui.scene .sa-goal,.sa-ui.scene .sa-prompt{visibility:hidden}

/* On a phone in play the thumbs own both bottom corners: texts stay between them. */
.sa-ui.thumbs .sa-sub{left:calc(176px + var(--l));right:calc(282px + var(--r))}
.sa-ui.thumbs.driving .sa-sub{bottom:calc(74px + var(--b))}
.sa-ui.thumbs .sa-prompt{left:calc(176px + var(--l));right:calc(282px + var(--r));bottom:47%}
.sa-ui.thumbs .sa-banner{left:calc(274px + var(--l));right:calc(274px + var(--r))}
.sa-ui.thumbs.mirror .sa-sub,.sa-ui.thumbs.mirror .sa-prompt{left:calc(282px + var(--l));right:calc(176px + var(--r))}
@media (max-height:520px){
 .sa-ui{font-size:calc(15px*var(--fs))}
 .sa-goal>span{font-size:calc(16px*var(--fs))}
 .sa-paper h2{font-size:calc(28px*var(--fs))}
 .sa-row{min-height:28px;font-size:calc(18px*var(--fs))}
 .sa-item{padding-block:4px}
 .sa-stack{top:calc(52px + var(--t))}
}
@keyframes sa-paste{from{opacity:0;translate:0 -9px}}
@keyframes sa-slam{from{opacity:0;scale:1.45}}
.sa-ui.calm *{animation:none!important}
`;
