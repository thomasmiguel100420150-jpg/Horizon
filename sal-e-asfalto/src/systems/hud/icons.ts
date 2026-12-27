import type * as THREE from 'three';
import type { Blip, BlipIcon } from '../../contracts';
import type { LText } from '../../core/i18n';

export const INK = '#14202b', PAPER = '#f4ead2', YELLOW = '#f2b632', RED = '#d8382b', SEA = '#1f8a7d', BLUE = '#2f6f9f';

type Badge = 'disc' | 'diamond' | 'square' | 'triangle' | 'dot' | 'pin';
/** Each kind has its own outline as well as its own colour. `path` is drawn in a 24×24 box. */
interface Icon { badge: Badge; fill: string; mark: string; path?: string; solid?: boolean; name: LText }
export const ICONS: Readonly<Record<BlipIcon, Icon>> = {
  player: { badge: 'disc', fill: PAPER, mark: INK, name: { pt: 'Você', en: 'You' } },
  objective: { badge: 'diamond', fill: YELLOW, mark: INK, path: 'M12 9.5v5', name: { pt: 'Objetivo', en: 'Objective' } },
  mission: { badge: 'disc', fill: YELLOW, mark: INK, path: 'M12 6.5v7M12 17v.5', name: { pt: 'Missão', en: 'Mission' } },
  side: { badge: 'disc', fill: SEA, mark: PAPER, path: 'M12 6.5v7M12 17v.5', name: { pt: 'Favor', en: 'Favour' } },
  shop: { badge: 'square', fill: PAPER, mark: INK, path: 'M6.5 9.5h11l-1 9.5h-9zM9.5 9.5V8a2.5 2.5 0 0 1 5 0v1.5', name: { pt: 'Loja', en: 'Shop' } },
  garage: { badge: 'square', fill: PAPER, mark: INK, path: 'M7 17l6-6M13 11a3.5 3.5 0 0 1 4.5-4.5L15 9l2 2 2.5-2.5A3.5 3.5 0 0 1 15 13', name: { pt: 'Oficina', en: 'Garage' } },
  home: { badge: 'square', fill: SEA, mark: PAPER, path: 'M5 12l7-6 7 6M7.5 11v7h9v-7', name: { pt: 'Casa', en: 'Home' } },
  hospital: { badge: 'square', fill: PAPER, mark: SEA, path: 'M10 5h4v5h5v4h-5v5h-4v-5H5v-4h5z', solid: true, name: { pt: 'Hospital', en: 'Hospital' } },
  police: { badge: 'square', fill: BLUE, mark: PAPER, path: 'M12 5l6 2v5c0 3.5-2.5 5.5-6 7-3.500-1.500-6-3.500-6-7V7z', name: { pt: 'Delegacia', en: 'Police station' } },
  vehicle: { badge: 'disc', fill: PAPER, mark: INK, path: 'M6 16v-4l2-4h8l2 4v4zM6 12h12M8.5 16v2M15.5 16v2', name: { pt: 'Seu carro', en: 'Your car' } },
  enemy: { badge: 'triangle', fill: RED, mark: PAPER, name: { pt: 'Inimigo', en: 'Enemy' } },
  ally: { badge: 'dot', fill: '#4fb3a5', mark: INK, name: { pt: 'Parceria', en: 'Partner' } },
  race: { badge: 'disc', fill: PAPER, mark: INK, path: 'M8 19V5h9l-2.500 3.500L17 12H8', name: { pt: 'Corrida', en: 'Race' } },
  phone: { badge: 'square', fill: YELLOW, mark: INK, path: 'M8 6c-2 1.500-1.500 4.500 1 8s6 4.500 8 3.500l1-2-3.500-2-1.500 1.500c-2-1-3.500-2.500-4.500-4.500L10 9 8.500 5.500z', solid: true, name: { pt: 'Orelhão', en: 'Phone booth' } },
  activity: { badge: 'disc', fill: '#d98c7a', mark: INK, path: 'M12 8.500a3.500 3.500 0 1 0 .01 0M12 3.500V6M12 18v2.500M3.500 12H6M18 12h2.500M6 6l1.700 1.700M16.300 16.300 18 18M6 18l1.700-1.700M16.300 7.700 18 6', name: { pt: 'Passatempo', en: 'Activity' } },
  tape: { badge: 'square', fill: '#7a1f3d', mark: PAPER, path: 'M5 7.500h14v9H5zM9 11a1 1 0 1 0 .01 0M15 11a1 1 0 1 0 .01 0', name: { pt: 'Fita', en: 'Tape' } },
  waypoint: { badge: 'pin', fill: RED, mark: PAPER, name: { pt: 'Destino', en: 'Waypoint' } },
  dock: { badge: 'square', fill: BLUE, mark: PAPER, path: 'M12 8v11M9 11h6M6 14c0 3 3 5 6 5s6-2 6-5M12 4.500a1.700 1.700 0 1 0 .01 0', name: { pt: 'Cais', en: 'Dock' } },
  helipad: { badge: 'square', fill: '#38505c', mark: PAPER, path: 'M8 6v12M16 6v12M8 12h8', name: { pt: 'Heliponto', en: 'Helipad' } },
  cop: { badge: 'dot', fill: BLUE, mark: PAPER, name: { pt: 'Polícia', en: 'Police' } },
};

