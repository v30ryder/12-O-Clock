import * as THREE from 'three';
import * as W from './world.js';
import { BIKES, makeBike, makeRider, makeHeli, glowT } from './models.js';
import { Car, clamp, wrap, collideCars, driveTraffic, driveCop, laneSpot, setLane } from './cars.js';
import * as A from './audio.js';

const $ = id => document.getElementById(id), { SIZE, EDGE, BEACH, P, N, wallHit, rampHeight, clear } = W;
const lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const money = n => '$' + Math.floor(n).toLocaleString('en-US');

// ---------- save ----------
const KEY = 'twelve-oclock-v1';
const save = Object.assign({ cash: 0, owned: ['bmx'], bike: 'bmx', look: {}, up: {}, fit: '#ff5a36', lid: '#f4f4f0', sound: true, cops: true, crew: true, assist: true, night: false, best: 0, bestDist: 0, goals: null, done: 0, seen: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })());
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };
const spec = id => BIKES.find(b => b.id === id), ups = id => save.up[id] ||= { motor: 0, balance: 0, tires: 0 };
const look = id => save.look[id] ||= { col: spec(id).col, rim: spec(id).rim, glow: '' };

// ---------- renderer and scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
let pr = Math.min(devicePixelRatio || 1, 1.75);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(65, 1, .4, 1300);
scene.fog = new THREE.Fog(0xf3b58d, 90, 520);
const hemi = new THREE.HemisphereLight(0xffe3cf, 0x7d6f86, 1.9), sun = new THREE.DirectionalLight(0xffc48a, 2.9);
sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 190 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
scene.add(hemi, sun, sun.target);
const SUN = new THREE.Vector3(-.5, .95, -.42).normalize();
const skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sd: { value: new THREE.Vector3(-.8, .13, -.55).normalize() }, sc: { value: new THREE.Color() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 24, 14), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU, vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 v;uniform vec3 top,mid,low,sd,sc;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.2,y));c=mix(c,top,smoothstep(.12,.7,y));vec2 q=d.xz/(y+.18)*vec2(1.2,2.6);float k=n(q)*.55+n(q*2.3)*.3+n(q*5.)*.15;c=mix(c,mix(low,vec3(1),.3),smoothstep(.52,.8,k)*smoothstep(.03,.25,y)*.6);float s=dot(d,sd);c+=sc*(smoothstep(.9975,.9983,s)+pow(max(s,0.),24.)*.35);gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` }));
sky.frustumCulled = false; scene.add(sky);
const city = W.build(scene);
function setNight(on) {
  const c = (u, x) => skyU[u].value.set(x);
  if (on) { c('top', 0x0a1030); c('mid', 0x2a2358); c('low', 0x7a3f6e); c('sc', 0x20203a); scene.fog.color.set(0x553258); hemi.color.set(0x8f9be0); hemi.groundColor.set(0x5a3c50); hemi.intensity = 1.35; sun.color.set(0x9db4ff); sun.intensity = 1.1; }
  else { c('top', 0x3f7fb8); c('mid', 0xf4a57c); c('low', 0xffd39c); c('sc', 0xffe0a0); scene.fog.color.set(0xf6bd90); hemi.color.set(0xffe6d6); hemi.groundColor.set(0x84768e); hemi.intensity = 1.9; sun.color.set(0xffc68c); sun.intensity = 2.9; }
  city.night(on);
}
setNight(save.night);

// ---------- effects ----------
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), COL = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
const PN = 170, parts = Array.from({ length: PN }, () => ({ t: 0 })), pMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: glowT(), transparent: true, opacity: .85, depthWrite: false }), PN); pMesh.frustumCulled = false; scene.add(pMesh); let pi = 0;
for (let i = 0; i < PN; i++) pMesh.setColorAt(i, COL.set('#fff'));
function puff(x, y, z, vx, vy, vz, size, life, col, grow = 1, grav = 0) { const i = pi++ % PN; Object.assign(parts[i], { x, y, z, vx, vy, vz, s: size, t: life, L: life, grow, grav }); pMesh.setColorAt(i, COL.set(col)); pMesh.instanceColor.needsUpdate = true; }
const sparks = (x, y, z, vx, vz, n) => { for (let i = 0; i < n; i++) puff(x, y, z, vx + (Math.random() - .5) * 5, 1 + Math.random() * 3, vz + (Math.random() - .5) * 5, .07, .35, i % 2 ? '#ffd46b' : '#fff3c4', 0, 14); };
function stepParts(dt) { for (let i = 0; i < PN; i++) { const p = parts[i]; if (p.t > 0) { p.t -= dt; p.vy -= p.grav * dt; p.x += p.vx * dt; p.y = Math.max(.03, p.y + p.vy * dt); p.z += p.vz * dt; const a = 1 - p.t / p.L, s = p.t <= 0 ? 0 : p.s * (1 + a * p.grow * 2.5) * (1 - a * a); pMesh.setMatrixAt(i, M4.compose(V1.set(p.x, p.y, p.z), cam.quaternion, V2.set(s, s, s))); } else if (p.t !== -1) { p.t = -1; pMesh.setMatrixAt(i, M4.makeScale(0, 0, 0)); } } pMesh.instanceMatrix.needsUpdate = true; }
const SN = 420, skids = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x15151a, transparent: true, opacity: .42, depthWrite: false }), SN); skids.frustumCulled = false; scene.add(skids); let si = 0; for (let i = 0; i < SN; i++) skids.setMatrixAt(i, M4.makeScale(0, 0, 0));
function skid(x, y, z, yaw, w, l) { skids.setMatrixAt(si++ % SN, M4.compose(V1.set(x, y + .065, z), Q.setFromAxisAngle(UP, yaw), V2.set(w, 1, l))); skids.instanceMatrix.needsUpdate = true; }
const glowP = new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), glowMR = new THREE.MeshBasicMaterial({ map: glowT(), color: 0xff2030, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .8 }), glowMB = glowMR.clone(); glowMB.color.set(0x2a55ff);

// ---------- game state ----------
const G = { mode: 'menu', t: 0, cars: [], heat: 0, stars: 0, hidden: 0, sus: 0, bust: 0, pocket: 0, copCap: 30, last: { x: 0, z: 0 }, spawnT: 0, blockT: 0, shake: 0, slow: 1, pl: null };
const pl = G.pl = { x: 0, z: 0, y: 0, vy: 0, yaw: 0, v: 0, th: 0, om: 0, lean: 0, steer: 0, kx: 0, kz: 0, air: false, down: 0, safe: 0, slope: 0, trick: 0, tk: 0, spin: 0, bikeLean: 0 };
const inp = { steer: 0, gas: 0, brake: 0, pull: 0 };
let bike, rider, S, stats, heli, heliOn = false, heliT = 0;
const combo = { on: false, t: 0, pts: 0, mult: 1, dist: 0, peak: 0, tricks: 0, off: 0 };
const crew = [], trail = [];

function buildBike(id = save.bike) {
  if (bike) scene.remove(bike); S = spec(id); const l = look(id), u = ups(id);
  bike = makeBike(S, l.col, l.rim, l.glow || null); bike.rotation.order = 'YZX'; scene.add(bike);
  stats = { top: S.top * (1 + u.motor * .06), acc: S.acc * (1 + u.motor * .1), bal: S.bal * (1 + u.balance * .1), grip: S.grip * (1 + u.tires * .08) };
  if (!rider) { rider = makeRider(save.fit, '#23262e', save.lid); rider.rotation.order = 'YZX'; scene.add(rider); }
}
buildBike();
function buildCrew() {
  crew.forEach(c => scene.remove(c.b, c.r)); crew.length = 0; if (!save.crew) return;
  [['emoto', '#ffd21a', '#ff3d7f', '#19c8b8', -2.7, .6], ['dirt', '#ff5a36', '#19e3d6', '#3b4048', 2.9, 1.2], ['bmx', '#2f6bff', '#ffd21a', '#f2b8c0', -4.6, 1.8]].forEach(([st, c, r, f, side, back], i) => {
    const b = makeBike(BIKES.find(q => q.style === st), c, r), k = makeRider(f, '#2d3340', ['#111', '#ffd21a', '#e23b3b'][i]); b.rotation.order = k.rotation.order = 'YZX'; scene.add(b, k);
    crew.push({ b, r: k, side, back, x: 0, z: 0, yaw: 0, th: 0, spin: 0, ph: i * 2.1, off: side, gone: 0 });
  });
}
buildCrew();
heli = makeHeli(); heli.visible = false; scene.add(heli);
const beam = new THREE.Mesh(new THREE.ConeGeometry(5, 26, 24, 1, true).translate(0, -13, 0), new THREE.MeshBasicMaterial({ color: 0xfff2c8, transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })); heli.add(beam);
const spot = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowT(), color: 0xffefc0, transparent: true, opacity: .55, blending: THREE.AdditiveBlending, depthWrite: false })); spot.visible = false; scene.add(spot);

const vol = (x, z) => clamp(1 - Math.hypot(x - pl.x, z - pl.z) / 70, 0, 1);
G.thud = (x, z, v, sp) => { const k = vol(x, z); if (k > .05) A.crash(clamp(v / 16, .15, 1) * k); if (k > .5 && v > 8) G.shake = Math.max(G.shake, .25 * k); if (sp) sparks(x, .6, z, 0, 0, Math.min(8, v | 0)); };
G.honk = c => A.horn(vol(c.x, c.z));
G.wrecked = c => { for (let i = 0; i < 8; i++) puff(c.x, 1, c.z, (Math.random() - .5) * 5, 2 + Math.random() * 2, (Math.random() - .5) * 5, .9, 1.1, i % 3 ? '#4a4a50' : '#ff8a3d', 1.4); if (c.cop && c.chase && G.heat > 0) { earn(75, 'Cop car wrecked'); G.heat = Math.min(5, G.heat + .35); goal('wreck', 1); } };
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch { /* no haptics */ } };

// ---------- goals ----------
const GOALS = {
  hold: { txt: n => `Hold one wheelie for ${n} seconds`, lv: [4, 8, 12, 18, 25, 35, 50, 70], best: true },
  far: { txt: n => `Wheelie ${n} metres in one go`, lv: [60, 150, 300, 500, 800, 1200, 2000], best: true },
  miss: { txt: n => `Squeeze past ${n} cars up close`, lv: [5, 12, 20, 35, 50, 80] },
  lose: { txt: n => n === 1 ? 'Get away from the cops once' : `Get away from the cops ${n} times`, lv: [1, 2, 3, 5, 8, 12] },
  noon: { txt: n => `Ride at 12 o'clock for ${n} seconds total`, lv: [3, 8, 15, 25, 40, 60] },
  air: { txt: n => `Hit ${n} ramps`, lv: [2, 5, 10, 16, 25] },
  wreck: { txt: n => n === 1 ? 'Make a cop car wreck itself' : `Make ${n} cop cars wreck themselves`, lv: [1, 3, 6, 10, 16] },
  trick: { txt: n => `Land ${n} wheelies with a trick in them`, lv: [2, 5, 10, 18, 30] },
};
if (!save.goals) save.goals = { lv: {}, act: ['hold', 'miss', 'air'].map(k => ({ k, p: 0 })) };
const goalN = k => { const l = save.goals.lv[k] || 0, a = GOALS[k].lv; return l < a.length ? a[l] : a[a.length - 1] * (2 + l - a.length); };
const goalPay = k => 150 * (1 + (save.goals.lv[k] || 0)) * 1.5;
function goal(k, v) {
  const g = save.goals.act.find(q => q.k === k); if (!g) return; const n = goalN(k);
  g.p = GOALS[k].best ? Math.max(g.p, v) : g.p + v; if (g.p < n) return;
  const pay = goalPay(k); save.cash += pay; save.done++; save.goals.lv[k] = (save.goals.lv[k] || 0) + 1; toast('Goal done', '+' + money(pay)); A.win();
  const free = Object.keys(GOALS).filter(q => !save.goals.act.some(a => a.k === q) && (save.cops || !['lose', 'wreck'].includes(q))); g.k = free[Math.random() * free.length | 0]; g.p = 0; store();
}
const goalsHtml = () => save.goals.act.map(g => { const n = goalN(g.k); return `<li><span>${GOALS[g.k].txt(n)}</span><b>${money(goalPay(g.k))}</b><i><u style="width:${clamp(g.p / n, 0, 1) * 100}%"></u></i></li>`; }).join('');

