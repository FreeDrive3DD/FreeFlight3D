import * as THREE from 'three';
import { createAircraft } from '../aircraft/AircraftModel.js';
import { captainName } from '../utils/names.js';

const DELAY = 150;   // ms. Other aircraft are drawn slightly in the past so there are always two positions to blend between.
const _p = new THREE.Vector3(), _p2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();

/** Other players' aircraft: smooth interpolation between network snapshots, plus a name tag above each. */
export class RemotePlayers {
  constructor(scene, uiRoot) {
    this.scene = scene;
    this.players = new Map();
    this.layer = document.createElement('div');
    this.layer.className = 'nametags';
    uiRoot.appendChild(this.layer);
  }

  get count() { return this.players.size; }

  add({ id, name, aircraft }) {
    if (this.players.has(id)) return;
    const model = createAircraft(aircraft);
    model.setGear(true, true);
    this.scene.add(model.group);
    const tag = document.createElement('div');
    tag.className = 'nametag';
    tag.textContent = captainName(name);
    this.layer.appendChild(tag);
    this.players.set(id, { model, tag, name, samples: [] });
  }

  remove(id) {
    const p = this.players.get(id);
    if (!p) return null;
    this.scene.remove(p.model.group);
    p.model.dispose();
    p.tag.remove();
    this.players.delete(id);
    return p.name;
  }

  snap(data, selfId) {
    const now = performance.now();
    for (const s of data.players) {
      const p = s.id !== selfId && this.players.get(s.id);
      if (!p) continue;
      p.samples.push({ t: now, p: s.p, q: s.q, th: s.th, g: s.g });
      if (p.samples.length > 20) p.samples.shift();
    }
  }

  update(dt, t, camera) {
    const rt = performance.now() - DELAY, w = window.innerWidth, h = window.innerHeight;
    for (const p of this.players.values()) {
      const S = p.samples;
      if (!S.length) { p.model.group.visible = false; p.tag.style.display = 'none'; continue; }
      let j = 0;
      while (j < S.length && S[j].t <= rt) j++;
      const a = S[Math.max(0, j - 1)], b = S[Math.min(S.length - 1, j)];
      const f = b.t > a.t ? THREE.MathUtils.clamp((rt - a.t) / (b.t - a.t), 0, 1) : 0;
      _p.set(...a.p).lerp(_p2.set(...b.p), f);
      _q.set(...a.q).slerp(_q2.set(...b.q), f);

      const m = p.model;
      m.group.visible = true;
      m.group.position.copy(_p);
      m.group.quaternion.copy(_q);
      m.setGear(a.g === 1);
      m.update(dt, t, { throttle: a.th, pitch: 0, roll: 0, yaw: 0 });

      _v.copy(_p); _v.y += m.radius * 0.6;
      const dist = camera.position.distanceTo(_p);
      _v.project(camera);
      const show = _v.z < 1 && dist < 9000;
      p.tag.style.display = show ? 'block' : 'none';
      if (show) {
        p.tag.style.transform = `translate(${(_v.x * 0.5 + 0.5) * w}px, ${(-_v.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
        p.tag.style.opacity = String(THREE.MathUtils.clamp(1.4 - dist / 7000, 0.35, 1));
      }
    }
  }

  dispose() {
    for (const id of [...this.players.keys()]) this.remove(id);
    this.layer.remove();
  }
}
