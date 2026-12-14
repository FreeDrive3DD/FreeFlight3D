import * as THREE from 'three';
import { cloudPuff } from '../utils/textures.js';

const SIZE = 900, LIFE = 28;   // trail points, and seconds before a point has faded away

/** Vapour trail: soft puffs left behind the engines that grow and fade over about 28 seconds. */
export class Contrail {
  constructor(scene) {
    this.scene = scene;
    this.pos = new Float32Array(SIZE * 3);
    this.age = new Float32Array(SIZE).fill(999);
    this.born = new Float32Array(SIZE).fill(-999);
    this.head = 0; this.t = 0; this.acc = 0;

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('age', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    this.map = cloudPuff();
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { map: { value: this.map }, scale: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `
        attribute float age; uniform float scale; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          vA = clamp(1.0 - age / ${LIFE}.0, 0.0, 1.0);
          gl_PointSize = vA > 0.0 ? min((4.0 + age * 1.5) * scale / max(-mv.z, 1.0), 200.0) : 0.0;
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 tint; varying float vA;
        void main() { gl_FragColor = vec4(tint, texture2D(map, gl_PointCoord).a * vA * 0.45); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  /** pts: world positions of the engines, n of them in use (0 = no new trail). tint: light colour on the trail. */
  update(dt, camera, renderer, pts, n, tint) {
    this.t += dt; this.acc += dt;
    if (n && this.acc >= 0.05) {
      this.acc = 0;
      for (let i = 0; i < n; i++) {
        this.pos.set([pts[i].x, pts[i].y, pts[i].z], this.head * 3);
        this.born[this.head] = this.t;
        this.head = (this.head + 1) % SIZE;
      }
    }
    for (let i = 0; i < SIZE; i++) this.age[i] = Math.min(999, this.t - this.born[i]);
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true; a.age.needsUpdate = true;
    this.mat.uniforms.scale.value = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
    this.mat.uniforms.tint.value.copy(tint);
  }

  dispose() {
    this.scene.remove(this.points);
    this.points.geometry.dispose(); this.mat.dispose(); this.map.dispose();
  }
}
