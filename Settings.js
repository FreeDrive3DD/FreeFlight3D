import { QUALITY_PRESETS, STORAGE_KEYS } from '../config.js';
import { load, save } from '../utils/storage.js';

const DEFAULTS = { quality: 'high', distance: 4, volume: 0.7, mouse: 1, control: 1, camera: 1 };

/** Player settings, saved in the browser. distance is the terrain radius in 2 km chunks. */
export class Settings {
  constructor() {
    let saved = {};
    try { saved = JSON.parse(load(STORAGE_KEYS.settings, '{}')); } catch { /* ignore corrupt data */ }
    this.v = { ...DEFAULTS, ...saved };
    if (!QUALITY_PRESETS[this.v.quality]) this.v.quality = DEFAULTS.quality;
    this.listeners = new Set();
  }

  set(key, value) {
    this.v[key] = value;
    if (key === 'quality') this.v.distance = QUALITY_PRESETS[value].radius;   // each preset picks a render distance
    save(STORAGE_KEYS.settings, JSON.stringify(this.v));
    this.listeners.forEach(f => f(this.v, key));
  }

  /** Calls fn(settings, changedKey) now (key null) and after every change. */
  onChange(fn) { this.listeners.add(fn); fn(this.v, null); }
}
