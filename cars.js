// Four-wheel physics (tire slip, impulses, rollovers) plus traffic and police drivers.
import * as THREE from 'three';
import { P, N, LANE, SIZE, EDGE, wallHit, rampHeight, clear, kickProps } from './world.js';
import { makeCar } from './models.js';

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const wrap = a => { while (a > Math.PI) a -= 6.283185; while (a < -Math.PI) a += 6.283185; return a; };
const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const PAINT = ['#d94f3d', '#2f6fb0', '#f2efe8', '#3b4048', '#e9b44c', '#4d9d8f', '#8b95a1', '#b2543a', '#f0a6b0'];
const A = 1.4, MU = 11.5, STIFF = 46, OFF = 1.25, CR = .97;

export class Car {
  constructor(cop, kind, scene) {
    this.cop = cop; this.kind = kind; this.scene = scene; this.mass = kind === 'sedan' ? 1500 : 2100;
    this.mesh = makeCar(kind, cop, PAINT[Math.random() * PAINT.length | 0]); this.mesh.rotation.order = 'YXZ'; scene.add(this.mesh);
    this.top = cop ? 37 : 14; this.eng = cop ? 12.5 : 6; this.reset(0, 0, 0);
  }
  reset(x, z, yaw, v = 0) {
    Object.assign(this, { x, z, yaw, y: 0, vy: 0, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v, w: 0, steer: 0, hp: 100, dead: 0, roll: 0, rollV: 0, pit: 0, pitV: 0, flip: 0, spin: 0, slip: 0, air: false, think: 0, stuck: 0, rev: 0, wait: 0, honk: 0, near: 0, tactic: Math.random(), park: false, chase: false, seen: false, age: 0, way: null });
    this.mesh.visible = true; return this;
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  remove() { this.scene.remove(this.mesh); this.mesh.userData.mat.dispose(); }

  step(dt, thr, st, brake, hand, G) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    let vf = this.vx * s + this.vz * c, vr = -this.vx * c + this.vz * s;
    this.steer += clamp(st * clamp(.62 - vf * .0125, .16, .62) - this.steer, -3.2 * dt, 3.2 * dt);
    let af = 0, ar = 0;
    if (!this.air && !this.flip) {
      const wrecked = this.dead > 0, den = Math.abs(vf) + 2.4;
      const cap = wrecked ? 3 : MU / 2, rcap = hand ? cap * .42 : cap;
      const F = clamp(-STIFF * (Math.atan2(vr - this.w * A, den) - this.steer * Math.sign(vf || 1)), -cap, cap);
      const R = clamp(-STIFF * Math.atan2(vr + this.w * A, den), -rcap, rcap);
      this.slip = Math.abs(vr + this.w * A) > 3 && Math.abs(R) >= rcap * .98 ? 1 : 0;
      if (wrecked) af = -Math.sign(vf) * Math.min(4, Math.abs(vf) / dt);
      else if (brake) af = -Math.sign(vf) * Math.min(12 * brake, Math.abs(vf) / dt);
      else af = thr * this.eng * (thr > 0 ? Math.max(0, 1 - vf / this.top) * 1.5 : vf < -7 ? 0 : 1) - vf * .02;
      ar = F * Math.cos(this.steer) + R;
      this.w += (-F * A + R * A) / 1.95 * dt; this.w *= 1 - .6 * dt;
    } else { this.slip = 0; this.w *= 1 - .3 * dt; }
    if (this.flip) { const k = Math.max(0, 1 - 1.4 * dt); if (!this.air) { this.vx *= k; this.vz *= k; this.w *= k; } }
    vf += af * dt; vr += ar * dt;
    this.vx = s * vf - c * vr; this.vz = c * vf + s * vr;
    const ox = this.x, oz = this.z; this.x += this.vx * dt; this.z += this.vz * dt; this.yaw += this.w * dt;
    // height
    const h = rampHeight(this.x, this.z);
    if (h - this.y > .8 && !this.air) { this.x = ox; this.z = oz; this.vx *= -.3; this.vz *= -.3; this.hurt(12, G); }
    else {
      const ny = this.y + this.vy * dt;
      if (ny > h + .01) { this.air = true; this.vy -= 19 * dt; this.y = ny; }
      else { if (this.air && this.vy < -5) { this.pitV += 1; G.thud(this.x, this.z, -this.vy); } this.vy = this.air ? 0 : clamp((h - this.y) / dt, -3, 13); this.air = false; this.y = h; }
    }
    // body on springs
    this.rollV += (-ar * .016 - this.roll) * 90 * dt - this.rollV * 9 * dt; this.roll += this.rollV * dt;
    this.pitV += (-af * .008 - this.pit) * 90 * dt - this.pitV * 9 * dt; this.pit += this.pitV * dt;
    this.spin += vf / this.mesh.userData.R * dt;
    // walls
    for (const o of [OFF, -OFF]) {
      const rx = Math.sin(this.yaw) * o, rz = Math.cos(this.yaw) * o, ht = this.y < 1.2 && wallHit(this.x + rx, this.z + rz, CR);
      if (ht) { this.x += ht.nx * ht.d; this.z += ht.nz * ht.d; const vn = this.impulse(rx, rz, ht.nx, ht.nz, 1e9, 0, .25); if (vn > 6) { this.hurt(this.cop ? Math.max(0, vn - 9) * 4 : (vn - 5) * 4.2, G, ht.nx, ht.nz); G.thud(this.x, this.z, vn, true); } }
      if (this.speed > 2) kickProps(this.x + rx, this.z + rz, CR, this.vx, this.vz);
    }
    if (this.flip) this.flip = Math.min(1, this.flip + dt * 1.35);
  }
  velAt(rx, rz) { return [this.vx + this.w * rz, this.vz - this.w * rx]; }
  // hit against something of mass m2 moving at normal speed u2; returns closing speed
  impulse(rx, rz, nx, nz, m2, u2, e) {
    const [px, pz] = this.velAt(rx, rz), vn = px * nx + pz * nz - u2; if (vn >= 0) return 0;
    const cr = rz * nx - rx * nz, I = this.mass * 1.95, j = -(1 + e) * vn / (1 / this.mass + 1 / m2 + cr * cr / I);
    this.vx += nx * j / this.mass; this.vz += nz * j / this.mass; this.w = clamp(this.w + cr * j / I, -7, 7);
    this.rollV += clamp((nx * -Math.cos(this.yaw) + nz * Math.sin(this.yaw)) * -vn * .16, -2.5, 2.5);
    this.jl = j; return -vn;
  }
  hurt(n, G, nx = 0, nz = 0) {
    if (this.dead) return; this.hp -= n;
    if (this.hp <= 0) {
      this.dead = .01; G.wrecked(this);
      if (this.speed + n / 4 > 9) { this.flip = .01; this.air = true; this.vy = 5.2; this.y += .05; this.flipDir = (nx * -Math.cos(this.yaw) + nz * Math.sin(this.yaw)) > 0 ? 1 : -1; }
    }
  }
  sync(t) {
    const m = this.mesh, u = m.userData, f = this.flip, a = f ? f * f * (3 - 2 * f) * Math.PI * this.flipDir : 0;
    m.position.set(this.x, this.y + Math.abs(Math.sin(a / 2)) * 1.55, this.z); m.rotation.set(this.air ? clamp(-this.vy * .03, -.3, .3) : 0, this.yaw, a);
    u.shell.rotation.set(clamp(this.pit, -.12, .12), 0, clamp(this.roll, -.16, .16)); u.shell.position.y = 0;
    for (let i = 0; i < 4; i++) { u.w[i].rotation.x = this.spin; if (i < 2) u.w[i].rotation.y = -this.steer; }
    if (u.lights) u.lights(this.chase && !this.dead, t + this.tactic);
  }
}

