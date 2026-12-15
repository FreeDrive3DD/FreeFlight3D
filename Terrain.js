import * as THREE from 'three';
import { buildingTextures } from '../utils/textures.js';
import { sample, smoothstep, rand, rng, roadDist } from './WorldGen.js';

const CHUNK = 2048, RADIUS = 4;
const COLORS = [[0.78, 0.64, 0.40], [0.50, 0.55, 0.50], [0.34, 0.48, 0.20], [0.13, 0.26, 0.11], [0.30, 0.46, 0.22], [0.40, 0.40, 0.42], [0.55, 0.50, 0.35]];
const mix = (c, i, t, tr, tg, tb) => { c[i] += (tr - c[i]) * t; c[i + 1] += (tg - c[i + 1]) * t; c[i + 2] += (tb - c[i + 2]) * t; };

function shade(col, k, Wt, h, ny, jit, pad, river) {
  const c = [0, 0, 0];
  for (let t = 0; t < 7; t++) {
    const w = Wt[k * 7 + t];
    if (w < 0.004) continue;
    let [r, g, b] = COLORS[t];
    if (t === 1) { const s = smoothstep(380, 520, h + (jit - 0.5) * 90); r += (0.95 - r) * s; g += (0.97 - g) * s; b += (1 - b) * s; }   // snow caps
    c[0] += w * r; c[1] += w * g; c[2] += w * b;
  }
  const v = 0.9 + jit * 0.2;
  c[0] *= v; c[1] *= v; c[2] *= v;
  mix(c, 0, Math.min(1, Math.max(0, (0.82 - ny) * 4)), 0.40, 0.37, 0.34);                  // steep slopes show rock
  if (h < 0) mix(c, 0, Math.min(1, 0.2 - h / 25), 0.10, 0.18, 0.22);                         // seabed
  else if (h < 8) mix(c, 0, (1 - h / 8) * 0.85, 0.80, 0.72, 0.50);                           // beaches
  if (river > 0) mix(c, 0, Math.min(1, river * 1.4), 0.13, 0.27, 0.38);                      // rivers
  if (pad > 0) mix(c, 0, pad * 0.8, 0.42, 0.44, 0.38);                                       // airport ground
  col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
}

const TREE = new THREE.ConeGeometry(5, 20, 6).translate(0, 10, 0);
// Four building heights. Window UVs are scaled to real size so the window grid never stretches.
const HEIGHTS = [28, 55, 95, 150];
function windowUVs(g, H) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    if (i >= 8 && i < 16) uv.setXY(i, 0.01, 0.01);   // roof and floor: plain facade colour
    else uv.setXY(i, uv.getX(i) * 3.125, uv.getY(i) * H / 16);
  }
}
const BLDG = HEIGHTS.map(H => { const g = new THREE.BoxGeometry(50, H, 50).translate(0, H / 2, 0); windowUVs(g, H); return g; });
const WIN = buildingTextures();
const TREE_MAT = new THREE.MeshStandardMaterial({ roughness: 0.9 });
const BLDG_MAT = new THREE.MeshStandardMaterial({ map: WIN.map, emissiveMap: WIN.emissive, emissive: 0xffd89a, emissiveIntensity: 0, roughness: 0.55, metalness: 0.3 });

