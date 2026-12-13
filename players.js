// Validation for everything a client sends. The server never trusts a client.
export const AIRCRAFT = new Set(['f16', 'f22', 'f35']);
export const WORLD_HALF = 45000;   // metres from the map centre
export const MAX_KT = 1600;        // a little above the game's 1,500 kt limit
const KT = 0.514444;

const num = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi;
const vec = (a, n, lo, hi) => Array.isArray(a) && a.length === n && a.every(v => num(v, lo, hi));

/** Same rules as the game: 2-16 letters, numbers, spaces, hyphens or underscores. Returns null if invalid. */
export function cleanName(raw) {
  const n = String(raw ?? '').trim().replace(/\s+/g, ' ');
  return /^[A-Za-z0-9 _-]{2,16}$/.test(n) ? n : null;
}

export function cleanText(raw) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120);
}

/** Returns a cleaned state { p, q, kt, g, th } or null if anything is missing, out of range or not a number. */
export function parseState(s) {
  if (!s || typeof s !== 'object') return null;
  const { p, q, kt, g, th } = s;
  if (!vec(p, 3, -1e5, 1e5) || Math.abs(p[0]) > WORLD_HALF || Math.abs(p[2]) > WORLD_HALF || p[1] < -50 || p[1] > 30000) return null;
  if (!vec(q, 4, -1.01, 1.01) || !num(kt, 0, MAX_KT) || !num(th, 0, 1) || (g !== 0 && g !== 1)) return null;
  return { p: p.map(v => Math.round(v * 10) / 10), q: q.map(v => Math.round(v * 1e4) / 1e4), kt: Math.round(kt), g, th: Math.round(th * 100) / 100 };
}

/** True if the aircraft moved further than the top speed allows since its last accepted update (teleporting). */
export function tooFast(prev, next, dtMs) {
  const dt = Math.max(dtMs, 20) / 1000;
  const d = Math.hypot(next.p[0] - prev.p[0], next.p[1] - prev.p[1], next.p[2] - prev.p[2]);
  return d > MAX_KT * KT * dt * 1.5 + 50;
}
