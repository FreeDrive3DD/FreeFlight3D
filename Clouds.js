import * as THREE from 'three';
import { cloudPuff } from '../utils/textures.js';

// Cloud formations. scattered = fair-weather cumulus, layered = low stratus sheet,
// storm = towering cumulonimbus, wispy = high thin cirrus.
const KINDS = {
  scattered: { alt: [90, 350], dist: [500, 3100], size: [120, 380], flat: 0.55, op: [0.55, 0.85], dark: 0 },
  layered:   { alt: [600, 900], dist: [300, 6000], size: [500, 900], flat: 0.25, op: [0.45, 0.7], dark: 0.35 },
  storm:     { alt: [150, 400], dist: [400, 4500], size: [220, 520], flat: 0.7, op: [0.7, 0.9], dark: 0.7, tower: 1100 },
  wispy:     { alt: [1800, 2600], dist: [500, 8000], size: [600, 1200], flat: 0.12, op: [0.18, 0.3], dark: 0 },
};

/** Billboard clouds sharing six materials, so lighting and fading cost almost nothing per frame. */
export function createClouds({ kind = 'scattered', count = 28, seed = 7 } = {}) {
  const k = KINDS[kind], map = cloudPuff(), group = new THREE.Group();
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const between = r => r[0] + (r[1] - r[0]) * rnd();

  const mats = Array.from({ length: 6 }, (_, i) => {
    const t = i / 5, base = new THREE.Color(0xb4c2d6).lerp(new THREE.Color(0xffd9bf), t).lerp(new THREE.Color(0x3c4046), k.dark);
    const op = k.op[0] + (k.op[1] - k.op[0]) * t;
    return { m: new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, color: base.clone(), opacity: op }), base, op };
  });

  for (let i = 0; i < count; i++) {
    const ang = rnd() * Math.PI * 2, dist = between(k.dist), bx = Math.cos(ang) * dist, bz = Math.sin(ang) * dist, by = between(k.alt);
    const puffs = 7 + Math.floor(rnd() * 7), w = between(k.size);
    for (let j = 0; j < puffs; j++) {
      const sp = new THREE.Sprite(mats[Math.floor(rnd() * 6)].m);
      const up = k.tower ? (j / puffs) * k.tower * (0.5 + rnd() * 0.5) : (rnd() - 0.4) * w * 0.45;
      sp.position.set(bx + (rnd() - 0.5) * w * 2.2, by + up, bz + (rnd() - 0.5) * w * 1.2);
      const sc = w * (0.6 + rnd() * 0.9) * (k.tower ? 1 - 0.3 * (j / puffs) : 1);
      sp.scale.set(sc, sc * k.flat, 1);
      group.add(sp);
    }
  }
  return {
    group, fade: 1,
    setLight(color, mul) { for (const { m, base, op } of mats) { m.color.copy(base).multiply(color); m.opacity = op * mul; } },
    dispose() { mats.forEach(({ m }) => m.dispose()); map.dispose(); },
  };
}