export function collideCars(a, b, G) {
  const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 25 || Math.abs(a.y - b.y) > 1.4) return;
  for (const oa of [OFF, -OFF]) for (const ob of [OFF, -OFF]) {
    const ax = Math.sin(a.yaw) * oa, az = Math.cos(a.yaw) * oa, bx = Math.sin(b.yaw) * ob, bz = Math.cos(b.yaw) * ob;
    let nx = a.x + ax - b.x - bx, nz = a.z + az - b.z - bz; const d = Math.hypot(nx, nz) || .01, pen = CR * 2 - d; if (pen <= 0) continue;
    nx /= d; nz /= d; const k = b.mass / (a.mass + b.mass);
    a.x += nx * pen * k; a.z += nz * pen * k; b.x -= nx * pen * (1 - k); b.z -= nz * pen * (1 - k);
    const [ux, uz] = b.velAt(bx, bz), un = ux * nx + uz * nz, vn = a.impulse(ax, az, nx, nz, b.mass, un, .3);
    if (vn > 0) {
      const j = a.jl, I = b.mass * 1.95, cr = bz * nx - bx * nz; b.vx -= nx * j / b.mass; b.vz -= nz * j / b.mass; b.w = clamp(b.w - cr * j / I, -7, 7); b.rollV += clamp(vn * .1, 0, 2);
      if (vn > 4) { G.thud(a.x, a.z, vn, true); a.hurt((vn - 3) * (a.cop ? 1.6 : 4), G, nx, nz); b.hurt((vn - 3) * (b.cop ? 1.6 : 4), G, -nx, -nz); a.wait = b.wait = 1.5; }
    }
  }
}

