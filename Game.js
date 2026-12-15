import * as THREE from 'three';
import { createAircraft } from '../aircraft/AircraftModel.js';
import { FlightModel } from '../aircraft/FlightModel.js';
import { Input } from '../controls/Input.js';
import { CameraRig } from '../controls/CameraRig.js';
import { createAirfield } from '../world/Airfield.js';
import { Terrain } from '../world/Terrain.js';
import { Roads } from '../world/Roads.js';
import { Environment } from '../environment/Environment.js';
import { Contrail } from '../environment/Contrail.js';
import { RemotePlayers } from '../multiplayer/RemotePlayers.js';
import { Chat } from '../ui/Chat.js';
import { groundAt } from '../world/WorldGen.js';
import { HUD } from '../ui/HUD.js';
import { AIRPORTS } from '../config.js';
import { captainName } from '../utils/names.js';

const _v = new THREE.Vector3();

/** Play mode: spawns the chosen aircraft on a runway and runs input, flight, terrain, camera and HUD each frame. */
export class Game {
  constructor(engine, menuScene, uiRoot, { onExit, onPause, audio }) {
    this.engine = engine; this.menu = menuScene; this.onExit = onExit; this.audio = audio; this.ui = uiRoot;
    this.onPause = onPause; this.paused = false; this.stickX = 0; this.stickY = 0;
    this.v = { mouse: 1, control: 1, camera: 1 }; this.q = null;   // set by applySettings
    this.input = new Input();
    this.hud = new HUD(uiRoot);
    this.active = false;
  }

  start({ aircraftId, name, airport = 0, net = null, session = null }) {
    const { scene, camera } = this.engine;
    this.terrain ??= new Terrain(scene);
    this.roads ??= new Roads(scene);
    this.roads.group.visible = true;
    this.airports ??= AIRPORTS.map(a => {
      const g = createAirfield().group;
      g.position.set(a.x, a.elev, a.z);
      g.rotation.y = a.rot;
      g.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
      scene.add(g);
      return g;
    });
    this.terrain.group.visible = true;
    this.menu.setActive(false);
    this.env ??= new Environment(this.engine, this.menu);
    this.applyWorld();
    this.env.begin();

    this.model = createAircraft(aircraftId);
    this.model.setGear(true, true);
    scene.add(this.model.group);
    this.contrail = new Contrail(scene);

    // Spawn 1,400 m from the airport centre, at the runway end, facing along the runway.
    const a = AIRPORTS[airport];
    // In multiplayer each player gets their own slot: two columns, spaced along the runway.
    const slot = session?.slot ?? 0, lx = session ? (slot % 2 ? 15 : -15) : 0, lz = 1400 - (slot >> 1) * 120;
    const c = Math.cos(a.rot), s = Math.sin(a.rot);
    const spawn = new THREE.Vector3(a.x + lx * c + lz * s, a.elev + this.model.restHeight, a.z - lx * s + lz * c);
    this.fm = new FlightModel({ restHeight: this.model.restHeight, groundAt });
    this.fm.reset(spawn, Math.PI + a.rot);
    this.terrain.prime(spawn);

    camera.fov = 60; camera.near = 0.3; camera.updateProjectionMatrix();
    this.rig = new CameraRig(camera, this.model);
    this.rig.snap(this.fm.quat);
    this.hud.show(captainName(name));
    this.input.attach();
    this.audio.startFlight();
    this.net = net; this.room = session?.room ?? null; this.sendT = 0; this.paused = false; this.stickX = this.stickY = 0;
    if (net) this.joinNet(session);
    this.active = true;
  }

  /** Vapour trails behind the engines above about 8,000 ft, except in rain. */
  contrailTick(dt) {
    const fm = this.fm, m = this.model, pts = this._pts ??= [new THREE.Vector3(), new THREE.Vector3()];
    const on = fm.pos.y > 2500 && fm.kt > 120 && this.env.cur.rain < 0.3;
    if (on) m.nozzles.forEach(([x, y], i) => pts[i].set(x, y, m.tailZ - 1).applyQuaternion(fm.quat).add(fm.pos));
    this.contrail.update(dt, this.engine.camera, this.engine.renderer, pts, on ? m.nozzles.length : 0, this.env.tint);
  }

  /** Called by main whenever a setting or the graphics preset changes. */
  applySettings(v, q) {
    this.v = v; this.q = q;
    this.menu.ocean.setReflections(q.water);
    this.applyWorld();
  }

  applyWorld() {
    const { q, v } = this;
    if (!q) return;
    if (this.terrain) { this.terrain.radius = v.distance; this.terrain.detail = q.detail; this.terrain.decorRing = q.decorRing; }
    if (this.env) { this.env.cloudScale = q.cloudScale; this.env.precip.density = q.density; this.env.setShadow(q.shadow); this.env.setCloudMode(q.clouds, q.steps); }
  }

