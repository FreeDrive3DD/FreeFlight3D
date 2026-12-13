import { SERVER_URL, STORAGE_KEYS } from '../config.js';
import { load, save } from '../utils/storage.js';

/** Server screen: connect to a server address, pick a public room, join with a private code, or create a private room. */
export class MultiplayerPanel {
  constructor(root, { net, onJoin, onBack }) {
    Object.assign(this, { net, onJoin, onBack, name: '', aircraft: '', timer: null });
    this.el = document.createElement('section');
    this.el.className = 'select';
    this.el.hidden = true;
    this.el.innerHTML = `
      <h2>Multiplayer</h2>
      <label for="mp-url">Server address</label>
      <div class="row"><input id="mp-url" placeholder="https://your-server.example.com" spellcheck="false" /><button class="ghost" data-act="connect">Connect</button></div>
      <p class="status" data-status aria-live="polite"></p>
      <div class="rooms" data-rooms></div>
      <label for="mp-code">Private room code</label>
      <div class="row"><input id="mp-code" maxlength="5" inputmode="numeric" placeholder="12345" /><button class="ghost" data-act="code">Join</button></div>
      <div class="row">
        <button class="ghost" data-act="back">Back</button>
        <button class="ghost" data-act="create">Create private room</button>
        <button class="ghost" data-act="refresh">Refresh</button>
      </div>`;
    root.appendChild(this.el);
    this.q = s => this.el.querySelector(s);

    this.el.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.room) return this.join(b.dataset.room);
      ({
        connect: () => this.connect(), refresh: () => this.refresh(), back: () => this.back(),
        code: () => this.join(this.q('#mp-code').value.trim()),
        create: () => this.create(),
      })[b.dataset.act]?.();
    });
    window.addEventListener('keydown', e => { if (!this.el.hidden && e.key === 'Escape' && e.target.tagName !== 'INPUT') this.back(); });
  }

  say(msg) { this.q('[data-status]').textContent = msg; }

  open(name, aircraft) {
    Object.assign(this, { name, aircraft });
    this.el.hidden = false;
    this.q('#mp-url').value = load(STORAGE_KEYS.server, SERVER_URL);
    this.q('[data-rooms]').textContent = '';
    this.timer = setInterval(() => { if (this.net.connected) this.refresh(); }, 5000);
    if (this.q('#mp-url').value) this.connect();
    else this.say('Multiplayer needs a game server. Enter its address above. server/README.md explains how to host one.');
  }

  close() { this.el.hidden = true; clearInterval(this.timer); }
  back() { this.close(); this.net.disconnect(); this.onBack(); }

  async connect() {
    const url = this.q('#mp-url').value.trim();
    if (!url) return this.say('No server address set.');
    save(STORAGE_KEYS.server, url);
    this.say('Connecting. A free host can take up to a minute to wake up.');
    try { await this.net.connect(url); await this.refresh(); }
    catch (e) { this.say(e.message); this.q('[data-rooms]').textContent = ''; }
  }

  async refresh() {
    if (!this.net.connected) return;
    const r = await this.net.list();
    if (!r.ok) return this.say(r.error);
    this.say('Connected. Pick a server.');
    const box = this.q('[data-rooms]');
    box.textContent = '';
    for (const room of r.rooms) {
      const b = document.createElement('button');
      b.className = 'ghost';
      b.dataset.room = room.id;
      b.disabled = room.count >= room.max;
      b.textContent = `${room.name}   ${room.count}/${room.max} players`;
      box.append(b);
    }
  }

  async join(room) {
    if (!room) return this.say('Enter a room code.');
    this.finish(await this.net.join(room, this.name, this.aircraft));
  }
  async create() { this.finish(await this.net.createPrivate(this.name, this.aircraft)); }

  finish(res) {
    if (!res.ok) return this.say(res.error);
    this.close();
    this.onJoin(res);
  }
}
