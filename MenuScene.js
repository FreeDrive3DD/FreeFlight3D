import * as THREE from 'three';
import { createAtmosphere } from '../environment/Atmosphere.js';
import { createOcean } from '../environment/Ocean.js';
import { createClouds } from '../environment/Clouds.js';
import { createAircraft } from '../aircraft/AircraftModel.js';

/**
 * Menu and hangar backdrop: one fighter in afterburner over a sunset ocean.
 * In showcase mode (aircraft selection) it swings through wider angles so each design can be inspected.
 */
export class MenuScene {
  constructor(engine) {
    const { scene, camera, renderer } = engine;
    this.camera = camera;
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const atm = createAtmosphere(renderer, scene);
    this.sky = atm.sky;
    this.atm = atm;
    scene.environment = atm.env;
    scene.fog = new THREE.FogExp2(atm.fogColor, 0.00035);
    scene.add(atm.sunLight);

    this.ocean = createOcean(atm.sunDir);
    this.clouds = createClouds({ kind: 'scattered', count: 28 }).group;
    this.holder = new THREE.Group();
    scene.add(this.ocean.mesh, this.clouds, this.holder);

    this.gearDown = false;
    this.showcase = false;
    this.showAircraft('f16');
    this.dist = this.target;
  }

  showAircraft(id) {
    if (this.model) { this.holder.remove(this.model.group); this.model.dispose(); }
    this.model = createAircraft(id);
    this.model.setGear(this.gearDown, true);
    this.holder.add(this.model.group);
    this.target = this.model.radius * 3.1;
  }

  setGear(down) { this.gearDown = down; this.model.setGear(down); }
  setShowcase(on) { this.showcase = on; }

  /** Hide the menu props while playing. */
  setActive(on) {
    this.holder.visible = on;
    this.ocean.mesh.position.set(0, on ? -60 : 0, 0);   // sea level while flying
  }

  /** Keep sky and clouds centred on the player so the world has no edge. */
  follow(camPos, pos) { this.sky.position.copy(camPos); this.clouds.position.set(pos.x, 0, pos.z); this.ocean.mesh.position.x = pos.x; this.ocean.mesh.position.z = pos.z; }

  update(dt, t) {
    const k = this.reduceMotion ? 0 : 1;
    this.dist += (this.target - this.dist) * Math.min(1, dt * 3);
    const a = 0.6 + Math.sin(t * 0.1) * 0.22 * k, d = this.dist;
    this.camera.position.set(Math.sin(a) * d, 1.5 + Math.sin(t * 0.17) * 0.5 * k, Math.cos(a) * d);
    this.camera.lookAt(0, 1, 0);

    // Keep the aircraft right of centre so the menu text has room on the left.
    const g = this.holder;
    g.position.set(Math.cos(a), 0, -Math.sin(a)).multiplyScalar(d * 0.25);
    g.position.y = Math.sin(t * 0.8) * 0.3 * k;
    const swing = this.showcase ? 0.95 : 0.35, bank = this.showcase ? 0.08 : 0.22;
    g.rotation.set(Math.sin(t * 0.6) * 0.03 * k, 1.9 + Math.sin(t * 0.25) * swing * k, Math.sin(t * 0.4) * bank * k, 'YXZ');

    this.model.update(dt, t, {
      throttle: 0.9,
      pitch: Math.sin(t * 0.7) * 0.6 * k,
      roll: Math.sin(t * 0.4 + 1.5) * 0.7 * k,
      yaw: Math.sin(t * 0.9) * 0.4 * k,
    });
    this.ocean.update(dt * k);
    this.clouds.rotation.y = t * 0.002 * k;
  }
}