// ---------- feedback ----------
let toastT = 0;
function toast(a, b = '', cls = '') { const t = $('toast'); t.className = 'on ' + cls; t.innerHTML = `<b>${a}</b><span>${b}</span>`; toastT = 1.9; }
function pop(txt) { const d = document.createElement('div'); d.textContent = txt; $('pops').prepend(d); while ($('pops').children.length > 4) $('pops').lastChild.remove(); setTimeout(() => d.remove(), 1500); }
function earn(n, why) { G.pocket += n; pop(`${why} +${money(n)}`); }
function bank(msg) { if (G.pocket < 1) return; save.cash += G.pocket; if (msg) toast('Cash banked', money(G.pocket)); G.pocket = 0; A.cash(); store(); }

// ---------- wheelie combo ----------
function endCombo(clean) {
  if (!combo.on) return; combo.on = false; const c = combo; if (c.t < .7) return;
  save.best = Math.max(save.best, c.t); save.bestDist = Math.max(save.bestDist, c.dist);
  if (clean) { const p = Math.round(c.pts * c.mult); if (p > 4) { G.pocket += p; toast(c.t > 14 ? 'Legendary wheelie' : c.t > 7 ? 'Clean wheelie' : 'Wheelie', `${c.t.toFixed(1)}s, ${Math.round(c.dist)} m  +${money(p)}`); A.cash(); } goal('hold', c.t); goal('far', c.dist); if (c.tricks) goal('trick', 1); }
  else if (c.pts > 5) pop('Combo lost');
}
const TRICKS = ['', 'Hand drag', 'Stand up', 'Leg over'];
function doTrick() {
  if (G.mode !== 'ride' || pl.down) return;
  if (pl.th < .45 && !pl.air) { toast('Get the front up first', 'Then hit Trick'); return; }
  pl.trick = pl.trick % 3 + 1; pl.tk = 0; if (combo.on) { combo.tricks++; combo.mult = Math.min(8, combo.mult + .5); } pop(TRICKS[pl.trick]); A.blip(620 + pl.trick * 120, .1, .08);
}