function makeTrees(ox, oz, rnd, o) {
  const mesh = new THREE.InstancedMesh(TREE, TREE_MAT, 420), m = new THREE.Matrix4(), c = new THREE.Color();
  let n = 0;
  for (let i = 0; i < 420; i++) {
    const x = ox + rnd() * CHUNK, z = oz + rnd() * CHUNK, r = rnd();
    sample(x, z, o);
    const p = o.w[3] * 0.9 + o.w[2] * 0.06 + (o.h < 340 ? o.w[1] * 0.12 : 0);
    if (r > p || o.h < 4 || o.pad > 0.02 || o.river > 0.05 || roadDist(x, z) < 14) continue;
    const h0 = o.h;
    if (Math.abs(sample(x + 10, z, o).h - h0) > 6 || Math.abs(sample(x, z + 10, o).h - h0) > 6) continue;
    const s = 0.7 + rnd() * 0.9;
    m.makeScale(s, s * (0.8 + rnd() * 0.6), s).setPosition(x - ox, h0 - 1, z - oz);
    mesh.setMatrixAt(n, m);
    mesh.setColorAt(n++, c.setRGB(0.08 + rnd() * 0.06, 0.2 + rnd() * 0.1, 0.07));
  }
  mesh.count = n;
  return mesh;
}

function makeCity(ox, oz, rnd, o) {
  const CELL = 96, N = Math.floor(CHUNK / CELL);
  let any = false;
  for (const [fx, fz] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]]) if (sample(ox + fx * CHUNK, oz + fz * CHUNK, o).w[5] > 0.05) any = true;
  if (!any) return [];
  const meshes = BLDG.map(g => new THREE.InstancedMesh(g, BLDG_MAT, N * N)), counts = [0, 0, 0, 0], m = new THREE.Matrix4(), c = new THREE.Color();
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    if (ix % 5 === 0 || iz % 5 === 0) continue;     // gaps form the street grid
    const x = ox + (ix + 0.5) * CELL, z = oz + (iz + 0.5) * CELL, r = rnd();
    sample(x, z, o);
    if (o.w[5] < 0.7 || o.pad > 0.05 || o.river > 0.05 || o.h < 3 || r < 0.2 || roadDist(x, z) < 30) continue;
    const k = Math.min(3, Math.floor(r * r * r * 5 * (0.5 + o.w[5])));   // mostly low-rise, a few towers
    m.makeScale(0.8 + rnd() * 0.8, 1, 0.8 + rnd() * 0.8).setPosition(x - ox, o.h - 1, z - oz);
    meshes[k].setMatrixAt(counts[k], m);
    const g = 0.75 + rnd() * 0.25;
    meshes[k].setColorAt(counts[k]++, c.setRGB(g, g, g * (0.95 + rnd() * 0.1)));
  }
  return meshes.filter((mesh, k) => { mesh.count = counts[k]; return counts[k] > 0; });
}

