import { TAGLINE, NAME_RULES, STORAGE_KEYS } from '../config.js';
import { validateName, captainName } from '../utils/names.js';
import { load, save } from '../utils/storage.js';

// Items without a working screen yet are shown disabled and labelled, never as live buttons.
const ITEMS = [
  { go: 'name', mode: 'solo', label: 'Play' },
  { go: 'name', mode: 'mp', label: 'Multiplayer' },
  { go: 'settings', label: 'Settings' },
  { go: 'controls', label: 'Controls' },
  { go: 'credits', label: 'Credits' },
];

// Documented now, wired up in the flight-controls stage.
const CONTROLS = [
  ['W / Up', 'Nose down'],
  ['S / Down', 'Nose up'],
  ['A D / Left Right', 'Roll (release to level)'],
  ['Q + A / Q + D', 'Barrel roll left / right'],
  ['Shift / Ctrl', 'Throttle up / down'],
  ['U', 'Takeoff and landing assist'],
  ['O', 'Landing gear'],
  ['V', 'Cycle camera'],
  ['Mouse', 'Hold left button to steer, right button to look'],
  ['Enter', 'Chat (multiplayer)'],
  ['M', 'Mute sound'],
  ['T', 'Skip ahead 3 hours'],
  ['G', 'Change weather'],
  ['Esc', 'Pause menu'],
];

export class Menu {
  constructor(root, { onStart, onSettings }) {
    this.root = root;
    this.onStart = onStart;
    this.mode = 'solo';
    this.onSettings = onSettings;
    root.innerHTML = `
      <main class="menu">
        <header>
          <h1 class="title">FREEFLIGHT3D</h1>
          <p class="tagline">${TAGLINE}</p>
        </header>

        <section data-panel="main">
          <ul class="items">
            ${ITEMS.map(i => i.soon
              ? `<li><button class="item" data-go="${i.go}" aria-disabled="true">${i.label}<small>${i.soon}</small></button></li>`
              : `<li><button class="item" data-go="${i.go}" data-mode="${i.mode ?? ''}">${i.label}</button></li>`).join('')}
          </ul>
        </section>

        <form data-panel="name" novalidate hidden>
          <h2>Choose your pilot name</h2>
          <label for="pilot">Pilot name</label>
          <input id="pilot" maxlength="${NAME_RULES.max}" autocomplete="off" spellcheck="false" />
          <p class="callsign" data-callsign aria-live="polite"></p>
          <p class="error" data-error role="alert"></p>
          <div class="row">
            <button type="button" class="ghost" data-go="main">Back</button>
            <button type="submit" class="primary">Continue</button>
          </div>
        </form>

        <section data-panel="controls" hidden>
          <h2>Controls</h2>
          <dl class="keys">${CONTROLS.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
          <p class="note">Take off at 120 knots. Shift and Ctrl for throttle are an addition to the base controls.</p>
          <div class="row"><button class="ghost" data-go="main">Back</button></div>
        </section>

        <section data-panel="credits" hidden>
          <h2>Credits</h2>
          <p>Rendering by Three.js. Built with Vite. Multiplayer will use Socket.IO.</p>
          <p>Aircraft are built in code from basic geometry with real fighter proportions. They are not scanned models.</p>
          <div class="row"><button class="ghost" data-go="main">Back</button></div>
        </section>

        <section data-panel="notice" hidden>
          <h2 data-notice-title></h2>
          <p data-notice-body></p>
          <div class="row"><button class="ghost" data-go="main">Back to menu</button></div>
        </section>
      </main>`;

    this.panels = [...root.querySelectorAll('[data-panel]')];
    this.form = root.querySelector('form');
    this.input = root.querySelector('#pilot');
    this.callsign = root.querySelector('[data-callsign]');
    this.error = root.querySelector('[data-error]');

    this.input.value = load(STORAGE_KEYS.pilotName);
    this.input.addEventListener('input', () => this.updateCallsign());
    this.form.addEventListener('submit', e => { e.preventDefault(); this.submitName(); });
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-go]');
      if (b && b.getAttribute('aria-disabled') !== 'true') { if (b.dataset.go === 'settings') return this.onSettings?.(); if (b.dataset.mode) this.mode = b.dataset.mode; this.show(b.dataset.go); }
    });
    window.addEventListener('keydown', e => { if (e.key === 'Escape' && !this.hidden) this.show('main'); });

    this.updateCallsign();
    this.show('main');
  }

  setVisible(v) {
    this.hidden = !v;
    this.root.querySelector('.menu').hidden = !v;
  }

  show(id) {
    for (const p of this.panels) p.hidden = p.dataset.panel !== id;
    const panel = this.panels.find(p => p.dataset.panel === id);
    (id === 'name' ? this.input : panel.querySelector('button:not([aria-disabled="true"])'))?.focus();
  }

  updateCallsign() {
    const name = this.input.value.trim();
    this.callsign.textContent = name ? captainName(name) : '';
    this.error.textContent = '';
  }

  submitName() {
    const result = validateName(this.input.value);
    if (!result.ok) { this.error.textContent = result.error; return; }
    save(STORAGE_KEYS.pilotName, result.name);
    this.onStart(result.name, this.mode);
  }

  notify(title, body) {
    this.root.querySelector('[data-notice-title]').textContent = title;
    this.root.querySelector('[data-notice-body]').textContent = body;
    this.show('notice');
  }
}
