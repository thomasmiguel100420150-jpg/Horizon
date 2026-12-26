/** Speech scraps above people's heads, drawn in the UI's world layer after the camera has moved. */
import * as THREE from 'three';
import { ORDER, type GameSystem } from '../../contracts';
import { CharacterImpl } from './character';

const CSS = `.sal-say{position:absolute;left:0;top:0;max-width:14em;padding:.15em .55em .25em;background:#f4ead2;color:#14202b;
border:2px solid #14202b;box-shadow:3px 3px 0 rgba(20,32,43,.35);font:600 clamp(14px,2vh,19px)/1.15 'Barlow Condensed','Arial Narrow',sans-serif;
text-align:center;width:max-content;pointer-events:none}`;
const RANGE = 35;

const bubbles = new Map<CharacterImpl, HTMLElement>();
const at = new THREE.Vector3();
const drop = (who: CharacterImpl): void => {
  bubbles.get(who)?.remove();
  bubbles.delete(who);
};

export const speechSystem: GameSystem = {
  id: 'characters-speech',
  order: ORDER.UI,
  uses: ['characters', 'render', 'ui'],
  lateUpdate(ctx) {
    const ui = ctx.tryGet('ui'), camera = ctx.tryGet('render')?.camera, layer = ui?.layer('world');
    if (!ui || !camera || !layer) return;
    // Whoever moved the camera this frame has not refreshed its matrices yet: the renderer does that later.
    camera.updateMatrixWorld();
    for (const who of bubbles.keys()) if (!who.speech || who.disposed) drop(who);
    for (const c of ctx.tryGet('characters')?.list() ?? []) {
      if (!(c instanceof CharacterImpl) || !c.speech || !c.visual) continue;
      let el = bubbles.get(c);
      if (!el) {
        ui.css('characters-say', CSS);
        el = document.createElement('div');
        el.className = 'sal-say';
        layer.append(el);
        bubbles.set(c, el);
      }
      if (el.textContent !== c.speech.text) el.textContent = c.speech.text;
      c.visual.bone('head').getWorldPosition(at);
      at.y += 0.34;
      const near = at.distanceTo(camera.position) < RANGE;
      at.project(camera);
      const show = near && at.z < 1 && c.visual.root.visible;
      el.style.display = show ? '' : 'none';
      if (!show) continue;
      const x = ((at.x + 1) / 2) * layer.clientWidth, y = ((1 - at.y) / 2) * layer.clientHeight;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) rotate(-1.5deg)`;
    }
  },
  dispose() {
    for (const who of bubbles.keys()) drop(who);
  },
};
