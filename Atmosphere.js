import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';

/**
 * Physically based sky (Preetham scattering), a matching sun light, and image-based lighting
 * baked from that same sky so metal and clearcoat reflect the sunset.
 */
export function createAtmosphere(renderer, scene, { elevation = 4, azimuth = 192 } = {}) {
  const sky = new Sky();
  sky.scale.setScalar(50000);
  const u = sky.material.uniforms;
  u.turbidity.value = 8;
  u.rayleigh.value = 2.2;
  u.mieCoefficient.value = 0.006;
  u.mieDirectionalG.value = 0.85;

  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));
  u.sunPosition.value.copy(sunDir);

  const bake = new THREE.Scene();
  bake.add(sky);
  const env = new THREE.PMREMGenerator(renderer).fromScene(bake).texture;
  scene.add(sky);

  const sunLight = new THREE.DirectionalLight(0xffd2a0, 3);
  sunLight.position.copy(sunDir).multiplyScalar(200);

  return { sky, sunDir, sunLight, env, fogColor: new THREE.Color(0xc9a58f) };
}
