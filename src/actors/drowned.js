// The Drowned: gas-masked dead that hunt by sound, climb the hull and pry the hatch.
import * as THREE from 'three';
import { G, clamp, rand, lerp } from '../core/state.js';
import { Builder, ps1 } from '../gfx/lowpoly.js';
import { heightAt } from '../world/terrain.js';
import { Sfx } from '../core/audio.js';
import { HUD } from '../game/hud.js';
import { hurtPlayer } from '../game/combat.js';

const COAT = 0x1d1f15, COAT2 = 0x14150e, FLESH = 0x3c3a2e, BONE = 0x6e6a58, RUBBER = 0x16160f, BOOT = 0x0d0b08, ROT = 0x260f0b;
const mCorpse = ps1(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }));
// fog:false on purpose: the eyes glint out of the murk before the body resolves.
const mEye = new THREE.MeshBasicMaterial({ color: 0xd8e8b0, side: THREE.DoubleSide, fog: false });
const gEye = new THREE.CircleGeometry(0.042, 7);

// Two pinpricks of light that stay a few pixels wide however far away they are.
let eyeTex = null;
function eyeGlowTexture() {
  if (eyeTex) return eyeTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 16;
  const x = c.getContext('2d');
  for (const cx of [9, 23]) {
    const g = x.createRadialGradient(cx, 8, 0, cx, 8, 6);
    g.addColorStop(0, 'rgba(235,250,200,1)'); g.addColorStop(0.4, 'rgba(200,235,150,.7)'); g.addColorStop(1, 'rgba(160,200,120,0)');
    x.fillStyle = g; x.fillRect(cx - 7, 1, 14, 14);
  }
  eyeTex = new THREE.CanvasTexture(c);
  eyeTex.colorSpace = THREE.SRGBColorSpace;
  return eyeTex;
}

// Open tube with a ragged lower hem, for the coat.
function tatters(rTop, rBot, h, seg) {
  const c = new THREE.CylinderGeometry(rTop, rBot, h, seg, 2, true);
  const a = c.attributes.position;
  for (let i = 0; i < a.count; i++) {
    if (a.getY(i) < -h / 2 + 0.01) {
      const ang = Math.atan2(a.getZ(i), a.getX(i));
      a.setY(i, a.getY(i) + (Math.sin(ang * 7) * 0.5 + 0.5) * 0.28);
      a.setX(i, a.getX(i) * (1 + Math.sin(ang * 3) * 0.12));
    }
  }
  return c;
}

