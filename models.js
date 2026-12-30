// Procedural bikes, rider, cars, helicopter. Everything faces +z; the model's right is -x.
import * as THREE from 'three';
import { paint, bx, merge } from './world.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DARK = '#1b1d22', METAL = '#a9b1ba';
const gloss = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x555555 });
const matte = new THREE.MeshLambertMaterial({ vertexColors: true });

export function tube(a, b, r, col, r2 = r, seg = 7) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return paint(g, col);
}
// side-profile plate: pts are [z,y]
function plate(pts, w, x, col, bevel = .02) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2); g.translate(x, 0, 0); return paint(g, col);
}
function wheel(R, tr, w, rim, spokes, knob, disc = false) {
  const g = [];
  const t = new THREE.TorusGeometry(R - tr, tr, 7, 26); t.scale(1, 1, w / (tr * 2)); g.push(paint(t, '#15161a'));
  const r = new THREE.TorusGeometry(R - tr * 2.05, .018, 5, 26); r.scale(1, 1, 2); g.push(paint(r, rim));
  if (knob) for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, k = new THREE.BoxGeometry(.03, .035, w * (i % 2 ? .95 : .5)); k.translate(0, R, 0); k.rotateZ(a); g.push(paint(k, '#0f1013')); }
  for (let i = 0; i < spokes; i++) { const a = i / spokes * 6.283, k = new THREE.CylinderGeometry(spokes < 8 ? .022 : .005, spokes < 8 ? .03 : .005, R - tr * 2, 4); k.translate(0, (R - tr * 2) / 2, 0); k.rotateX(i % 2 && spokes > 8 ? .08 : -.0); k.rotateZ(a); g.push(paint(k, spokes < 8 ? rim : '#d6dbe0')); }
  const h = new THREE.CylinderGeometry(.045, .045, w * 1.1, 8); h.rotateX(Math.PI / 2); g.push(paint(h, rim));
  if (disc) { const d = new THREE.CylinderGeometry(.13, .13, .012, 16); d.rotateX(Math.PI / 2); d.translate(0, 0, w * .62); g.push(paint(d, '#c4cad0')); }
  const m = merge(g); m.rotateY(Math.PI / 2); return m;
}

export const BIKES = [
  { id: 'bmx', name: 'Block 29', kind: 'Pedal bike', style: 'bmx', price: 0, top: 15, acc: 7, bal: 1.25, grip: 1.05, sound: 'pedal', col: '#ff5a36', rim: '#19e3d6' },
  { id: 'emoto', name: 'Volt 72', kind: 'E-moto', style: 'emoto', price: 1500, top: 25, acc: 11, bal: 1.1, grip: 1.1, sound: 'ev', col: '#19c8b8', rim: '#ffd21a' },
  { id: 'pit', name: 'Pit 140', kind: 'Pit bike', style: 'pit', price: 4000, top: 28, acc: 11.5, bal: 1, grip: 1, sound: 'four', col: '#e23b3b', rim: '#f2f2f2' },
  { id: 'two', name: 'Smoker 250', kind: 'Two-stroke', style: 'dirt', price: 9000, top: 34, acc: 14, bal: .9, grip: 1, sound: 'two', col: '#2f6bff', rim: '#ffd21a' },
  { id: 'quad', name: 'Banshee-ish 350', kind: 'Quad', style: 'quad', price: 16000, top: 33, acc: 13, bal: 1.15, grip: 1.2, sound: 'two', col: '#ffd21a', rim: '#a9b1ba' },
  { id: 'sumo', name: 'Sumo 450', kind: 'Supermoto', style: 'sumo', price: 26000, top: 40, acc: 16, bal: .95, grip: 1.25, sound: 'four', col: '#f4f4f0', rim: '#ff3d7f' },
];
BIKES[4].name = 'Bandit 350';

