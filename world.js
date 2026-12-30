// City: roads, buildings, palms, ramps, knock-over props, ground height, collision queries.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const P = 84, N = 7, ROAD = 20, LANE = 4.6;
export const SIZE = P * N, EDGE = 12, BEACH = 62;
export const BLOCK = P - ROAD;

let seed = 1207;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = a => a[(rnd() * a.length) | 0];

export const boxes = [];      // solid walls {x0,x1,z0,z1,h}
export const posts = [];      // solid trunks {x,z,r}
export const ramps = [];      // {x,z,yaw,w,l,h}
export const props = [];      // loose street stuff
const cells = new Map();
const CELL = 21;
const key = (i, j) => i * 4096 + j;
function put(kind, o, x0, x1, z0, z1) {
  for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
    for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = key(i + 50, j + 50);
      let c = cells.get(k); if (!c) cells.set(k, c = { b: [], p: [] });
      c[kind].push(o);
    }
}
const EMPTY = { b: [], p: [] };
export const cellAt = (x, z) => cells.get(key(Math.floor(x / CELL) + 50, Math.floor(z / CELL) + 50)) || EMPTY;

function addBox(x0, x1, z0, z1, h) {
  const b = { x0, x1, z0, z1, h }; boxes.push(b);
  put('b', b, x0 - 2, x1 + 2, z0 - 2, z1 + 2);
}
function addPost(x, z, r) { const p = { x, z, r }; posts.push(p); put('p', p, x - 3, x + 3, z - 3, z + 3); }

export function rampHeight(x, z) {
  let h = 0;
  for (const r of ramps) {
    const dx = x - r.x, dz = z - r.z;
    if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
    const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
    const f = dx * s + dz * c, q = dx * c - dz * s;
    if (Math.abs(q) < r.w / 2 && f > -r.l / 2 && f < r.l / 2) {
      const t = f / r.l + .5;
      h = Math.max(h, r.h * t * t * (1.6 - .6 * t));
    }
  }
  return h;
}

// Push a circle out of the city. Returns contact {nx,nz,d} or null.
const hit = { nx: 0, nz: 0, d: 0 };
export function wallHit(x, z, r) {
  hit.d = 0;
  const lim = (d, nx, nz) => { if (d > hit.d) { hit.d = d; hit.nx = nx; hit.nz = nz; } };
  lim(-EDGE + r - x, 1, 0); lim(x - (SIZE + EDGE + BEACH) + r, -1, 0);
  lim(-EDGE + r - z, 0, 1); lim(z - (SIZE + EDGE) + r, 0, -1);
  const c = cellAt(x, z);
  for (const b of c.b) {
    if (x < b.x0 - r || x > b.x1 + r || z < b.z0 - r || z > b.z1 + r) continue;
    const qx = Math.max(b.x0, Math.min(x, b.x1)), qz = Math.max(b.z0, Math.min(z, b.z1));
    let dx = x - qx, dz = z - qz; const d2 = dx * dx + dz * dz;
    if (d2 > r * r) continue;
    if (d2 > 1e-6) { const d = Math.sqrt(d2); lim(r - d, dx / d, dz / d); }
    else {
      const a = x - b.x0, e = b.x1 - x, f = z - b.z0, g = b.z1 - z, m = Math.min(a, e, f, g);
      if (m === a) lim(a + r, -1, 0); else if (m === e) lim(e + r, 1, 0);
      else if (m === f) lim(f + r, 0, -1); else lim(g + r, 0, 1);
    }
  }
  for (const p of c.p) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || .01;
    if (d < r + p.r) lim(r + p.r - d, dx / d, dz / d);
  }
  return hit.d > 0 ? hit : null;
}

// Line of sight through buildings
export function clear(ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  for (const b of boxes) {
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-6) { if (ax < b.x0 || ax > b.x1) continue; }
    else { let u = (b.x0 - ax) / dx, v = (b.x1 - ax) / dx; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) continue; }
    if (Math.abs(dz) < 1e-6) { if (az < b.z0 || az > b.z1) continue; }
    else { let u = (b.z0 - az) / dz, v = (b.z1 - az) / dz; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) continue; }
    return false;
  }
  return true;
}

