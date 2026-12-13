import * as THREE from 'three';
import { createAircraft } from '../aircraft/AircraftModel.js';
import { FlightModel } from '../aircraft/FlightModel.js';
import { Input } from '../controls/Input.js';
import { CameraRig } from '../controls/CameraRig.js';
import { createAirfield } from '../world/Airfield.js';
import { Terrain } from '../world/Terrain.js';
import { Environment } from '../environment/Environment.js';
import { groundAt } from '../world/WorldGen.js';
import { HUD } from '../ui/HUD.js';
import { AIRPORTS } from '../config.js';
import { captainName } from '../utils/names.js';

const _v = new THREE.Vector3();

/** Play mode: spawns the chosen aircraft on a runway and runs input, flight, terrain, camera and HUD each frame. */
export class Game {
  constructor(engine, menuScene, uiRoot, { onExit, audio }) {
    this.engine = engine; this.menu = menuScene; this.onExit = onExit; this.audio = audio;
    this.input = new Input();
    this.hud = new HUD(uiRoot);
    this.active = false;
  }

  start({ aircraftId, name, airport = 0 }) {
    const { scene, camera } = this.engine;
    this.terrain ??= new Terrain(scene);
    this.airports ??= AIRPORTS.map(a => {
      const g = createAirfield().group;
      g.position.set(a.x, a.elev, a.z);
      g.rotation.y = a.rot;
      scene.add(g);
      return g;
    });
    this.terrain.group.visible = true;
    this.menu.setActive(false);
    this.env ??= new Environment(this.engine, this.menu);
    this.env.begin();

    this.model = createAircraft(aircraftId);
    this.model.setGear(true, true);
    scene.add(this.model.group);

    // Spawn 1,400 m from the airport centre, at the runway end, facing along the runway.
    const a = AIRPORTS[airport];
    const spawn = new THREE.Vector3(a.x + 1400 * Math.sin(a.rot), a.elev + this.model.restHeight, a.z + 1400 * Math.cos(a.rot));
    this.fm = new FlightModel({ restHeight: this.model.restHeight, groundAt });
    this.fm.reset(spawn, Math.PI + a.rot);
    this.terrain.prime(spawn);

    camera.fov = 60; camera.near = 0.3; camera.updateProjectionMatrix();
    this.rig = new CameraRig(camera, this.model);
    this.rig.snap(this.fm.quat);
    this.hud.show(captainName(name));
    this.input.attach();
    this.audio.startFlight();
    this.active = true;
  }

  stop() {
    const { scene, camera } = this.engine;
    this.input.detach();
    this.audio.stopFlight();
    this.hud.hide();
    scene.remove(this.model.group);
    this.model.dispose();
    this.terrain.group.visible = false;
    this.env.end();
    this.airports.forEach(g => { g.visible = false; });
    camera.fov = 45; camera.near = 0.5; camera.up.set(0, 1, 0); camera.updateProjectionMatrix();
    this.menu.setActive(true);
    this.active = false;
  }

  update(dt, t) {
    const i = this.input, fm = this.fm, m = this.model;
    if (i.consume('Escape')) { this.onExit(); return; }
    if (i.consume('KeyV')) this.rig.next();
    if (i.consume('KeyG')) this.env.nextWeather();
    if (i.consume('KeyM')) this.audio.toggleMute();
    if (i.consume('KeyT')) this.env.skipTime(3);

    const q = i.held('KeyQ');
    fm.update(dt, {
      pitch: (i.held('KeyS', 'ArrowDown') ? 1 : 0) - (i.held('KeyW', 'ArrowUp') ? 1 : 0),
      roll: q ? 0 : (i.held('KeyD', 'ArrowRight') ? 1 : 0) - (i.held('KeyA', 'ArrowLeft') ? 1 : 0),
      throttle: (i.held('ShiftLeft', 'ShiftRight') ? 1 : 0) - (i.held('ControlLeft', 'ControlRight') ? 1 : 0),
      toggleGear: i.consume('KeyO'),
      toggleAssist: i.consume('KeyU'),
      barrel: q ? (i.held('KeyA') ? -1 : i.held('KeyD') ? 1 : 0) : 0,
    });
    i.endFrame();

    m.group.position.copy(fm.pos);
    m.group.quaternion.copy(fm.quat);
    m.setGear(fm.gearDown);
    m.update(dt, t, { throttle: fm.throttle, pitch: fm.ip.pitch, roll: fm.ip.roll, yaw: 0 });

    this.terrain.update(fm.pos);
    this.rig.update(dt, fm.pos, fm.quat);
    this.menu.follow(this.engine.camera.position, fm.pos);
    _v.set(0, 0, 1).applyQuaternion(fm.quat).multiplyScalar(fm.speed);
    this.env.update(dt, this.engine.camera, fm.pos, _v);
    this.menu.ocean.update(dt);

    let apt = AIRPORTS[0], best = Infinity;
    AIRPORTS.forEach((a, n) => {
      const d = Math.hypot(fm.pos.x - a.x, fm.pos.z - a.z);
      this.airports[n].visible = d < 14000;
      if (d < best) { best = d; apt = a; }
    });
    this.audio.update(dt, {
      throttle: fm.throttle, kt: fm.kt, onGround: fm.onGround, cockpit: this.rig.i === 1, rain: this.env.cur.rain,
      gearDown: fm.gearDown, touchdown: fm.touchdown, warn: !fm.onGround && fm.alt < 120 && fm.vs < -12,
    });
    this.hud.update(fm, this.rig.name, apt.name, best, this.env.status);
  }
}
