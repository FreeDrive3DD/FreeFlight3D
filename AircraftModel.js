import * as THREE from 'three';
import { DESIGNS } from './designs.js';
import { panelTexture } from '../utils/textures.js';

const { Mesh, Group, Vector2 } = THREE;
const HALF_PI = Math.PI / 2;

// Flat plate from [x, z] points. Lies in the XZ plane with its thickness going down from y = 0.
const plate = (pts, t) =>
  new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new Vector2(x, z))), { depth: t, bevelEnabled: false }).rotateX(HALF_PI);

// Trailing-edge z at span position x (root TE is pts[3], tip TE is pts[2]).
const teZ = (p, x) => {
  const [x0, z0] = p[3], [x1, z1] = p[2];
  return z0 + (z1 - z0) * (x - x0) / (x1 - x0);
};

const put = (o, x, y, z, parent) => { o.position.set(x, y, z); parent.add(o); return o; };
const ease = p => p * p * (3 - 2 * p);

function buildLeg(len, wheelR, M) {
  const g = new Group();
  g.add(new Mesh(new THREE.CylinderGeometry(0.05, 0.07, len, 8).translate(0, -len / 2, 0), M.metal));
  g.add(new Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 20).rotateZ(HALF_PI).translate(0, -len, 0), M.tyre));
  return g;
}

// A fixed plate plus hinged control surfaces (hinge line along local X, trailing edge toward -Z).
function lifting(plan, g, side, M, surfaces) {
  put(new Mesh(plate(plan.pts, plan.t), M.skin), 0, plan.y, 0, g);
  for (const [key, c] of Object.entries(plan.ctrl)) {
    const s = new Mesh(new THREE.BoxGeometry(c.w, 0.07, c.c).translate(c.w / 2, 0, -c.c / 2), M.skin);
    s.userData.side = side;
    put(s, c.x, plan.y - plan.t / 2, teZ(plan.pts, c.x + c.w / 2) + c.c * 0.6, g);
    surfaces[key].push(s);
  }
}

/**
 * Builds a fighter from the data in designs.js.
 * update(dt, t, { throttle 0..1, pitch/roll/yaw -1..1 }) moves control surfaces, flames and lights.
 * Positive pitch = nose up, positive roll = roll right, positive yaw = nose right.
 */
