// The Sturmtiger: exterior model, drivetrain, fuel and battery.
import * as THREE from 'three';
import { G, clamp, lerp, rand } from '../core/state.js';
import { Builder, ps1 } from '../gfx/lowpoly.js';
import { heightAt, clampToCorridor } from '../world/terrain.js';
import { fellTreesNear } from '../world/world.js';
import { Fx } from '../gfx/fx.js';
import { Sfx } from '../core/audio.js';
import { noise } from '../game/combat.js';

const WOOD_T = 0x3b2a1c;

function crossTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#d6d2c2';
  x.fillRect(22, 6, 20, 52); x.fillRect(6, 22, 52, 20);
  x.fillStyle = '#141414';
  x.fillRect(26, 10, 12, 44); x.fillRect(10, 26, 44, 12);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Dark yellow with green and brown, gone dull with mud and soot.
const BASE = 0x5e5940, GREEN = 0x3c4530, BROWN = 0x4e3a2a, STEEL = 0x2a2a25, RUBBER = 0x151412, LINK = 0x1d1c19;

// The casemate: a side profile (sloped front plate, flat roof) extruded across the hull,
// with the top edges drawn in so the side plates slope too.
function casemate() {
  const pts = [[-3.1, 1.85], [-2.3, 2.9], [0.95, 2.9], [0.95, 1.85]];
  const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: 3.0, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 1 });
  g.rotateY(Math.PI / 2);
  g.translate(-1.5, 0, 0);
  const a = g.attributes.position;
  for (let k = 0; k < a.count; k++) {
    const t = (a.getY(k) - 1.85) / 1.05;
    a.setX(k, a.getX(k) * (1 - 0.08 * Math.max(0, t)));
  }
  return g;
}

function wheel(B, x, y, z, r, side) {
  B.cyl(r, r, 0.11, 14, RUBBER, [x, y, z], [0, 0, Math.PI / 2]);
  B.cyl(r * 0.86, r * 0.86, 0.13, 14, STEEL, [x, y, z], [0, 0, Math.PI / 2]);
  B.cyl(r * 0.24, r * 0.3, 0.1, 8, BASE, [x + side * 0.08, y, z], [0, 0, Math.PI / 2]);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    B.box(0.02, 0.035, 0.035, RUBBER, [x + side * 0.075, y + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5]);
  }
}

// One side's running gear: interleaved road wheels, a toothed sprocket at the front,
// an idler at the back, and a track built from individual links.
function runningGear(B, side) {
  const tx = side * 1.45;
  for (let k = 0; k < 8; k++) {
    const z = -2.3 + k * 0.66, outer = k % 2 === 0;
    wheel(B, tx + side * (outer ? 0.2 : -0.12), 0.44, z, 0.4, side);
  }
  // Sprocket.
  B.cyl(0.37, 0.37, 0.16, 12, STEEL, [tx, 0.78, -2.92], [0, 0, Math.PI / 2]);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    B.box(0.18, 0.07, 0.07, STEEL, [tx, 0.78 + Math.cos(a) * 0.4, -2.92 + Math.sin(a) * 0.4], [a, 0, 0]);
  }
  B.cyl(0.12, 0.16, 0.2, 8, BASE, [tx + side * 0.1, 0.78, -2.92], [0, 0, Math.PI / 2]);
  // Idler.
  B.cyl(0.34, 0.34, 0.16, 12, STEEL, [tx, 0.72, 2.95], [0, 0, Math.PI / 2]);
  B.cyl(0.1, 0.13, 0.2, 8, BASE, [tx + side * 0.1, 0.72, 2.95], [0, 0, Math.PI / 2]);
  // Track: a top run, a bottom run, and links wrapped round the sprocket and idler.
  const link = (y, z, rx) => B.box(0.74, 0.06, 0.15, LINK, [tx, y, z], [rx, 0, 0], 0.2);
  for (let z = -2.75; z <= 2.8; z += 0.18) { link(1.18, z, 0); link(0.04, z, 0); }
  for (const [cz, cy, r] of [[-2.92, 0.78, 0.44], [2.95, 0.72, 0.4]]) {
    const front = cz < 0;
    for (let k = 0; k <= 7; k++) {
      const a = (k / 7) * Math.PI;
      const y = cy + Math.cos(a) * r * (cy > 0.6 ? 1 : 1), z = cz + (front ? -1 : 1) * Math.sin(a) * r;
      link(y, z, front ? -a : a);
    }
  }
}