const DIM = {
  bmx: { R: .37, tr: .032, tw: .055, wb: 1.13, seat: .8, sz: .22, bar: 1.17, bz: .86, bw: .37, peg: [.17, .33, .47] },
  emoto: { R: .33, tr: .045, tw: .085, wb: 1.27, seat: .83, sz: .32, bar: 1.12, bz: .98, bw: .37, peg: [.2, .36, .5] },
  pit: { R: .27, tr: .05, tw: .09, wb: 1.14, seat: .74, sz: .3, bar: 1.04, bz: .86, bw: .36, peg: [.2, .3, .46] },
  dirt: { R: .35, tr: .055, tw: .1, wb: 1.47, seat: .94, sz: .38, bar: 1.22, bz: 1.1, bw: .4, peg: [.22, .4, .6] },
  sumo: { R: .31, tr: .06, tw: .14, wb: 1.45, seat: .9, sz: .38, bar: 1.17, bz: 1.08, bw: .4, peg: [.22, .38, .6] },
  quad: { R: .28, tr: .09, tw: .22, wb: 1.24, seat: .8, sz: .3, bar: 1.08, bz: .82, bw: .4, peg: [.3, .32, .55] },
};

export function makeBike(spec, col = spec.col, rim = spec.rim, glow = null) {
  const d = DIM[spec.style], g = new THREE.Group(), b = [], { R, wb } = d, st = spec.style;
  const front = new THREE.Group(), fork = [];
  const head = V(0, d.bar - .16, d.bz + .02), axle = V(0, R, wb), quad = st === 'quad', bmx = st === 'bmx';
  // steering assembly (pivot = head tube)
  const F = v => v.clone().sub(head), fx = d.tw * .75 + .03;
  if (!quad) {
    for (const s of [-1, 1]) { fork.push(tube(F(V(s * fx, R, wb)), F(V(s * fx, R + .3, wb - (wb - d.bz) * .42)), bmx ? .015 : .03, bmx ? col : '#2a2d33')); fork.push(tube(F(V(s * fx, R + .28, wb - (wb - d.bz) * .4)), V(s * fx, .04, 0), bmx ? .015 : .024, bmx ? col : '#d8b04a')); }
    fork.push(bx(fx * 2 + .05, .05, .08, 0, .03, 0, bmx ? col : DARK), bx(fx * 2 + .05, .04, .07, 0, -.13, .03, bmx ? col : DARK));
    if (!bmx) { const fz = wb - head.z, fy = R + .09 + (st === 'emoto' ? .1 : .13) + R * .55 - head.y; fork.push(plate([[-.3, fy + .02], [-.05, fy + .09], [.2, fy + .06], [.36, fy - .03], [.33, fy - .05], [.15, fy + .02], [-.05, fy + .03]].map(p => [p[0] + fz, p[1]]), .11, 0, col, .012)); }
    if (!bmx) fork.push(plate([[.06, -.16], [.1, .1], [.14, .1], [.13, -.16]], .17, 0, st === 'dirt' || st === 'pit' ? '#fff' : col, .015));
    if (st === 'emoto' || st === 'sumo') fork.push(bx(.12, .08, .03, 0, -.03, .16, '#fff8dc'));
  }
  const rise = bmx ? .13 : .12;
  fork.push(tube(V(-.09, .03, 0), V(-.15, rise, -.02), .014, bmx ? '#ddd' : DARK), tube(V(.09, .03, 0), V(.15, rise, -.02), .014, bmx ? '#ddd' : DARK), tube(V(-d.bw, rise + .02, -.07), V(-.15, rise, -.02), .013, bmx ? '#ddd' : DARK), tube(V(.15, rise, -.02), V(d.bw, rise + .02, -.07), .013, bmx ? '#ddd' : DARK));
  if (!bmx) fork.push(tube(V(-.15, rise, -.02), V(.15, rise, -.02), .02, col));
  for (const s of [-1, 1]) fork.push(tube(V(s * (d.bw - .11), rise + .015, -.06), V(s * d.bw, rise + .02, -.07), .021, '#0f1013'), tube(V(s * (d.bw - .12), rise + .01, -.02), V(s * (d.bw - .01), rise, .02), .006, METAL));
  const fm = new THREE.Mesh(merge(fork), gloss); front.add(fm); front.position.copy(head);

  // wheels
  const wg = wheel(R, d.tr, d.tw, rim, st === 'sumo' || quad ? 6 : 18, st === 'dirt' || st === 'pit' || st === 'emoto' || quad, !bmx);
  const wheels = [], addW = (x, y, z, par) => { const w = new THREE.Mesh(wg, gloss); w.position.set(x, y, z); w.castShadow = true; par.add(w); wheels.push(w); return w; };
  const rearW = addW(0, R, 0, g); let frontW;
  if (quad) { rearW.position.x = -.43; addW(.43, R, 0, g); frontW = addW(-.45, R, wb, g); addW(.45, R, wb, g); b.push(tube(V(-.4, R, 0), V(.4, R, 0), .03, METAL)); }
  else { const p = F(axle); frontW = addW(p.x, p.y, p.z, front); }

  // chassis
  const sy = d.seat, sz = d.sz, bb = V(0, d.peg[1], d.peg[2]);
  if (bmx) {
    const seatT = V(0, sy - .16, sz + .06);
    b.push(tube(bb, seatT, .02, col), tube(bb, V(0, head.y - .1, head.z + .03), .026, col), tube(seatT, V(0, head.y, head.z), .022, col), tube(seatT, V(0, sy, sz), .015, METAL));
    for (const s of [-1, 1]) b.push(tube(V(s * .055, R, 0), V(s * .03, bb.y, bb.z), .012, col), tube(V(s * .055, R, 0), V(0, seatT.y - .03, seatT.z), .01, col), tube(V(s * .06, R, 0), V(s * .16, R, 0), .02, METAL));
    b.push(plate([[sz - .14, sy], [sz - .1, sy + .05], [sz + .16, sy + .02], [sz + .16, sy]], .09, 0, '#111', .015));
    const cr = new THREE.TorusGeometry(.09, .012, 5, 18); cr.rotateY(Math.PI / 2); cr.translate(-.06, bb.y, bb.z); b.push(paint(cr, METAL));
    b.push(tube(V(-.09, bb.y, bb.z), V(-.09, bb.y - .02, bb.z + .17), .012, METAL), tube(V(.09, bb.y, bb.z), V(.09, bb.y + .02, bb.z - .17), .012, METAL));
    b.push(bx(.1, .02, .08, -.16, bb.y - .02, bb.z + .17, '#222'), bx(.1, .02, .08, .16, bb.y + .02, bb.z - .17, '#222'));
  } else {
    const w = quad ? .2 : .14, tz = d.bz;
    // swingarm, shock, frame
    for (const s of [-1, 1]) b.push(tube(V(s * (d.tw * .7 + .02), R, 0), V(s * .09, bb.y + .06, bb.z - .08), .026, METAL), tube(V(s * .1, bb.y, bb.z), V(s * .08, sy - .1, sz + .1), .02, st === 'emoto' ? '#333841' : DARK), tube(V(s * .09, bb.y, bb.z + .06), V(s * .05, head.y - .08, head.z), .022, st === 'emoto' ? '#333841' : DARK), tube(V(s * d.peg[0], d.peg[1], d.peg[2]), V(s * .08, d.peg[1], d.peg[2]), .016, METAL));
    b.push(tube(V(0, bb.y + .08, bb.z - .1), V(0, sy - .1, sz + .12), .035, '#ff3d3d'));
    // motor
    if (st === 'emoto') b.push(plate([[bb.z - .02, bb.y + .03], [bb.z - .02, sy - .12], [tz - .12, sy - .02], [tz - .04, sy - .2], [bb.z + .28, bb.y - .02]], .17, 0, '#22252c', .015), bx(.185, .05, .22, 0, sy - .22, bb.z + .2, rim));
    else {
      const ez = bb.z + .14, ey = bb.y + .05, c = new THREE.CylinderGeometry(.13, .13, .24, 12); c.rotateZ(Math.PI / 2); c.translate(0, ey, ez - .05); b.push(paint(c, '#8b929b'), bx(.17, .2, .3, 0, ey, ez, '#5e646d'));
      for (let i = 0; i < 6; i++) b.push(bx(.17, .016, .17, 0, ey + .13 + i * .035, ez + .07 + i * .008, '#787f88'));
      const pipe = st === 'dirt' || quad ? [V(-.05, ey + .22, ez + .18), V(-.12, ey + .05, ez + .3), V(-.17, ey - .02, ez + .1), V(-.15, sy - .22, sz + .05), V(-.14, sy - .12, sz - .32)] : [V(-.05, ey + .26, ez + .16), V(-.13, ey + .2, ez + .2), V(-.14, sy - .2, sz + .1), V(-.14, sy - .1, sz - .3)];
      const pr = st === 'dirt' || quad ? [.02, .055, .04, .03, .045] : [.02, .022, .03, .055];
      for (let i = 0; i < pipe.length - 1; i++) b.push(tube(pipe[i], pipe[i + 1], pr[i], i > pipe.length - 3 ? '#c9ced4' : '#8f8f94', pr[i + 1], 9));
    }
    // seat
    b.push(plate([[sz - .34, sy - .01], [sz - .3, sy + .03], [sz + .1, sy], [tz - .3, sy + .03], [tz - .3, sy - .07], [sz - .1, sy - .08]], w - .02, 0, '#15161a', .025));
    // tank + shrouds + number plates + rear fender
    b.push(plate([[tz - .36, sy], [tz - .32, sy + .08], [tz - .14, sy + .1], [tz - .05, sy - .02], [tz - .2, sy - .12]], w + .02, 0, col, .03));
    if (st !== 'emoto') for (const s of [-1, 1]) { b.push(plate([[tz - .38, sy - .02], [tz - .1, sy + .05], [tz + .1, sy - .04], [tz + .04, sy - .24], [tz - .12, sy - .28]], .02, s * (w / 2 + .06), col, .012)); b.push(plate([[tz - .16, sy - .02], [tz + .04, sy - .07], [tz + .01, sy - .15], [tz - .1, sy - .17]], .01, s * (w / 2 + .082), rim, .004)); }
    for (const s of [-1, 1]) b.push(plate([[sz - .26, sy - .06], [sz + .12, sy - .07], [sz + .08, sy - .27], [sz - .12, sy - .24]], .015, s * (w / 2 + .03), st === 'emoto' ? col : '#f7f7f2', .01));
    if (quad) {
      for (const s of [-1, 1]) { for (const z of [0, wb]) b.push(plate([[z - .3, R + .2], [z - .16, R + .36], [z + .16, R + .36], [z + .32, R + .18], [z + .3, R + .16], [z + .14, R + .32], [z - .14, R + .32]], .26, s * .38, col, .01)); b.push(tube(V(s * .1, bb.y, wb - .1), V(s * .4, R, wb), .02, DARK), tube(V(s * .1, bb.y + .18, wb - .12), V(s * .38, R + .1, wb), .016, DARK), tube(V(s * .12, sy - .1, wb - .16), V(s * .34, R + .08, wb), .026, '#ff3d3d')); }
      b.push(plate([[wb - .3, sy - .02], [wb + .1, sy - .12], [wb + .14, sy - .2], [wb - .3, sy - .14]], .24, 0, col, .02), tube(V(-.2, R + .05, wb + .4), V(.2, R + .05, wb + .4), .02, METAL), tube(V(0, sy - .1, head.z), V(0, head.y + .05, head.z), .025, DARK));
      for (const s of [-1, 1]) b.push(tube(V(s * .08, bb.y, wb), V(s * .16, R + .05, wb + .4), .018, METAL));
      b.push(tube(V(0, R, -.05), V(0, R - .02, -.44), .02, METAL), bx(.3, .04, .05, 0, R - .03, -.44, METAL));
    } else b.push(plate([[sz - .7, sy + .06], [sz - .3, sy + .03], [sz - .2, sy - .03], [sz - .32, sy - .03], [sz - .7, sy + .04]], w - .02, 0, col, .012));
    b.push(bx(.1, .05, .02, 0, sy + .02, sz - .7, '#ff2a2a'));
  }
  const body = new THREE.Mesh(merge(b), gloss); body.castShadow = true; fm.castShadow = true; g.add(body, front);
  if (glow) { const m = new THREE.Mesh(glowG(), new THREE.MeshBasicMaterial({ map: glowT(), color: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .95 })); m.position.set(0, .07, wb / 2); g.add(m); g.userData.glow = m; }
  Object.assign(g.userData, { d, front, wheels, frontW, R, wb, quad });
  return g;
}
let _gg, _gt; const glowG = () => _gg ||= new THREE.PlaneGeometry(2.4, 3.4).rotateX(-Math.PI / 2);
export const glowT = () => { if (_gt) return _gt; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(.4, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return _gt = new THREE.CanvasTexture(c); };

// ---------- rider ----------
const limbG = new THREE.CapsuleGeometry(1, 1, 3, 8); limbG.scale(1, 1 / 3, 1);
const a1 = V(0, 0, 0), a2 = V(0, 0, 0), a3 = V(0, 0, 0), q = new THREE.Quaternion();
function limb(m, a, b, r) { a1.copy(b).sub(a); const L = a1.length(); m.position.copy(a).addScaledVector(a1, .5); m.quaternion.setFromUnitVectors(UP, a1.divideScalar(L || 1)); m.scale.set(r, L + r * 1.5, r); }
function joint(a, b, L, pole, out) { a1.copy(b).sub(a); const D = Math.min(a1.length(), L * 1.98) || .01; a1.normalize(); const h = Math.sqrt(Math.max(0, L * L - D * D / 4)); a2.copy(pole).addScaledVector(a1, -pole.dot(a1)).normalize(); return out.copy(a).addScaledVector(a1, D / 2).addScaledVector(a2, h); }

export function makeRider(fit = '#ff5a36', pants = '#23262e', lid = '#f4f4f0') {
  const g = new THREE.Group(), M = c => new THREE.MeshLambertMaterial({ color: c }), mk = m => { const o = new THREE.Mesh(limbG, m); o.castShadow = true; g.add(o); return o; };
  const top = M(fit), bot = M(pants), glove = M('#15161a'), shoe = M('#f2f2f2');
  const p = { torso: mk(top), hip: mk(bot), ua: [mk(top), mk(top)], la: [mk(top), mk(top)], ul: [mk(bot), mk(bot)], ll: [mk(bot), mk(bot)], hand: [mk(glove), mk(glove)], foot: [mk(shoe), mk(shoe)] };
  const h = []; const s = new THREE.SphereGeometry(.15, 14, 10); s.scale(.92, 1, 1.12); h.push(paint(s, lid));
  h.push(plate([[.05, -.13], [.24, -.12], [.25, -.05], [.1, -.02]], .15, 0, lid, .02), bx(.2, .085, .06, 0, .02, .135, '#101217'), bx(.205, .02, .05, 0, .02, .15, '#ff8a3d'), plate([[.06, .12], [.3, .17], [.3, .15], [.1, .08]], .2, 0, lid, .008), bx(.05, .02, .3, 0, .148, -.02, fit));
  const hm = new THREE.Mesh(merge(h), gloss); hm.castShadow = true; g.add(hm); p.head = hm;
  // backpack-less hoodie: hood roll
  p.hood = mk(top);
  const J = { hip: V(0, 0, 0), sh: V(0, 0, 0), s: V(0, 0, 0), e: V(0, 0, 0), h: V(0, 0, 0), k: V(0, 0, 0), t: V(0, 0, 0), pole: V(0, 0, 0) };
  // pose: pull 0..1 (hang back), trick 0..3, tk = blend, steer
  g.pose = (d, { pull = 0, trick = 0, tk = 0, steer = 0, tuck = 0, time = 0, flail = 0, standY = 0 }) => {
    const seatY = d.seat + .1, stand = trick === 2 ? tk : 0;
    J.hip.set(-steer * .07, seatY + stand * .38 + standY, d.sz - pull * .12 - stand * .02 + tuck * .05);
    const tl = .5, la = .42 - pull * .22 + tuck * .35 - stand * .1;
    J.sh.set(-steer * .13, J.hip.y + Math.cos(la) * tl, J.hip.z + Math.sin(la) * tl);
    if (!flail) { a3.set(0, d.bar, d.bz - .05).sub(J.sh); const m = .55 - a3.length(); if (m < 0) J.sh.addScaledVector(a3.normalize(), -m); }
    if (flail) { J.sh.set(0, J.hip.y + .4, J.hip.z + .28); }
    limb(p.torso, a3.copy(J.hip).lerp(J.sh, .22), J.sh, .165); p.torso.scale.x = .2; limb(p.hip, J.hip, a3.copy(J.hip).setY(J.hip.y + .1), .15); p.hip.scale.x = .18;
    a3.copy(J.sh).addScaledVector(a2.set(0, .1, -.08), 1); p.hood.position.copy(a3); p.hood.quaternion.identity(); p.hood.scale.set(.13, .12, .09);
    p.head.position.set(J.sh.x * 1.1, J.sh.y + .27, J.sh.z + .07 + tuck * .03); p.head.rotation.set(-(pull * .1) + tuck * .1 - la * .1, -steer * .3, 0);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      J.s.set(J.sh.x + s * .2, J.sh.y - .02, J.sh.z);
      const st = steer * .1 * s; J.h.set(s * (d.bw - .05), d.bar - .02, d.bz - .05 + st);
      if (trick === 1 && i === 0) { a3.set(-.52, .5 + Math.sin(time * 9) * .03, d.sz - .75); J.h.lerp(a3, tk); }            // hand drag, reaching for the road
      if (trick === 3 && i === 1) { a3.set(.62, J.sh.y + .42, J.sh.z + .1 + Math.sin(time * 6) * .08); J.h.lerp(a3, tk); }      // salute while a leg is over
      if (flail) J.h.set(s * .5, J.sh.y + Math.sin(time * 13 + i * 2) * .35, J.sh.z + Math.cos(time * 11 + i) * .3);
      if (J.h.distanceTo(J.s) > .6) J.h.sub(J.s).setLength(.6).add(J.s);
      joint(J.s, J.h, .31, J.pole.set(s, -.5, -.6), J.e); limb(p.ua[i], J.s, J.e, .062); limb(p.la[i], J.e, J.h, .05);
      p.hand[i].position.copy(J.h); p.hand[i].scale.set(.05, .06, .06); p.hand[i].quaternion.identity();
      J.s.set(J.hip.x + s * .1, J.hip.y, J.hip.z + .04); J.t.set(s * (d.peg[0] + .02), d.peg[1] + .08, d.peg[2] - .02);
      if (trick === 3 && i === 0) { a3.set(.22, d.bar + .02, d.bz + .1); J.t.lerp(a3, tk); }
      if (flail) J.t.set(s * .3, J.hip.y - .5 + Math.sin(time * 12 + i * 3) * .3, J.hip.z + .3 + Math.cos(time * 10 + i * 2) * .3);
      if (J.t.distanceTo(J.s) > .86) J.t.sub(J.s).setLength(.86).add(J.s);
      joint(J.s, J.t, .44, J.pole.set(s * .5, .3, 1), J.k); limb(p.ul[i], J.s, J.k, .085); limb(p.ll[i], J.k, J.t, .06);
      a3.copy(J.t).add(a2.set(0, -.045, .16)); J.t.add(a2.set(0, -.04, -.05)); limb(p.foot[i], J.t, a3, .05);
    }
  };
  g.paint = (f, l) => { top.color.set(f); };
  return g;
}

