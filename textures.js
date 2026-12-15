import * as THREE from 'three';

const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h });

/** Tileable water normal map built from summed sine waves (integer frequencies, so it tiles). */
export function waterNormals(size = 256) {
  const waves = [[1, 0, 1], [0, 2, 0.8], [3, 1, 0.5], [2, 5, 0.35], [7, 3, 0.22], [5, 9, 0.15], [12, 7, 0.1]]
    .map(([fx, fy, a], i) => ({ fx, fy, a, ph: i * 1.7 }));
  const c = canvas(size), ctx = c.getContext('2d'), img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) {
      const k = Math.cos(2 * Math.PI * (w.fx * x + w.fy * y) / size + w.ph) * w.a * 2 * Math.PI / size;
      dx += k * w.fx; dy += k * w.fy;
    }
    const nx = -dx * 10, ny = -dy * 10, l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    img.data[i] = (nx / l * 0.5 + 0.5) * 255;
    img.data[i + 1] = (ny / l * 0.5 + 0.5) * 255;
    img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Light panel texture with seams and specks. Used as colour and bump map so the airframe has surface detail. */
export function panelTexture(repeatX = 1, repeatY = 1) {
  const c = canvas(256), g = c.getContext('2d');
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#8f959b'; g.lineWidth = 2;
  for (const [x, y, w, h] of [[0, 0, 128, 96], [128, 0, 128, 160], [0, 96, 128, 160], [128, 160, 128, 96]]) g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  g.fillStyle = '#7d8389';
  for (let i = 0; i < 70; i++) g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Soft white puff used for sprite clouds. */
export function cloudPuff() {
  const c = canvas(128), g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,.95)');
  grad.addColorStop(0.5, 'rgba(255,255,255,.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Facade with window grid, and a matching texture of lit windows (shown at night). One tile = 16 m wide, 16 m tall (2 x 4 windows). */
export function buildingTextures() {
  const rects = [];
  for (let r = 0; r < 4; r++) for (let q = 0; q < 2; q++) rects.push([q * 32 + 8, r * 16 + 4, 16, 8]);
  const make = draw => {
    const c = canvas(64), g = c.getContext('2d');
    draw(g);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  };
  return {
    map: make(g => { g.fillStyle = '#c3c8d2'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#26323f'; rects.forEach(r => g.fillRect(...r)); }),
    emissive: make(g => { g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ffd89a'; rects.forEach(r => { if (Math.random() < 0.45) g.fillRect(...r); }); }),
  };
}

/** Asphalt road with white edge lines and a yellow dashed centre line. Tiles along its length. */
export function roadTexture() {
  const c = canvas(32, 128), g = c.getContext('2d');
  g.fillStyle = '#34363b'; g.fillRect(0, 0, 32, 128);
  g.fillStyle = '#d8d8d8'; g.fillRect(1, 0, 2, 128); g.fillRect(29, 0, 2, 128);
  g.fillStyle = '#e0b83a'; for (let y = 0; y < 128; y += 64) g.fillRect(15, y, 2, 32);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