function buildModel() {
  const g = new THREE.Group();
  const B = new Builder();
  // Lower hull between the tracks, with a sloped nose plate.
  B.box(1.9, 0.8, 5.8, BASE, [0, 0.85, 0]);
  B.box(1.9, 0.62, 0.5, BASE, [0, 0.95, -3.05], [-0.55, 0, 0]);
  // Superstructure overhanging the tracks, and the engine deck behind the casemate.
  B.box(3.35, 0.6, 6.1, BASE, [0, 1.55, 0.02]);
  B.box(3.35, 0.18, 2.1, GREEN, [0, 1.94, 2.0]);
  for (let k = 0; k < 3; k++) for (const x of [-0.75, 0.75]) for (let b = 0; b < 6; b++) B.box(0.62, 0.03, 0.03, STEEL, [x, 2.05, 1.25 + k * 0.62 + b * 0.07]);
  B.cyl(0.28, 0.28, 0.06, 10, STEEL, [0, 2.06, 2.75]);
  // Rear plate: exhausts with guards, tow points.
  B.box(3.1, 0.75, 0.08, BASE, [0, 1.45, 3.09]);
  for (const x of [-0.55, 0.55]) {
    B.cyl(0.11, 0.11, 0.7, 8, 0x2b2119, [x, 1.95, 3.18]).cyl(0.13, 0.13, 0.08, 8, STEEL, [x, 2.3, 3.18]);
    B.cyl(0.14, 0.14, 0.03, 8, STEEL, [x, 1.75, 3.2]).cyl(0.14, 0.14, 0.03, 8, STEEL, [x, 2.1, 3.2]);
  }
  for (const x of [-1.2, 1.2]) B.add(new THREE.TorusGeometry(0.1, 0.03, 5, 8), STEEL, [x, 1.15, 3.14]);
  // Fenders front and back.
  for (const sx of [-1, 1]) {
    B.box(0.8, 0.04, 0.5, BASE, [sx * 1.45, 1.27, -3.3], [-0.25, 0, 0]);
    B.box(0.8, 0.04, 0.35, BASE, [sx * 1.45, 1.27, 3.25], [0.2, 0, 0]);
  }
  for (const side of [-1, 1]) runningGear(B, side);

  // Casemate, with camouflage patches on its plates.
  B.add(casemate(), BASE, [0, 0, 0], [0, 0, 0], 0.06);
  const blob = (x, y, z, ry, rz, sy, sz, c) => B.add(new THREE.IcosahedronGeometry(1, 1).scale(0.02, sy, sz), c, [x, y, z], [0, ry, rz], 0.1);
  for (const sx of [-1, 1]) {
    blob(sx * 1.465, 2.3, -1.2, 0, sx * -0.08, 0.28, 0.7, GREEN);
    blob(sx * 1.47, 2.05, 0.2, 0, sx * -0.08, 0.2, 0.55, BROWN);
    blob(sx * 1.45, 2.6, 0.55, 0, sx * -0.08, 0.18, 0.4, GREEN);
    blob(sx * 1.69, 1.5, -2.0, 0, 0, 0.18, 0.6, BROWN);
    blob(sx * 1.69, 1.55, 1.6, 0, 0, 0.2, 0.7, GREEN);
  }
  // Driver's visor and the hull machine-gun ball on the front plate.
  B.box(0.4, 0.18, 0.12, STEEL, [-0.75, 2.42, -2.66], [0.65, 0, 0]);
  B.box(0.3, 0.03, 0.13, 0x050505, [-0.75, 2.42, -2.72], [0.65, 0, 0], 0);
  B.ball(0.13, STEEL, [1.05, 2.25, -2.82]);
  B.cyl(0.025, 0.03, 0.4, 6, 0x111111, [1.05, 2.23, -3.0], [Math.PI / 2 + 0.1, 0, 0]);
  // Spare track links hung on the nose.
  for (let k = 0; k < 4; k++) B.box(0.62, 0.05, 0.15, LINK, [-0.4 + (k % 2) * 0.05, 1.05 - k * 0.14, -3.2 + k * 0.08], [-0.55, 0, 0]);
  // Roof: the round crew hatch Walt uses, the big loading hatch, sight, periscope, launcher.
  B.cyl(0.42, 0.44, 0.1, 12, BASE, [-0.7, 2.96, 0.3]).box(0.12, 0.08, 0.3, STEEL, [-0.7, 3.02, 0.7]);
  B.box(1.1, 0.06, 0.95, GREEN, [0.45, 2.94, 0.45]).box(0.9, 0.04, 0.05, STEEL, [0.45, 2.98, 0.0]);
  B.cyl(0.11, 0.14, 0.26, 8, STEEL, [0.15, 3.02, -1.1]).box(0.2, 0.1, 0.12, STEEL, [0.15, 3.15, -1.16]);
  B.cyl(0.08, 0.08, 0.32, 8, STEEL, [-1.05, 3.06, -0.3]).box(0.22, 0.14, 0.24, STEEL, [-1.05, 3.27, -0.3]).box(0.16, 0.05, 0.02, 0x050505, [-1.05, 3.28, -0.43], [0, 0, 0], 0);
  B.cyl(0.15, 0.17, 0.4, 10, STEEL, [-1.2, 3.1, 1.0]).cyl(0.11, 0.11, 0.02, 10, 0x050505, [-1.2, 3.31, 1.0], [0, 0, 0], 0);
  B.add(new THREE.SphereGeometry(0.2, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), STEEL, [0.9, 2.9, -0.4]);
  // The shell crane: a post at the back right of the roof and a jib reaching over the engine deck.
  B.cyl(0.1, 0.13, 0.75, 8, STEEL, [1.25, 3.25, 0.75]);
  B.box(0.12, 0.14, 1.9, STEEL, [1.25, 3.6, 1.55], [0.05, 0, 0]).box(0.06, 0.4, 0.06, STEEL, [1.25, 3.35, 1.15], [0.6, 0, 0]);
  B.cyl(0.01, 0.01, 0.6, 3, 0x111111, [1.25, 3.25, 2.45]).box(0.08, 0.1, 0.04, STEEL, [1.25, 2.93, 2.45]);
  // Tow cables and tools along the hull sides.
  for (const sx of [-1, 1]) {
    B.cyl(0.03, 0.03, 4.6, 5, 0x2c2b26, [sx * 1.69, 1.72, 0.2], [Math.PI / 2, 0, 0]);
    B.box(0.03, 0.05, 1.2, WOOD_T, [sx * 1.7, 1.4, -0.6]).box(0.04, 0.16, 0.24, STEEL, [sx * 1.7, 1.4, -1.25]);
  }
  g.add(B.build());

  // Mortar is separate so its traverse and elevation read from outside.
  const gun = new THREE.Group();
  gun.position.set(0.15, 2.3, -3.0);
  const GB = new Builder();
  // A hollow tube: outer barrel, muzzle collar, then a real bore you can see down.
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 14);
  const MUZZLE = [0, 0, -1.5], FORWARD = [-Math.PI / 2, 0, 0]; // Lathe +y points out of the muzzle.
  GB.add(lathe([[0.42, -1.7], [0.42, -0.2], [0.5, -0.2], [0.5, 0], [0.26, 0]]), 0x4a4635, MUZZLE, FORWARD);
  GB.add(lathe([[0.26, 0], [0.26, -0.8], [0, -0.8]]), 0x050505, MUZZLE, FORWARD, 0);
  // The ring of holes that vented the rocket's exhaust forward around the barrel.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    GB.cyl(0.03, 0.03, 0.02, 5, 0x020202, [Math.cos(a) * 0.38, Math.sin(a) * 0.38, -1.505], [Math.PI / 2, 0, 0], 0);
  }
  GB.add(new THREE.SphereGeometry(0.72, 12, 8), BASE, [0, 0, 0.1], [0, 0, 0], 0.06);
  gun.add(GB.build(ps1(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }))));
  g.add(gun);

  const cross = new THREE.MeshLambertMaterial({ map: crossTexture(), transparent: true, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), cross);
    m.position.set(s * 1.475, 2.35, 0.1); m.rotation.set(0, s * Math.PI / 2, 0, 'YXZ'); m.rotateX(-0.08);
    g.add(m);
  }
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
