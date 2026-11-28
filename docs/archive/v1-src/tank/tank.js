// The Sturmtiger: exterior model, drivetrain, fuel and battery.
import * as THREE from 'three';
import { G, clamp, lerp, rand } from '../core/state.js';
import { Builder, chalkTexture, ps1 } from '../gfx/lowpoly.js';
import { heightAt, clampToCorridor } from '../world/terrain.js';
import { fellTreesNear } from '../world/world.js';
import { Fx } from '../gfx/fx.js';
import { Sfx } from '../core/audio.js';
import { noise } from '../game/combat.js';

const HULL = 0x4b4a36, HULL2 = 0x3c3b2c, DARK = 0x14130f, TRACK = 0x1f1e1a;

function starTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.translate(32, 32); x.fillStyle = '#c9c6b4'; x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5 + (i % 2 ? 0.05 : -0.03), r = i % 2 ? 11 : 27;
    x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  x.fill();
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildModel() {
  const g = new THREE.Group();
  const B = new Builder();
  B.box(3.0, 1.05, 6.3, HULL, [0, 1.15, 0]);
  for (const s of [-1, 1]) {
    B.box(0.6, 0.85, 6.5, TRACK, [s * 1.62, 0.5, 0]);
    B.box(0.75, 0.1, 6.5, HULL2, [s * 1.62, 1.3, 0]);
    for (let i = 0; i < 8; i++) B.cyl(0.4, 0.4, 0.22, 8, HULL2, [s * (1.95 + (i % 2) * -0.1), 0.5, -2.6 + i * 0.75], [0, 0, Math.PI / 2]);
    B.cyl(0.42, 0.42, 0.3, 7, DARK, [s * 1.72, 0.85, -3.05], [0, 0, Math.PI / 2]);
  }
  // Casemate, sloped front, deck and fittings.
  B.taper(3.2, 1.45, 3.9, 0.88, 0.86, HULL, [0, 2.38, -1.1]);
  B.box(3.0, 0.55, 2.1, HULL2, [0, 1.92, 2.05]);
  for (let i = 0; i < 4; i++) B.box(2.5, 0.06, 0.28, DARK, [0, 2.22, 1.3 + i * 0.5]);
  B.cyl(0.42, 0.42, 0.16, 8, HULL2, [-0.7, 3.14, 0.3]);                // hatch
  B.box(0.16, 0.5, 0.16, DARK, [0.8, 3.3, 0.5]).box(0.14, 0.14, 2.1, DARK, [0.8, 3.6, -0.4], [0.12, 0, 0]); // shell crane
  B.box(0.36, 0.22, 0.2, DARK, [-0.72, 2.45, -3.03], [0.2, 0, 0]);     // driver's visor
  B.cyl(0.12, 0.15, 0.3, 6, DARK, [0.15, 3.2, -1.1]);                  // sight head
  B.cyl(0.08, 0.08, 0.5, 6, DARK, [-1.05, 3.35, -0.3]).box(0.2, 0.14, 0.2, DARK, [-1.05, 3.62, -0.3]); // periscope head
  B.cyl(0.16, 0.16, 0.5, 6, DARK, [-1.2, 3.2, 1.0]);                   // close-defense launcher
  for (let i = 0; i < 4; i++) B.box(0.75, 0.05, 0.4, 0x2b2a20, [rand(-1, 1), 1.72, -2.9 + i * 0.05], [0.3, 0, 0]);
  g.add(B.build());

  // Mortar is separate so its traverse and elevation read from outside.
  const gun = new THREE.Group();
  gun.position.set(0.15, 2.3, -3.0);
  const GB = new Builder();
  // A hollow tube: outer barrel, muzzle collar, then a real bore you can see down.
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const MUZZLE = [0, 0, -1.5], FORWARD = [-Math.PI / 2, 0, 0]; // Lathe +y points out of the muzzle.
  GB.add(lathe([[0.42, -1.7], [0.42, -0.2], [0.5, -0.2], [0.5, 0], [0.26, 0]]), 0x3a3a2e, MUZZLE, FORWARD);
  GB.add(lathe([[0.26, 0], [0.26, -0.8], [0, -0.8]]), 0x050505, MUZZLE, FORWARD, 0);
  // The ring of holes that vented the rocket's exhaust forward around the barrel.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    GB.cyl(0.03, 0.03, 0.02, 5, 0x020202, [Math.cos(a) * 0.38, Math.sin(a) * 0.38, -1.505], [Math.PI / 2, 0, 0], 0);
  }
  GB.ball(0.72, 0x3c3b2c, [0, 0, 0.1]);
  gun.add(GB.build(ps1(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }))));
  g.add(gun);

  const star = new THREE.MeshBasicMaterial({ map: starTexture(), transparent: true, side: THREE.DoubleSide, fog: true });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), star);
    m.position.set(s * 1.46, 2.4, -0.5); m.rotation.y = s * Math.PI / 2; m.rotation.x = -0.05;
    g.add(m);
  }
  const chalk = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), new THREE.MeshBasicMaterial({ map: chalkTexture('NO. 1 FOR BERLIN'), transparent: true }));
  chalk.position.set(-1.47, 1.5, 0.9); chalk.rotation.y = -Math.PI / 2;
  g.add(chalk);

  const head = new THREE.Object3D(); head.position.set(-0.7, 1.8, -3.2); g.add(head);
  return { g, gun, head };
}

