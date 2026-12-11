import * as THREE from 'three';
import { cloudPuff } from '../utils/textures.js';

/** Billboard cloud banks: clusters of soft puffs tinted between warm sunset and cool shadow. */
export function createClouds({ count = 28, seed = 7, warm = 0xffd9bf, cool = 0xb4c2d6 } = {}) {
  const map = cloudPuff(), group = new THREE.Group();
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const ang = rnd() * Math.PI * 2, dist = 500 + rnd() * 2600;
    const bx = Math.cos(ang) * dist, by = 90 + rnd() * 260, bz = Math.sin(ang) * dist;
    const puffs = 7 + Math.floor(rnd() * 7), w = 120 + rnd() * 260;
    for (let j = 0; j < puffs; j++) {
      const mat = new THREE.SpriteMaterial({
        map, transparent: true, depthWrite: false, opacity: 0.55 + rnd() * 0.3,
        color: new THREE.Color(cool).lerp(new THREE.Color(warm), rnd()),
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(bx + (rnd() - 0.5) * w * 2.2, by + (rnd() - 0.4) * w * 0.45, bz + (rnd() - 0.5) * w * 1.2);
      const sc = w * (0.6 + rnd() * 0.9);
      sp.scale.set(sc, sc * 0.55, 1);
      group.add(sp);
    }
  }
  return group;
}