function makeProtos() {
  const torso = new Builder();
  // Hunched: a spine that leans forward from the hips and a sunken chest.
  torso.cyl(0.2, 0.13, 0.66, 7, COAT, [0, 1.25, -0.1], [-0.42, 0, 0]);
  torso.cyl(0.11, 0.17, 0.2, 6, COAT2, [0, 0.96, 0]);
  torso.add(tatters(0.17, 0.33, 0.78, 9), COAT2, [0, 0.62, 0.02], [0.06, 0, 0]);
  torso.ball(0.15, COAT, [0, 1.5, 0.02]);          // the hump
  torso.ball(0.1, COAT, [-0.25, 1.5, -0.2]).ball(0.1, COAT, [0.25, 1.46, -0.2]);
  torso.cyl(0.03, 0.04, 0.22, 5, FLESH, [0, 1.66, -0.3], [-0.9, 0, 0]);
  torso.box(0.24, 0.03, 0.14, ROT, [0.02, 1.2, -0.27], [-0.4, 0, 0]); // the wound in the coat
  for (let i = 0; i < 4; i++) torso.box(0.2 - i * 0.02, 0.012, 0.02, BONE, [0.02, 1.27 - i * 0.05, -0.31 + i * 0.016], [-0.4, 0, 0], 0);

  const skull = new Builder();
  skull.add(new THREE.IcosahedronGeometry(0.15, 1), RUBBER, [0, 0.02, 0]);
  // Goggle rims and the filter snout of the mask.
  skull.cyl(0.06, 0.06, 0.03, 8, 0x4a4a3e, [-0.07, 0.03, -0.13], [Math.PI / 2, 0, -0.1]);
  skull.cyl(0.06, 0.06, 0.03, 8, 0x4a4a3e, [0.07, 0.03, -0.13], [Math.PI / 2, 0, 0.1]);
  skull.cyl(0.035, 0.055, 0.14, 7, RUBBER, [0.03, -0.06, -0.17], [1.1, 0, -0.25]);
  skull.cyl(0.05, 0.05, 0.03, 7, 0x3a3a30, [0.05, -0.09, -0.235], [1.1, 0, -0.25]);
  // The mask is torn away below. What's under it hangs too far open.
  skull.taper(0.15, 0.03, 0.13, 1, 0.9, BONE, [0, -0.17, -0.05], [0.35, 0, 0]);
  for (let i = 0; i < 6; i++) {
    const x = -0.055 + i * 0.022;
    skull.add(new THREE.ConeGeometry(0.009, 0.045, 3), BONE, [x, -0.135, -0.11], [Math.PI, 0, 0], 0);
    skull.add(new THREE.ConeGeometry(0.009, 0.04, 3), BONE, [x, -0.2, -0.12 + Math.abs(x) * 0.2], [0.2, 0, 0], 0);
  }
  skull.add(new THREE.ConeGeometry(0.1, 0.17, 6), ROT, [0, -0.13, 0.02], [Math.PI, 0, 0]);

  // Arm pivots at the shoulder and hangs nearly to the knee, bent wrong at the elbow.
  const arm = new Builder();
  arm.cyl(0.06, 0.045, 0.52, 6, COAT, [0, -0.25, 0]);
  arm.ball(0.05, COAT2, [0, -0.51, 0]);
  arm.cyl(0.04, 0.026, 0.55, 5, FLESH, [0, -0.76, -0.1], [-0.36, 0, 0]);
  arm.push([0, -1.03, -0.2], [-0.3, 0, 0]);
  arm.box(0.07, 0.07, 0.03, FLESH, [0, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const x = -0.03 + i * 0.02;
    arm.cyl(0.012, 0.003, 0.2, 4, BONE, [x, -0.12, -0.01], [-0.3, 0, x * 2]); // claws taper to a point
  }
  arm.pop();

  const leg = new Builder();
  leg.cyl(0.085, 0.06, 0.5, 6, COAT2, [0, -0.23, 0], [0.12, 0, 0]);
  leg.cyl(0.055, 0.04, 0.48, 5, COAT2, [0, -0.68, 0.06], [-0.1, 0, 0]);
  leg.box(0.09, 0.09, 0.24, BOOT, [0, -0.93, -0.01]);
  return { torso: torso.build(mCorpse).geometry, skull: skull.build(mCorpse).geometry, arm: arm.build(mCorpse).geometry, leg: leg.build(mCorpse).geometry };
}
let protos = null;

export function buildCorpse() {
  protos ||= makeProtos();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(protos.torso, mCorpse));
  const head = new THREE.Group(); head.position.set(0, 1.76, -0.36); g.add(head);
  head.add(new THREE.Mesh(protos.skull, mCorpse));
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(gEye, mEye); e.position.set(s * 0.07, 0.03, -0.147); head.add(e);
  }
  const limb = (x, y, z, geo) => { const l = new THREE.Mesh(geo, mCorpse); l.position.set(x, y, z); g.add(l); return l; };
  const armL = limb(-0.27, 1.5, -0.2, protos.arm), armR = limb(0.27, 1.46, -0.2, protos.arm);
  const legL = limb(-0.12, 0.97, 0, protos.leg), legR = limb(0.12, 0.97, 0, protos.leg);
  return { g, head, armL, armR, legL, legR };
}

const SLOTS = [[-0.72, 3.15, 0.75], [0.7, 3.15, 0.9], [-1, 2.3, 2.2], [1, 2.3, 2.3], [0, 3.15, -0.7]];
const tmp = new THREE.Vector3();

export class Drowned {
  constructor(scene) {
    Object.assign(this, buildCorpse());
    this.g.visible = false;
    scene.add(this.g);
    this.state = 'off';
  }