// ---------- player ----------
function crashOut(nx, nz, pow, why) {
  if (pl.down || pl.safe > 0) return false; endCombo(false);
  const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw), v = pl.v; pl.down = .001; pl.trick = 0;
  pl.b = { x: pl.x, y: pl.y + .1, z: pl.z, vx: s * v * .6 + nx * pow, vy: 2.4 + pow * .15, vz: c * v * .6 + nz * pow, r: pl.bikeLean, p: -pl.th, wr: (Math.random() < .5 ? -1 : 1) * (3 + v * .15), wy: (Math.random() - .5) * 7, yaw: pl.yaw };
  pl.r = { x: pl.x, y: pl.y + .5, z: pl.z, vx: s * v * .8 + nx * pow * .8, vy: 4 + Math.min(5, v * .13), vz: c * v * .8 + nz * pow * .8, p: -pl.th, wp: 4 + v * .2, yaw: pl.yaw };
  pl.v = 0; pl.om = 0; G.shake = .6; A.crash(1); buzz([60, 40, 120]); toast(why || 'Slammed', G.heat > 0 ? 'Get up before they box you in' : ''); return true;
}
function respawn(x = pl.x, z = pl.z, yaw = pl.yaw) {
  let k = 0, h; while ((h = wallHit(x, z, 1.1)) && k++ < 20) { x += h.nx * (h.d + .05); z += h.nz * (h.d + .05); }
  Object.assign(pl, { x, z, yaw, y: rampHeight(x, z), vy: 0, v: 0, th: 0, om: 0, kx: 0, kz: 0, down: 0, safe: 2, air: false, trick: 0, tk: 0, steer: 0, lean: 0, slope: 0 });
}
function stepPlayer(dt) {
  if (pl.down) {
    pl.down += dt; const bounce = (o, r) => { o.vy -= 17 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; if (o.y < r) { o.y = r; if (o.vy < -3) G.thud(o.x, o.z, 4); o.vy = o.vy < -2 ? -o.vy * .35 : 0; o.vx *= .82; o.vz *= .82; o.ground = 1; } else o.ground = 0; const h = wallHit(o.x, o.z, .5); if (h) { o.x += h.nx * h.d; o.z += h.nz * h.d; const n = o.vx * h.nx + o.vz * h.nz; if (n < 0) { o.vx -= 1.4 * n * h.nx; o.vz -= 1.4 * n * h.nz; } } };
    const b = pl.b, r = pl.r; bounce(b, .12); bounce(r, .02); b.yaw += b.wy * dt; b.r += b.wr * dt; if (b.ground) { b.wy *= .9; b.wr = 0; b.r = damp(b.r, Math.sign(Math.sin(b.r) || 1) * 1.42 + Math.round(b.r / 6.283) * 6.283, 10, dt); b.p = damp(b.p, 0, 8, dt); if (Math.hypot(b.vx, b.vz) > 3) sparks(b.x, .1, b.z, b.vx, b.vz, 1); }
    if (!r.ground) r.p += r.wp * dt; else { const f = Math.round((r.p - 1.5) / 6.283) * 6.283 + 1.5; r.p = damp(r.p, f, 9, dt); }
    pl.x = r.x; pl.z = r.z; pl.v = 0; if (pl.down > 2.1 && G.bust < 1) respawn(b.x, b.z, pl.yaw); return;
  }
  pl.safe = Math.max(0, pl.safe - dt);
  const up = pl.th > .3, thr = inp.pull ? .85 : inp.gas ? 1 : 0; let v = pl.v;
  pl.steer = damp(pl.steer, inp.steer, 9, dt);
  // drive
  if (!pl.air) {
    if (thr) v += stats.acc * thr * Math.max(0, 1 - (v / stats.top) ** 2) * dt * (v < 0 ? 2 : 1);
    if (inp.brake) v = v > .4 ? Math.max(0, v - (up ? 5.5 : 15) * dt) : Math.max(-3.4, v - 6 * dt);
    else if (!thr) v -= Math.sign(v) * Math.min(Math.abs(v), (1.3 + v * v * .0022) * dt);
    v -= Math.sin(pl.slope) * 6 * dt;
  }
  const slide = inp.brake && !up && Math.abs(pl.steer) > .6 && v > 8;
  const lat = (up ? 6.5 : slide ? 17 : 13.5) * stats.grip, yr = pl.steer * Math.min(lat / Math.max(Math.abs(v), 3.6), up ? 1.5 : 2.5) * clamp(v / 2.5, -1, 1);
  if (!pl.air) pl.yaw -= yr * dt; else pl.yaw -= pl.steer * .5 * dt;
  pl.lean = damp(pl.lean, pl.air ? pl.steer * .35 : clamp(Math.atan(v * yr / 11), -.85, .85), 10, dt); pl.skid = slide;
  pl.yr = yr; pl.v = v;
  // move
  const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw), px = pl.x, pz = pl.z;
  pl.kx *= 1 - 3.5 * dt; pl.kz *= 1 - 3.5 * dt; pl.x += (s * v + pl.kx) * dt; pl.z += (c * v + pl.kz) * dt; pl.spin += v / bike.userData.R * dt;
  // ground and air
  const h = rampHeight(pl.x, pl.z), wb = bike.userData.wb, hf = rampHeight(pl.x + s * wb, pl.z + c * wb);
  if (!pl.air && h - pl.y > .7 || pl.air && h - pl.y > .9) { pl.x = px; pl.z = pz; if (Math.abs(v) > 9) crashOut(-s, -c, 3, 'Into the ramp'); else pl.v = -v * .3; }
  else {
    const ny = pl.y + pl.vy * dt;
    if (ny > h + .02) { if (!pl.air) { pl.air = true; pl.airT = 0; } pl.airT += dt; pl.vy -= 15 * dt; pl.y = ny; }
    else {
      if (pl.air) { const t = pl.airT; pl.air = false; if (pl.th > 1.45 || pl.th < -.55) { crashOut(0, 0, 0, 'Bad landing'); return; } if (t > .35) { G.thud(pl.x, pl.z, 3 + t * 3); buzz(25); earn(Math.round(t * 60), t > 1.1 ? 'Huge air' : 'Air'); goal('air', 1); if (pl.trick) goal('trick', 1); } pl.vy = 0; pl.om -= .4; }
      pl.vy = clamp((h - pl.y) / dt, -4, 11); pl.y = h;
    }
  }
  pl.slope = damp(pl.slope, pl.air ? 0 : clamp(Math.atan2(hf - h, wb), -.1, .9), 12, dt);
  // wheelie: an upside-down pendulum you hold up with the throttle
  const BP = .98, K = save.assist ? 2.1 : 3.4, D = save.assist ? 2.5 : 1.5; let a;
  if (pl.air) { a = (inp.pull ? 4.2 : 0) - (inp.brake ? 5.5 : 0) - pl.om * 1.6 - pl.th * .5; }
  else {
    a = K * Math.sin(pl.th - BP) - pl.om * (save.assist && pl.om > 0 && pl.th > .72 ? 4.4 : D);
    if (thr) a += inp.pull ? (4.7 + (v < 3 ? .6 : 0)) * (pl.th > BP ? (save.assist ? .3 : .6) : 1) / Math.sqrt(stats.bal) * (v > stats.top * .97 ? .85 : 1) : pl.th > .25 ? .12 : 0;
    if (inp.pull && pl.th < .12) a += 2;
    if (inp.brake) a -= 11;
    if (up) { a += Math.sin(G.t * 1.7) * .22 / stats.bal + (pl.trick ? Math.sin(G.t * 3.1) * .3 / stats.bal : 0) - Math.abs(pl.steer) * .5; }
    if (pl.th > 1.24) { pl.scr = Math.min(4, (pl.scr || 0) + dt); a -= 2.4 * stats.bal * (1 - pl.scr / 2.6); v = pl.v = Math.max(3, v - 3.5 * dt); if (Math.random() < .7) sparks(pl.x - s * .5, pl.y + .06, pl.z - c * .5, s * v * .4, c * v * .4, 1); }   // scrape bar on the road
  }
  if (pl.th <= 1.24) pl.scr = Math.max(0, (pl.scr || 0) - dt * .22);
  pl.om += a * dt; pl.th += pl.om * dt;
  if (!pl.air && pl.th <= 0) { if (pl.om < -1.4) { G.thud(pl.x, pl.z, 2); buzz(12); } pl.th = 0; pl.om = Math.max(0, -pl.om * .12); if (pl.om < .25) pl.om = 0; }
  if (pl.air) pl.th = clamp(pl.th, -.8, 1.7);
  if (!pl.air && pl.th > 1.56) { if (pl.safe > 0) { pl.th = 1.4; pl.om = -2; return; } crashOut(-s * .3, -c * .3, 1, 'Looped it'); return; }
  pl.tk = Math.min(1, pl.tk + dt * 5); if (pl.trick && pl.th < .35 && !pl.air) pl.trick = 0;
  // scoring
  if (pl.th > .42 && v > 2.5 && !pl.air) {
    if (!combo.on) Object.assign(combo, { on: true, t: 0, pts: 0, mult: 1, dist: 0, tricks: 0 });
    combo.off = 0; combo.t += dt; combo.dist += v * dt; combo.mult = Math.min(8, combo.mult + dt * .09);
    const noon = pl.th > 1.18; if (noon) goal('noon', dt); combo.pts += dt * (5 + v * .55) * (noon ? 2 : 1) * (pl.trick ? 1.5 : 1);
  } else if (combo.on && !pl.air) { combo.off += dt; if (pl.th <= .02 || combo.off > .6) endCombo(true); }
  // walls and posts
  for (const o of [0, wb]) {
    if (o && pl.th > .7) continue; const x = pl.x + s * o, z = pl.z + c * o, w = pl.y < 2.2 && wallHit(x, z, .42); if (!w) continue;
    pl.x += w.nx * w.d; pl.z += w.nz * w.d; const vn = -(s * w.nx + c * w.nz) * v;
    if (vn > 8.5) { if (crashOut(w.nx, w.nz, vn * .35)) return; pl.v *= .2; } else if (vn > .3) { pl.v *= 1 - clamp(vn / Math.max(4, Math.abs(v)), 0, .9) * .5; const side = Math.sign(w.nx * -c + w.nz * s) || 1; pl.yaw -= side * dt * 3; pl.kx += w.nx * vn * .4; pl.kz += w.nz * vn * .4; }
  }
  W.kickProps(pl.x + s * .8, pl.z + c * .8, .45, s * v, c * v, (p, sp) => { G.thud(p.x, p.z, 3); if (p.kind === 'hydrant' && sp > 9) crashOut(0, 0, 0, 'Hydrant'); else { pl.v *= .97; if (sp > 5) earn(5, 'Smash'); } });
  // cars
  for (const k of G.cars) {
    const dx = k.x - pl.x, dz = k.z - pl.z, d2 = dx * dx + dz * dz; if (d2 > 90) continue;
    const mx = pl.x + s * wb * .5, mz = pl.z + c * wb * .5;
    if (Math.abs(k.y - pl.y) < 1.5) {
      // nearest point on the car's box
      const ks = Math.sin(k.yaw), kc = Math.cos(k.yaw), ox = mx - k.x, oz = mz - k.z, f = ox * ks + oz * kc, q = ox * kc - oz * ks, cf = clamp(f, -2.25, 2.25), cq = clamp(q, -.9, .9); let ex = f - cf, eq = q - cq, d = Math.hypot(ex, eq);
      if (d < .5) {
        if (d < .001) { const a1 = 2.25 - Math.abs(f), a2 = .9 - Math.abs(q); if (a1 < a2) { ex = Math.sign(f); eq = 0; } else { ex = 0; eq = Math.sign(q); } d = 1; }
        const nx = (ex * ks + eq * kc) / d, nz = (ex * kc - eq * ks) / d, pen = .5 - Math.hypot(f - cf, q - cq); pl.x += nx * pen; pl.z += nz * pen;
        const rx = cf * ks + cq * kc, rz = cf * kc - cq * ks, pvn = (s * v + pl.kx) * nx + (c * v + pl.kz) * nz, vn = k.impulse(rx, rz, -nx, -nz, 210, -pvn, .2);
        if (vn > 0) {
          if (!k.cop) { k.wait = 2; if (vn > 5) G.offence = 2.5; } G.thud(pl.x, pl.z, vn, vn > 5);
          if (vn > 9.5) { if (crashOut(nx, nz, vn * .55, k.cop ? 'Rammed' : 'Hit a car')) return; } else { pl.kx += nx * vn * .9; pl.kz += nz * vn * .9; pl.v *= pvn < -2 ? .8 : 1; pl.om -= pl.th > .3 ? vn * .16 : 0; if (vn > 3) { pl.steer += (Math.random() - .5) * vn * .15; G.shake = .2; } }
        }
      }
      // close pass
      const rv = Math.hypot(s * v - k.vx, c * v - k.vz); k.near -= dt;
      if (d < 1.7 && d > .5 && rv > 9 && v > 9 && k.near <= 0 && !k.dead) { k.near = 4; const n = k.cop ? 40 : 15; earn(n * (up ? 2 : 1), k.cop ? 'Dodged a cop' : 'Close call'); if (combo.on) combo.mult = Math.min(8, combo.mult + .35); goal('miss', 1); A.blip(300, .22, .1, 'sine', 900); }
    }
  }
  if (slide && Math.random() < .8) { skid(pl.x, pl.y, pl.z, pl.yaw, .11, v * dt + .15); }
  // trail for the crew
  const tl = trail[trail.length - 1]; if (!tl || Math.hypot(tl.x - pl.x, tl.z - pl.z) > .8) { trail.push({ x: pl.x, z: pl.z, yaw: pl.yaw, y: pl.y }); if (trail.length > 40) trail.shift(); }
}
function syncPlayer(dt) {
  const d = bike.userData, u = pl.air ? 0 : pl.slope;
  d.front.rotation.y = -pl.steer * clamp(.55 - pl.v * .013, .08, .5) * (pl.down ? 0 : 1); d.wheels.forEach((w, i) => { if (w === d.frontW || w === d.wheels[3]) { d.fs = (d.fs || 0) + (pl.th > .1 || pl.air ? pl.v * .985 : pl.v) / d.R * dt * .5; w.rotation.x = d.fs; } else w.rotation.x = pl.spin; });
  if (pl.down) {
    bike.visible = rider.visible = true; const b = pl.b, r = pl.r; bike.position.set(b.x, b.y, b.z); bike.rotation.set(b.p, b.yaw, b.r); rider.position.set(r.x, r.y, r.z); rider.rotation.set(r.p, r.yaw, 0); rider.pose({ ...d.d, seat: -.05 }, { flail: 1, time: G.t * (r.ground ? .25 : 1) }); if (r.ground) rider.position.y += .12; return;
  }
  const lean = pl.bikeLean = d.quad ? clamp(pl.lean, -.12, .12) : pl.lean, vis = pl.safe > 0 && G.mode === 'ride' ? Math.sin(G.t * 26) > -.75 : true;
  for (const o of [bike, rider]) { o.visible = vis; o.position.set(pl.x, pl.y, pl.z); o.rotation.set(-pl.th - u, pl.yaw, lean); }
  if (d.glow) d.glow.visible = pl.th < .5;
  const pull = clamp(pl.th / 1.05, 0, 1) * .85 + (inp.pull ? .15 : 0);
  rider.pose(d.d, { pull, trick: pl.trick, tk: pl.tk, steer: pl.steer, tuck: pl.th < .2 && pl.v > stats.top * .8 ? .7 : 0, time: G.t, standY: pl.air ? .16 : Math.abs(pl.slope) > .1 ? .1 : 0 });
  if (S.sound === 'two' && inp.gas + inp.pull && Math.random() < .3) puff(pl.x - Math.sin(pl.yaw) * .4, pl.y + .7, pl.z - Math.cos(pl.yaw) * .4, 0, .6, 0, .22, .6, '#d9d6e0', 1);
}
function stepCrew(dt) {
  for (const c of crew) {
    const chase = G.heat > 0; c.gone = clamp(c.gone + (chase ? dt : -dt) * .8, 0, 1);
    const s = Math.sin(pl.yaw), k = Math.cos(pl.yaw), back = c.back + c.gone * 30, i = trail.length - 1 - Math.round(back / .8), t = trail[Math.max(0, i)] || pl;
    let off = c.side; for (; Math.abs(off) > .4; off *= .7) if (!wallHit(t.x - Math.cos(t.yaw) * off, t.z + Math.sin(t.yaw) * off, .7)) break;
    c.off = damp(c.off, off, 4, dt); let tx = t.x - Math.cos(t.yaw) * c.off, tz = t.z + Math.sin(t.yaw) * c.off;
    for (const q of G.cars) { const dx = tx - q.x, dz = tz - q.z, D = Math.hypot(dx, dz) || 1; if (D < 2.8) { tx += dx / D * (2.8 - D); tz += dz / D * (2.8 - D); } }
    const ox = c.x, oz = c.z, far = Math.hypot(tx - c.x, tz - c.z) > 40; c.x = far ? tx : damp(c.x, tx, 7, dt); c.z = far ? tz : damp(c.z, tz, 7, dt);
    const v = Math.min(45, Math.hypot(c.x - ox, c.z - oz) / dt), dy = wrap(t.yaw - c.yaw); c.yaw += dy * Math.min(1, 7 * dt);
    const want = v > 5 && Math.sin(G.t * .5 + c.ph) > -.1 ? .95 + Math.sin(G.t * 1.9 + c.ph) * .16 : 0; c.th = damp(c.th, far ? 0 : want, 2.4, dt); c.spin += v / c.b.userData.R * dt;
    const show = c.gone < .95 && Math.hypot(c.x - cam.position.x, c.z - cam.position.z) > 2.6; for (const o of [c.b, c.r]) { o.visible = show; o.position.set(c.x, rampHeight(c.x, c.z), c.z); o.rotation.set(-c.th, c.yaw, clamp(-dy * 1.4, -.5, .5)); }
    if (show) { c.b.userData.wheels.forEach(w => w.rotation.x = c.spin); c.r.pose(c.b.userData.d, { pull: c.th * .85, trick: c.th > .7 && c.ph < 2.5 ? 1 : 0, tk: 1, time: G.t }); }
  }
}

