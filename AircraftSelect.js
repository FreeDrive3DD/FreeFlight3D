import { AIRCRAFT } from '../aircraft/specs.js';

export class AircraftSelect {
  constructor(root, { onPreview, onGear, onSelect, onBack }) {
    this.cb = { onPreview, onGear, onSelect, onBack };
    this.index = 0;
    this.gearDown = true;

    this.el = document.createElement('section');
    this.el.className = 'select';
    this.el.hidden = true;
    this.el.innerHTML = `
      <h2>Choose your aircraft</h2>
      <div class="pager">
        <button class="ghost" data-act="prev">Previous</button>
        <span data-count></span>
        <button class="ghost" data-act="next">Next</button>
      </div>
      <h3 data-name></h3>
      <p class="role" data-role></p>
      <p data-blurb></p>
      <div class="stats" data-stats></div>
      <p class="note" data-dims></p>
      <div class="row">
        <button class="ghost" data-act="back">Back</button>
        <button class="ghost" data-act="gear" aria-pressed="true">Landing gear: down</button>
        <button class="primary" data-act="select">Select aircraft</button>
      </div>
      <p class="note">Left and Right arrows switch aircraft. O toggles the gear. Ratings are game balance, not real performance.</p>`;
    root.appendChild(this.el);

    this.q = s => this.el.querySelector(s);
    this.el.addEventListener('click', e => {
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act === 'prev') this.step(-1);
      else if (act === 'next') this.step(1);
      else if (act === 'gear') this.toggleGear();
      else if (act === 'back') this.cb.onBack();
      else if (act === 'select') this.cb.onSelect(AIRCRAFT[this.index].id);
    });
    window.addEventListener('keydown', e => {
      if (this.el.hidden) return;
      if (e.key === 'ArrowLeft') this.step(-1);
      else if (e.key === 'ArrowRight') this.step(1);
      else if (e.key === 'o' || e.key === 'O') this.toggleGear();
      else if (e.key === 'Escape') this.cb.onBack();
    });
  }

  open() {
    this.el.hidden = false;
    this.cb.onGear(this.gearDown);
    this.render();
    this.q('[data-act="select"]').focus();
  }

  close() { this.el.hidden = true; }

  step(d) {
    this.index = (this.index + d + AIRCRAFT.length) % AIRCRAFT.length;
    this.render();
  }

  toggleGear() {
    this.gearDown = !this.gearDown;
    const b = this.q('[data-act="gear"]');
    b.textContent = `Landing gear: ${this.gearDown ? 'down' : 'up'}`;
    b.setAttribute('aria-pressed', String(this.gearDown));
    this.cb.onGear(this.gearDown);
  }

  render() {
    const a = AIRCRAFT[this.index];
    this.q('[data-count]').textContent = `${this.index + 1} of ${AIRCRAFT.length}`;
    this.q('[data-name]').textContent = a.name;
    this.q('[data-role]').textContent = a.role;
    this.q('[data-blurb]').textContent = a.blurb;
    this.q('[data-dims]').textContent = `Length ${a.length} m, wingspan ${a.span} m`;
    this.q('[data-stats]').innerHTML = Object.entries(a.ratings)
      .map(([k, v]) => `<div class="stat"><span>${k}</span><div class="bar"><i style="width:${v * 10}%"></i></div></div>`).join('');
    this.cb.onPreview(a.id);
  }
}
