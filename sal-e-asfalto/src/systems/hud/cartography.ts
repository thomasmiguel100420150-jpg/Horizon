import type { LotUse, RoadKind, SurfaceKind, WorldService } from '../../contracts';
import { clamp } from '../../core/math';

/** The printed map: flat inks of a city guide from 1999. */
const GROUND: Partial<Record<SurfaceKind, number>> = {
  sand: 0xead6a2, wetsand: 0xc9ae79, grass: 0x8aad62, dirt: 0xc49c6c, mud: 0xe8a1a8, salt: 0xf5f0e8, rock: 0xa89d8e, wood: 0xa98a5e, cobble: 0xcdbd9e,
};
const PAVED = 0xdacdb0, WATER = 0x3f93a3, FOREST = 0x55824a;
const LOT: Record<LotUse, string> = {
  house: '#c9925e', shack: '#c4785f', residential: '#cb9a84', commercial: '#8fbcb0', office: '#8c9ea8', industrial: '#ac8568', park: '#74a055',
  plaza: '#efe2c4', parking: '#b8ae9c', landmark: '#a0526a', empty: '#d0bf9c',
};
const ROAD: Record<RoadKind, string> = {
  highway: '#f2b632', ramp: '#f2b632', bridge: '#f2b632', avenue: '#fff8e4', street: '#fbf4e0', alley: '#efe4c8', mountain: '#fbf4e0', dirt: '#8f6a44', runway: '#8d8a84',
};
/** Smaller first, so the main roads run over them. */
const RANK: Record<RoadKind, number> = { runway: 0, dirt: 1, alley: 2, mountain: 3, street: 4, avenue: 5, ramp: 6, highway: 7, bridge: 8 };

/** Draws the whole city once into a canvas, a few rows per frame: terrain, blocks, then roads. */
export class Cartography {
  readonly canvas = document.createElement('canvas');
  readonly minX: number; readonly minZ: number; readonly width: number; readonly height: number;
  done = false;
  private readonly cell: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly pixels: ImageData;
  private north: Float32Array;
  private row = 0;

  constructor(private world: WorldService, size = 2048) {
    const b = world.layout.bounds;
    this.minX = b.minX; this.minZ = b.minZ; this.width = b.maxX - b.minX; this.height = b.maxZ - b.minZ;
    const span = Math.max(this.width, this.height);
    this.cell = Math.max(5, span / 520);
    this.cols = Math.ceil(this.width / this.cell); this.rows = Math.ceil(this.height / this.cell);
    this.canvas.width = Math.round((this.width / span) * size); this.canvas.height = Math.round((this.height / span) * size);
    this.pixels = new ImageData(this.cols, this.rows);
    this.north = new Float32Array(this.cols);
    const g = this.canvas.getContext('2d')!;
    g.fillStyle = '#dacdb0';
    g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    this.roads(g);
  }

  /** Works for about `ms` and returns. */
  paint(ms: number): void {
    if (this.done) return;
    const start = performance.now();
    while (this.row < this.rows) {
      this.paintRow(this.row++);
      if (performance.now() - start > ms) return;
    }
    this.compose();
    this.done = true;
  }

  private paintRow(j: number): void {
    const { world, cell, cols } = this, z = this.minZ + (j + 0.5) * cell;
    let west = NaN;
    for (let i = 0; i < cols; i++) {
      const x = this.minX + (i + 0.5) * cell, h = world.groundHeight(x, z);
      let color = WATER, light = 1 + Math.max(-0.3, h / 40);
      if (h >= -0.05) {
        const kind = world.surfaceAt(x, h, z);
        color = kind === 'water' ? WATER : GROUND[kind] ?? PAVED;
        if (kind === 'grass' && world.districtAt(x, z).id === 'mata') color = FOREST;
        // Sun from the north-west, as on a relief map.
        light = clamp(1 + ((h - (Number.isNaN(west) ? h : west) + (h - (j ? this.north[i] : h))) / cell) * 0.4, 0.66, 1.26);
      }
      west = this.north[i] = h;
      const k = (j * cols + i) * 4, d = this.pixels.data;
      d[k] = ((color >> 16) & 255) * light; d[k + 1] = ((color >> 8) & 255) * light; d[k + 2] = (color & 255) * light; d[k + 3] = 255;
    }
  }

  private compose(): void {
    const ground = document.createElement('canvas');
    ground.width = this.cols; ground.height = this.rows;
    ground.getContext('2d')!.putImageData(this.pixels, 0, 0);
    const g = this.canvas.getContext('2d')!;
    g.imageSmoothingEnabled = true;
    g.drawImage(ground, 0, 0, (this.cols * this.cell / this.width) * this.canvas.width, (this.rows * this.cell / this.height) * this.canvas.height);
    this.blocks(g);
    this.roads(g);
  }

  private blocks(g: CanvasRenderingContext2D): void {
    const k = this.canvas.width / this.width;
    g.lineWidth = 1;
    g.strokeStyle = 'rgba(20,32,43,.4)';
    for (const lot of this.world.layout.lots) {
      g.beginPath();
      for (const [x, z] of lot.polygon) g.lineTo((x - this.minX) * k, (z - this.minZ) * k);
      g.closePath();
      g.fillStyle = LOT[lot.use];
      g.fill();
      g.stroke();
    }
  }

  private roads(g: CanvasRenderingContext2D): void {
    const k = this.canvas.width / this.width;
    const edges = [...this.world.graph.edges].sort((a, b) => Number(a.elevated) - Number(b.elevated) || RANK[a.kind] - RANK[b.kind]);
    g.lineCap = g.lineJoin = 'round';
    // All casings of a level before its fills, so that junctions join up.
    for (const elevated of [false, true]) {
      for (const casing of [true, false]) {
        for (const e of edges) {
          if (e.elevated !== elevated || (casing && e.kind === 'dirt')) continue;
          const width = Math.max(e.kind === 'dirt' ? 1.5 : 2.6, e.width * k);
          g.lineWidth = casing ? width + 3 : width;
          g.strokeStyle = casing ? 'rgba(20,32,43,.6)' : ROAD[e.kind];
          g.setLineDash(e.kind === 'dirt' ? [7, 5] : []);
          g.beginPath();
          for (const p of e.points) g.lineTo((p.x - this.minX) * k, (p.z - this.minZ) * k);
          g.stroke();
        }
      }
    }
    g.setLineDash([]);
  }
}