// ---------- traffic and police ----------
const spawnCar = (cop, kind) => { const c = new Car(cop, kind, scene); if (cop) { c.gr = new THREE.Mesh(glowP, glowMR); c.gb = new THREE.Mesh(glowP, glowMB); c.gr.position.set(-1.2, .1, 0); c.gb.position.set(1.2, .1, 0); c.mesh.add(c.gr, c.gb); } G.cars.push(c); return c; };
function place(c, min, max, hide = true) { const s = laneSpot(pl.x, pl.z, min, max, 24, hide ? camYaw : null); if (!s || G.cars.some(o => o !== c && Math.hypot(o.x - s.x, o.z - s.z) < 9)) return false; c.reset(s.x, s.z, s.yaw, c.cop ? 0 : 8); setLane(c, s.i, s.j, s.d); return true; }
function resetTraffic() {
  G.cars.forEach(c => c.remove()); G.cars.length = 0;
  for (let i = 0; i < 13; i++) { const c = spawnCar(false, ['sedan', 'sedan', 'suv', 'pickup'][i % 4]); if (!place(c, 14, 170, false)) { c.remove(); G.cars.pop(); } }
  if (save.cops) for (let i = 0; i < 2; i++) { const c = spawnCar(true, 'sedan'); if (!place(c, 50, 190, false)) { c.remove(); G.cars.pop(); } }
}
function startChase(why) { G.heat = 1; G.hidden = 0; G.sus = 0; G.spot = false; G.chaseT = 0; G.last.x = pl.x; G.last.z = pl.z; G.blockT = 12; toast('12! 12! Cops behind you', why, 'cop'); for (const c of G.cars) if (c.cop && !c.dead) c.chase = true; A.blip(700, .3, .15, 'sawtooth', 1200); }
function stepCars(dt) {
  const pv = Math.max(0, pl.v), pvx = Math.sin(pl.yaw) * pv + pl.kx, pvz = Math.cos(pl.yaw) * pv + pl.kz; let seen = false, nearCop = 99, sir = 0, skidding = false;
  G.offence = Math.max(0, (G.offence || 0) - dt); G.copCap = Math.max(20, Math.min(37, stats.top * (.94 + G.heat * .035)));
  for (const c of G.cars) if (c.cop && !c.dead) {
    const d = Math.hypot(c.x - pl.x, c.z - pl.z), los = d < (c.chase ? 95 : 44) && clear(c.x, c.z, pl.x, pl.z);
    if (los && c.chase) seen = true; if (d < nearCop) nearCop = d;
    if (!G.heat && los) { const off = pl.th > .4 && pv > 4 ? 'Wheelie in front of a cop' : pv > 21 ? 'Speeding past a cop' : G.offence ? 'You hit a car' : ''; if (off) { G.sus += dt * (d < 20 ? 1.5 : .8); if (G.sus > 1) startChase(off); } }
    if (c.chase) sir = Math.max(sir, vol(c.x, c.z) * .9 + .1);
  }
  if (!G.heat) G.sus = Math.max(0, G.sus - dt * .25);
  // helicopter
  if (G.heat >= 4 || heliOn) {
    heliT += dt; if (!heliOn && G.heat >= 4 && heliT > (heli.used ? 24 : 2)) { heliOn = true; heli.used = true; heliT = 0; heli.position.set(pl.x - 120, 40, pl.z - 60); heli.visible = true; toast('Chopper is up', 'It leaves when it runs low on fuel', 'cop'); }
    if (heliOn) {
      const go = heliT > 34 || G.heat < 1, tx = go ? pl.x + 400 : pl.x - Math.sin(pl.yaw) * 9 + Math.sin(G.t * .4) * 8, tz = go ? pl.z : pl.z - Math.cos(pl.yaw) * 9 + Math.cos(G.t * .4) * 8, dx = tx - heli.position.x, dz = tz - heli.position.z, D = Math.hypot(dx, dz) || 1, sp = Math.min(31, D * 1.4);
      heli.position.x += dx / D * sp * dt; heli.position.z += dz / D * sp * dt; heli.position.y = damp(heli.position.y, go ? 60 : 27, .8, dt); heli.rotation.y = damp(heli.rotation.y, heli.rotation.y + wrap(Math.atan2(dx, dz) - heli.rotation.y), 2, dt); heli.userData.rotor.rotation.y += dt * 28;
      const pd = Math.hypot(heli.position.x - pl.x, heli.position.z - pl.z), on = !go && pd < 34; if (on) seen = true; spot.visible = beam.visible = !go; if (!go) { const k = on ? 1 : 34 / pd; spot.position.set(lerp(heli.position.x, pl.x, k), .13, lerp(heli.position.z, pl.z, k)); V1.set(spot.position.x - heli.position.x, -heli.position.y, spot.position.z - heli.position.z).normalize(); beam.quaternion.copy(heli.quaternion).invert().multiply(Q.setFromUnitVectors(V2.set(0, -1, 0), V1)); }
      if (go && (pd > 240 || G.heat < 1 && pd > 160)) { heliOn = false; heliT = 0; heli.visible = spot.visible = false; }
    }
  }
  // heat
  if (G.heat > 0) {
    G.chaseT += dt; if (seen) { G.hidden = 0; G.spot = true; G.last.x = pl.x; G.last.z = pl.z; G.heat = Math.min(5, G.heat + dt / (pl.th > .4 ? 15 : 30)); } else G.hidden += dt;
    const need = 5 + G.heat * 1.6 + (G.spot ? 0 : 9); G.need = need; if (G.hidden > need) {
      const st = Math.ceil(G.heat), pay = 120 * st * st; G.heat = 0; G.pocket += pay; toast('Lost them', `+${money(pay)} getaway, cash banked`); bank(); goal('lose', 1); A.win(); for (const c of G.cars) { c.chase = false; c.park = false; c.tactic = Math.random(); if (c.cop) relane(c); }
    }
    // keep the pack topped up
    G.spawnT -= dt; const act = G.cars.filter(c => c.cop && c.chase && !c.dead && !c.park).length, want = [0, 2, 2, 3, 4, 5][Math.ceil(G.heat)];
    if (act < want && G.spawnT <= 0) { G.spawnT = 2.2; const c = G.cars.find(q => q.cop && !q.chase && !q.dead) || spawnCar(true, G.heat > 2.6 && Math.random() < .5 ? 'suv' : 'sedan'); if (!c.chase) { const d = Math.hypot(c.x - pl.x, c.z - pl.z); if (c.age > 1 && d < 130 || place(c, 60, 150)) c.chase = true; else if (c.age < .1) { c.remove(); G.cars.splice(G.cars.indexOf(c), 1); } } }
    // roadblock on the road ahead
    G.blockT -= dt; if (G.heat > 2.4 && G.blockT <= 0 && seen && pv > 11) { G.blockT = 16; roadblock(); }
  }
  // bust meter
  const slow = pl.down ? .75 : pv < 3.2 ? 1 : 0; if (G.heat > 0 && nearCop < 8.5 && slow) G.bust += dt / 2.3 * slow; else G.bust = Math.max(0, G.bust - dt * .4);
  if (G.bust >= 1 && G.mode === 'ride') busted();

  for (let i = G.cars.length - 1; i >= 0; i--) {
    const c = G.cars[i], d = Math.hypot(c.x - pl.x, c.z - pl.z); c.age += dt;
    if (c.dead) { c.dead += dt; c.step(dt, 0, 0, 0, 0, G); if (d < 90 && Math.random() < dt * 9) puff(c.x + Math.sin(c.yaw) * 1.6, 1, c.z + Math.cos(c.yaw) * 1.6, .4, 2, 0, .7, 1.4, Math.random() < .2 ? '#ff8a3d' : '#3d3d44', 1.5); if (c.dead > 7 && d > 45 || d > 150) { if (c.cop && G.cars.filter(q => q.cop).length > 2) { c.remove(); G.cars.splice(i, 1); } else place(c, 80, 170); } }
    else if (c.cop && c.chase) { const k = seen || G.hidden < 1.4; driveCop(c, dt, G, k ? pl.x : G.last.x + Math.sin(c.tactic * 40 + G.t * .3) * Math.min(60, G.hidden * 7), k ? pl.z : G.last.z + Math.cos(c.tactic * 40 + G.t * .3) * Math.min(60, G.hidden * 7), k ? pvx : 0, k ? pvz : 0, k); if (d > 190 || c.park && (d > 110 || c.age > 30)) { if (c.park) { c.remove(); G.cars.splice(i, 1); } else place(c, 70, 140) && (c.chase = true); } }
    else { driveTraffic(c, dt, G); if (d > 185) place(c, 80, 170); else if (c.cop && !G.heat && G.cars.filter(q => q.cop).length > 2 && d > 70) { c.remove(); G.cars.splice(i, 1); } }
    if (c.slip && c.speed > 5 && !c.air) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); for (const q of [-.7, .7]) skid(c.x - s * 1.4 - k * q, c.y, c.z - k * 1.4 + s * q, Math.atan2(c.vx, c.vz), .2, c.speed * dt + .1); if (d < 35) skidding = true; if (d < 60 && Math.random() < .4) puff(c.x - s * 1.6, .25, c.z - k * 1.6, 0, .7, 0, .5, .7, '#e6dfdc', 1.2); }
    if (c.gr) { const on = c.chase && !c.dead, a = (G.t + c.tactic) * 7 % 1 < .5; c.gr.visible = on && a; c.gb.visible = on && !a; }
  }
  for (let i = 0; i < G.cars.length; i++) for (let j = i + 1; j < G.cars.length; j++) collideCars(G.cars[i], G.cars[j], G);
  G.seen = seen; G.sir = sir; G.skidding = skidding;
}
function relane(c) { let best = 1e9, b; for (let d = 0; d < 4; d++) { const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][d]; const along = dx ? c.x * dx : c.z * dz, road = Math.round((dx ? c.z : c.x) / P), nx = dx ? Math.ceil(along / P + .25) * dx : road, nz = dx ? road : Math.ceil(along / P + .25) * dz; if (nx < 0 || nz < 0 || nx > N || nz > N) continue; const sc = Math.abs(wrap(Math.atan2(dx, dz) - c.yaw)) + Math.abs((dx ? c.z : c.x) - road * P) * .1; if (sc < best) { best = sc; b = [nx, nz, d]; } } if (b) setLane(c, ...b); }
function roadblock() {
  const s = Math.sin(pl.yaw), c = Math.cos(pl.yaw), h = Math.abs(s) > Math.abs(c), sg = Math.sign(h ? s : c), road = Math.round((h ? pl.z : pl.x) / P) * P; if (Math.abs((h ? pl.z : pl.x) - road) > 9) return;
  const at = (h ? pl.x : pl.z) + sg * 105; if (at < 5 || at > SIZE - 5 || road < 0 || road > SIZE) return;
  const gap = Math.random() < .5 ? -1 : 1; for (const o of [-6.4, -1.2]) { const x = h ? at : road + o * gap, z = h ? road + o * gap : at; if (G.cars.some(q => Math.hypot(q.x - x, q.z - z) < 5)) continue; const k = spawnCar(true, 'suv'); k.reset(x, z, (h ? 0 : Math.PI / 2) + (Math.random() - .5) * .4); k.chase = k.park = true; }
  toast('Roadblock ahead', 'Shoot the gap', 'cop');
}
function busted() {
  G.mode = 'busted'; endCombo(false); const lost = Math.floor(G.pocket / 2), keep = G.pocket - lost; save.cash += keep; G.pocket = 0; store(); A.lose(); A.quiet(); buzz([100, 60, 100]);
  $('b-lost').textContent = money(lost); $('b-keep').textContent = money(keep); $('b-time').textContent = Math.round(G.chaseT) + 's'; show('busted');
}