  spawn(x, z) {
    this.state = 'rise'; this.hp = 3; this.t = 0; this.x = x; this.z = z; this.y = heightAt(x, z) - 1.8;
    this.yaw = rand(0, 6.28); this.walk = rand(0, 6); this.hear = null; this.hearT = 0; this.atkT = 0; this.bangT = rand(1, 3); this.slot = -1;
    this.speedMul = rand(0.85, 1.25); this.wanderYaw = this.yaw; this.groanT = rand(3, 12);
    this.g.visible = true; this.g.rotation.set(0, 0, 0);
    this.sync();
    return this;
  }

  sync() {
    this.g.position.set(this.x, this.y, this.z);
    this.g.rotation.y = this.yaw;
  }

  hit(dmg) {
    if (this.state === 'dead' || this.state === 'off') return;
    this.hp -= dmg;
    if (this.hp <= 0) this.kill();
    else Sfx.groan(0, 0.2);
  }

  kill() {
    if (this.slot >= 0) { G.hullSlots[this.slot] = null; this.slot = -1; }
    this.state = 'dead'; this.t = 0;
    Sfx.splat();
  }

  hearNoise(x, z) { this.hear = { x, z }; this.hearT = 18; if (this.state === 'wander') this.state = 'hunt'; }

  // A watcher: stands at the treeline beyond reach, eyes on Walt. Never moves toward him.
  watch(x, z) {
    this.spawn(x, z);
    this.state = 'watch'; this.shotAt = false;
    if (!this.eyeGlow) {
      this.eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeGlowTexture(), transparent: true, depthWrite: false, fog: false, sizeAttenuation: false, blending: THREE.AdditiveBlending }));
      this.eyeGlow.scale.set(0.034, 0.017, 1);
      this.eyeGlow.position.set(0, 0.03, -0.2);
      this.head.add(this.eyeGlow);
    }
    this.eyeGlow.visible = true;
    this.y = heightAt(x, z);
    this.legL.rotation.x = 0; this.legR.rotation.x = 0.1;
    this.armL.rotation.x = 0.1; this.armR.rotation.x = 0.25;
    this.sync();
    return this;
  }

  update(dt) {
    if (this.state === 'off') return;
    this.t += dt;
    if (this.eyeGlow) this.eyeGlow.visible = this.state === 'watch';
    if (this.state === 'watch') {
      const v = G.viewPos;
      this.yaw = Math.atan2(-(v.x - this.x), -(v.z - this.z));
      this.g.rotation.z = Math.sin(this.t * 0.7) * 0.04;
      this.updateHead(dt);
      this.sync();
      return;
    }
    const tank = G.tank;
    const hx = tank.pos.x, hz = tank.pos.z;

    if (this.state === 'rise') {
      this.y = lerp(heightAt(this.x, this.z) - 1.8, heightAt(this.x, this.z), clamp(this.t / 2.4, 0, 1));
      this.armL.rotation.x = this.armR.rotation.x = 2.5;
      this.sync();
      if (this.t > 2.4) this.state = 'wander';
      return;
    }
    if (this.state === 'dead') {
      this.g.rotation.x = lerp(this.g.rotation.x, -Math.PI / 2, clamp(dt * 5, 0, 1));
      this.y = heightAt(this.x, this.z) + 0.15 - Math.max(0, this.t - 4) * 0.25;
      this.g.position.y = this.y;
      if (this.t > 7) { this.state = 'off'; this.g.visible = false; }
      return;
    }
    if (this.state === 'hull') return this.onHull(dt);
    if (this.state === 'climb') {
      const s = SLOTS[this.slot];
      tmp.set(s[0], s[1], s[2]);
      tank.obj.localToWorld(tmp);
      const k = clamp(this.t / 1.6, 0, 1);
      this.x = lerp(this.cx, tmp.x, k); this.z = lerp(this.cz, tmp.z, k); this.y = lerp(this.cy, tmp.y, k);
      this.armL.rotation.x = 2.6 + Math.sin(this.t * 9) * 0.4; this.armR.rotation.x = 2.6 - Math.sin(this.t * 9) * 0.4;
      this.sync();
      if (this.t > 1.6) { this.state = 'hull'; this.t = 0; Sfx.knock(0, 0.5); }
      return;
    }

    // Choose a target: the man on foot if he's near, else the last thing heard.
    const onFoot = G.mode === 'foot';
    const P = G.player.pos;
    const senseFoot = G.player.torchOn ? 42 : 28;
    let tx = null, tz = null, run = 1;
    if (onFoot && Math.hypot(P.x - this.x, P.z - this.z) < senseFoot) { tx = P.x; tz = P.z; run = 1.75; }
    else if (this.hear && this.hearT > 0) { tx = this.hear.x; tz = this.hear.z; run = 1.35; this.hearT -= dt; }
    else {
      this.wanderYaw += rand(-1, 1) * dt;
      // A slow drift toward the hull, so quiet is never fully safe.
      const dh = Math.hypot(hx - this.x, hz - this.z);
      if (dh > 45) { tx = hx; tz = hz; run = 0.65; } else { tx = this.x - Math.sin(this.wanderYaw) * 5; tz = this.z - Math.cos(this.wanderYaw) * 5; run = 0.5; }
    }
    const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz) || 1;
    const want = Math.atan2(-dx, -dz);
    let dy = want - this.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    this.yaw += dy * clamp(dt * 3.5, 0, 1);
    // They lurch: bursts of speed with a dead stop inside every other stride. Close in, they rush.
    const rush = onFoot && Math.hypot(P.x - this.x, P.z - this.z) < 13 ? 1.5 : 1;
    const lurch = Math.sin(this.walk * 0.5) > 0 ? 1.3 : 0.55;
    const speed = 1.5 * run * this.speedMul * (1 + G.dread * 0.003) * lurch * rush;
    if (d > 0.7) {
      this.x -= Math.sin(this.yaw) * speed * dt;
      this.z -= Math.cos(this.yaw) * speed * dt;
    }
    this.y = heightAt(this.x, this.z);
    this.walk += speed * dt * 3.2;
    const sw = Math.sin(this.walk);
    // One leg drags, the body rolls over it, and the arms only lift once it's hunting you.
    const reach = run > 1 ? clamp((run - 1) * 2.4, 0, 1) : 0;
    this.legL.rotation.x = sw * 0.62; this.legR.rotation.x = -sw * 0.28 + 0.12;
    this.armL.rotation.x = lerp(0.12 + sw * 0.18, 1.5 + sw * 0.1, reach);
    this.armR.rotation.x = lerp(0.3 - sw * 0.1, 0.95 - sw * 0.22, reach);
    this.g.rotation.z = Math.sin(this.walk * 0.5) * 0.11;
    this.updateHead(dt);
    this.sync();

    this.groanT -= dt;
    if (this.groanT <= 0) {
      this.groanT = rand(5, 14);
      const s = Sfx.spatial(this.x, this.z, 70);
      if (s.vol > 0.02) Sfx.groan(s.pan, 0.5 * s.vol);
    }

    // Attack a man on foot.
    this.atkT -= dt;
    if (onFoot && Math.hypot(P.x - this.x, P.z - this.z) < 1.5 && this.atkT <= 0) {
      this.atkT = 1.15;
      this.armL.rotation.x = 2.4;
      hurtPlayer(18, 'THE DROWNED');
      Sfx.groan(0, 0.7);
    }

    // Tank contact: crushed if it's moving, boarded if it isn't.
    const hd = tank.distToHull(this.x, this.z);
    if (hd < 0.5) {
      if (Math.abs(tank.speed) > 1.8) {
        this.kill(); G.shake = Math.max(G.shake, 0.25);
        HUD.caption('SOMETHING GOES UNDER THE TRACKS.', 2);
        return;
      }
      const free = G.hullSlots.findIndex((x) => !x);
      if (free >= 0 && !(onFoot && Math.hypot(P.x - this.x, P.z - this.z) < 20)) {
        this.slot = free; G.hullSlots[free] = this;
        this.state = 'climb'; this.t = 0; this.cx = this.x; this.cy = this.y; this.cz = this.z;
      } else if ((this.bangT -= dt) <= 0) {
        this.bangT = rand(1.2, 2.6);
        if (!onFoot) { const side = (this.x - hx) * Math.cos(tank.yaw) - (this.z - hz) * Math.sin(tank.yaw); Sfx.knock(clamp(side / 3, -1, 1), 0.3); }
      }
      tank.pushOut(this);
    }
  }

  // Long stillness, then the head snaps to a new angle. Within range, it turns to look at you.
  updateHead(dt) {
    this.twitchT = (this.twitchT ?? rand(1, 4)) - dt;
    if (this.twitchT <= 0) {
      this.twitchT = Math.random() < 0.3 ? rand(0.06, 0.16) : rand(1, 4.5);
      this.tiltZ = rand(-0.75, 0.75);
      this.tiltX = rand(-0.25, 0.35);
    }
    const v = G.viewPos;
    const dv = Math.hypot(v.x - this.x, v.z - this.z);
    let turn = 0;
    if (dv < 20) {
      turn = Math.atan2(-(v.x - this.x), -(v.z - this.z)) - this.yaw;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      turn = clamp(turn, -1.5, 1.5); // further than a neck ought to go
    }
    const k = clamp(dt * 22, 0, 1); // fast on purpose: the snap is what reads as wrong
    this.head.rotation.set(lerp(this.head.rotation.x, this.tiltX ?? 0, k), lerp(this.head.rotation.y, turn, k), lerp(this.head.rotation.z, this.tiltZ ?? 0, k));
  }

  onHull(dt) {
    this.updateHead(dt);
    const tank = G.tank;
    const s = SLOTS[this.slot];
    tmp.set(s[0], s[1], s[2]);
    tank.obj.localToWorld(tmp);
    this.x = tmp.x; this.y = tmp.y - 0.05; this.z = tmp.z;
    this.yaw = tank.yaw + (this.slot % 2 ? 0.4 : -0.4);
    this.sync();
    this.g.rotation.x = 0.55;
    const bangPhase = Math.sin(G.t * 7 + this.slot);
    this.armL.rotation.x = 2 + bangPhase * 0.5; this.armR.rotation.x = 2 - bangPhase * 0.5;

    // Hard driving throws them off.
    if (Math.abs(tank.speed) > 4.5 && Math.random() < dt * 0.55 + Math.abs(tank.turn) * dt * 0.8) {
      G.hullSlots[this.slot] = null; this.slot = -1;
      this.state = 'wander'; this.g.rotation.x = 0;
      tmp.set(rand(-1, 1) > 0 ? 3.2 : -3.2, 0, 0); tank.obj.localToWorld(tmp);
      this.x = tmp.x; this.z = tmp.z; this.y = heightAt(tmp.x, tmp.z);
      Sfx.knock(0, 0.4);
      return;
    }

    if (G.mode !== 'foot') {
      this.bangT -= dt;
      if (this.bangT <= 0) {
        this.bangT = rand(0.9, 2.8);
        Sfx.knock((this.slot % 2 ? 1 : -1) * 0.65, rand(0.35, 0.7));
        G.dread = Math.min(100, G.dread + 1.5);
      }
    }
    // The occupant at slot 0 works on the hatch.
    if (this.slot === 0) {
      if (tank.hatchOpen) {
        if (G.mode === 'foot') return;
        if (this.t > 2) {
          G.hullSlots[0] = null; this.state = 'off'; this.g.visible = false; this.slot = -1;
          G.spawnIntruder?.();
        }
      } else {
        this.t = 0;
        tank.hatchPry += dt / 26;
        if (Math.random() < dt * 2) Sfx.chain(0.25);
        if (tank.hatchPry >= 1) {
          tank.hatchPry = 0; tank.hatchOpen = true;
          Sfx.clang(0.8);
          HUD.caption('THE LATCH GIVES. THE HATCH SWINGS OPEN.', 3);
        }
      }
    }
  }
}
