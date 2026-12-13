/** Thin wrapper around socket.io-client. The library is loaded only when someone opens multiplayer. */
export class Network {
  constructor() { this.socket = null; this.id = null; this.h = {}; }

  get connected() { return !!this.socket?.connected; }

  async connect(url) {
    const { io } = await import('socket.io-client');
    this.disconnect();
    return new Promise((resolve, reject) => {
      const s = io(url, { transports: ['websocket', 'polling'], reconnection: false, timeout: 60000 });
      const fail = () => { clearTimeout(t); s.disconnect(); reject(new Error('Could not reach the server. Check the address.')); };
      const t = setTimeout(fail, 60000);
      s.on('connect', () => {
        clearTimeout(t);
        this.socket = s;
        for (const ev of ['snap', 'join', 'leave', 'chat']) s.on(ev, d => this.h[ev]?.(d));
        s.on('disconnect', () => this.h.disconnect?.());
        resolve();
      });
      s.on('connect_error', fail);
    });
  }

  /** Register a handler for snap, join, leave, chat or disconnect. */
  on(ev, fn) { this.h[ev] = fn; return this; }

  request(ev, data = {}) {
    return new Promise(res => {
      if (!this.connected) return res({ ok: false, error: 'Not connected.' });
      this.socket.timeout(8000).emit(ev, data, (err, r) => res(err ? { ok: false, error: 'The server did not respond.' } : r));
    });
  }
  list() { return this.request('list'); }
  async join(room, name, aircraft) { const r = await this.request('join', { room, name, aircraft }); if (r.ok) this.id = r.id; return r; }
  async createPrivate(name, aircraft) { const r = await this.request('create', { name, aircraft }); if (r.ok) this.id = r.id; return r; }

  sendState(s) { this.socket?.volatile.emit('state', s); }
  sendChat(text) { this.socket?.emit('chat', { text }); }

  disconnect() { this.socket?.disconnect(); this.socket = null; this.id = null; this.h = {}; }
}