// ---------- textures ----------
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Each tile is 4 bays x 4 floors. kind: 0 deco, 1 glass tower, 2 balcony condo
function facade(kind, glow) {
  return canvas(256, 256, (g, w) => {
    g.fillStyle = glow ? '#000' : '#fff'; g.fillRect(0, 0, w, w);
    const s = 64; let r = 7 + kind * 31; const rr = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * s, y = j * s, lit = rr() < .36, warm = pick(['#ffd08a', '#ffc070', '#ffe6bd', '#8fd8e8']);
      const box = kind === 1 ? [3, 5, 58, 52] : kind === 2 ? [8, 8, 48, 38] : [16, 14, 32, 36];
      if (glow) { if (lit) { g.fillStyle = warm; g.fillRect(x + box[0], y + box[1], box[2], box[3]); } continue; }
      if (kind === 0) { g.fillStyle = '#e6ddd4'; g.fillRect(x, y + 56, s, 4); g.fillStyle = '#cfc4ba'; g.fillRect(x + 10, y + 8, 44, 5); }
      const gr = g.createLinearGradient(0, y + box[1], 0, y + box[1] + box[3]);
      gr.addColorStop(0, '#274457'); gr.addColorStop(.55, '#4f7587'); gr.addColorStop(1, '#1d3342');
      g.fillStyle = gr; g.fillRect(x + box[0], y + box[1], box[2], box[3]);
      g.fillStyle = 'rgba(255,190,140,.28)'; g.beginPath(); g.moveTo(x + box[0], y + box[1] + box[3]); g.lineTo(x + box[0] + box[2] * .5, y + box[1]); g.lineTo(x + box[0] + box[2] * .8, y + box[1]); g.lineTo(x + box[0] + box[2] * .3, y + box[1] + box[3]); g.fill();
      if (kind === 0) { g.fillStyle = '#d8cec5'; g.fillRect(x + 31, y + 14, 2, 36); }
      if (kind === 2) { g.fillStyle = '#c9c1ba'; g.fillRect(x, y + 48, s, 5); g.fillStyle = '#aab6ba'; for (let k = 0; k < 8; k++) g.fillRect(x + 3 + k * 8, y + 34, 2, 14); g.fillRect(x, y + 33, s, 2); }
    }
  });
}