// ---------- camera ----------
let camYaw = 0, camD = 6, swing = 0; const camP = new THREE.Vector3(), look3 = new THREE.Vector3();
function stepCam(dt, snap) {
  const port = innerHeight > innerWidth, f = pl.down ? pl.r : pl; if (snap) camYaw = pl.yaw; else camYaw += wrap(pl.yaw - camYaw) * (1 - Math.exp(-5.5 * dt));
  swing = damp(swing, pl.down ? 0 : clamp(pl.th, 0, 1) * (port ? .42 : .55), 2.2, dt); const want = (port ? 5.3 : 4.7) + pl.v * .05 + (G.heat > 0 ? .6 : 0); let d = want; const s = Math.sin(camYaw + swing), c = Math.cos(camYaw + swing);
  for (d = 1.6; d < want; d += .4) if (inWall(f.x - s * d, f.z - c * d)) { d -= .5; break; }
  camD = d < camD ? d : damp(camD, d, 3, dt); if (snap) camD = want;
  const hgt = (port ? 2.05 : 1.75) + pl.v * .012, y = damp(camP.y || hgt, f.y + hgt, snap ? 1e3 : 7, dt); camP.set(f.x - s * camD, Math.max(.5, y), f.z - c * camD);
  G.shake = Math.max(0, G.shake - dt * 1.6); const k = G.shake * G.shake * .5; cam.position.set(camP.x + (Math.random() - .5) * k, camP.y + (Math.random() - .5) * k, camP.z + (Math.random() - .5) * k);
  look3.set(f.x + s * 4, f.y + (port ? .75 : 1.15), f.z + c * 4); cam.lookAt(look3); cam.rotateZ(-pl.lean * .12); const fov = (port ? 66 : 58) + clamp(pl.v, 0, 45) * .42; cam.fov = damp(cam.fov, fov, 4, dt); cam.updateProjectionMatrix();
}
const inWall = (x, z) => { const c = W.cellAt(x, z); for (const b of c.b) if (x > b.x0 - .3 && x < b.x1 + .3 && z > b.z0 - .3 && z < b.z1 + .3) return true; return false; };
let orbit = 2.4;
function menuCam(dt) {
  if (!drag.on) orbit += dt * .16; const port = innerHeight > innerWidth, garageOpen = G.screen === 'garage', R = port ? (garageOpen ? 6.6 : 6.2) : 4.6; cam.fov = 40;
  const cx = pl.x + Math.sin(pl.yaw) * .6, cz = pl.z + Math.cos(pl.yaw) * .6; cam.position.set(cx + Math.sin(orbit) * R, 1.35, cz + Math.cos(orbit) * R); cam.lookAt(cx, port ? (garageOpen ? -.15 : .3) : .8, cz); if (!port) { cam.setViewOffset(innerWidth, innerHeight, garageOpen ? innerWidth * .2 : -innerWidth * .17, 0, innerWidth, innerHeight); } else cam.clearViewOffset(); cam.updateProjectionMatrix();
}