  joinNet(session) {
    const net = this.net;
    this.remote = new RemotePlayers(this.engine.scene, this.ui);
    this.chat = new Chat(this.ui, text => net.sendChat(text));
    session.players.forEach(p => this.remote.add(p));
    net.on('join', p => { this.remote.add(p); this.chat.add('System', `${captainName(p.name)} joined.`); })
      .on('leave', ({ id }) => { const n = this.remote.remove(id); if (n) this.chat.add('System', `${captainName(n)} left.`); })
      .on('snap', d => this.remote.snap(d, session.id))
      .on('chat', m => this.chat.add(captainName(m.name), m.text))
      .on('disconnect', () => this.chat.add('System', 'Disconnected from the server. You are now flying alone.'));
    this.chat.add('System', this.room?.code ? `Private room ${this.room.code}. Share the code with friends. Press Enter to chat.` : `Joined ${this.room?.name}. Press Enter to chat.`);
  }

  /** Draw other players and send our position 12 times a second. */
  netTick(dt, t) {
    const fm = this.fm, r1 = v => Math.round(v * 10) / 10, r4 = v => Math.round(v * 1e4) / 1e4;
    this.remote.update(dt, t, this.engine.camera);
    this.sendT += dt;
    if (this.sendT >= 1 / 12 && this.net.connected) {
      this.sendT = 0;
      this.net.sendState({
        p: [r1(fm.pos.x), r1(fm.pos.y), r1(fm.pos.z)], q: [r4(fm.quat.x), r4(fm.quat.y), r4(fm.quat.z), r4(fm.quat.w)],
        kt: Math.round(fm.kt), g: fm.gearDown ? 1 : 0, th: Math.round(fm.throttle * 100) / 100,
      });
    }
  }

  stop() {
    const { scene, camera } = this.engine;
    this.input.detach();
    this.audio.stopFlight();
    this.remote?.dispose(); this.chat?.dispose(); this.net?.disconnect();
    this.net = this.remote = this.chat = null;
    this.hud.hide();
    scene.remove(this.model.group);
    this.contrail.dispose();
    this.model.dispose();
    this.terrain.group.visible = false;
    this.roads.group.visible = false;
    this.env.end();
    this.airports.forEach(g => { g.visible = false; });
    camera.fov = 45; camera.near = 0.5; camera.up.set(0, 1, 0); camera.updateProjectionMatrix();
    this.menu.setActive(true);
    this.active = false;
  }

  update(dt, t) {
    const i = this.input, fm = this.fm, m = this.model;
    if (this.paused) { i.endFrame(); if (!this.net) return; }   // offline the world freezes while paused
    const held = (...c) => !this.paused && this.input.held(...c);
    fm.sens = this.v.control;
    if (i.consume('Escape')) { this.onPause(); return; }
    if (i.consume('KeyV')) this.rig.next();
    if (i.consume('KeyG')) this.env.nextWeather();
    if (i.consume('KeyM')) this.audio.toggleMute();
    if (this.chat && i.consume('Enter')) this.chat.open();
    if (i.consume('KeyT')) this.env.skipTime(3);

    // Mouse: left button is a self-centring stick, right button looks around.
    const mo = i.takeMouse(), c1 = x => Math.max(-1, Math.min(1, x));
    if (!this.paused) {
      const v = this.v;
      if (i.mouse.left) { this.stickX = c1(this.stickX + mo.dx * 0.004 * v.mouse); this.stickY = c1(this.stickY + mo.dy * 0.004 * v.mouse); }
      else { const k = Math.exp(-dt * 5); this.stickX *= k; this.stickY *= k; }
      this.rig.dragging = i.mouse.right;
      if (i.mouse.right) this.rig.drag(-mo.dx * 0.005 * v.camera, mo.dy * 0.005 * v.camera);
    }
    const q = held('KeyQ');
    fm.update(dt, {
      pitch: c1((held('KeyS', 'ArrowDown') ? 1 : 0) - (held('KeyW', 'ArrowUp') ? 1 : 0) + this.stickY),
      roll: q ? 0 : c1((held('KeyD', 'ArrowRight') ? 1 : 0) - (held('KeyA', 'ArrowLeft') ? 1 : 0) + this.stickX),
      throttle: (held('ShiftLeft', 'ShiftRight') ? 1 : 0) - (held('ControlLeft', 'ControlRight') ? 1 : 0),
      toggleGear: i.consume('KeyO'),
      toggleAssist: i.consume('KeyU'),
      barrel: q ? (held('KeyA') ? -1 : held('KeyD') ? 1 : 0) : 0,
    });
    i.endFrame();

    m.group.position.copy(fm.pos);
    m.group.quaternion.copy(fm.quat);
    m.setGear(fm.gearDown);
    m.update(dt, t, { throttle: fm.throttle, pitch: fm.ip.pitch, roll: fm.ip.roll, yaw: 0 });

    this.terrain.update(fm.pos);
    this.terrain.setNight(this.env.night);
    this.roads.update(dt, fm.pos, (this.terrain.radius + 0.5) * 2048);
    this.rig.update(dt, fm.pos, fm.quat);
    this.contrailTick(dt);
    if (this.net) this.netTick(dt, t);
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
    this.hud.update(fm, this.rig.name, apt.name, best,
      this.env.status + (this.net ? `  Players ${this.remote.count + 1}` + (this.room?.code ? `  Room ${this.room.code}` : '') : ''));
  }
}