// ---------- drivers ----------
const inCity = (i, j) => i >= 0 && j >= 0 && i <= N && j <= N;
export function setLane(car, i, j, d) { car.di = i; car.dj = j; car.dir = d; }
export function driveTraffic(car, dt, G) {
  const [dx, dz] = DIR[car.dir], nx = car.di * P, nz = car.dj * P, left = (nx - car.x) * dx + (nz - car.z) * dz;
  if (left < 13) {
    const opts = [0, 1, 3].map(o => (car.dir + o) % 4).filter(d => inCity(car.di + DIR[d][0], car.dj + DIR[d][1]));
    const d = opts[Math.random() * opts.length | 0]; car.turn = d !== car.dir ? 2.4 : 0; car.di += DIR[d][0]; car.dj += DIR[d][1]; car.dir = d; return driveTraffic(car, dt, G);
  }
  car.turn = Math.max(0, (car.turn || 0) - dt);
  const look = 8 + car.speed * .35, tx = nx - dx * (left - look) - dz * LANE, tz = nz - dz * (left - look) + dx * LANE;
  const err = wrap(Math.atan2(tx - car.x, tz - car.z) - car.yaw), s = Math.sin(car.yaw), c = Math.cos(car.yaw);
  let want = car.turn > 0 || Math.abs(err) > .35 ? 6.5 : left < 26 ? 9 : 12.5, block = false;
  if (car.wait > 0) { car.wait -= dt; want = 0; }
  const chk = (x, z, r) => { const ox = x - car.x, oz = z - car.z, f = ox * s + oz * c, q = Math.abs(ox * c - oz * s); if (f > 1 && f < 5.5 + car.speed * .8 && q < r) block = true; };
  if (car.stuck < 3) { for (const o of G.cars) if (o !== car) chk(o.x, o.z, 1.9); chk(G.pl.x, G.pl.z, 1.5); }
  if (block) { want = 0; if (car.speed < 1) { car.stuck += dt; if (car.stuck > 1.2 && car.honk <= 0) { car.honk = 5; G.honk(car); } } } else if (car.speed > 3) car.stuck = 0; else if (car.wait <= 0) car.stuck += dt;
  if (car.stuck > 5) car.stuck = 0; car.honk -= dt;
  // badly off line after a hit: back up
  if (Math.abs(err) > 1.9 && car.speed < 4 && !block) { car.step(dt, -1, clamp(err * 2, -1, 1), 0, 0, G); return; }
  const v = car.speed; car.step(dt, v < want ? 1 : 0, clamp(-err * 1.9, -1, 1), v > want + 1 ? .7 : want === 0 ? .8 : 0, 0, G);
}

