import * as THREE from 'three';
import { createAircraft } from '../aircraft/AircraftModel.js';
import { FlightModel } from '../aircraft/FlightModel.js';
import { Input } from '../controls/Input.js';
import { CameraRig } from '../controls/CameraRig.js';
import { createAirfield } from '../world/Airfield.js';
import { HUD } from '../ui/HUD.js';
import { AIRPORTS } from '../config.js';
import { captainName } from '../utils/names.js';

/** Play mode: spawns the chosen aircraft on the runway and runs input, flight, camera and HUD each frame. */
export class Game {
  constructor(engine, menuScene, uiRoot, { onExit }) {
    this.engine = engine; this.menu = menuScene; this.onExit = onExit;
    this.input = new Input();
    this.hud = new HUD(uiRoot);
    this.active = false;
  }

  start({ aircraftId, name }) {
    const { scene, camera } = this.engine;
    this.airfield ??= createAirfield();
    scene.add(this.airfield.group);
    this.menu.setActive(false);

    this.model = createAircraft(aircraftId);
    this.model.setGear(true, true);
    scene.add(this.model.group);
    this.fm = new FlightModel({ restHeight: this.model.restHeight });
    this.fm.reset(new THREE.Vector3(0, this.model.restHeight, 1400), Math.PI);   // runway end, facing north

    camera.fov = 60; camera.near = 0.3; camera.updateProjectionMatrix();
    this.rig = new CameraRig(camera, this.model);
    this.rig.snap(this.fm.quat);
    this.hud.show(captainName(name));
    this.input.attach();
    this.active = true;
  }

  stop() {
    const { scene, camera } = this.engine;
    this.input.detach();
    this.hud.hide();
    scene.remove(this.model.group, this.airfield.group);
    this.model.dispose();
    camera.fov = 45; camera.near = 0.5; camera.up.set(0, 1, 0); camera.updateProjectionMatrix();
    this.menu.setActive(true);
    this.active = false;
  }

  update(dt, t) {
    const i = this.input, fm = this.fm, m = this.model;
    if (i.consume('Escape')) { this.onExit(); return; }
    if (i.consume('KeyV')) this.rig.next();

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

    this.rig.update(dt, fm.pos, fm.quat);
    this.airfield.update(fm.pos);
    this.menu.follow(this.engine.camera.position, fm.pos);

    let apt = AIRPORTS[0], best = Infinity;
    for (const a of AIRPORTS) {
      const d = Math.hypot(fm.pos.x - a.x, fm.pos.z - a.z);
      if (d < best) { best = d; apt = a; }
    }
    this.hud.update(fm, this.rig.name, apt.name, best);
  }
}