// ---------- minimap ----------
const mm = $('map'), mx = mm.getContext('2d'), MS = 232, base = document.createElement('canvas'), SC = 1.25; base.width = (SIZE + EDGE * 2 + BEACH) * SC; base.height = (SIZE + EDGE * 2) * SC; mm.width = mm.height = MS;
{ const b = base.getContext('2d'), X = v => (v + EDGE) * SC; b.fillStyle = '#e9e3d8'; b.fillRect(0, 0, X(SIZE + EDGE), base.height); b.fillStyle = '#f0cf9c'; b.fillRect(X(SIZE + EDGE), 0, BEACH * SC, base.height); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { b.fillStyle = W.blockType[i][j] === 'park' ? '#6f9a55' : W.blockType[i][j] === 'lot' ? '#6d7078' : '#3a3e48'; b.fillRect(X(i * P + 10), X(j * P + 10), 64 * SC, 64 * SC); } b.fillStyle = '#c98a52'; for (const r of W.ramps) b.fillRect(X(r.x) - 4, X(r.z) - 4, 8, 8); }
function drawMap() {
  const z = 1.1; mx.setTransform(1, 0, 0, 1, 0, 0); mx.fillStyle = '#2a8c98'; mx.fillRect(0, 0, MS, MS); mx.translate(MS / 2, MS * .6); mx.rotate(camYaw + Math.PI); mx.scale(z, z); mx.scale(-1, 1); mx.scale(-1, 1);
  mx.drawImage(base, -(pl.x + EDGE) * SC, -(pl.z + EDGE) * SC);
  const at = (x, y) => [(x - pl.x) * SC, (y - pl.z) * SC];
  if (G.heat > 0 && !G.seen) { const [x, y] = at(G.last.x, G.last.z); mx.fillStyle = 'rgba(255,60,70,.28)'; mx.beginPath(); mx.arc(x, y, 62, 0, 7); mx.fill(); }
  const dot = (x, z, r, c) => { let [a, b] = at(x, z); const L = Math.hypot(a, b), m = 96; if (L > m) { a *= m / L; b *= m / L; } mx.fillStyle = '#fff'; mx.beginPath(); mx.arc(a, b, r + 2, 0, 7); mx.fill(); mx.fillStyle = c; mx.beginPath(); mx.arc(a, b, r, 0, 7); mx.fill(); };
  dot(W.garage.x, W.garage.z, 8, '#ffc400'); for (const c of G.cars) if (c.cop && !c.dead) { const d = Math.hypot(c.x - pl.x, c.z - pl.z); if (c.chase || d < 90) dot(c.x, c.z, 6, c.chase ? ((G.t * 5 + c.tactic * 4 | 0) & 1 ? '#ff2438' : '#2458ff') : '#2458ff'); }
  mx.setTransform(1, 0, 0, 1, MS / 2, MS * .6); mx.fillStyle = '#ff5a36'; mx.strokeStyle = '#fff'; mx.lineWidth = 4; mx.beginPath(); mx.moveTo(0, -14); mx.lineTo(10, 11); mx.lineTo(0, 5); mx.lineTo(-10, 11); mx.closePath(); mx.stroke(); mx.fill();
}