export class Tank {
  constructor(scene) {
    const m = buildModel();
    this.obj = m.g; this.gun = m.gun; this.head = m.head;
    scene.add(this.obj);
    this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.roll = 0;
    this.speed = 0; this.turn = 0; this.throttle = 0; this.accel = 0;
    this.engineOn = false; this.starting = 0; this.fuel = 22; this.batt = 80; this.hull = 100;
    this.hatchOpen = false; this.hatchPry = 0; this.lampOn = true; this.radioOn = true; this.ventOn = false; this.headlight = false;
    this.gunYaw = 0; this.gunEl = 0.05; this.noiseT = 0; this.smoke = 0; this.ring = 0; this.climbTreeT = 0; this.stuck = 0;
    this.forward = new THREE.Vector3(0, 0, -1);
  }

  place(x, z, yaw) {
    this.pos.set(x, heightAt(x, z), z); this.yaw = yaw; this.speed = 0; this.turn = 0; this.settle(1);
  }

  settle(k) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const fx = -s * 2.8, fz = -c * 2.8, rx = c * 1.6, rz = -s * 1.6;
    const P = this.pos;
    const hF = heightAt(P.x + fx, P.z + fz), hB = heightAt(P.x - fx, P.z - fz);
    const hR = heightAt(P.x + rx, P.z + rz), hL = heightAt(P.x - rx, P.z - rz);
    this.pitch = lerp(this.pitch, Math.atan2(hF - hB, 5.6), k);
    this.roll = lerp(this.roll, Math.atan2(hR - hL, 3.2), k);
    P.y = lerp(P.y, (hF + hB + hR + hL) / 4, k);
    this.forward.set(-s, 0, -c);
    this.obj.position.copy(P);
    this.obj.rotation.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.obj.updateMatrixWorld();
  }

  startEngine() {
    if (this.engineOn) { this.engineOn = false; Sfx.switchClick(); return 'off'; }
    if (this.starting > 0) return 'busy';
    if (this.fuel <= 0) return 'nofuel';
    if (this.batt < 8) return 'nobatt';
    this.starting = 1.9;
    this.batt -= 6;
    Sfx.starter();
    noise(this.pos.x, this.pos.z, 90);
    return 'crank';
  }

  update(dt, input) {
    const { throttle = 0, steer = 0 } = input;
    if (this.starting > 0) {
      this.starting -= dt;
      if (this.starting <= 0) {
        // A cold Maybach sometimes refuses, more often the lower the battery.
        const fail = this.batt < 30 ? 0.5 : 0.14;
        if (Math.random() > fail) { this.engineOn = true; noise(this.pos.x, this.pos.z, 140); }
        else Sfx.dryClick();
      }
    }
    this.throttle = lerp(this.throttle, this.engineOn ? Math.abs(throttle) : 0, dt * 2);

    const maxF = 9.5, maxR = 3;
    const target = this.engineOn ? (throttle > 0 ? maxF * throttle : throttle < 0 ? maxR * throttle : 0) : 0;
    const rate = target === 0 ? 3.2 : 1.5;
    const prev = this.speed;
    this.speed += clamp(target - this.speed, -rate * dt, rate * dt);
    this.accel = (this.speed - prev) / Math.max(dt, 1e-3);

    const turnRate = 0.48 * (Math.abs(this.speed) < 1 ? 0.75 : 1);
    this.turn = lerp(this.turn, this.engineOn ? steer * turnRate : 0, dt * 3);
    this.yaw += this.turn * dt * (this.speed < -0.2 ? -1 : 1);

    const slopeDrag = 1 - clamp(Math.abs(this.pitch) * 0.7, 0, 0.6);
    const nx = this.pos.x - Math.sin(this.yaw) * this.speed * slopeDrag * dt;
    const nz = this.pos.z - Math.cos(this.yaw) * this.speed * slopeDrag * dt;
    const before = this.speed;
    this.pos.x = nx; this.pos.z = nz;
    this.collide();
    if (clampToCorridor(this.pos, 2)) this.speed *= 0.5;
    if (Math.abs(before) > 3 && Math.abs(this.speed) < 0.5) { G.shake = Math.max(G.shake, 0.5); Sfx.clang(0.6); }

    if (Math.abs(this.speed) > 0.5) {
      fellTreesNear(this.pos.x, this.pos.z, 4, () => { Sfx.crunch(); G.shake = Math.max(G.shake, 0.35); noise(this.pos.x, this.pos.z, 100); });
      if (Math.random() < dt * 8) {
        Fx.spawn(new THREE.Vector3(this.pos.x + this.forward.x * -3, this.pos.y + 0.3, this.pos.z + this.forward.z * -3),
          { color: 0x2e2820, size: 1.2, grow: 1.6, life: 1, op: 0.45, vy: 0.5 });
      }
    }
    this.settle(clamp(dt * 7, 0, 1));
    this.gun.rotation.set(this.gunEl, this.gunYaw, 0, 'YXZ');

    if (this.engineOn) {
      this.fuel -= dt * (0.05 + 0.3 * (Math.abs(this.speed) / maxF));
      this.batt = Math.min(100, this.batt + dt * 0.7);
      if (this.fuel <= 0) { this.fuel = 0; this.engineOn = false; Sfx.dryClick(); }
      this.noiseT -= dt;
      if (this.noiseT <= 0) {
        this.noiseT = 2;
        noise(this.pos.x, this.pos.z, Math.abs(this.speed) > 1 ? 150 : 80);
      }
    }
    if (this.lampOn) this.batt -= dt * 0.1;
    if (this.radioOn) this.batt -= dt * 0.07;
    if (this.ventOn) this.batt -= dt * 0.35;
    if (this.headlight) this.batt -= dt * 0.2;
    if (this.batt <= 0) { this.batt = 0; this.lampOn = false; this.radioOn = false; this.ventOn = false; this.headlight = false; }
    this.smoke = Math.max(0, this.smoke - dt * (this.ventOn ? 0.2 : this.hatchOpen ? 0.09 : 0.02));
  }

  collide() {
    const P = this.pos;
    for (const c of G.colliders) {
      if (c.dead) continue;
      const dx = P.x - c.x, dz = P.z - c.z;
      const r = c.r + 2.6;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        const d = Math.sqrt(d2) || 0.01;
        P.x = c.x + dx / d * r; P.z = c.z + dz / d * r;
        this.speed *= 0.6;
        if (Math.abs(this.speed) > 3) { this.speed *= 0.2; }
      }
    }
  }

  damage(n, why) {
    this.hull = Math.max(0, this.hull - n);
    G.shake = Math.max(G.shake, Math.min(1.2, n * 0.05));
    if (this.hull <= 0) G.onDeath?.(why || 'HULL BREACHED');
  }

  // Foot-level collision: the hull as a box in local space. Writes the pushed position into p.
  pushOut(p, r = 0.4) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const hx = 1.9 + r, hz = 3.3 + r;
    if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
      const ox = hx - Math.abs(lx), oz = hz - Math.abs(lz);
      let nx = lx, nz = lz;
      if (ox < oz) nx = Math.sign(lx || 1) * hx; else nz = Math.sign(lz || 1) * hz;
      p.x = this.pos.x + nx * c + nz * s;
      p.z = this.pos.z - nx * s + nz * c;
      return true;
    }
    return false;
  }
  distToHull(x, z) {
    const dx = x - this.pos.x, dz = z - this.pos.z;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const lx = Math.abs(dx * c - dz * s) - 1.9, lz = Math.abs(dx * s + dz * c) - 3.3;
    return Math.hypot(Math.max(lx, 0), Math.max(lz, 0));
  }
}
