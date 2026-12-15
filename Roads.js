import * as THREE from 'three';
import { ROADS, roadPoint, groundAt } from './WorldGen.js';
import { roadTexture } from '../utils/textures.js';

const WIDTH = 14, STEP = 40, PER_SEG = 50;   // road width, sample spacing and samples per mesh (2 km)

/** Highways between the airports, laid on the terrain in 2 km pieces. Only pieces near the player are drawn. */
export class Roads {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const tex = roadTexture();
    this.mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    this.segs = [];
    this.timer = 0;
    ROADS.forEach(r => this.build(r));
  }

  build(r) {
    const pts = [];
    for (let s = r.start; s <= r.end; s += STEP) pts.push(roadPoint(r, s));
    for (let a = 0; a < pts.length - 1; a += PER_SEG) {
      const seg = pts.slice(a, Math.min(pts.length, a + PER_SEG + 1));
      if (seg.length < 2) continue;
      const pos = [], uv = [], idx = [];
      seg.forEach(([x, z], i) => {
        const [px, pz] = seg[Math.max(0, i - 1)], [nx, nz] = seg[Math.min(seg.length - 1, i + 1)];
        let tx = nx - px, tz = nz - pz;
        const l = Math.hypot(tx, tz) || 1;
        tx /= l; tz /= l;
        const lx = x - tz * WIDTH / 2, lz = z + tx * WIDTH / 2, rx = x + tz * WIDTH / 2, rz = z - tx * WIDTH / 2;
        pos.push(lx, groundAt(lx, lz) + 1.2, lz, rx, groundAt(rx, rz) + 1.2, rz);   // each edge follows the ground
        const v = (a + i) * STEP / 32;
        uv.push(0, v, 1, v);
        if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, this.mat);
      mesh.receiveShadow = true;
      mesh.userData.c = seg[seg.length >> 1];
      this.group.add(mesh);
      this.segs.push(mesh);
    }
  }

  /** Show only the pieces inside the terrain's draw distance (radius in metres). */
  update(dt, pos, radius) {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    for (const m of this.segs) m.visible = Math.hypot(m.userData.c[0] - pos.x, m.userData.c[1] - pos.z) < radius + 1500;
  }
}
