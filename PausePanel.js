/** Pause menu. Offline the world freezes; online it keeps running (you can't pause other players). */
export class PausePanel {
  constructor(root, { onResume, onSettings, onExit }) {
    this.onResume = onResume;
    this.el = document.createElement('section');
    this.el.className = 'select';
    this.el.hidden = true;
    this.el.innerHTML = `
      <h2>Paused</h2>
      <p class="note" data-note></p>
      <div class="row">
        <button class="primary" data-act="resume">Resume</button>
        <button class="ghost" data-act="settings">Settings</button>
        <button class="ghost" data-act="exit">Exit to menu</button>
      </div>`;
    root.appendChild(this.el);
    const acts = { resume: onResume, settings: onSettings, exit: onExit };
    this.el.addEventListener('click', e => acts[e.target.closest('button')?.dataset.act]?.());
    window.addEventListener('keydown', e => { if (!this.el.hidden && e.key === 'Escape') this.onResume(); });
  }

  open(online) {
    this.el.querySelector('[data-note]').textContent = online ? 'You are online, so the world keeps running while this menu is open.' : '';
    this.el.hidden = false;
    this.el.querySelector('[data-act="resume"]').focus();
  }
  close() { this.el.hidden = true; }
}