export function createAircraft(id) {
  const d = DESIGNS[id];
  const root = new Group();
  root.name = id;

  const plateTex = panelTexture(0.5, 0.5);
  const M = {
    skin: new THREE.MeshPhysicalMaterial({ color: d.colors.skin, metalness: 0.5, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.25, map: plateTex, bumpMap: plateTex, bumpScale: 0.6, side: THREE.DoubleSide }),
    dark: new THREE.MeshStandardMaterial({ color: d.colors.dark, metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide }),
    glass: new THREE.MeshPhysicalMaterial({ color: d.colors.glass, metalness: 0.2, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.05 }),
    metal: new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: 0.9, roughness: 0.3 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.9 }),
  };
  M.hull = M.skin.clone();   // fuselage gets finer panel tiling than the flat plates
  M.hull.map = M.hull.bumpMap = panelTexture(10, 7);
  const glow = (color, opacity) => new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(3), transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const surfaces = { aileron: [], flap: [], elevator: [], rudder: [] };
  const each = (both, fn) => (both ? [1, -1] : [1]).forEach(side => {
    const g = new Group();
    g.scale.x = side;           // mirrors the left-hand copy
    root.add(g);
    fn(g, side);
  });

  // Fuselage: a lathe profile (radius, z) squashed to the cross-section of each design.
  const fus = new Mesh(new THREE.LatheGeometry(d.fuselage.map(([r, z]) => new Vector2(r, z)), 28).rotateX(HALF_PI), M.hull);
  fus.scale.set(d.squash[0], d.squash[1], 1);
  root.add(fus);

  for (const { p, s } of d.intakes) {
    for (const sx of (p[0] === 0 ? [1] : [1, -1])) {
      put(new Mesh(new THREE.BoxGeometry(...s), M.skin), sx * p[0], p[1], p[2], root);
      put(new Mesh(new THREE.BoxGeometry(s[0] * 0.8, s[1] * 0.8, 0.1), M.dark), sx * p[0], p[1], p[2] + s[2] / 2 + 0.02, root);
    }
  }

  const canopy = new Mesh(new THREE.SphereGeometry(1, 24, 14), M.glass);
  canopy.scale.set(...d.canopy.s);
  put(canopy, ...d.canopy.p, root);

  each(true, (g, side) => {
    lifting(d.wing, g, side, M, surfaces);
    if (d.tipMissile) {
      const tx = d.wing.pts[1][0], tz = (d.wing.pts[1][1] + d.wing.pts[2][1]) / 2, ty = d.wing.y - d.wing.t / 2;
      put(new Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3, 10).rotateX(HALF_PI), M.metal), tx, ty, tz, g);
      put(new Mesh(new THREE.ConeGeometry(0.1, 0.5, 10).rotateX(HALF_PI), M.dark), tx, ty, tz + 1.75, g);
    }
  });
  each(true, (g, side) => lifting(d.tail, g, side, M, surfaces));
  each(d.fins.both, (g, side) => {
    g.position.set(side * d.fins.x, d.fins.y, 0);
    g.rotation.z = side * d.fins.cant;   // canted outward; local +X runs up the fin
    lifting(d.fins.plan, g, side, M, surfaces);
  });

  // Engines: nozzle plus two additive flame cones (base at the nozzle, tip trailing behind).
  const tailZ = d.fuselage[0][1];
  const flames = d.nozzles.map(n => {
    put(new Mesh(new THREE.CylinderGeometry(n.r, n.r * 0.8, 0.9, 20, 1, true).rotateX(HALF_PI), M.dark), n.x, n.y, tailZ + 0.2, root);
    const outer = put(new Mesh(new THREE.ConeGeometry(n.r * 0.85, 4.5, 16, 1, true).translate(0, 2.25, 0).rotateX(-HALF_PI), glow(0xff8a3d, 0.5)), n.x, n.y, tailZ - 0.2, root);
    const inner = put(new Mesh(new THREE.ConeGeometry(n.r * 0.45, 2.6, 12, 1, true).translate(0, 1.3, 0).rotateX(-HALF_PI), glow(0xcfe6ff, 0.8)), n.x, n.y, tailZ - 0.2, root);
    return [outer, inner];
  });

  // Landing gear: nose leg folds back, main legs fold inward.
  const gear = { p: 1, target: 1 };
  const [gx, gy, gz] = d.gear.mains;
  const nose = put(buildLeg(d.gear.len, 0.25, M), d.gear.nose[0], d.gear.nose[1], d.gear.nose[2], root);
  const mains = [1, -1].map(side => {
    const m = put(buildLeg(d.gear.len, 0.33, M), side * gx, gy, gz, root);
    m.userData.side = side;
    return m;
  });
  const restHeight = -Math.min(d.gear.nose[1] - d.gear.len - 0.25, gy - d.gear.len - 0.33);

  // Lights: red left tip, green right tip, white tail, white strobes, nose landing light.
  const tip = d.wing.pts[1], tipZ = (tip[1] + d.wing.pts[2][1]) / 2, tipY = d.wing.y - d.wing.t / 2;
  const lamp = (color, x, y, z, r = 0.1) => put(new Mesh(new THREE.SphereGeometry(r, 8, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(6) })), x, y, z, root);
  lamp(0xff2020, tip[0], tipY, tipZ - 0.3);    // +X is the aircraft's left: red
  lamp(0x20ff40, -tip[0], tipY, tipZ - 0.3);   // -X is the right: green
  lamp(0xffffff, 0, 0.35, tailZ + 0.4, 0.08);
  const strobes = [lamp(0xffffff, -tip[0], tipY - 0.12, tipZ, 0.12), lamp(0xffffff, tip[0], tipY - 0.12, tipZ, 0.12)];
  const landing = lamp(0xfff3c0, 0, d.gear.nose[1] + 0.15, d.gear.nose[2] + 0.25, 0.14);

  root.traverse(o => { if (o.isMesh && !o.material.isMeshBasicMaterial) o.castShadow = true; });   // lamps and flames cast none

  const length = d.fuselage.at(-1)[1] - d.fuselage[0][1];
  const radius = Math.max(length / 2, tip[0]) * 1.05;

  return {
    id, group: root, canopy, tip: tip[0], tipZ, tailZ, nozzles: d.nozzles.map(n => [n.x, n.y]), radius, restHeight,   // restHeight: hip-to-ground distance with gear down
    get gearProgress() { return gear.p; },
    setGear(down, immediate = false) {
      gear.target = down ? 1 : 0;
      if (immediate) gear.p = gear.target;
    },
    update(dt, t, { throttle = 0, pitch = 0, roll = 0, yaw = 0 } = {}) {
      gear.p += Math.max(-dt / 2.5, Math.min(dt / 2.5, gear.target - gear.p));
      const e = ease(gear.p);
      nose.rotation.x = (1 - e) * HALF_PI;
      for (const m of mains) m.rotation.z = -m.userData.side * (1 - e) * HALF_PI;
      nose.visible = mains[0].visible = mains[1].visible = gear.p > 0.01;
      landing.visible = gear.p > 0.95;

      for (const s of surfaces.aileron) s.rotation.x = -roll * 0.45 * s.userData.side;
      for (const s of surfaces.flap) s.rotation.x = -e * 0.35;
      for (const s of surfaces.elevator) s.rotation.x = pitch * 0.4;
      for (const s of surfaces.rudder) s.rotation.x = -yaw * 0.35 * s.userData.side;

      const w = 0.6 + 0.4 * throttle;
      flames.forEach(([outer, inner], k) => {
        const len = (0.25 + throttle * 0.95) * (1 + Math.sin(t * 47 + k * 2) * 0.06);
        outer.scale.set(w, w, len);
        inner.scale.set(w, w, len);
        outer.visible = inner.visible = throttle > 0.05;
      });
      const flash = (t % 1.1) < 0.09;
      for (const s of strobes) s.visible = flash;
    },
    dispose() {
      root.traverse(o => {
        o.geometry?.dispose();
        if (o.material) [].concat(o.material).forEach(m => { m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); });
      });
    },
  };
}
