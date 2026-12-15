import { sample, ROADS } from '../world/WorldGen.js';
import { AIRPORTS } from '../config.js';

const N = 160, HALF = 40000, VIEW = 200;
const COLORS = [[217, 183, 116], [223, 230, 234], [143, 179, 90], [47, 107, 58], [61, 127, 181], [138, 138, 146], [31, 79, 138]];
const NAMES = ['Desert', 'Tundra', 'Plains', 'Forest', 'Lake', 'City', 'Ocean'];
const ISLAND = [216, 201, 143];

/** North-up map of the whole 80 km world: all seven biomes, airports, and the aircraft. The terrain image is built a few rows per frame. */
export class MiniMap {
  constructor(parent) {
    this.el = document.createElement('div');
    this.el.className = 'minimap';
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = VIEW;
    const legend = document.createElement('div');
    legend.className = 'legend';
    legend.innerHTML = NAMES.map((n, i) => `<span><i style="background:rgb(${COLORS[i]})"></i>${n}</span>`).join('');
    this.el.append(this.canvas, legend);
    parent.appendChild(this.el);

    this.ctx = this.canvas.getContext('2d');
    this.base = document.createElement('canvas');
    this.base.width = this.base.height = N;
    this.bctx = this.base.getContext('2d');
    this.row = 0;
    this.o = { h: 0, biome: 0, pad: 0, w: new Float32Array(7) };
  }

  buildRows(count = 4) {
    if (this.row >= N) return;
    const n = Math.min(count, N - this.row), img = this.bctx.createImageData(N, n), d = img.data, o = this.o;
    for (let r = 0; r < n; r++) for (let x = 0; x < N; x++) {
      sample(-HALF + (x + 0.5) * 2 * HALF / N, -HALF + (this.row + r + 0.5) * 2 * HALF / N, o);
      const c = o.h < 0 ? (o.biome === 6 ? COLORS[6] : COLORS[4])                      // sea, or a lake inside a land biome
        : o.biome === 6 ? ISLAND : o.biome === 4 ? COLORS[2] : COLORS[o.biome];
      const k = (r * N + x) * 4;
      d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255;
    }
    this.bctx.putImageData(img, 0, this.row);
    this.row += n;
  }

  update(pos, headingDeg) {
    this.buildRows();
    const now = performance.now();
    if (now - (this.last ?? 0) < 100 && this.row >= N) return;   // redraw 10 times a second
    this.last = now;
    const g = this.ctx, px = x => (x + HALF) / (2 * HALF) * VIEW;
    g.drawImage(this.base, 0, 0, VIEW, VIEW);
    g.strokeStyle = 'rgba(30,30,30,0.85)'; g.lineWidth = 1;   // roads
    for (const r of ROADS) {
      g.beginPath(); g.moveTo(px(r.ax), px(r.az)); g.lineTo(px(r.ax + r.ux * r.len), px(r.az + r.uz * r.len)); g.stroke();
    }
    for (const a of AIRPORTS) {
      g.beginPath(); g.arc(px(a.x), px(a.z), 3.5, 0, Math.PI * 2);
      g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#0a1626'; g.lineWidth = 1.5; g.stroke();
    }
    g.save();
    g.translate(px(pos.x), px(pos.z));
    g.rotate(headingDeg * Math.PI / 180);   // heading is clockwise from north, which is up
    g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath();
    g.fillStyle = '#f0b66b'; g.fill(); g.strokeStyle = '#0a1626'; g.lineWidth = 1.5; g.stroke();
    g.restore();
  }
}