// ---------- cars ----------
const PROFILE = {
  sedan: { w: 1.72, low: [[-2.25, .32], [-2.3, .72], [-2.1, .92], [-1.35, .98], [1.0, .95], [2.0, .8], [2.28, .62], [2.26, .32]], cab: [[-1.75, .95], [-1.05, 1.42], [.25, 1.44], [1.15, .93]], fw: 1.42, rw: -1.38, R: .34 },
  suv: { w: 1.86, low: [[-2.3, .42], [-2.36, .95], [-2.2, 1.12], [1.1, 1.1], [2.15, 1.0], [2.36, .78], [2.32, .42]], cab: [[-2.18, 1.1], [-1.95, 1.76], [.35, 1.78], [1.15, 1.08]], fw: 1.45, rw: -1.42, R: .4 },
  pickup: { w: 1.88, low: [[-2.6, .46], [-2.62, 1.08], [-.75, 1.08], [-.7, 1.1], [1.15, 1.12], [2.3, 1.02], [2.5, .8], [2.46, .46]], cab: [[-.72, 1.08], [-.6, 1.74], [.45, 1.76], [1.15, 1.1]], fw: 1.6, rw: -1.6, R: .41 },
};
const cache = {};
function carGeo(kind, cop) {
  const k = kind + cop; if (cache[k]) return cache[k];
  const c = PROFILE[kind], body = cop ? '#17191f' : '#ffffff', g = [], hw = c.w / 2, f = c.low, nose = Math.max(...f.map(p => p[0])), tail = Math.min(...f.map(p => p[0]));
  g.push(plate(f, c.w - .12, 0, body, .06), plate(c.cab, c.w - .42, 0, '#1a2730', .05));
  const cb = c.cab; g.push(plate([[cb[1][0] - .04, cb[1][1]], [cb[1][0], cb[1][1] + .06], [cb[2][0], cb[2][1] + .06], [cb[2][0] + .06, cb[2][1]]], c.w - .5, 0, cop ? '#f4f4f0' : body, .03));
  for (const s of [-1, 1]) { g.push(tube(V(s * (hw - .23), cb[3][1], cb[3][0]), V(s * (hw - .27), cb[2][1] + .03, cb[2][0]), .035, body), tube(V(s * (hw - .23), cb[0][1], cb[0][0]), V(s * (hw - .27), cb[1][1] + .03, cb[1][0]), .05, body), tube(V(s * (hw - .2), cb[0][1], -.4), V(s * (hw - .25), cb[1][1] + .03, -.38), .035, body));
    for (const z of [c.fw, c.rw]) { const a = new THREE.CylinderGeometry(c.R + .07, c.R + .07, .1, 16); a.rotateZ(Math.PI / 2); a.translate(s * (hw - .02), c.R, z); g.push(paint(a, '#0c0d10')); }
    g.push(bx(.36, .13, .06, s * (hw - .32), f[0][1] + .38, nose + .02, '#fff6d8'), bx(.34, .13, .06, s * (hw - .28), f[0][1] + .45, tail - .03, '#e01f1f'), bx(.12, .1, .16, s * (hw + .06), cb[3][1] + .1, cb[3][0] - .3, body));
    if (cop) g.push(plate([[-1.0, f[0][1] + .1], [-1.0, cb[0][1] - .06], [.95, cb[0][1] - .06], [.85, f[0][1] + .1]], .02, s * (hw + .005), '#f4f4f0', .005));
  }
  g.push(bx(c.w - .1, .16, .12, 0, f[0][1] + .1, nose + .03, '#2a2d33'), bx(c.w - .1, .16, .12, 0, f[0][1] + .1, tail - .03, '#2a2d33'), bx(.8, .14, .04, 0, f[0][1] + .3, nose + .05, '#15161a'));
  if (cop) { g.push(bx(1.1, .06, .28, 0, cb[2][1] + .13, -.35, '#111')); for (const s of [-1, 1]) g.push(bx(.07, .5, .1, s * .42, f[0][1] + .28, nose + .17, '#0c0d10')); g.push(bx(1.1, .07, .08, 0, f[0][1] + .12, nose + .17, '#0c0d10'), bx(1.1, .07, .08, 0, f[0][1] + .48, nose + .14, '#0c0d10')); }
  const wg = () => { const t = new THREE.CylinderGeometry(c.R, c.R, .24, 16); t.rotateZ(Math.PI / 2); const r = new THREE.CylinderGeometry(c.R * .6, c.R * .6, .26, 10); r.rotateZ(Math.PI / 2); return [paint(t, '#131418'), paint(r, cop ? '#6d747d' : '#c3c9cf'), bx(.27, c.R * 1.1, .07, 0, 0, 0, '#3b3f46'), bx(.27, .07, c.R * 1.1, 0, 0, 0, '#3b3f46')]; };
  return cache[k] = { shell: merge(g), wheel: merge(wg()), c, top: cb[2][1] };
}
const copDecal = (() => { let m; return () => { if (m) return m; const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#17306b'; x.font = '900 52px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLICE', 128, 34, 240); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return m = new THREE.MeshBasicMaterial({ map: t, transparent: true }); }; })();
const RED = new THREE.MeshBasicMaterial({ color: 0xff1a2a }), BLUE = new THREE.MeshBasicMaterial({ color: 0x2a5bff }), OFFR = new THREE.MeshBasicMaterial({ color: 0x4a0d12 }), OFFB = new THREE.MeshBasicMaterial({ color: 0x101f52 });
const barG = new THREE.BoxGeometry(.46, .13, .24), decG = new THREE.PlaneGeometry(1.35, .34);
export function makeCar(kind, cop, color) {
  const G = carGeo(kind, cop), root = new THREE.Group(), shell = new THREE.Group(), hw = G.c.w / 2;
  const mat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 90, specular: 0x666666, color: cop ? 0xffffff : color });
  const m = new THREE.Mesh(G.shell, mat); m.castShadow = true; shell.add(m); root.add(shell);
  const w = [[-hw + .1, G.c.fw], [hw - .1, G.c.fw], [-hw + .1, G.c.rw], [hw - .1, G.c.rw]].map(([x, z]) => { const o = new THREE.Mesh(G.wheel, matte); o.position.set(x, G.c.R, z); o.rotation.order = 'YXZ'; root.add(o); return o; });
  if (cop) {
    const r = new THREE.Mesh(barG, OFFR), b = new THREE.Mesh(barG, OFFB); r.position.set(-.3, G.top + .2, -.35); b.position.set(.3, G.top + .2, -.35); shell.add(r, b);
    for (const s of [-1, 1]) { const d = new THREE.Mesh(decG, copDecal()); d.position.set(s * (hw + .04), G.c.low[0][1] + .32, 0); d.rotation.y = s * Math.PI / 2; shell.add(d); }
    root.userData.lights = (on, t) => { const a = on && (t * 7 % 1) < .5; r.material = a ? RED : OFFR; b.material = on && !a ? BLUE : OFFB; };
  }
  Object.assign(root.userData, { shell, w, R: G.c.R, mat }); return root;
}

export function makeHeli() {
  const g = new THREE.Group(), b = [];
  const s = new THREE.SphereGeometry(1.1, 12, 9); s.scale(.95, 1, 1.5); b.push(paint(s, '#17191f')); const n = new THREE.SphereGeometry(.95, 12, 8); n.scale(.95, .85, 1); n.translate(0, .05, .95); b.push(paint(n, '#2b4a5c'));
  b.push(tube(V(0, .2, -1.2), V(0, .7, -5.2), .28, '#f4f4f0', .12), bx(.1, 1.3, .7, 0, 1.2, -5.2, '#17191f'), tube(V(0, 1, 0), V(0, 1.6, 0), .1, METAL));
  for (const s of [-1, 1]) b.push(tube(V(s * .9, -1.4, -1.4), V(s * .9, -1.4, 1.6), .06, METAL), tube(V(s * .9, -1.4, .7), V(s * .5, -.7, .6), .05, METAL), tube(V(s * .9, -1.4, -.7), V(s * .5, -.7, -.6), .05, METAL));
  const m = new THREE.Mesh(merge(b), gloss); m.castShadow = true; g.add(m);
  const r = new THREE.Mesh(merge([bx(.25, .04, 9.4, 0, 0, 0, '#22252c'), bx(9.4, .04, .25, 0, 0, 0, '#22252c')]), matte); r.position.y = 1.62; g.add(r);
  g.userData.rotor = r; return g;
}