function prism(x, z, w, d, y0, y1, col, bay = 3.6, floor = 3.6) {
  const g = new THREE.BoxGeometry(w, y1 - y0, d); g.translate(x, (y0 + y1) / 2, z);
  const uv = g.attributes.uv, n = g.attributes.normal, h = y1 - y0;
  for (let i = 0; i < uv.count; i++) {
    if (Math.abs(n.getY(i)) > .5) uv.setXY(i, .01, .015);
    else { const len = Math.abs(n.getX(i)) > .5 ? d : w; uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(len / bay)) / 4, uv.getY(i) * Math.max(1, Math.round(h / floor)) / 4); }
  }
  return paint(g, col);
}
export function paint(g, col) {
  const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
export const bx = (w, h, d, x, y, z, col, ry = 0, rx = 0, rz = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
  g.translate(x, y, z); return col === undefined ? g : paint(g, col);
};
const flat = (x0, x1, z0, z1, y, col) => bx(x1 - x0, .02, z1 - z0, (x0 + x1) / 2, y, (z0 + z1) / 2, col);
export const merge = a => mergeGeometries(a.map(g => g.index ? g.toNonIndexed() : g));

const PASTEL = ['#f3a88f', '#f7d9a6', '#8fcfc4', '#f2b8c0', '#fbf0e0', '#a9d3e6', '#f5c77e', '#e88f86', '#d8e6d0'];
const TOWER = ['#dfe6ea', '#f1e4d6', '#b9ccd6', '#e9d3c6'];
const SIGNS = ['#ff3d7f', '#19e3d6', '#ffb000', '#ff6a3d'];

export const garage = { x: 0, z: 0 };
export const blockType = [];
export const lamps = [];

export function build(scene) {
  const fac = [[], [], []], solid = [], neon = [], ground = [], paintw = [];
  const palmAt = [], lampAt = [];

  // base asphalt + sand + sea
  ground.push(flat(-EDGE - 2, SIZE + EDGE, -EDGE - 2, SIZE + EDGE + 2, -.02, '#474d5c'));
  ground.push(flat(SIZE + EDGE, SIZE + EDGE + BEACH + 3, -90, SIZE + 90, -.02, '#f0cf9c'));
  // perimeter walls and far skyline
  const wall = (x0, x1, z0, z1) => solid.push(bx(x1 - x0, 1.3, z1 - z0, (x0 + x1) / 2, .65, (z0 + z1) / 2, '#e9ded0'));
  wall(-EDGE - 1, -EDGE, -EDGE, SIZE + EDGE); wall(-EDGE, SIZE + EDGE + BEACH, -EDGE - 1, -EDGE); wall(-EDGE, SIZE + EDGE + BEACH, SIZE + EDGE, SIZE + EDGE + 1);
  ground.push(flat(-190, -EDGE - 1, -190, SIZE + 190, -.05, '#5d7a54'), flat(-EDGE - 1, SIZE + EDGE, -190, -EDGE - 1, -.05, '#5d7a54'), flat(-EDGE - 1, SIZE + EDGE, SIZE + EDGE + 1, SIZE + 190, -.05, '#5d7a54'));
  for (let i = 0; i < 46; i++) {
    const side = i % 3, t = rnd() * (SIZE + 60) - 30, off = 34 + rnd() * 70, w = 16 + rnd() * 16, h = 16 + rnd() * 62;
    const x = side === 0 ? -EDGE - off : t, z = side === 0 ? t : side === 1 ? -EDGE - off : SIZE + EDGE + off;
    fac[1 + (i & 1)].push(prism(x, z, w, w, 0, h, pick(TOWER)));
  }

  // road paint
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) {
    const c = i * P, a = j * P + ROAD / 2 + 3, b = (j + 1) * P - ROAD / 2 - 3;
    for (const o of [-.22, .22]) { paintw.push(flat(c + o - .07, c + o + .07, a, b, .012, '#f0b428'), flat(a, b, c + o - .07, c + o + .07, .012, '#f0b428')); }
    for (const e of [a - 2.4, b + .4]) for (let k = -4; k <= 4; k++) {
      paintw.push(flat(c + k * 2 - .45, c + k * 2 + .45, e, e + 2, .012, '#e8e4dc'), flat(e, e + 2, c + k * 2 - .45, c + k * 2 + .45, .012, '#e8e4dc'));
    }
  }

  // blocks
  const special = { '3,3': 'garage', '1,1': 'park', '5,1': 'lot', '1,5': 'lot', '4,5': 'park', '6,3': 'park', '2,3': 'lot' };
  for (let i = 0; i < N; i++) { blockType[i] = []; for (let j = 0; j < N; j++) {
    const x0 = i * P + ROAD / 2, z0 = j * P + ROAD / 2, x1 = x0 + BLOCK, z1 = z0 + BLOCK, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const type = blockType[i][j] = special[i + ',' + j] || (rnd() < .5 ? 'deco' : 'tower');
    ground.push(flat(x0, x1, z0, z1, .02, '#c9beb2'));
    paintw.push(flat(x0, x1, z0, z0 + .25, .035, '#efe6da'), flat(x0, x1, z1 - .25, z1, .035, '#efe6da'), flat(x0, x0 + .25, z0, z1, .035, '#efe6da'), flat(x1 - .25, x1, z0, z1, .035, '#efe6da'));
    for (let k = 0; k < 4; k++) {
      const t = 8 + k * 16;
      palmAt.push([x0 + t, z0 + 1.6], [x0 + t, z1 - 1.6]);
      if (k % 2) palmAt.push([x0 + 1.6, z0 + t], [x1 - 1.6, z0 + t]);
    }
    lampAt.push([x0 + 32, z0 + .9, 0], [x0 + 32, z1 - .9, Math.PI], [x0 + .9, z0 + 32, Math.PI / 2], [x1 - .9, z0 + 32, -Math.PI / 2]);
    const prop = (kind, x, z) => props.push({ kind, x, z, y: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: rnd() * 6, wx: 0, wy: 0, home: [x, z], moved: 0 });
    prop('bin', x0 + 3.2, z0 + 22); prop('bin', x1 - 3.2, z0 + 44);
    if (rnd() < .6) prop('hydrant', x0 + 24, z1 - 1.2);

    if (type === 'park') {
      ground.push(flat(x0 + 5, x1 - 5, z0 + 5, z1 - 5, .03, '#7fa65a'), flat(cx - 5, cx + 5, z0, z1, .045, '#d9cdbd'), flat(x0, x1, cz - 5, cz + 5, .045, '#d9cdbd'));
      ramps.push({ x: cx, z: cz - 15, yaw: 0, w: 6, l: 8, h: 2.1 }, { x: cx, z: cz + 15, yaw: Math.PI, w: 6, l: 8, h: 2.1 });
      for (let k = 0; k < 8; k++) palmAt.push([x0 + 10 + rnd() * 14 + (k & 1) * 30, z0 + 10 + rnd() * 14 + (k & 2) * 15]);
    } else if (type === 'lot') {
      ground.push(flat(x0 + 5, x1 - 5, z0 + 5, z1 - 5, .03, '#4b4d56'));
      for (let k = 0; k < 9; k++) paintw.push(flat(x0 + 10 + k * 5.5, x0 + 10.2 + k * 5.5, z0 + 7, z0 + 13, .045, '#e8e4dc'), flat(x0 + 10 + k * 5.5, x0 + 10.2 + k * 5.5, z1 - 13, z1 - 7, .045, '#e8e4dc'));
      ramps.push({ x: cx - 14, z: cz, yaw: Math.PI / 2, w: 7, l: 9, h: 2.6 }, { x: cx + 14, z: cz, yaw: -Math.PI / 2, w: 7, l: 9, h: 2.6 });
      for (let k = 0; k < 10; k++) prop('cone', cx - 18 + k * 4, cz + 10);
    } else if (type === 'garage') {
      ground.push(flat(x0 + 5, x1 - 5, z0 + 5, z1 - 5, .03, '#5a5c66'));
      const bz = z1 - 16; addBox(x0 + 8, x1 - 8, bz, z1 - 5, 8);
      solid.push(bx(48, 8, 11, cx, 4, bz + 5.5, '#23262e'), bx(50, .8, 13, cx, 8.2, bz + 5.5, '#ffd21a'), bx(26, .5, 7, cx, 6, bz - 3.5, '#ffd21a'));
      for (const o of [-14, 0, 14]) { solid.push(bx(9.5, 4.8, .2, cx + o, 2.4, bz - .1, '#8d95a1')); for (let k = 0; k < 6; k++) solid.push(bx(9.5, .06, .26, cx + o, .5 + k * .8, bz - .12, '#5c6470')); }
      neon.push(bx(26.2, .12, .12, cx, 5.7, bz - 7, '#fff2b0'), bx(50.2, .14, .14, cx, 7.7, bz - 1.1, '#ff3d7f'));
      garage.x = cx; garage.z = bz - 12;
    } else {
      // four corner lots with alleys between; some lots split
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const w = 23 + rnd() * 2, d = 23 + rnd() * 2;
        const lx = a ? x1 - 5 - w : x0 + 5, lz = b ? z1 - 5 - d : z0 + 5, mx = lx + w / 2, mz = lz + d / 2;
        const tall = type === 'tower' && rnd() < .7, h = tall ? 26 + rnd() * 46 : 7.2 + ((rnd() * 4) | 0) * 3.6;
        const col = tall ? pick(TOWER) : pick(PASTEL), f = fac[tall ? 1 + (rnd() * 2 | 0) : 0];
        addBox(lx, lx + w, lz, lz + d, h);
        if (tall) {
          f.push(prism(mx, mz, w - 3, d - 3, 4.4, h, col));
          solid.push(bx(w, 4.4, d, mx, 2.2, mz, '#e8ddd0'), bx(w + .5, .5, d + .5, mx, 4.5, mz, '#b9ada0'), bx(w - 9, 3, d - 9, mx, h + 1.5, mz, '#c9beb4'));
          if (rnd() < .5) neon.push(bx(w - 2.8, .3, d - 2.8, mx, h - .4, mz, pick(SIGNS)));
        } else {
          f.push(prism(mx, mz, w, d, 3.6, h, col));
          solid.push(bx(w, 3.6, d, mx, 1.8, mz, '#f4e9dc'), bx(w + 1, .4, d + 1, mx, h + .1, mz, '#fff6ea'), bx(w + 2.4, .28, d + 2.4, mx, 3.7, mz, pick(PASTEL)));
          // deco fin and sign on the street side
          const fz = b ? z1 - 5 + .3 : z0 + 5 - .3, sg = pick(SIGNS);
          solid.push(bx(2.4, h + 3, 1, mx, (h + 3) / 2 + 1.8, fz, col)); neon.push(bx(.35, h - 1, .3, mx, h / 2 + 3.2, fz + (b ? .6 : -.6), sg));
          neon.push(bx(w + 2.5, .1, d + 2.5, mx, 3.52, mz, pick(SIGNS)));
        }
        // shopfront glass
        const sz = b ? lz + d + .02 : lz - .02, sx = a ? lx + w + .02 : lx - .02;
        for (let k = 0; k < 4; k++) { solid.push(bx(w / 4 - 1, 2.4, .12, lx + w / 8 + k * w / 4, 1.6, sz, '#26414f'), bx(.12, 2.4, d / 4 - 1, sx, 1.6, lz + d / 8 + k * d / 4, '#26414f')); }
      }
    }
  } }
  // street ramps on the beach walk and a kicker on two avenues
  ramps.push({ x: SIZE + EDGE + 16, z: P * 2, yaw: 0, w: 8, l: 9, h: 2.4 }, { x: SIZE + EDGE + 16, z: P * 2 + 34, yaw: Math.PI, w: 8, l: 9, h: 2.4 }, { x: SIZE + EDGE + 16, z: P * 5, yaw: 0, w: 8, l: 9, h: 2.8 });
  for (let k = 0; k < 14; k++) palmAt.push([SIZE + EDGE + 6, k * 42 + 21]);

  // ramps mesh: curved wedge
  for (const r of ramps) {
    const seg = 7, pos = [], v = (q, f, h) => [q * r.w / 2, h, f * r.l - r.l / 2];
    const H = t => r.h * t * t * (1.6 - .6 * t);
    const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let k = 0; k < seg; k++) {
      const t = k / seg, u = (k + 1) / seg, h = H(t) + .02, g = H(u) + .02;
      quad(v(1, t, h), v(-1, t, h), v(-1, u, g), v(1, u, g));
      quad(v(1, t, 0), v(1, t, h), v(1, u, g), v(1, u, 0)); quad(v(-1, t, h), v(-1, t, 0), v(-1, u, 0), v(-1, u, g));
    }
    quad(v(1, 1, 0), v(1, 1, H(1)), v(-1, 1, H(1)), v(-1, 1, 0));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.rotateY(r.yaw); g.translate(r.x, 0, r.z); solid.push(paint(g, '#c98a52'));
    const edge = bx(r.w, .1, .5, 0, r.h, r.l / 2 - .25, '#ffd21a'); edge.rotateY(r.yaw); edge.translate(r.x, 0, r.z); solid.push(edge);
  }

  const std = o => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const add = (geos, mat, cast, recv) => { const m = new THREE.Mesh(merge(geos), mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; scene.add(m); return m; };
  const glowMats = [0, 1, 2].map(k => std({ map: facade(k), emissiveMap: facade(k, 1), emissive: 0xffffff, emissiveIntensity: .5 }));
  fac.forEach((f, k) => add(f, glowMats[k], true, false));
  add(solid, std({ side: THREE.DoubleSide }), true, true);
  const noise = canvas(256, 256, (g, w) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); for (let i = 0; i < 9000; i++) { const v = 200 + Math.random() * 55 | 0; g.fillStyle = `rgba(${v},${v},${v},.6)`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); } });
  const gm = merge(ground), gp = gm.attributes.position, gu = gm.attributes.uv; for (let i = 0; i < gp.count; i++) gu.setXY(i, gp.getX(i) / 9, gp.getZ(i) / 9);
  const groundMesh = new THREE.Mesh(gm, std({ map: noise })); groundMesh.receiveShadow = true; scene.add(groundMesh);
  add(paintw, std({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), false, true);
  const neonMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }); add(neon, neonMat, false, false);

  // ocean
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 1700, 1, 1), new THREE.MeshPhongMaterial({ color: 0x1c8f9e, specular: 0xffb37a, shininess: 60 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(SIZE + EDGE + BEACH + 451, .01, SIZE / 2); scene.add(sea);
  const foam = add([flat(SIZE + EDGE + BEACH, SIZE + EDGE + BEACH + 2.4, -90, SIZE + 90, .02, '#fff4e4')], std({}), false, false); foam.matrixAutoUpdate = true;

  // palms (instanced)
  const trunk = []; for (let k = 0; k < 5; k++) { const g = new THREE.CylinderGeometry(.17 - k * .015, .2 - k * .015, 1.75, 6); g.translate(k * k * .035, .87 + k * 1.7, 0); trunk.push(paint(g, k % 2 ? '#a5835f' : '#957352')); }
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * 6.283, L = 3.3, pos = [], pts = [[0, 0, .1], [.3, .5, .5], [.65, .35, .55], [1, -.65, .04]];
    for (let s = 0; s < 3; s++) { const [t, h, w] = pts[s], [u, i, x] = pts[s + 1]; for (const q of [1, -1]) pos.push(t * L, h, 0, u * L, i, 0, u * L, i - .25, q * x, t * L, h, 0, u * L, i - .25, q * x, t * L, h - .25, q * w); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.rotateY(a); g.translate(.56, 8.5, 0); trunk.push(paint(g, k % 2 ? '#4f8f4d' : '#3d7a47'));
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
  const palms = new THREE.InstancedMesh(merge(trunk), std({ side: THREE.DoubleSide }), palmAt.length);
  palmAt.forEach(([x, z], i) => { const s = .8 + rnd() * .45; addPost(x, z, .22); palms.setMatrixAt(i, m4.compose(v3.set(x, 0, z), q4.setFromAxisAngle(up, rnd() * 6), s3.set(s, s, s))); });
  palms.castShadow = true; palms.frustumCulled = false; scene.add(palms);

  // lamps
  const lg = [paint(new THREE.CylinderGeometry(.07, .11, 6.4, 6).translate(0, 3.2, 0), '#3a4a52'), bx(.09, .09, 2.2, 0, 6.35, -1, '#3a4a52')];
  const lampMesh = new THREE.InstancedMesh(merge(lg), std({}), lampAt.length), headMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8 });
  const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(.32, .12, .8).translate(0, 6.27, -1.9), headMat, lampAt.length);
  const poolT = canvas(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,205,130,.75)'); r.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const poolMat = new THREE.MeshBasicMaterial({ map: poolT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .2 });
  const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2).translate(0, .06, -3), poolMat, lampAt.length);
  lampAt.forEach(([x, z, a], i) => { m4.compose(v3.set(x, 0, z), q4.setFromAxisAngle(up, a), s3.set(1, 1, 1)); lampMesh.setMatrixAt(i, m4); heads.setMatrixAt(i, m4); pools.setMatrixAt(i, m4); addPost(x, z, .12); });
  for (const m of [lampMesh, heads, pools]) { m.frustumCulled = false; scene.add(m); }

  // loose props
  const cone = merge([paint(new THREE.ConeGeometry(.22, .7, 8).translate(0, .38, 0), '#ff6a1f'), bx(.5, .06, .5, 0, .03, 0, '#ff6a1f'), paint(new THREE.CylinderGeometry(.105, .14, .14, 8).translate(0, .42, 0), '#ffffff')]);
  const bin = merge([paint(new THREE.CylinderGeometry(.34, .29, .95, 10).translate(0, .48, 0), '#2f7f78'), paint(new THREE.CylinderGeometry(.37, .37, .1, 10).translate(0, 1, 0), '#23544f')]);
  const hyd = merge([paint(new THREE.CylinderGeometry(.16, .18, .7, 8).translate(0, .35, 0), '#e23b3b'), paint(new THREE.SphereGeometry(.17, 8, 6).translate(0, .72, 0), '#e23b3b'), bx(.5, .12, .12, 0, .5, 0, '#f4c430')]);
  const propM = {}, geo = { cone, bin, hydrant: hyd };
  for (const k in geo) { const l = props.filter(p => p.kind === k); l.forEach((p, i) => p.i = i); propM[k] = new THREE.InstancedMesh(geo[k], std({}), l.length); propM[k].frustumCulled = false; propM[k].castShadow = true; scene.add(propM[k]); }
  const e = new THREE.Euler();
  const writeProp = p => { propM[p.kind].setMatrixAt(p.i, m4.compose(v3.set(p.x, p.y, p.z), q4.setFromEuler(e.set(p.rx, p.ry, 0)), s3.set(1, 1, 1))); propM[p.kind].instanceMatrix.needsUpdate = true; };
  props.forEach(writeProp);

  // marker at the garage
  const mk = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 3, 28, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd21a, transparent: true, opacity: .28, side: THREE.DoubleSide, depthWrite: false }));
  mk.position.set(garage.x, 1.5, garage.z); scene.add(mk);

  return { sea, foam, marker: mk, writeProp, night(on) { glowMats.forEach(m => m.emissiveIntensity = on ? 1.1 : .35); poolMat.opacity = on ? .8 : .16; sea.material.color.set(on ? 0x0b3550 : 0x1c8f9e); } };
}

