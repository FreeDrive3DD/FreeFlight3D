import * as THREE from 'three';
import { Water } from 'three/examples/jsm/objects/Water.js';
import { waterNormals } from '../utils/textures.js';

/** Reflective animated water (planar reflection + fresnel + sun glint). */
export function createOcean(sunDir, { y = -60, size = 40000 } = {}) {
  const water = new Water(new THREE.PlaneGeometry(size, size), {
    textureWidth: 512, textureHeight: 512,
    waterNormals: waterNormals(),
    sunDirection: sunDir.clone(),
    sunColor: 0xffd9a0,
    waterColor: 0x0a2a3f,
    distortionScale: 2.2,
    fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = y;
  water.material.uniforms.size.value = 3;
  const reflect = water.onBeforeRender;
  return {
    mesh: water,
    update(dt) { water.material.uniforms.time.value += dt * 0.6; },
    setReflections(on) { water.onBeforeRender = on ? reflect : () => {}; },   // off = skips the second scene render
  };
}
