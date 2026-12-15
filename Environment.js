import * as THREE from 'three';
import { createClouds } from './Clouds.js';
import { Precip } from './Precip.js';
import { VolumeClouds } from './VolumeClouds.js';
import { smoothstep, biomeAt } from '../world/WorldGen.js';

const D2R = Math.PI / 180;
const { Color } = THREE;

export const WEATHER = {
  clear:  { fog: 0.00035, sun: 1.0,  turb: 8,  rain: 0, snow: 0, dark: 0, cov: 0.38, kind: 'scattered', count: 22 },
  cloudy: { fog: 0.0005,  sun: 0.55, turb: 14, rain: 0, snow: 0, dark: 0.3, cov: 0.66, kind: 'layered',   count: 60 },
  rain:   { fog: 0.0011,  sun: 0.3,  turb: 22, rain: 1, snow: 0, dark: 0.65, cov: 0.78, kind: 'storm',     count: 26 },
  snow:   { fog: 0.0014,  sun: 0.4,  turb: 18, rain: 0, snow: 1, dark: 0.4, cov: 0.7, kind: 'layered',   count: 60 },
  fog:    { fog: 0.0035,  sun: 0.35, turb: 12, rain: 0, snow: 0, dark: 0.15, cov: 0.28, kind: 'wispy',     count: 14 },
};
const NUM = ['fog', 'sun', 'turb', 'rain', 'snow', 'dark', 'cov'];
const ORDER = Object.keys(WEATHER);
const nums = w => Object.fromEntries(NUM.map(k => [k, WEATHER[w][k]]));
const C = { day: new Color(0xb8cde0), dusk: new Color(0xc9a58f), night: new Color(0x070b14), grey: new Color(0x8a949e), mist: new Color(0xc4c8cc),
  warm: new Color(0xffa868), cwarm: new Color(1, 0.8, 0.65), cnight: new Color(0.08, 0.1, 0.18) };
const _g = new Color(), _cl = new Color();

// Chance of each weather type by biome.
const ODDS = {
  tundra: { clear: 3, cloudy: 3, snow: 4, fog: 1 },
  desert: { clear: 8, cloudy: 2, rain: 0.3, fog: 0.3 },
  ocean:  { clear: 3, cloudy: 3, rain: 3, fog: 1.5 },
  lake:   { clear: 3, cloudy: 3, rain: 2.5, fog: 2 },
  default: { clear: 4, cloudy: 3, rain: 2.5, fog: 1, snow: 0.4 },
};

/**
 * Day/night cycle and weather. One game hour is 60 s, so a day lasts 24 minutes.
 * Drives the sky, sun and moon, fog, exposure, reflections, clouds, precipitation and water glint.
 */
export class Environment {
  constructor(engine, menu) {
    this.engine = engine; this.scene = engine.scene; this.menu = menu; this.atm = menu.atm;
    this.pmrem = new THREE.PMREMGenerator(engine.renderer);
    this.sunDir = new THREE.Vector3(); this.moonDir = new THREE.Vector3();
    this.menuMode = true; this.night = 0;
    this.weather = 'clear'; this.target = WEATHER.clear; this.cur = nums('clear');
    this.clouds = null; this.fading = [];

    this.hemi = new THREE.HemisphereLight(0x9fb8d6, 0x2a3646, 0.1);
    this.moonLight = new THREE.DirectionalLight(0x9fb4ff, 0);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(30000, 24, 12),
      new THREE.MeshBasicMaterial({ color: 0x808890, side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.dome.renderOrder = 1;
    this.moonMesh = new THREE.Mesh(new THREE.SphereGeometry(900, 16, 12),
      new THREE.MeshBasicMaterial({ color: new Color(0xe8ecff).multiplyScalar(3), fog: false }));

    const sp = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++) {
      const z = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      sp.set([Math.cos(a) * r * 28000, z * 28000, Math.sin(a) * r * 28000], i * 3);
    }
    this.stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(sp, 3)),
      new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    this.stars.frustumCulled = false;
    this.precip = new Precip(this.scene);

    const L = this.atm.sunLight, sc = L.shadow.camera;   // a 240 m shadow box that follows the aircraft
    sc.left = sc.bottom = -120; sc.right = sc.top = 120; sc.near = 1; sc.far = 900;
    L.shadow.bias = -0.0005; L.shadow.normalBias = 0.4;

    this.vol = new VolumeClouds(this.scene);
    this.cloudMode = 'sprites'; this.cloudSteps = 14; this.cloudT = 0;
  }

