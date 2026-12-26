/** Instruments in brass and printed paper. Lives inside .sa-ui, which sets the inks and the safe-area variables. */
export const HUD_CSS = `
.sa-hud{position:absolute;inset:0;--d:172px}
.sa-port{position:absolute;left:calc(10px + var(--l));top:calc(10px + var(--t));width:var(--d);height:var(--d);box-sizing:border-box;padding:8px;border-radius:50%;
 background:conic-gradient(from 200deg,#e6c074,#8a6424 85deg,#f5dc9c 160deg,#8a6424 250deg,#cfa04c 320deg,#e6c074);box-shadow:0 0 0 3px var(--ink),4px 5px 0 3px rgba(20,32,43,.45)}
.sa-port::before{content:'';position:absolute;inset:0;border-radius:50%;
 background:radial-gradient(circle at 50% 4.5px,#fbe9b5 1.3px,#5d4110 2.6px,transparent 3.4px),radial-gradient(circle at 50% calc(100% - 4.5px),#fbe9b5 1.3px,#5d4110 2.6px,transparent 3.4px),
 radial-gradient(circle at 4.5px 50%,#fbe9b5 1.3px,#5d4110 2.6px,transparent 3.4px),radial-gradient(circle at calc(100% - 4.5px) 50%,#fbe9b5 1.3px,#5d4110 2.6px,transparent 3.4px)}
.sa-port canvas{display:block;width:100%;height:100%;border-radius:50%;box-shadow:0 0 0 2px var(--ink)}
.sa-port::after{content:'';position:absolute;inset:8px;border-radius:50%;background:linear-gradient(140deg,rgba(255,255,255,.2),transparent 40%);box-shadow:inset 0 3px 8px rgba(20,32,43,.45)}

.sa-vitals{position:absolute;left:calc(var(--d) + 21px + var(--l));top:calc(14px + var(--t));width:118px;display:flex;flex-direction:column;gap:6px}
.sa-bar{display:flex;align-items:center;gap:5px}
.sa-bar svg{width:17px;height:17px;flex:none;stroke:var(--ink);stroke-width:2.4;stroke-linejoin:round;fill:var(--red)}
.sa-bar i{flex:1;height:9px;border:2.5px solid var(--ink);background:rgba(244,234,210,.85);box-shadow:2px 2px 0 rgba(20,32,43,.45)}
.sa-bar b{display:block;height:100%;background:var(--red)}
.sa-bar.armor svg{fill:var(--sea)}.sa-bar.armor b{background:var(--sea)}
.sa-bar.wind{opacity:.95}.sa-bar.wind svg{fill:var(--yellow)}.sa-bar.wind b{background:var(--yellow)}
.sa-bar.wind i{height:6px}
.sa-bar.low b{animation:sa-blink .7s steps(2) infinite}

.sa-place{position:absolute;left:calc(10px + var(--l));top:calc(var(--d) + 20px + var(--t));display:flex;flex-direction:column;align-items:flex-start;gap:3px;white-space:nowrap}
.sa-place p:first-child{padding:2px 10px 3px;font:400 calc(18px*var(--fs))/1.15 'Anton',Impact,sans-serif;letter-spacing:.05em;text-transform:uppercase;background:var(--ink);color:var(--paper);rotate:-1.2deg;animation:sa-paste .3s ease-out both}
.sa-place p:last-child{padding:1px 8px 2px;font-weight:700;background:var(--paper);box-shadow:2px 2px 0 rgba(20,32,43,.5)}

.sa-wallet{position:absolute;right:calc(10px + var(--r));top:calc(10px + var(--t));display:flex;flex-direction:column;align-items:flex-end;gap:4px}
.sa-wallet p{margin:0}
.sa-cash{padding:1px 10px 3px;font:400 calc(21px*var(--fs))/1.15 'Anton',Impact,sans-serif;letter-spacing:.04em;background:var(--yellow);border:2.5px solid var(--ink);box-shadow:3px 3px 0 rgba(20,32,43,.5);white-space:nowrap}
.sa-delta{padding:0 7px 1px;font-weight:700;background:var(--sea);color:var(--paper);order:3}
.sa-delta.less{background:var(--red)}
.sa-heat{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:4px;width:106px;padding:3px 4px;background:rgba(20,32,43,.82);border-radius:5px}
.sa-heat u{position:relative;width:14px;height:14px;box-sizing:border-box;margin-bottom:3px;border:2px solid var(--paper);border-radius:8px 8px 1px 1px;opacity:.38}
.sa-heat u::after{content:'';position:absolute;left:-4px;right:-4px;bottom:-5px;height:3px;background:var(--paper)}
.sa-heat u.on{opacity:1;background:var(--red)}
.sa-heat u.on:nth-child(even){background:#3b8fe0}
.sa-heat.seen u.on{animation:sa-siren .5s steps(1) infinite}
.sa-heat.seen u.on:nth-child(even){animation-delay:-.25s}
.sa-heat.losing u.on{animation:sa-blink 1.4s steps(2) infinite}
.sa-heat i{flex-basis:100%;height:3px;background:rgba(244,234,210,.3)}
.sa-heat i b{display:block;height:100%;background:var(--paper)}

.sa-speed{position:absolute;right:calc(14px + var(--r));bottom:calc(10px + var(--b));width:148px;text-align:center}
.sa-speed svg{display:block;width:100%;filter:drop-shadow(3px 4px 0 rgba(20,32,43,.45))}
.sa-speed .face{fill:var(--paper);stroke:var(--ink);stroke-width:3.5;stroke-linejoin:round}
.sa-speed .brass{fill:none;stroke:#c99a48;stroke-width:5}
.sa-speed .ticks{fill:none;stroke:var(--ink);stroke-width:2.2}
.sa-speed .needle{fill:var(--red);stroke:var(--ink);stroke-width:1.6;stroke-linejoin:round}
.sa-speed rect{fill:var(--ink)}
.sa-speed text{fill:var(--paper);font:400 20px 'Anton',Impact,sans-serif;text-anchor:middle;letter-spacing:.04em}
.sa-speed small{position:absolute;right:-2px;bottom:-4px;padding:0 5px 1px;font-weight:700;font-size:12px;background:var(--yellow);border:2px solid var(--ink)}

.sa-cross{position:absolute;left:50%;top:50%;--gap:5px}
.sa-cross i{position:absolute;width:2.5px;height:8px;margin:-4px 0 0 -1.25px;background:var(--paper);box-shadow:0 0 0 1px var(--ink);translate:0 calc(-4px - var(--gap))}
.sa-cross i:nth-child(2){translate:0 calc(4px + var(--gap))}
.sa-cross i:nth-child(3){rotate:90deg;translate:calc(-4px - var(--gap)) 0}
.sa-cross i:nth-child(4){rotate:90deg;translate:calc(4px + var(--gap)) 0}

.sa-hud.minimal .sa-port,.sa-hud.minimal .sa-place,.sa-hud.minimal .sa-cash,.sa-hud.minimal .sa-delta{display:none}
.sa-ui.menu-open .sa-hud{visibility:hidden}

/* Thumbs: money drops under the top buttons and the gauge moves to the free middle. */
.sa-ui.touch .sa-wallet{top:calc(52px + var(--t));gap:2px}
.sa-ui.touch .sa-speed{right:auto;left:50%;translate:-50%;bottom:calc(6px + var(--b));width:108px}
/* Left-handed: the buttons take the bottom left, so the two top corners trade places. */
.sa-ui.mirror .sa-port{left:auto;right:calc(10px + var(--r));top:calc(56px + var(--t))}
.sa-ui.mirror .sa-vitals{left:auto;right:calc(var(--d) + 21px + var(--r));top:calc(60px + var(--t))}
.sa-ui.mirror .sa-place{left:auto;right:calc(10px + var(--r));top:calc(var(--d) + 66px + var(--t));align-items:flex-end}
.sa-ui.mirror .sa-wallet{right:auto;left:calc(10px + var(--l));top:calc(10px + var(--t));align-items:flex-start}
@media (max-height:520px){
 .sa-hud{--d:116px}
 .sa-vitals{width:100px}
 .sa-bar svg{width:15px;height:15px}
 .sa-place{top:calc(var(--d) + 18px + var(--t))}
 .sa-place p:first-child{font-size:calc(15px*var(--fs))}
 .sa-cash{font-size:calc(18px*var(--fs))}
 .sa-speed{width:112px}
}
@keyframes sa-blink{50%{opacity:.25}}
@keyframes sa-siren{0%{background:var(--red);box-shadow:0 0 9px 2px var(--red)}50%{background:#3b8fe0;box-shadow:0 0 9px 2px #3b8fe0}}

.sa-map{position:absolute;inset:0;pointer-events:auto;background:var(--ink)}
.sa-map>canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
.sa-map::after{content:'';position:absolute;inset:0;pointer-events:none;border:6px solid var(--paper);box-shadow:inset 0 0 0 3px var(--ink)}
.sa-tag{position:absolute;z-index:1;left:calc(14px + var(--l));top:calc(14px + var(--t));padding:4px 14px 6px;background:var(--yellow);border:3px solid var(--ink);box-shadow:4px 4px 0 rgba(20,32,43,.5);rotate:-1.5deg;pointer-events:none}
.sa-tag b{display:block;font:400 calc(24px*var(--fs))/1 'Bowlby One',Impact,sans-serif;text-transform:uppercase;text-shadow:2px 2px 0 rgba(216,56,43,.75)}
.sa-tag span{font-weight:700;letter-spacing:.16em;text-transform:uppercase}
.sa-tools{position:absolute;z-index:1;right:calc(14px + var(--r));top:calc(14px + var(--t));display:flex;flex-direction:column;gap:9px}
.sa-tools button{width:44px;height:44px;padding:0;border:3px solid var(--ink);border-radius:50%;background:var(--paper);color:var(--ink);box-shadow:3px 3px 0 rgba(20,32,43,.5);font:400 22px/1 'Anton',Impact,sans-serif}
.sa-tools .sa-close{background:var(--yellow);font-size:18px}
.sa-hint{position:absolute;z-index:1;left:50%;translate:-50%;bottom:calc(12px + var(--b));max-width:60%;padding:2px 12px 3px;font-weight:700;text-align:center;background:var(--paper);box-shadow:3px 3px 0 rgba(20,32,43,.5);pointer-events:none}
.sa-legend{position:absolute;z-index:1;left:calc(14px + var(--l));bottom:calc(14px + var(--b));margin:0;padding:5px 9px;list-style:none;background:var(--paper);border:2.5px solid var(--ink);box-shadow:3px 3px 0 rgba(20,32,43,.5);pointer-events:none}
.sa-legend:empty{display:none}
.sa-legend li{display:flex;align-items:center;gap:6px;font-weight:700;font-size:calc(14px*var(--fs));line-height:1.3}
.sa-legend canvas{width:18px;height:18px}
`;
