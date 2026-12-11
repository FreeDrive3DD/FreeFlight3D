import * as THREE from 'three';

const tex = (w, h, draw) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

function groundTexture() {
  const t = tex(256, 256, g => {
    g.fillStyle = '#69744f'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${Math.random() > 0.5 ? '160,150,110' : '45,60,35'},${0.05 + Math.random() * 0.12})`;
      const r = 1 + Math.random() * 5;
      g.fillRect(Math.random() * 256, Math.random() * 256, r, r);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(400, 400);   // one tile = 100 m on the 40 km plane
  return t;
}

const runwayTexture = () => tex(64, 2048, g => {
  g.fillStyle = '#2b2d31'; g.fillRect(0, 0, 64, 2048);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.06})`;
    g.fillRect(Math.random() * 64, Math.random() * 2048, 2, 2 + Math.random() * 6);
  }
  g.fillStyle = '#e8e8e8';
  g.fillRect(2, 0, 1.5, 2048); g.fillRect(60.5, 0, 1.5, 2048);                 // edge lines
  for (let y = 80; y < 1970; y += 64) g.fillRect(31, y, 2, 32);                  // centre dashes
  for (const y0 of [24, 1980]) for (let i = 0; i < 8; i++) g.fillRect(8 + i * 6.5, y0, 3, 44);   // thresholds
  for (const y0 of [330, 1678]) { g.fillRect(12, y0, 8, 40); g.fillRect(44, y0, 8, 40); }       // aim points
});

/** Temporary home airfield (runway 3 km along Z, taxiway, apron, hangars, tower, lights) on an endless ground plane. */
export function createAirfield() {
  const group = new THREE.Group();
  const gt = groundTexture();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: gt, roughness: 0.95 }));
  ground.position.y = -0.05;
  group.add(ground);

  const runway = new THREE.Mesh(new THREE.PlaneGeometry(60, 3000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: runwayTexture(), roughness: 0.85 }));
  runway.position.y = 0.02;
  group.add(runway);

  const flat = new THREE.MeshStandardMaterial({ color: 0x2f3237, roughness: 0.9 });
  const strip = (w, l, x, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), flat);
    m.position.set(x, 0.02, z);
    group.add(m);
  };
  strip(18, 2900, 85, 0);
  for (const z of [-1300, 0, 1300]) strip(55, 18, 57.5, z);
  strip(160, 240, 170, 350);

  const wall = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.7, metalness: 0.3 });
  const door = new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.8 });
  for (const z of [300, 400]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(46, 12, 60), wall);
    h.position.set(150, 6, z);
    const d = new THREE.Mesh(new THREE.PlaneGeometry(30, 9).rotateY(-Math.PI / 2), door);
    d.position.set(126.95, 4.5, z);
    group.add(h, d);
  }

  const tower = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.5, 38, 16), wall);
  shaft.position.y = 19;
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(7, 5.5, 5, 16),
    new THREE.MeshPhysicalMaterial({ color: 0x16222e, metalness: 0.2, roughness: 0.05, clearcoat: 1 }));
  cab.position.y = 40.5;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 0.8, 16), door);
  roof.position.y = 43.4;
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa030).multiplyScalar(8) }));
  beacon.position.y = 44.8;
  tower.add(shaft, cab, roof, beacon);
  tower.position.set(110, 0, 150);
  group.add(tower);

  const dots = (pts, color) => {   // bright instanced lamps; bloom makes them glow
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 6, 6),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(6) }), pts.length);
    const m = new THREE.Matrix4();
    pts.forEach(([x, z], i) => mesh.setMatrixAt(i, m.setPosition(x, 0.5, z)));
    mesh.frustumCulled = false;
    group.add(mesh);
  };
  const edge = [], thr = [], taxi = [];
  for (let z = -1500; z <= 1500; z += 30) edge.push([-31, z], [31, z]);
  for (let x = -30; x <= 30; x += 5) thr.push([x, 1503], [x, -1503]);
  for (let z = -1450; z <= 1450; z += 40) taxi.push([75, z], [95, z]);
  dots(edge, 0xffffff); dots(thr, 0x30ff60); dots(taxi, 0x3070ff);

  return {
    group,
    update(pos) {   // endless ground: follow the aircraft and scroll the texture to match
      ground.position.x = pos.x; ground.position.z = pos.z;
      gt.offset.set(pos.x / 100, -pos.z / 100);
    },
  };
}
