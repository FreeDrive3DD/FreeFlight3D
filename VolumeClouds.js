import * as THREE from 'three';

const VERT = `
  varying vec3 vDir;
  void main() {
    vDir = position;   // the sphere is centred on the camera, so this is the view direction
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// Ray-marches a 1.2 km thick cloud layer (900 m to 2,100 m) with 3D noise, lighting each step by how much cloud lies toward the sun.
const FRAG = `
  uniform vec3 camPos; uniform vec3 sunDir; uniform vec3 tint;
  uniform float coverage; uniform float time; uniform float dark; uniform float sunI;
  uniform int steps;
  varying vec3 vDir;
  const float BASE = 900.0;
  const float TOP = 2100.0;

  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float layer(float y) {
    float h = (y - BASE) / (TOP - BASE);
    return smoothstep(0.0, 0.2, h) * (1.0 - smoothstep(0.6, 1.0, h));   // soft bottom and top
  }
  vec3 drift(vec3 p) { return p * 0.0006 + vec3(time * 0.004, 0.0, time * 0.0025); }
  float dens(vec3 p) {
    vec3 q = drift(p);
    float n = (0.5 * noise(q) + 0.25 * noise(q * 2.03) + 0.125 * noise(q * 4.01)) / 0.875;
    return clamp((n - (1.0 - coverage)) * 3.0, 0.0, 1.0) * layer(p.y);
  }
  float sdens(vec3 p) {   // cheaper version for the sun direction
    vec3 q = drift(p);
    float n = (0.5 * noise(q) + 0.25 * noise(q * 2.03)) / 0.75;
    return clamp((n - (1.0 - coverage)) * 3.0, 0.0, 1.0) * layer(p.y);
  }

  void main() {
    vec3 rd = normalize(vDir);
    if (abs(rd.y) < 0.0005) discard;
    float ta = (BASE - camPos.y) / rd.y, tb = (TOP - camPos.y) / rd.y;
    float t0 = max(min(ta, tb), 0.0), t1 = min(max(ta, tb), 16000.0);
    if (t1 <= t0) discard;

    float dt = (t1 - t0) / float(steps);
    float t = t0 + dt * hash(vec3(gl_FragCoord.xy, 1.0));   // jitter hides banding
    vec3 shade = vec3(0.62, 0.68, 0.78) * tint * (1.0 - 0.45 * dark);
    vec3 lit = vec3(1.0, 0.97, 0.92) * tint * (1.0 + 0.3 * sunI) * (1.0 - 0.35 * dark);
    vec3 col = vec3(0.0);
    float trans = 1.0;
    for (int i = 0; i < 24; i++) {
      if (i >= steps || trans < 0.03) break;
      vec3 p = camPos + rd * t;
      float d = dens(p);
      if (d > 0.01) {
        float l = exp(-sdens(p + sunDir * 200.0) * 2.2);
        float a = 1.0 - exp(-d * dt * 0.004);
        col += trans * a * mix(shade, lit, l);
        trans *= 1.0 - a;
      }
      t += dt;
    }
    float fade = 1.0 - smoothstep(6000.0, 16000.0, t0);   // distant clouds melt into the haze
    gl_FragColor = vec4(col * fade, (1.0 - trans) * fade);
  }`;

/** Volumetric-style clouds: a sphere around the camera whose pixels march through a cloud layer. High and Ultra quality only. */
export class VolumeClouds {
  constructor(scene) {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      side: THREE.BackSide, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // colour is already multiplied by alpha
      uniforms: {
        camPos: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, tint: { value: new THREE.Color(1, 1, 1) },
        coverage: { value: 0.4 }, time: { value: 0 }, dark: { value: 0 }, sunI: { value: 1 }, steps: { value: 14 },
      },
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(18000, 32, 16), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(camera, { sunDir, coverage, time, dark, tint, sunI, steps }) {
    const u = this.mat.uniforms;
    this.mesh.position.copy(camera.position);
    u.camPos.value.copy(camera.position);
    u.sunDir.value.copy(sunDir);
    u.tint.value.copy(tint);
    u.coverage.value = coverage; u.time.value = time; u.dark.value = dark; u.sunI.value = sunI; u.steps.value = steps;
  }
}