// ---------- hud ----------
const last = {}; const put = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } };
const starEl = [...$('stars').children];
function hud(dt) {
  put('mph', String(Math.round(Math.abs(pl.v) * 2.237))); put('pocket', money(G.pocket)); put('bankv', 'Bank ' + money(save.cash));
  $('needle').style.transform = `rotate(${clamp(pl.th, 0, 1.6) * 57.3}deg)`; $('gauge').classList.toggle('hot', pl.th > 1.18); $('gauge').classList.toggle('sweet', pl.th > .78 && pl.th <= 1.18);
  const on = combo.on && combo.t > .5; $('combo').classList.toggle('on', on); if (on) { put('c-pts', money(combo.pts * combo.mult)); put('c-sub', `x${combo.mult.toFixed(1)}  ${combo.t.toFixed(1)}s`); }
  const st = Math.ceil(G.heat); starEl.forEach((e, i) => { e.className = i < st ? (G.seen || !G.heat ? 'on' : 'on hide') : ''; });
  put('status', G.bust > .02 ? 'Getting busted, move!' : G.heat > 0 ? (G.seen ? '' : `Stay hidden ${Math.max(0, Math.ceil(G.need - G.hidden))}s`) : G.sus > .12 ? 'A cop is watching' : ''); $('bust').style.width = G.bust * 100 + '%'; $('bustbar').classList.toggle('on', G.bust > .02);
  $('flash').style.opacity = G.heat > 0 && G.seen && !G.paused ? .5 : 0; if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').className = ''; }
}

