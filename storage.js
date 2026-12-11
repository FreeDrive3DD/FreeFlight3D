// localStorage can throw (private mode, blocked storage), so every access is guarded.
export function load(key, fallback = '') {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable: name just isn't remembered */ }
}
