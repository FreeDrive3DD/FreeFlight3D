export class Room {
  constructor(id, name, max, code = null) {
    this.id = id; this.name = name; this.max = max; this.code = code;   // code is set for private rooms
    this.players = new Map();
  }
  get count() { return this.players.size; }
  freeSlot() {
    const used = new Set([...this.players.values()].map(p => p.slot));
    let s = 0;
    while (used.has(s)) s++;
    return s;
  }
  info() { return { id: this.id, name: this.name, count: this.count, max: this.max }; }
  snapshot() {
    return { t: Date.now(), players: [...this.players.values()].filter(p => p.state).map(p => ({ id: p.id, ...p.state })) };
  }
}

export class RoomManager {
  constructor() {
    this.rooms = new Map();
    for (let i = 1; i <= 3; i++) this.rooms.set(`pub${i}`, new Room(`pub${i}`, `Public ${i}`, 16));   // always open
  }
  list() { return [...this.rooms.values()].filter(r => !r.code).map(r => r.info()); }
  get(id) { return this.rooms.get(String(id)); }
  createPrivate() {
    let code;
    do code = String(10000 + Math.floor(Math.random() * 90000)); while (this.rooms.has(code));
    const room = new Room(code, `Private ${code}`, 8, code);
    this.rooms.set(code, room);
    return room;
  }
  prune(room) { if (room.code && room.count === 0) this.rooms.delete(room.id); }   // empty private rooms disappear
}