const paths = new Map<string, Path2D>();
const path = (d: string): Path2D => paths.get(d) ?? paths.set(d, new Path2D(d)).get(d)!;

/** An icon centred on (x, y), `size` pixels across. */
export const drawIcon = (g: CanvasRenderingContext2D, kind: BlipIcon, x: number, y: number, size: number, color?: number): void => {
  const icon = ICONS[kind], r = size / 2;
  g.save();
  g.translate(x, y);
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  switch (icon.badge) {
    case 'square': g.roundRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8, r * 0.3); break;
    case 'diamond': g.moveTo(0, -r * 1.15); g.lineTo(r * 1.15, 0); g.lineTo(0, r * 1.15); g.lineTo(-r * 1.15, 0); g.closePath(); break;
    case 'triangle': g.moveTo(0, -r); g.lineTo(r, r * 0.75); g.lineTo(-r, r * 0.75); g.closePath(); break;
    case 'dot': g.arc(0, 0, r * 0.62, 0, Math.PI * 2); break;
    case 'pin': g.moveTo(0, 0); g.bezierCurveTo(-r * 1.2, -r * 1.1, -r * 0.8, -r * 2.1, 0, -r * 2.1); g.bezierCurveTo(r * 0.8, -r * 2.1, r * 1.2, -r * 1.1, 0, 0); break;
    default: g.arc(0, 0, r, 0, Math.PI * 2);
  }
  g.fillStyle = color === undefined ? icon.fill : `#${color.toString(16).padStart(6, '0')}`;
  g.fill();
  g.lineWidth = Math.max(1.5, size * 0.11);
  g.strokeStyle = INK;
  g.stroke();
  if (icon.badge === 'pin') {
    g.beginPath();
    g.arc(0, -r * 1.3, r * 0.34, 0, Math.PI * 2);
    g.fillStyle = icon.mark;
    g.fill();
  } else if (icon.path) {
    const k = (size * 0.86) / 24;
    g.scale(k, k);
    g.translate(-12, -12);
    g.lineWidth = 2.6;
    if (icon.solid) { g.fillStyle = icon.mark; g.fill(path(icon.path)); } else { g.strokeStyle = icon.mark; g.stroke(path(icon.path)); }
  }
  g.restore();
};

/** The player's arrow. `angle` 0 points up, positive turns clockwise. */
export const drawArrow = (g: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number): void => {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.beginPath();
  g.moveTo(0, -size * 0.62);
  g.lineTo(size * 0.46, size * 0.46);
  g.lineTo(0, size * 0.2);
  g.lineTo(-size * 0.46, size * 0.46);
  g.closePath();
  g.lineJoin = 'round';
  g.fillStyle = PAPER;
  g.strokeStyle = INK;
  g.lineWidth = Math.max(2, size * 0.14);
  g.fill();
  g.stroke();
  g.restore();
};

/** Search zones of blips with a radius. Drawn in world coordinates. */
export const drawAreas = (g: CanvasRenderingContext2D, blips: ReadonlyArray<Blip>, posOf: (b: Blip) => { x: number; z: number }): void => {
  for (const b of blips) {
    if (!b.radius) continue;
    const at = posOf(b);
    g.beginPath();
    g.arc(at.x, at.z, b.radius, 0, Math.PI * 2);
    g.fillStyle = 'rgba(242,182,50,.34)';
    g.fill();
  }
};

/** The GPS line from the point nearest the player onward. Drawn in world coordinates, `px` pixels wide. */
export const drawRoute = (g: CanvasRenderingContext2D, route: ReadonlyArray<THREE.Vector3>, here: { x: number; z: number }, px: number, zoom: number): void => {
  let first = 0, best = Infinity;
  // Only the head of the line may be skipped: a route that doubles back must keep its far leg.
  for (let i = 0; i < Math.min(route.length, 24); i++) {
    const d = (route[i].x - here.x) ** 2 + (route[i].z - here.z) ** 2;
    if (d < best) { best = d; first = i; }
  }
  g.beginPath();
  g.moveTo(here.x, here.z);
  for (let i = Math.min(first + 1, route.length - 1); i < route.length; i++) g.lineTo(route[i].x, route[i].z);
  g.lineJoin = g.lineCap = 'round';
  g.strokeStyle = INK;
  g.lineWidth = (px + 3) / zoom;
  g.stroke();
  g.strokeStyle = RED;
  g.lineWidth = px / zoom;
  g.stroke();
};
