import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { RoomManager } from './rooms.js';
import { AIRCRAFT, cleanName, cleanText, parseState, tooFast } from './players.js';

const PORT = Number(process.env.PORT) || 3001;
const ORIGIN = process.env.ALLOWED_ORIGIN || '*';   // set to your site, e.g. https://name.github.io
const MAX_CONNECTIONS = 200;

const http = createServer((req, res) => {
  if (req.url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('ok'); }
  else { res.writeHead(404); res.end(); }
});
const io = new Server(http, {
  cors: { origin: ORIGIN === '*' ? '*' : ORIGIN.split(',').map(s => s.trim()) },
  maxHttpBufferSize: 4096,
});
const rooms = new RoomManager();
const ack = (cb, data) => { if (typeof cb === 'function') cb(data); };

io.on('connection', socket => {
  if (io.engine.clientsCount > MAX_CONNECTIONS) { socket.disconnect(true); return; }
  let me = null, room = null, stateCount = 0, chatAt = 0, strikes = 0, tick = 0;
  const timer = setInterval(() => { stateCount = 0; if (strikes > 0 && ++tick % 5 === 0) strikes--; }, 1000);

  const enter = (r, data, cb) => {
    if (me) return ack(cb, { ok: false, error: 'Already in a room.' });
    const name = cleanName(data?.name);
    if (!name) return ack(cb, { ok: false, error: 'Invalid pilot name.' });
    if (!AIRCRAFT.has(data?.aircraft)) return ack(cb, { ok: false, error: 'Unknown aircraft.' });
    if (!r) return ack(cb, { ok: false, error: 'Room not found. Check the code.' });
    if (r.count >= r.max) return ack(cb, { ok: false, error: 'That room is full.' });

    me = { id: socket.id, name, aircraft: data.aircraft, slot: r.freeSlot(), state: null, last: 0 };
    room = r;
    const others = [...r.players.values()].map(p => ({ id: p.id, name: p.name, aircraft: p.aircraft }));
    r.players.set(me.id, me);
    socket.join(r.id);
    socket.to(r.id).emit('join', { id: me.id, name, aircraft: me.aircraft });
    ack(cb, { ok: true, id: me.id, slot: me.slot, room: { id: r.id, name: r.name, code: r.code, max: r.max }, players: others });
  };

  socket.on('list', (_d, cb) => ack(cb, { ok: true, rooms: rooms.list() }));
  socket.on('join', (d, cb) => enter(rooms.get(d?.room), d, cb));
  socket.on('create', (d, cb) => {
    if (me) return ack(cb, { ok: false, error: 'Already in a room.' });
    const r = rooms.createPrivate();
    enter(r, d, res => { if (!res.ok) rooms.prune(r); ack(cb, res); });
  });

  socket.on('state', d => {
    if (!me || ++stateCount > 30) return;           // at most 30 updates per second
    const s = parseState(d), now = Date.now();
    if (!s) return;
    if (me.state && tooFast(me.state, s, now - me.last)) { if (++strikes > 8) socket.disconnect(true); return; }
    me.state = s; me.last = now;
  });

  socket.on('chat', d => {
    if (!me) return;
    const now = Date.now(), text = cleanText(d?.text);
    if (!text || now - chatAt < 1000) return;        // one message per second
    chatAt = now;
    io.to(room.id).emit('chat', { name: me.name, text });
  });

  socket.on('disconnect', () => {
    clearInterval(timer);
    if (!me) return;
    room.players.delete(me.id);
    io.to(room.id).emit('leave', { id: me.id });
    rooms.prune(room);
  });
});

// Broadcast every room's aircraft positions 10 times a second.
setInterval(() => {
  for (const r of rooms.rooms.values()) if (r.count > 1) io.volatile.to(r.id).emit('snap', r.snapshot());
}, 100);

http.listen(PORT, () => console.log(`FreeFlight3D server listening on port ${PORT}`));