export function driveCop(car, dt, G, tx, tz, tvx, tvz, sees) {
  if (car.park) { car.step(dt, 0, 0, 1, 0, G); return; }
  const v = car.speed, dist = Math.hypot(tx - car.x, tz - car.z);
  if (car.rev > 0) { car.rev -= dt; car.step(dt, -1, car.revS, 0, 0, G); return; }
  car.think -= dt;
  if (car.think <= 0) {
    car.think = .22 + Math.random() * .1; car.los = clear(car.x, car.z, tx, tz);
    if (!car.los) {
      let best = 1e9; const ci = Math.round(car.x / P), cj = Math.round(car.z / P);
      for (let i = Math.max(0, ci - 1); i <= Math.min(N, ci + 1); i++) for (let j = Math.max(0, cj - 1); j <= Math.min(N, cj + 1); j++) {
        const x = i * P, z = j * P, d = Math.hypot(x - car.x, z - car.z); if (d < 9 || !clear(car.x, car.z, x, z)) continue;
        const face = Math.abs(wrap(Math.atan2(x - car.x, z - car.z) - car.yaw)), sc = d + Math.abs(x - tx) + Math.abs(z - tz) + face * 9; if (sc < best) { best = sc; car.way = [x, z]; }
      }
    }
  }
  let gx = tx, gz = tz, want = car.top, ps = Math.hypot(tvx, tvz), stop = false;
  if (car.los) {
    const lead = clamp(dist / Math.max(12, v + 4), 0, 1.5), t = car.tactic;
    gx += tvx * lead; gz += tvz * lead;
    if (sees && ps > 5) {
      const ux = tvx / ps, uz = tvz / ps, side = ((car.x - tx) * -uz + (car.z - tz) * ux) > 0 ? 1 : -1;
      const ahead = (car.x - tx) * ux + (car.z - tz) * uz;
      if (t < .4) { if (dist < 14) want = ps + 5; }                                                                   // rammer
      else if (t < .72) { if (dist < 24) { const o = dist < 9 ? .3 : 2.8; gx += -uz * side * o; gz += ux * side * o; want = ps + (ahead > -1.5 ? 0 : 6); } } // PIT from the side
      else { gx += ux * 9; gz += uz * 9; if (ahead > 5 && dist < 18) want = Math.max(3, ps * .55); }                                                    // blocker
    } else if (dist < 6.5) stop = true; else if (dist < 20) want = 11;
  } else if (car.way) { [gx, gz] = car.way; if (Math.hypot(gx - car.x, gz - car.z) < 24) want = 15; }
  let err = wrap(Math.atan2(gx - car.x, gz - car.z) - car.yaw);
  // feelers for walls and other cars
  const s = Math.sin(car.yaw), c = Math.cos(car.yaw); let av = 0;
  if (v > 5) {
    const L = 5 + v * .42;
    for (const q of [-1, 1]) { const a = car.yaw - q * .3, bx = car.x + Math.sin(a) * L, bz = car.z + Math.cos(a) * L; if (!clear(car.x, car.z, bx, bz) || bx < -EDGE || bz < -EDGE || bz > SIZE + EDGE) av -= q * .65; }
    for (const o of G.cars) if (o !== car) { const ox = o.x - car.x, oz = o.z - car.z, f = ox * s + oz * c, q = -ox * c + oz * s; if (f > 1 && f < 5 + v * .5 && Math.abs(q) < 2.1) { av += q > 0 ? -.4 : .4; if (o.cop && f < 7) want = Math.min(want, o.speed + 1); } }
  }
  const st = clamp(-err * 2.1 + av, -1, 1), e = Math.abs(err);
  if (e > .55 && v > 13) want = Math.min(want, 12); else if (car.los === false && car.way && Math.hypot(gx - car.x, gz - car.z) < 40) want = Math.min(want, 21);
  want = Math.min(want, Math.max(17, G.copCap));
  const hand = e > .8 && v > 9 ? 1 : 0;
  if (v < 1.2 && !stop && !car.air) { car.stuck += dt; if (car.stuck > .9) { car.stuck = 0; car.rev = .9 + Math.random() * .5; car.revS = err > 0 ? 1 : -1; } } else if (v > 3) car.stuck = 0;
  if (e > 2.1 && v < 6 && dist < 25) { car.rev = .8; car.revS = err > 0 ? 1 : -1; }
  car.step(dt, stop ? 0 : v < want ? 1 : 0, st, stop ? 1 : v > want + 2 ? .8 : 0, hand, G);
}

// Random lane position between min and max metres of a point, out of its view if asked
export function laneSpot(px, pz, min, max, tries = 24, yaw = null) {
  for (let k = 0; k < tries; k++) {
    const d = Math.random() * 4 | 0, i = Math.random() * (N + 1) | 0, j = Math.random() * (N + 1) | 0, [dx, dz] = DIR[d]; if (!inCity(i - dx, j - dz)) continue;
    const t = 16 + Math.random() * (P - 34), x = i * P - dx * t - dz * LANE, z = j * P - dz * t + dx * LANE, D = Math.hypot(x - px, z - pz);
    if (D < min || D > max) continue;
    if (yaw !== null && k < tries - 6 && D < 150 && Math.abs(wrap(Math.atan2(x - px, z - pz) - yaw)) < .8 && clear(px, pz, x, z)) continue;
    return { x, z, d, i, j, yaw: Math.atan2(dx, dz) };
  }
  return null;
}
