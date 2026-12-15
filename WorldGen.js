import { AIRPORTS } from '../config.js';

/**
 * Deterministic world: an 80 km map of Voronoi biome regions (edges warped by noise) ringed by ocean.
 * Everything that needs the ground (terrain meshes, flight collision, the mini-map later) calls sample().
 */
export const BIOMES = ['desert', 'tundra', 'plains', 'forest', 'lake', 'city', 'ocean'];

const hash = (x, z) => {
  let h = (Math.imul(x, 374761393) + Math.imul(z, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export const rand = hash;
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function noise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const fx = smoothstep(0, 1, x - xi), fz = smoothstep(0, 1, z - zi);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
export function fbm(x, z, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise(x * f + i * 17.3, z * f - i * 9.1); f *= 2; a *= 0.5; }
  return s;   // roughly 0.15 to 0.85, mean 0.48
}
export const rng = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// [km east, km south, biome]. Each biome appears at least twice so it is easy to find.
const SITES = [
  [0, 0, 'plains'], [-24, -1, 'plains'], [22, 22, 'plains'],
  [-14, -9, 'forest'], [-22, -26, 'forest'], [8, -13, 'forest'],
  [17, -6, 'desert'], [30, -22, 'desert'], [30, 6, 'desert'],
  [2, -24, 'tundra'], [-10, -36, 'tundra'], [-30, -12, 'tundra'],
  [-6, 14, 'lake'], [-16, 6, 'lake'],
  [12, 12, 'city'], [-20, 24, 'city'],
  [-30, 20, 'ocean'], [26, 34, 'ocean'], [-4, 38, 'ocean'],
].map(([x, z, b]) => ({ x: x * 1000, z: z * 1000, b: BIOMES.indexOf(b), d: 0 }));
const LAKES = SITES.filter(s => s.b === 4);

// base height, amplitude, noise wavelength (m) per biome
const PARAMS = [[45, 55, 1800], [300, 420, 2500], [35, 30, 3500], [90, 110, 2800], [22, 25, 2600], [22, 6, 4000], [-55, 30, 3000]];

const W = new Float32Array(7);
/** Fills out.h (metres, sea level 0), out.biome (index), out.pad (0-1 airport flattening), out.w (7 biome weights). */
export function sample(x, z, out) {
  const wx = x + (fbm(x / 6000, z / 6000, 3) - 0.5) * 5000;
  const wz = z + (fbm(x / 6000 + 31, z / 6000 + 7, 3) - 0.5) * 5000;
  let dmin = Infinity;
  for (const s of SITES) { s.d = Math.hypot(wx - s.x, wz - s.z); if (s.d < dmin) dmin = s.d; }
  W.fill(0);
  for (const s of SITES) W[s.b] += Math.exp(-(s.d - dmin) / 2500);
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += W[i];
  const edge = smoothstep(34000, 40000, Math.hypot(x, z));
  for (let i = 0; i < 7; i++) out.w[i] = (W[i] / sum) * (1 - edge);
  out.w[6] += edge;

  let h = 0, best = 0;
  for (let i = 0; i < 7; i++) {
    const w = out.w[i];
    if (w < 0.004) continue;
    if (w > out.w[best]) best = i;
    const [base, amp, wl] = PARAMS[i];
    let hi = base + amp * (fbm(x / wl, z / wl, 4) - 0.48) * 2;
    if (i === 6) hi += Math.max(0, fbm(x / 2200 + 50, z / 2200 + 20, 3) - 0.6) * 900;   // islands
    h += w * hi;
  }
  for (const s of LAKES) h -= 62 * Math.exp(-(((x - s.x) / 2800) ** 2 + ((z - s.z) / 2800) ** 2));   // lake basins

  // Rivers: thin curving valleys where a slow noise field passes through its middle value.
  let river = 0;
  if (h > 3) {
    const rr = Math.abs(fbm(x / 5200 + 101, z / 5200 - 37, 3) - 0.48);
    river = (1 - smoothstep(0.004, 0.016, rr)) * smoothstep(3, 25, h) * (1 - 0.7 * out.w[0]) * (1 - out.w[6]) * (1 - 0.8 * out.w[1]);
    h -= 7 * river;
  }

  let pad = 0;
  for (const a of AIRPORTS) {
    const p = 1 - smoothstep(2000, 3600, Math.hypot(x - a.x, z - a.z));
    if (p > 0) { h += (a.elev - h) * p; if (p > pad) pad = p; }
  }
  out.h = h; out.biome = best; out.pad = pad; out.river = river * (1 - pad);
  return out;
}

const _o = { h: 0, biome: 0, pad: 0, w: new Float32Array(7) };
export const heightAt = (x, z) => sample(x, z, _o).h;
export const biomeAt = (x, z) => BIOMES[sample(x, z, _o).biome];
/** Solid surface for flight collision: terrain, or the sea surface at 0. */
export const groundAt = (x, z) => Math.max(0, heightAt(x, z));

// Roads: gently winding highways linking the airports. Roads.js builds the road meshes; trees and buildings keep clear of them.
const LINKS = [[0, 1], [0, 2], [0, 3], [0, 4], [4, 1]];
export const ROADS = LINKS.map(([i, j], k) => {
  const a = AIRPORTS[i], b = AIRPORTS[j], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
  return { ax: a.x, az: a.z, ux: dx / len, uz: dz / len, len, ph: k * 1.7, start: 1900, end: len - 1900 };
});
const bend = (r, s) => 250 * Math.sin(s / 1500 + r.ph) * Math.min(1, s / 3000, (r.len - s) / 3000);
/** World [x, z] of road r at distance s along its length. */
export const roadPoint = (r, s) => { const w = bend(r, s); return [r.ax + r.ux * s - r.uz * w, r.az + r.uz * s + r.ux * w]; };
/** Distance in metres from (x, z) to the nearest road. */
export function roadDist(x, z) {
  let best = Infinity;
  for (const r of ROADS) {
    const rx = x - r.ax, rz = z - r.az, s = rx * r.ux + rz * r.uz;
    if (s < r.start || s > r.end) continue;
    best = Math.min(best, Math.abs(-rx * r.uz + rz * r.ux - bend(r, s)));
  }
  return best;
}