  /** 'sprites' (flat billboards, cheap) or 'volume' (ray-marched layer) with its step count. */
  setCloudMode(mode, steps) { this.cloudMode = mode; this.cloudSteps = steps; }

  /** Shadow map size in pixels; 0 turns sun shadows off. Only active while flying. */
  setShadow(size) {
    const L = this.atm.sunLight;
    this.shadowSize = size;
    if (size > 0 && L.shadow.mapSize.x !== size) { L.shadow.mapSize.set(size, size); L.shadow.map?.dispose(); L.shadow.map = null; }
    L.castShadow = !this.menuMode && size > 0;
  }

  begin() {
    this.menuMode = false;
    this.time = 10;
    this.weather = 'clear'; this.target = WEATHER.clear; this.cur = nums('clear');
    this.wTimer = 90 + Math.random() * 90;
    this.scene.add(this.hemi, this.moonLight, this.dome, this.stars, this.moonMesh);
    this.menu.clouds.visible = false;
    this.scene.add(this.atm.sunLight.target);
    this.setShadow(this.shadowSize ?? 2048);
    this.setClouds();
    this.light(...this.sunAngles());
    this.bake();
  }

  end() {
    this.menuMode = true;
    this.cur = nums('clear');
    this.scene.remove(this.hemi, this.moonLight, this.dome, this.stars, this.moonMesh);
    this.precip.group.visible = false;
    this.vol.mesh.visible = false;
    for (const g of [this.clouds, ...this.fading]) if (g) { this.scene.remove(g.group); g.dispose(); }
    this.clouds = null; this.fading = [];
    this.menu.clouds.visible = true;
    this.scene.remove(this.atm.sunLight.target);
    this.atm.sunLight.castShadow = false;
    this.light(4, 192);      // back to the menu's sunset
    this.bake();
  }

  /** Current light colour, used to tint clouds and contrails. */
  get tint() { return _cl; }

