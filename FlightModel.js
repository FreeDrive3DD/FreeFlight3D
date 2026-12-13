import * as THREE from 'three';

const KT = 0.514444, G = 9.81, D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();

/**
 * Arcade flight model. The aircraft flies along its nose; speed has momentum, thrust and drag;
 * below 120 kt it cannot rotate off the runway, and airborne it sinks and drops its nose.
 * Axes: +Z nose, +Y up, -X right wing. North is -Z. Heading 0 = north, 90 = east (+X).
 * Commands: pitch (+ = nose up), roll (+ = right), throttle (-1..1 rate), barrel (-1 left, +1 right).
 */
export class FlightModel {
  constructor({ restHeight, maxKt = 1500, groundAt = () => 0 }) {
    this.groundAt = groundAt;
    this.restHeight = restHeight;
    this.belly = restHeight * 0.45;
    this.maxMs = maxKt * KT;
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
  }

  reset(pos, yaw) {
    this.pos.copy(pos);
    this.quat.setFromAxisAngle(Y, yaw);
    Object.assign(this, { speed: 0, throttle: 0, vy: 0, vs: 0, onGround: true, gearDown: true, assist: null,
      barrel: null, kt: 0, alt: 0, heading: 0, pitchDeg: 0, ip: { pitch: 0, roll: 0 } });
  }

  update(dt, c) {
    this.touchdown = 0;   // set to the descent rate (m/s) on the frame the wheels touch down
    const f = _f.set(0, 0, 1).applyQuaternion(this.quat);
    const rw = _r.set(-1, 0, 0).applyQuaternion(this.quat);
    const upY = _u.set(0, 1, 0).applyQuaternion(this.quat).y;
    const pitch = Math.asin(clamp(f.y, -1, 1));
    const sinBank = -rw.y;
    let bank = Math.asin(clamp(sinBank, -1, 1));
    if (upY < 0) bank = Math.sign(sinBank || 1) * (Math.PI - Math.abs(bank));   // inverted
    const kt = this.speed / KT;

    if (c.toggleGear) this.gearDown = !this.gearDown;
    if (c.toggleAssist) this.assist = this.assist ? null : (this.onGround ? 'takeoff' : 'landing');
    if (c.barrel && !this.barrel && !this.onGround && !this.assist) this.barrel = { dir: c.barrel, done: 0 };

    let pIn = c.pitch, rIn = c.roll, thr = c.throttle;
    if (this.assist) {                       // assist flies by steering pitch and throttle
      let tp = 0;
      if (this.assist === 'takeoff') {
        this.throttle = Math.min(1, this.throttle + dt * 0.5);
        tp = (this.onGround && kt < 125) ? 0 : 12 * D2R;
        if (!this.onGround && this.alt > 60 && kt > 150) this.gearDown = false;
        if (!this.onGround && this.alt > 200 && !this.gearDown) this.assist = null;
      } else {
        if (this.alt < 300 && !this.onGround) this.gearDown = true;
        tp = this.alt < 12 ? -0.5 * D2R : -3 * D2R;
        this.throttle = clamp(this.throttle + clamp((150 - kt) * 0.01, -0.4, 0.4) * dt, 0, 1);
        if (this.onGround) { this.throttle = 0; tp = 0; if (kt < 15) this.assist = null; }
      }
      pIn = clamp((tp - pitch) * 3, -1, 1); rIn = 0; thr = 0;
    }
    this.throttle = clamp(this.throttle + thr * 0.5 * dt, 0, 1);

    const s = Math.min(1, dt * 6);
    this.ip.pitch += (pIn - this.ip.pitch) * s;
    this.ip.roll += (rIn - this.ip.roll) * s;

    // Pitch: no rotation on the runway below 120 kt; slow flight loses authority and the nose drops.
    const auth = this.onGround ? (kt >= 120 ? 1 : 0) : clamp(kt / 120, 0.35, 1);
    let pitchRate = this.ip.pitch * 1.1 * auth * (this.sens ?? 1);
    if (!this.onGround && kt < 120) pitchRate -= (1 - kt / 120) * 0.5;

    // Roll: held key banks to 70 degrees, releasing levels the wings; a barrel roll is one full turn.
    let rollRate = this.ip.roll * 2.4 * (this.sens ?? 1);
    if (this.barrel) {
      rollRate = this.barrel.dir * 5.5;
      this.barrel.done += Math.abs(rollRate) * dt;
      if (this.barrel.done >= 2 * Math.PI) this.barrel = null;
    } else if (this.onGround) rollRate = -bank * 8;
    else {
      if (Math.abs(this.ip.roll) < 0.05 && Math.abs(pitch) < 1.2) rollRate = -bank * 1.4;
      if (bank * rIn > 0 && Math.abs(bank) > 70 * D2R) rollRate = 0;
    }

    _q.setFromAxisAngle(X, -pitchRate * dt); this.quat.multiply(_q);
    _q.setFromAxisAngle(Z, rollRate * dt); this.quat.multiply(_q);
    if (!this.onGround) {                    // banked flight turns the aircraft
      _q.setFromAxisAngle(Y, -0.95 * sinBank * clamp(kt / 150, 0.4, 1) * dt);
      this.quat.premultiply(_q);
    }
    this.quat.normalize();

    // Speed: thrust (afterburner above 75% throttle), drag, climb/dive, wheel friction and braking.
    const thrust = 3.5 * this.throttle + 3.5 * clamp((this.throttle - 0.75) / 0.25, 0, 1);
    let a = thrust - 0.008 * this.speed * (0.4 + (1 - this.throttle)) - G * 0.6 * f.y;
    if (this.onGround) a -= 0.6 + (this.gearDown ? 0 : 10) + (this.throttle < 0.05 ? 2.5 : 0);
    this.speed = clamp(this.speed + a * dt, 0, this.maxMs);

    // Slow airborne flight sinks.
    const sink = this.onGround ? 0 : (1 - clamp((kt - 90) / 30, 0, 1)) * 22;
    this.vy += (-sink - this.vy) * Math.min(1, dt * 1.5);

    const fwd = f.set(0, 0, 1).applyQuaternion(this.quat);
    const prevY = this.pos.y;
    this.pos.addScaledVector(fwd, this.speed * dt);
    this.pos.y += this.vy * dt;

    const gy = this.groundAt(this.pos.x, this.pos.z);
    const contact = gy + (this.gearDown ? this.restHeight : this.belly);
    if (this.pos.y <= contact) {
      if (!this.onGround) this.touchdown = Math.max(1, -this.vs);
      this.pos.y = contact; this.vy = 0; this.onGround = true;
      if (fwd.y < 0) { _q.setFromAxisAngle(X, Math.asin(fwd.y)); this.quat.multiply(_q); }   // nose can't dig in
    } else if (this.pos.y > contact + 0.2) this.onGround = false;

    this.kt = this.speed / KT;
    this.alt = this.pos.y - gy - this.restHeight;
    this.vs += ((this.pos.y - prevY) / Math.max(dt, 1e-4) - this.vs) * Math.min(1, dt * 4);
    this.heading = (Math.atan2(fwd.x, -fwd.z) / D2R + 360) % 360;
    this.pitchDeg = Math.asin(clamp(fwd.y, -1, 1)) / D2R;
  }
}
