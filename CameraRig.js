import * as THREE from 'three';

const MODES = ['Chase', 'Cockpit', 'Left wing', 'Right wing'];
const FOLLOW = [5, 40, 12, 12];     // how tightly each view follows the aircraft's rotation
const _t = new THREE.Vector3(), _e = new THREE.Vector3(), _g = new THREE.Vector3(), _up = new THREE.Vector3(), _w = new THREE.Vector3(0, 1, 0), _eu = new THREE.Euler();

/** Four camera views. Offsets are blended in the aircraft's own frame, so switching views is smooth and fast flight never lags. */
export class CameraRig {
  constructor(camera, model) {
    this.camera = camera; this.model = model;
    this.i = 0; this.blend = 0;
    this.eye = new THREE.Vector3(); this.tgt = new THREE.Vector3(); this.fq = new THREE.Quaternion();
    model.canopy.visible = true;
    this.lookYaw = 0; this.lookPitch = 0; this.dragging = false;   // free-look offsets (right mouse button)
  }
  get name() { return MODES[this.i]; }

  drag(yaw, pitch) {
    this.lookYaw = Math.max(-Math.PI, Math.min(Math.PI, this.lookYaw + yaw));
    this.lookPitch = Math.max(-1.2, Math.min(1.2, this.lookPitch + pitch));
  }

  next() {
    this.i = (this.i + 1) % MODES.length;
    this.blend = 0.7;
    this.model.canopy.visible = this.i !== 1;   // see through the canopy in the cockpit
  }

  desired() {
    const m = this.model, r = m.radius;
    switch (this.i) {
      case 0: _e.set(0, r * 0.22, -r * 1.45); _g.set(0, 0.3, r * 0.4); break;
      case 1: { const c = m.canopy; _e.set(0, c.position.y + c.scale.y * 0.8, c.position.z + c.scale.z * 0.2); _g.set(0, _e.y, _e.z + 200); break; }
      default: { const s = this.i === 2 ? 1 : -1;   // +X is the aircraft's left
        _e.set(s * (m.tip + 2.5), 1.4, m.tipZ - 3); _g.set(0, 0.3, m.tipZ + 2); }
    }
    _eu.set(this.lookPitch, this.lookYaw, 0, 'YXZ');
    _e.applyEuler(_eu); _g.applyEuler(_eu);
  }

  snap(quat) {
    this.fq.copy(quat); this.desired();
    this.eye.copy(_e); this.tgt.copy(_g);
  }

  update(dt, pos, quat) {
    this.blend = Math.max(0, this.blend - dt);
    if (!this.dragging) { const k = 1 - Math.exp(-dt * 3); this.lookYaw -= this.lookYaw * k; this.lookPitch -= this.lookPitch * k; }   // recentre
    this.desired();
    const a = 1 - Math.exp(-dt * (this.blend > 0 ? 5 : 30));
    this.eye.lerp(_e, a); this.tgt.lerp(_g, a);
    this.fq.slerp(quat, 1 - Math.exp(-dt * FOLLOW[this.i]));

    this.camera.position.copy(this.eye).applyQuaternion(this.fq).add(pos);
    _t.copy(this.tgt).applyQuaternion(this.fq).add(pos);
    _up.set(0, 1, 0).applyQuaternion(this.fq);
    if (this.i === 0) _up.lerp(_w, 0.5);
    this.camera.up.copy(_up);
    this.camera.lookAt(_t);
  }
}