// ---------- input ----------
const keys = {}, KM = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'g', KeyW: 'g', ArrowDown: 'b', KeyS: 'b', Space: 'p' };
addEventListener('keydown', e => { const k = KM[e.code]; if (k && G.mode === 'ride') { keys[k] = 1; e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyE' || e.code === 'KeyT') doTrick(); if (e.code === 'KeyH') A.horn(1); if (e.code === 'Escape' || e.code === 'KeyP') { if (G.mode === 'ride') pause(); else if (G.mode === 'pause') resume(); } });
addEventListener('keyup', e => { const k = KM[e.code]; if (k) keys[k] = 0; });
const touch = { stick: null, sx: 0, steer: 0, btn: new Map() }, pads = [...document.querySelectorAll('[data-b]')], drag = { on: false, x: 0 };
const padAt = (x, y) => { let b = null, best = 1e9; for (const p of pads) { const r = p.getBoundingClientRect(), dx = x - r.left - r.width / 2, dy = y - r.top - r.height / 2, d = Math.hypot(dx, dy) / r.width; if (d < .68 && d < best) { best = d; b = p; } } return b; };
function setPads() { const on = new Set(touch.btn.values()); for (const p of pads) p.classList.toggle('dn', on.has(p.dataset.b)); }
const hudEl = $('hud');
hudEl.addEventListener('pointerdown', e => {
  if (G.mode !== 'ride' || e.target.closest('#pause')) return; e.preventDefault(); A.initAudio(); const p = padAt(e.clientX, e.clientY);
  if (p) { touch.btn.set(e.pointerId, p.dataset.b); if (p.dataset.b === 'trick') doTrick(); setPads(); }
  else if (e.clientX < innerWidth * .52 && touch.stick === null) { touch.stick = e.pointerId; touch.sx = e.clientX; const k = $('stick'); k.style.left = e.clientX + 'px'; k.style.top = e.clientY + 'px'; k.classList.add('on'); $('nub').style.transform = ''; $('hint').hidden = true; }
});
addEventListener('pointermove', e => {
  if (e.pointerId === touch.stick) { const d = clamp(e.clientX - touch.sx, -56, 56); if (Math.abs(e.clientX - touch.sx) > 70) touch.sx = e.clientX - Math.sign(e.clientX - touch.sx) * 70; const u = Math.abs(d) < 4 ? 0 : d / 56; touch.steer = Math.sign(u) * Math.pow(Math.abs(u), 1.25); $('nub').style.transform = `translateX(${d}px)`; }
  else if (touch.btn.has(e.pointerId)) { const p = padAt(e.clientX, e.clientY); if (p && p.dataset.b !== touch.btn.get(e.pointerId)) { touch.btn.set(e.pointerId, p.dataset.b); if (p.dataset.b === 'trick') doTrick(); setPads(); } }
  if (drag.on) { orbit -= (e.clientX - drag.x) * .008; drag.x = e.clientX; }
});
const lift = e => { if (e.pointerId === touch.stick) { touch.stick = null; touch.steer = 0; $('stick').classList.remove('on'); } if (touch.btn.delete(e.pointerId)) setPads(); drag.on = false; };
addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
$('c').addEventListener('pointerdown', e => { if (G.mode === 'menu') { drag.on = true; drag.x = e.clientX; } });
const freeInput = () => { touch.stick = null; touch.steer = 0; touch.btn.clear(); for (const k in keys) keys[k] = 0; $('stick').classList.remove('on'); setPads(); };
function readInput() { const b = new Set(touch.btn.values()); inp.steer = clamp(touch.steer + (keys.r ? 1 : 0) - (keys.l ? 1 : 0), -1, 1); inp.gas = keys.g || b.has('gas') ? 1 : 0; inp.brake = keys.b || b.has('brake') ? 1 : 0; inp.pull = keys.p || b.has('pull') ? 1 : 0; }
for (const ev of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(ev, e => e.preventDefault());

// ---------- screens ----------
function show(id) { G.screen = id; for (const s of document.querySelectorAll('.scr')) s.classList.toggle('on', s.id === id); hudEl.classList.toggle('on', id === 'none'); document.body.dataset.s = id; if (id === 'menu') { $('m-cash').textContent = money(save.cash); $('m-goals').innerHTML = goalsHtml(); $('m-best').textContent = save.best ? `Best wheelie ${save.best.toFixed(1)}s, ${Math.round(save.bestDist)} m` : 'No wheelies on record yet'; } }
function toMenu() { G.mode = 'menu'; freeInput(); A.quiet(); G.heat = 0; G.bust = 0; heliOn = false; heli.visible = spot.visible = false; respawn(W.garage.x + 1, W.garage.z - 3, -Math.PI / 2 - .5); pl.safe = 0; combo.on = false; buildBike(); show('menu'); store(); }
function ride() {
  A.initAudio(); A.setSound(save.sound); freeInput(); buildBike(); if (!save.cops) for (const g of save.goals.act) if (g.k === 'lose' || g.k === 'wreck') { g.k = ['hold', 'far', 'noon', 'trick', 'air', 'miss'].find(k => !save.goals.act.some(a => a.k === k)); g.p = 0; }
  Object.assign(G, { mode: 'ride', heat: 0, sus: 0, bust: 0, hidden: 0, pocket: 0, seen: false, offence: 0 }); heliOn = false; heliT = 0; heli.used = false; combo.on = false; trail.length = 0; respawn(W.garage.x, 3 * P + LANEZ, Math.PI / 2); pl.safe = 0; cam.clearViewOffset(); cam.fov = 65; camP.y = 0; resetTraffic(); stepCam(.016, true); crew.forEach(c => { c.x = pl.x; c.z = pl.z; c.yaw = pl.yaw; c.gone = 0; c.off = c.side; }); show('none'); A.suspend(false);
  if (!save.seen) { G.mode = 'pause'; show('how'); } else toast('Ride out', 'Bank your cash at the yellow marker');
}
const LANEZ = W.LANE;
function pause() { G.mode = 'pause'; freeInput(); A.quiet(); $('p-goals').innerHTML = goalsHtml(); $('p-quit').textContent = G.heat > 0 ? 'Give up, lose half the cash' : 'Back to the garage'; show('paused'); }
function resume() { G.mode = 'ride'; show('none'); A.initAudio(); }
$('pause').onclick = pause; $('p-go').onclick = resume; $('h-go').onclick = () => { save.seen = true; store(); resume(); toast('Ride out', 'Bank your cash at the yellow marker'); };
$('p-quit').onclick = () => { if (G.heat > 0) G.pocket /= 2; bank(); toMenu(); }; $('b-go').onclick = ride; $('b-garage').onclick = () => { toMenu(); openGarage(); };
$('m-ride').onclick = ride; $('m-garage').onclick = () => openGarage(); $('m-set').onclick = () => { drawSet(); show('settings'); }; $('s-back').onclick = () => show('menu'); $('m-how').onclick = () => { $('h-go').onclick; howFrom = 'menu'; show('how'); };
let howFrom = ''; { const f = $('h-go').onclick; $('h-go').onclick = () => { if (howFrom === 'menu') { howFrom = ''; save.seen = true; store(); show('menu'); } else f(); }; }

const SET = [['sound', 'Sound'], ['cops', 'Cops', 'Off means free roam with no chases'], ['crew', 'Ride with a crew'], ['assist', 'Balance assist', 'Off makes wheelies harder to hold'], ['night', 'Night time']];
function drawSet() { $('s-list').innerHTML = SET.map(([k, n, d]) => `<button id="s-${k}" role="switch" aria-checked="${save[k]}"><span>${n}${d ? `<small>${d}</small>` : ''}</span><i></i></button>`).join(''); SET.forEach(([k]) => $('s-' + k).onclick = () => { save[k] = !save[k]; store(); if (k === 'sound') { A.initAudio(); A.setSound(save.sound); } if (k === 'night') setNight(save.night); if (k === 'crew') buildCrew(); drawSet(); }); }
$('s-reset').onclick = () => { const b = $('s-reset'); if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Tap again to erase everything'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'Erase my progress'; }, 3000); return; } try { localStorage.removeItem(KEY); } catch { /* nothing saved */ } location.reload(); };

// garage
let gi = 0, tab = 'paint';
const SW = { paint: ['#ff5a36', '#ffd21a', '#19c8b8', '#2f6bff', '#ff3d7f', '#7bd148', '#8a4dff', '#f4f4f0', '#1c1f26'], rims: ['#19e3d6', '#ffd21a', '#ff3d7f', '#f2f2f2', '#2f6bff', '#ff5a36', '#7bd148', '#a9b1ba', '#1c1f26'], glow: ['', '#19e3d6', '#ff3d7f', '#ffd21a', '#4f7dff', '#59ff6a', '#ff3030'], rider: ['#ff5a36', '#ffd21a', '#19c8b8', '#2f6bff', '#ff3d7f', '#f4f4f0', '#3b4048', '#7bd148'], lid: ['#f4f4f0', '#15161a', '#ffd21a', '#ff3d7f', '#2f6bff', '#e23b3b', '#19c8b8'] };
function openGarage() { gi = BIKES.findIndex(b => b.id === save.bike); drawGarage(); show('garage'); }
function drawGarage() {
  const b = BIKES[gi], own = save.owned.includes(b.id), u = ups(b.id), bar = (n, v, m) => `<div class="st"><span>${n}</span><i><u style="width:${v / m * 100}%"></u></i></div>`; buildBike(b.id);
  $('g-cash').textContent = money(save.cash); $('g-name').textContent = b.name; $('g-kind').textContent = b.kind;
  $('g-stats').innerHTML = bar('Speed', stats.top, 48) + bar('Pull', stats.acc, 21) + bar('Balance', stats.bal, 1.65) + bar('Grip', stats.grip, 1.6);
  const B = $('g-buy'); B.disabled = !own && save.cash < b.price; B.textContent = own ? (save.bike === b.id ? 'Ride it' : 'Pick this bike') : save.cash < b.price ? `${money(b.price)}, need ${money(b.price - save.cash)} more` : `Buy for ${money(b.price)}`;
  B.onclick = () => { if (own) { if (save.bike === b.id) return ride(); save.bike = b.id; } else { save.cash -= b.price; save.owned.push(b.id); save.bike = b.id; A.win(); } store(); drawGarage(); };
  $('g-mod').hidden = !own; if (!own) return;
  $('g-tabs').innerHTML = [['paint', 'Paint'], ['rims', 'Rims'], ['glow', 'Glow'], ['rider', 'Hoodie'], ['lid', 'Helmet'], ['ups', 'Upgrades']].map(([k, n]) => `<button aria-pressed="${k === tab}" data-t="${k}">${n}</button>`).join(''); $('g-tabs').querySelectorAll('button').forEach(x => x.onclick = () => { tab = x.dataset.t; drawGarage(); });
  const L = look(b.id), body = $('g-body');
  if (tab === 'ups') { body.innerHTML = [['motor', b.style === 'bmx' ? 'Gearing' : 'Motor'], ['balance', 'Balance'], ['tires', 'Tires']].map(([k, n]) => { const l = u[k], c = upCost(b, l); return `<button class="up" data-u="${k}" ${l >= 3 || save.cash < c ? 'disabled' : ''}><b>${n}</b><span>${'●'.repeat(l)}${'○'.repeat(3 - l)}</span><em>${l >= 3 ? 'Maxed' : money(c)}</em></button>`; }).join(''); body.querySelectorAll('.up').forEach(x => x.onclick = () => { const k = x.dataset.u; save.cash -= upCost(b, u[k]); u[k]++; A.cash(); store(); drawGarage(); }); }
  else { const cur = { paint: L.col, rims: L.rim, glow: L.glow, rider: save.fit, lid: save.lid }[tab]; body.innerHTML = SW[tab].map(c => `<button class="sw${c ? '' : ' none'}" aria-label="${c || 'No glow'}" aria-pressed="${c === cur}" data-c="${c}" style="--c:${c || 'transparent'}"></button>`).join(''); body.querySelectorAll('.sw').forEach(x => x.onclick = () => { const c = x.dataset.c; if (tab === 'paint') L.col = c; else if (tab === 'rims') L.rim = c; else if (tab === 'glow') L.glow = c; else { save[tab === 'rider' ? 'fit' : 'lid'] = c; scene.remove(rider); rider = null; } store(); drawGarage(); }); }
}
const upCost = (b, l) => Math.round(Math.max(400, b.price * .22) * (l + 1) / 50) * 50;
$('g-prev').onclick = () => { gi = (gi + BIKES.length - 1) % BIKES.length; drawGarage(); }; $('g-next').onclick = () => { gi = (gi + 1) % BIKES.length; drawGarage(); }; $('g-back').onclick = () => toMenu();
document.addEventListener('click', e => { if (e.target.closest('button')) { A.initAudio(); A.setSound(save.sound); A.blip(520, .05, .05, 'square'); } });

// ---------- loop ----------
function resize() { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.mode === 'ride') pause(); store(); A.suspend(true); } else A.suspend(false); });
let lt = performance.now(), acc = 0, fr = 0, ft = 0, hz = 0; const H = 1 / 60;
function step(dt) { G.t += dt; readInput(); stepPlayer(dt); stepCars(dt); W.stepProps(dt, city.writeProp, pl.x, pl.z); if (!G.heat && Math.hypot(pl.x - W.garage.x, pl.z - W.garage.z) < 4.6) bank(true); }
function frame(now) {
  requestAnimationFrame(frame); let dt = Math.min(.1, (now - lt) / 1000); lt = now; if (dt <= 0) return;
  if (G.mode === 'ride' || G.mode === 'busted') {
    acc += dt; let k = 0; while (acc >= H && k++ < 5) { acc -= H; step(H); if (G.mode !== 'ride' && G.mode !== 'busted') break; } if (acc > H) acc = 0;
    stepCrew(dt); syncPlayer(dt); G.cars.forEach(c => c.sync(G.t)); stepCam(dt); hud(dt); stepParts(dt); if (++hz % 2) drawMap();
    if (G.mode === 'ride') { const r = clamp(Math.abs(pl.v) / stats.top, 0, 1), gear = S.sound === 'ev' ? r : (r * 4.2 % 1) * .55 + r * .4; A.tick(S.sound, clamp(.08 + gear + (inp.gas || inp.pull ? .08 : 0), 0, 1), inp.gas || inp.pull ? 1 : 0, Math.abs(pl.v), G.heat > 0 ? G.sir : 0, G.skidding || pl.skid, heliOn ? clamp(1 - Math.hypot(heli.position.x - pl.x, heli.position.z - pl.z) / 110, 0, 1) : 0, G.t); }
    // drop resolution if the phone can't keep up
    ft += dt; if (++fr === 90) { const avg = ft / 90; if (avg > .024 && pr > .8) { pr = Math.max(.8, pr * .85); resize(); } else if (avg > .03 && renderer.shadowMap.enabled) { sun.castShadow = false; renderer.shadowMap.enabled = false; scene.traverse(o => o.material && (o.material.needsUpdate = true)); } fr = 0; ft = 0; }
  } else if (G.mode === 'menu') { G.t += dt; pl.th = 0; pl.scr = 0; syncPlayer(dt); bike.visible = rider.visible = true; crew.forEach(c => c.b.visible = c.r.visible = false); menuCam(dt); }
  city.marker.visible = G.mode !== 'menu'; city.marker.material.opacity = .22 + Math.sin(G.t * 3) * .08; city.foam.position.x = Math.sin(now * .0006) * 1.2; sky.position.copy(cam.position);
  sun.target.position.set(pl.x, 0, pl.z); sun.position.copy(sun.target.position).addScaledVector(SUN, 95); renderer.render(scene, cam);
}
toMenu(); G.pocket = 0; $('load').remove(); requestAnimationFrame(frame);
addEventListener('pagehide', store);
if (new URLSearchParams(location.search).has('dev')) Object.assign(window, { G, pl, inp, save, ride, step, keys, startChase, combo, renderer, W, crashOut, buildBike, openGarage, toMenu, cam, THREE, scene, setNight, get3: () => [bike, rider], rend: () => renderer.render(scene, cam) });
