import { QUALITY_PRESETS } from '../config.js';

const pct = v => `${Math.round(v * 100)}%`, times = v => `${v.toFixed(1)}x`;
const SLIDERS = [
  { key: 'distance', label: 'Render distance', min: 2, max: 6, step: 1, fmt: v => `${v * 2} km` },
  { key: 'volume', label: 'Sound volume', min: 0, max: 1, step: 0.05, fmt: pct },
  { key: 'mouse', label: 'Mouse sensitivity (hold left button to steer)', min: 0.2, max: 2, step: 0.1, fmt: times },
  { key: 'control', label: 'Control sensitivity', min: 0.5, max: 1.5, step: 0.1, fmt: times },
  { key: 'camera', label: 'Camera sensitivity (hold right button to look)', min: 0.2, max: 2, step: 0.1, fmt: times },
];

export class SettingsPanel {
  constructor(root, settings, { onBack }) {
    this.s = settings; this.onBack = onBack;
    this.el = document.createElement('section');
    this.el.className = 'select';
    this.el.hidden = true;
    this.el.innerHTML = `
      <h2>Settings</h2>
      <label>Graphics quality</label>
      <div class="row">${Object.keys(QUALITY_PRESETS).map(k => `<button class="ghost" data-q="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
      ${SLIDERS.map(s => `<label for="st-${s.key}">${s.label}: <span data-v="${s.key}"></span></label>
      <input type="range" id="st-${s.key}" data-k="${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" />`).join('')}
      <div class="row"><button class="ghost" data-act="back">Back</button><button class="ghost" data-act="fs">Fullscreen</button></div>`;
    root.appendChild(this.el);

    this.el.addEventListener('input', e => {
      const k = e.target.dataset.k;
      if (k) { this.s.set(k, Number(e.target.value)); this.sync(); }
    });
    this.el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.q) { this.s.set('quality', b.dataset.q); this.sync(); }
      else if (b.dataset.act === 'back') this.onBack();
      else if (b.dataset.act === 'fs') {
        (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
      }
    });
    document.addEventListener('fullscreenchange', () => {
      this.el.querySelector('[data-act="fs"]').textContent = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen';
    });
    window.addEventListener('keydown', e => { if (!this.el.hidden && e.key === 'Escape') this.onBack(); });
  }

  sync() {
    const v = this.s.v;
    this.el.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.q === v.quality)));
    for (const s of SLIDERS) {
      this.el.querySelector(`#st-${s.key}`).value = v[s.key];
      this.el.querySelector(`[data-v="${s.key}"]`).textContent = s.fmt(v[s.key]);
    }
  }

  open() { this.sync(); this.el.hidden = false; this.el.querySelector('[data-act="back"]').focus(); }
  close() { this.el.hidden = true; }
}