/** Streams 2 km terrain chunks around the player. Resolution drops with distance; skirts hide LOD seams. */
export class Terrain {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.chunks = new Map();
    this.radius = 4; this.detail = 1; this.decorRing = 3;   // set from Settings
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  }

  lodFor(d) { return Math.round((d <= 1 ? 64 : d <= 3 ? 32 : 16) * this.detail); }

  prime(pos) {   // build the nearest chunks before the first frame; the rest stream in
    const r = this.radius;
    this.radius = Math.min(r, 2);
    this.update(pos, 1e9);
    this.radius = r;
  }

  update(pos, budgetMs = 6) {
    const pcx = Math.floor(pos.x / CHUNK), pcz = Math.floor(pos.z / CHUNK);
    const keep = new Set(), todo = [];
    const R = this.radius;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const dist = dx * dx + dz * dz;
      if (dist > (R + 0.5) ** 2) continue;
      const ring = Math.max(Math.abs(dx), Math.abs(dz)), key = `${pcx + dx},${pcz + dz}`;
      const n = this.lodFor(ring), decor = ring <= this.decorRing;
      keep.add(key);
      const ch = this.chunks.get(key);
      if (ch?.n !== n || ch?.decor !== decor) todo.push({ cx: pcx + dx, cz: pcz + dz, key, n, decor, dist });
    }
    for (const [key, ch] of this.chunks) if (!keep.has(key)) { this.remove(ch); this.chunks.delete(key); }
    todo.sort((a, b) => a.dist - b.dist);
    const t0 = performance.now();
    for (const t of todo) { this.build(t); if (performance.now() - t0 > budgetMs) break; }
  }

  /** Window lights: 0 by day, brighter at night. */
  setNight(n) { BLDG_MAT.emissiveIntensity = n * 1.6; }

  remove(ch) {
    this.group.remove(ch.g);
    ch.mesh.geometry.dispose();
    ch.extras.forEach(m => m.dispose());
  }

  build({ cx, cz, key, n, decor }) {
    const old = this.chunks.get(key);
    if (old) this.remove(old);
    const ox = cx * CHUNK, oz = cz * CHUNK, ds = CHUNK / n, G = n + 3, V = n + 1;
    const H = new Float32Array(G * G), Wt = new Float32Array(V * V * 7), PAD = new Float32Array(V * V), RIV = new Float32Array(V * V);
    const o = { h: 0, biome: 0, pad: 0, w: new Float32Array(7) };

    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {     // one extra ring of heights for normals
      sample(ox + (i - 1) * ds, oz + (j - 1) * ds, o);
      H[j * G + i] = o.h;
      if (i > 0 && i <= V && j > 0 && j <= V) { const k = (j - 1) * V + (i - 1); Wt.set(o.w, k * 7); PAD[k] = o.pad; RIV[k] = o.river; }
    }

    const col = new Float32Array(V * V * 3), nor = new Float32Array(V * V * 3);
    const gx = Math.round(ox / ds), gz = Math.round(oz / ds);
    for (let cj = 0; cj < V; cj++) for (let ci = 0; ci < V; ci++) {
      const k = cj * V + ci, p = (cj + 1) * G + ci + 1;
      const nx = H[p - 1] - H[p + 1], nz = H[p - G] - H[p + G], ny = 2 * ds, l = Math.hypot(nx, ny, nz);
      nor[k * 3] = nx / l; nor[k * 3 + 1] = ny / l; nor[k * 3 + 2] = nz / l;
      shade(col, k, Wt, H[p], ny / l, rand(gx + ci, gz + cj), PAD[k], RIV[k]);
    }

    // Grid with a skirt ring: outer vertices copy the edge but hang 90 m lower.
    const S = G, pos = new Float32Array(S * S * 3), cl = new Float32Array(S * S * 3), nm = new Float32Array(S * S * 3);
    for (let gj = 0; gj < S; gj++) for (let gi = 0; gi < S; gi++) {
      const ci = Math.min(n, Math.max(0, gi - 1)), cj = Math.min(n, Math.max(0, gj - 1));
      const skirt = gi === 0 || gj === 0 || gi === S - 1 || gj === S - 1, p = (gj * S + gi) * 3, k = (cj * V + ci) * 3;
      pos[p] = ci * ds; pos[p + 1] = H[(cj + 1) * G + ci + 1] - (skirt ? 90 : 0); pos[p + 2] = cj * ds;
      for (let q = 0; q < 3; q++) { cl[p + q] = col[k + q]; nm[p + q] = nor[k + q]; }
    }
    const idx = new Uint32Array((S - 1) * (S - 1) * 6);
    let t = 0;
    for (let j = 0; j < S - 1; j++) for (let i = 0; i < S - 1; i++) {
      const a = j * S + i, b = a + 1, c = a + S, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nm, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();

    const g = new THREE.Group(), mesh = new THREE.Mesh(geo, this.mat), extras = [];
    g.position.set(ox, 0, oz);
    mesh.receiveShadow = true;
    g.add(mesh);
    if (decor) {     // trees and buildings only on nearer chunks
      const rnd = rng((cx * 73856093) ^ (cz * 19349663) ^ 0x9e3779b9);
      for (const m of [makeTrees(ox, oz, rnd, o), ...makeCity(ox, oz, rnd, o)]) { g.add(m); extras.push(m); }
    }
    this.group.add(g);
    this.chunks.set(key, { g, mesh, n, decor, extras });
  }
}