// Anything heavy that touches a loose prop launches it
export function kickProps(x, z, r, vx, vz, onHit) {
  for (const p of props) {
    const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz > (r + .35) ** 2 || p.y > 1.6) continue;
    const sp = Math.hypot(vx, vz); if (sp < 1) continue;
    p.vx = vx * 1.1 + (Math.random() - .5) * 4; p.vz = vz * 1.1 + (Math.random() - .5) * 4; p.vy = 2 + sp * .22; p.wx = 6 + sp * .5; p.wy = (Math.random() - .5) * 10; p.y = Math.max(p.y, .05); p.moved = 30;
    onHit && onHit(p, sp);
  }
}
export function stepProps(dt, write, px, pz) {
  for (const p of props) {
    if (!p.moved) continue;
    p.moved -= dt;
    if (p.moved <= 0) { if (Math.hypot(p.x - px, p.z - pz) < 60) { p.moved = 5; continue; } p.x = p.home[0]; p.z = p.home[1]; p.y = p.rx = p.moved = 0; write(p); continue; }
    if (p.y <= 0 && Math.abs(p.vx) + Math.abs(p.vz) < .2 && Math.abs(p.vy) < .5) continue;
    p.vy -= 18 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt;
    if (p.y < 0) { p.y = 0; p.vy = p.vy < -2 ? -p.vy * .4 : 0; p.vx *= .7; p.vz *= .7; p.wx *= .6; p.wy *= .6; if (!p.vy) p.rx = Math.PI / 2; }
    const h = wallHit(p.x, p.z, .3); if (h) { p.x += h.nx * h.d; p.z += h.nz * h.d; const n = p.vx * h.nx + p.vz * h.nz; if (n < 0) { p.vx -= 1.5 * n * h.nx; p.vz -= 1.5 * n * h.nz; } }
    write(p);
  }
}
