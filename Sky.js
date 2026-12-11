import * as THREE from 'three';

/** Gradient sky dome with a sun glow. Replaced by the full atmosphere/day-night system in Stage 5-6. */
export function createSky({ top, horizon, glow, sunDir }) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(top) },
      horizon: { value: new THREE.Color(horizon) },
      glow: { value: new THREE.Color(glow) },
      sunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 c = mix(horizon, top, pow(clamp(d.y, 0.0, 1.0), 0.5));
        float s = max(dot(d, sunDir), 0.0);
        c += glow * (pow(s, 5.0) * 0.55 + pow(s, 220.0) * 2.0);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), material);
  mesh.frustumCulled = false;
  return mesh;
}