  get status() {
    const h = Math.floor(this.time), m = Math.floor((this.time % 1) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}  ${this.weather}`;
  }

  sunAngles() { return [70 * Math.sin((this.time - 6) / 24 * 2 * Math.PI) , 90 - (this.time - 6) * 15]; }

  skipTime(hours) { this.time = (this.time + hours) % 24; }
  nextWeather() { this.setWeather(ORDER[(ORDER.indexOf(this.weather) + 1) % ORDER.length]); this.wTimer = 120; }

  setWeather(name) {
    const old = this.target;
    this.weather = name; this.target = WEATHER[name];
    if (old.kind !== this.target.kind || old.count !== this.target.count) this.setClouds();
  }

  pick(pos) {
    const odds = ODDS[biomeAt(pos.x, pos.z)] ?? ODDS.default;
    const list = Object.entries(odds).filter(([w]) => w !== this.weather);
    let r = Math.random() * list.reduce((a, [, v]) => a + v, 0);
    for (const [w, v] of list) if ((r -= v) <= 0) return w;
    return 'clear';
  }

  setClouds() {
    const g = createClouds({ kind: this.target.kind, count: Math.round(this.target.count * (this.cloudScale ?? 1)), seed: 1 + Math.floor(Math.random() * 999) });
    g.fade = 0;
    this.scene.add(g.group);
    if (this.clouds) this.fading.push(this.clouds);
    this.clouds = g;
  }

  /** Sun, moon, lights, fog, sky tint, exposure and water for sun elevation/azimuth in degrees (azimuth 0 = south, 90 = east). */
  light(elev, az) {
    const { atm, cur, menuMode: menu } = this, u = atm.sky.material.uniforms;
    const sunDir = this.sunDir.setFromSphericalCoords(1, (90 - elev) * D2R, az * D2R);
    const moonDir = this.moonDir.copy(sunDir).negate();
    const dayI = menu ? 1 : smoothstep(-2, 12, elev), night = menu ? 0 : 1 - smoothstep(-8, 2, elev);
    this.night = night; this.elev = elev;
    u.sunPosition.value.copy(sunDir);
    u.turbidity.value = cur.turb;

    atm.sunLight.position.copy(sunDir).multiplyScalar(200);
    atm.sunLight.intensity = 3 * dayI * cur.sun;
    atm.sunLight.color.set(0xfff2e0).lerp(C.warm, menu ? 0.45 : 1 - smoothstep(4, 24, elev));
    this.moonLight.position.copy(moonDir).multiplyScalar(200);
    this.moonLight.intensity = 0.3 * night * (1 - cur.dark * 0.6);
    this.hemi.intensity = 0.04 + 0.3 * dayI * (0.4 + 0.6 * cur.sun);

    // Fog follows the horizon colour: blue by day, warm at dusk, dark at night, grey in bad weather.
    const f = atm.fogColor.copy(C.day).lerp(C.dusk, 1 - smoothstep(2, 18, elev)).lerp(C.night, night);
    const misty = smoothstep(0.0008, 0.0035, cur.fog);
    _g.copy(C.grey).lerp(C.mist, misty).multiplyScalar(0.12 + 0.88 * (1 - night));
    if (menu) f.set(0xc9a58f); else f.lerp(_g, Math.min(1, cur.dark * 1.3 + misty * 0.8));
    this.scene.fog.color.copy(f);
    this.scene.fog.density = cur.fog;

    this.dome.material.opacity = menu ? 0 : Math.min(0.88, cur.dark * 1.4) * (this.cloudMode === 'volume' ? 0.35 : 1);
    this.dome.material.color.copy(_g);
    this.stars.material.opacity = night * (1 - Math.min(1, cur.dark * 1.5));
    this.stars.visible = this.stars.material.opacity > 0.01;
    this.moonMesh.visible = !menu && night > 0.05 && cur.dark < 0.8;
    this.engine.renderer.toneMappingExposure = menu ? 0.55 : 0.55 + 0.4 * night;

    const w = this.menu.ocean.mesh.material.uniforms;
    w.sunDirection.value.copy(elev > -3 ? sunDir : moonDir);
    w.sunColor.value.copy(elev > -3 ? atm.sunLight.color : this.moonLight.color);
  }

  /** Re-render the sky into the reflection map the aircraft and terrain light themselves from. */
  bake() {
    const { atm, scene } = this, parts = this.menuMode ? [atm.sky] : [atm.sky, this.dome];
    parts.forEach(p => p.position.set(0, 0, 0));
    const tmp = new THREE.Scene();
    tmp.add(...parts);
    const rt = this.pmrem.fromScene(tmp);
    scene.add(...parts);
    this.envRT?.dispose();
    this.envRT = rt;
    scene.environment = rt.texture;
    this.bakeElev = this.elev; this.bakeDark = this.cur.dark;
  }

  update(dt, camera, pos, vel) {
    this.time = (this.time + dt / 60) % 24;
    this.wTimer -= dt;
    if (this.wTimer <= 0) { this.setWeather(this.pick(pos)); this.wTimer = 90 + Math.random() * 90; }
    const k = 1 - Math.exp(-dt / 4);
    for (const n of NUM) this.cur[n] += (this.target[n] - this.cur[n]) * k;

    this.light(...this.sunAngles());
    const L = this.atm.sunLight;
    L.target.position.copy(pos);
    L.position.copy(pos).addScaledVector(this.sunDir, 400);
    if (Math.abs(this.elev - this.bakeElev) > 5 || Math.abs(this.cur.dark - this.bakeDark) > 0.2) this.bake();

    const cp = camera.position;
    this.atm.sky.position.copy(cp); this.dome.position.copy(cp); this.stars.position.copy(cp);
    this.moonMesh.position.copy(cp).addScaledVector(this.moonDir, 25000);
    this.stars.rotation.y = this.time * 0.26;
    this.moonMesh.material.color.set(0xe8ecff).multiplyScalar(3 * (1 - this.cur.dark));

    _cl.setRGB(1, 1, 1).lerp(C.cwarm, 1 - smoothstep(3, 22, this.elev)).lerp(C.cnight, this.night);
    const dim = 1 - this.cur.dark * 0.3;
    this.clouds.fade = Math.min(1, this.clouds.fade + dt * 0.25);
    this.clouds.setLight(_cl, this.clouds.fade * dim);
    this.clouds.group.position.set(pos.x, 0, pos.z);
    this.fading = this.fading.filter(g => {
      g.fade -= dt * 0.25;
      if (g.fade <= 0) { this.scene.remove(g.group); g.dispose(); return false; }
      g.setLight(_cl, g.fade * dim);
      g.group.position.set(pos.x, 0, pos.z);
      return true;
    });

    const volume = this.cloudMode === 'volume';
    this.clouds.group.visible = !volume;
    for (const g of this.fading) g.group.visible = !volume;
    this.vol.mesh.visible = volume;
    if (volume) {
      this.cloudT += dt;
      this.vol.update(camera, {
        sunDir: this.elev > -3 ? this.sunDir : this.moonDir, coverage: this.cur.cov, time: this.cloudT, dark: this.cur.dark,
        tint: _cl, sunI: this.atm.sunLight.intensity / 3, steps: this.cloudSteps,
      });
    }

    this.precip.update(dt, camera, vel, this.cur.rain, this.cur.snow);
  }
}
