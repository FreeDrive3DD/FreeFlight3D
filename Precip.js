import * as THREE from 'three';
import { cloudPuff } from '../utils/textures.js';

const N = 3000, BX = 160, BY = 120;
const wrap = (v, size) => ((v + size / 2) % size + size) % size - size / 2;

/** Rain streaks and snow flakes in a box around the camera. Particles move against the aircraft's velocity, so speed shows in the streaks. */
export class Precip {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { this.p[i * 3] = (Math.random() - 0.5) * BX; this.p[i * 3 + 1] = (Math.random() - 0.5) * BY; this.p[i * 3 + 2] = (Math.random() - 0.5) * BX; }

    this.rainPos = new Float32Array(N * 6);
    this.rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3)),
      new THREE.LineBasicMaterial({ color: 0xaec6e0, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
    this.snowPos = new Float32Array(N * 3);
    this.snow = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3)),
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.9, map: cloudPuff(), transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    for (const o of [this.rain, this.snow]) { o.frustumCulled = false; this.group.add(o); }
    this.t = 0;
    this.density = 1;   // set from graphics quality
  }

  update(dt, cam, vel, rainI, snowI) {
    const on = rainI > 0.02 || snowI > 0.02;
    this.group.visible = on;
    if (!on) return;
    this.t += dt;
    this.group.position.copy(cam.position);
    const rainN = Math.floor(N * this.density * rainI), snowN = Math.floor(N * this.density * snowI), n = Math.max(rainN, snowN);
    const fall = rainI >= snowI ? -32 : -3, p = this.p;
    const rx = -vel.x, ry = fall - vel.y, rz = -vel.z;
    const len = Math.min(0.02, 8 / Math.max(Math.hypot(rx, ry, rz), 1));

    for (let i = 0; i < n; i++) {
      const k = i * 3;
      p[k] = wrap(p[k] + rx * dt + (snowI > rainI ? Math.sin(this.t + i) * 0.5 * dt : 0), BX);
      p[k + 1] = wrap(p[k + 1] + ry * dt, BY);
      p[k + 2] = wrap(p[k + 2] + rz * dt, BX);
      if (i < rainN) {
        const r = i * 6;
        this.rainPos[r] = p[k]; this.rainPos[r + 1] = p[k + 1]; this.rainPos[r + 2] = p[k + 2];
        this.rainPos[r + 3] = p[k] - rx * len; this.rainPos[r + 4] = p[k + 1] - ry * len; this.rainPos[r + 5] = p[k + 2] - rz * len;
      }
      if (i < snowN) { this.snowPos[k] = p[k]; this.snowPos[k + 1] = p[k + 1]; this.snowPos[k + 2] = p[k + 2]; }
    }
    this.rain.visible = rainN > 0; this.snow.visible = snowN > 0;
    this.rain.geometry.setDrawRange(0, rainN * 2); this.snow.geometry.setDrawRange(0, snowN);
    this.rain.geometry.attributes.position.needsUpdate = true; this.snow.geometry.attributes.position.needsUpdate = true;
    this.rain.material.opacity = 0.15 + 0.3 * rainI;
  }
}
