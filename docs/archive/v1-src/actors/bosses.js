// The Still Dog, which moves only when unwatched, and the Bellringer, visible from minute one.
import * as THREE from 'three';
import { G, CHURCH_Z, clamp, lerp, rand, inWorldView } from '../core/state.js';
import { Builder } from '../gfx/lowpoly.js';
import { heightAt, roadX } from '../world/terrain.js';
import { Sfx } from '../core/audio.js';
import { HUD } from '../game/hud.js';
import { Fx } from '../gfx/fx.js';
import { noise, hurtPlayer } from '../game/combat.js';

const frustum = new THREE.Frustum();
const projM = new THREE.Matrix4();
const v = new THREE.Vector3();

export class StillDog {
  constructor(scene) {
    const B = new Builder();
    const c = 0x4a2f1e, d = 0x171411;
    B.box(5.8, 1.15, 3, c, [0, 1.05, 0]).box(5.4, 0.9, 0.55, d, [0, 0.5, 1.5]).box(5.4, 0.9, 0.55, d, [0, 0.5, -1.5]);
    B.taper(3, 1.1, 2.5, 0.72, 0.8, c, [0.4, 2.1, 0]);
    B.cyl(0.08, 0.11, 4.2, 6, d, [-2.3, 2.3, 0], [0, 0, Math.PI / 2]);
    this.g = new THREE.Group();
    const m = B.build(); m.rotation.y = Math.PI / 2; // barrel points along -Z
    this.g.add(m);
    this.g.visible = false;
    scene.add(this.g);
    this.alive = false;
  }

  spawn(x, z) {
    this.alive = true; this.x = x; this.z = z; this.yaw = 0; this.fireT = 10; this.seenT = 0; this.moveT = 0; this.warned = false;
    this.g.visible = true;
    this.sync();
  }

  kill() {
    this.alive = false; this.g.visible = false;
    Fx.smoke({ x: this.x, y: heightAt(this.x, this.z) + 1, z: this.z }, 8, 5);
    HUD.caption('THE WRECK COMES APART. IT DOES NOT COME BACK TOGETHER.', 4);
  }

  sync() {
    this.g.position.set(this.x, heightAt(this.x, this.z) - 0.1, this.z);
    this.g.rotation.y = this.yaw;
  }

  isWatched() {
    if (!inWorldView()) return false;
    const cam = G.camera;
    cam.updateMatrixWorld();
    projM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projM);
    v.set(this.x, heightAt(this.x, this.z) + 1.5, this.z);
    if (!frustum.containsPoint(v)) return false;
    return cam.position.distanceTo(v) < G.scene.fog.far * 1.1;
  }

  update(dt) {
    if (!this.alive) return;
    const tank = G.tank;
    const dx = tank.pos.x - this.x, dz = tank.pos.z - this.z, d = Math.hypot(dx, dz) || 1;
    const watched = this.isWatched();
    if (watched) {
      this.seenT = 4.5; // After being seen it holds still a while, like it's thinking about it.
      if (!this.warned && d < 90) { this.warned = true; HUD.caption('THAT WRECK WASN\'T THERE BEFORE.', 4); }
      return;
    }
    this.seenT -= dt;
    if (this.seenT > 0) return;
    this.yaw = Math.atan2(-dx, -dz);
    if (d > 30) {
      const s = 3.8;
      this.x += dx / d * s * dt; this.z += dz / d * s * dt;
      this.sync();
      this.moveT -= dt;
      if (this.moveT <= 0) {
        this.moveT = 1.6;
        Sfx.dogMove(this.x, this.z);
      }
    } else this.sync();
    if (d < 95) {
      this.fireT -= dt;
      if (this.fireT <= 0) {
        this.fireT = rand(9, 13);
        Sfx.dogFire(this.x, this.z);
        noise(this.x, this.z, 120);
        const P = G.mode === 'foot' ? G.player.pos : tank.pos;
        Fx.smoke({ x: P.x + rand(-3, 3), y: heightAt(P.x, P.z), z: P.z + rand(-3, 3) }, 4, 3);
        if (G.mode === 'foot') { if (Math.random() < 0.5) hurtPlayer(22, 'THE STILL DOG'); }
        else {
          Sfx.clang(1); Sfx.thud(1);
          tank.damage(11, 'THE STILL DOG');
          HUD.caption('SOMETHING HITS THE HULL LIKE A CAR WRECK.', 3);
        }
      }
    }
  }
}

export class Bellringer {
  constructor(scene) {
    // Unfogged silhouette, so it reads through any weather at any range.
    const mat = new THREE.MeshBasicMaterial({ color: 0x0b0c0f, fog: false });
    const B = new Builder();
    const H = 44;
    B.taper(5, 7, 5, 0.15, 0.15, 0, [0, H - 3, 0]);      // bell body
    B.cyl(4.5, 5.6, 1.2, 9, 0, [0, H - 6.6, 0]);          // bell lip
    B.cyl(0.8, 0.8, 7, 5, 0, [0, H - 9, 0]);              // clapper
    B.ball(1.5, 0, [0, H - 12.5, 0]);
    B.cyl(1.2, 0.5, 6, 5, 0, [0, H + 3, 0]);              // neck
    B.ball(1.6, 0, [0, H + 7, 0]);                        // head
    B.cyl(0.5, 0.8, 2.2, 5, 0, [0, H + 6.4, -1.7], [Math.PI / 2, 0, 0]); // gas mask snout
    this.bodyG = new THREE.Group();
    this.bodyG.add(B.build(mat));
    this.g = new THREE.Group();
    this.g.add(this.bodyG);
    const mkLeg = () => {
      const Lb = new Builder();
      Lb.cyl(0.25, 0.5, H - 4, 5, 0, [0, -(H - 4) / 2, 0]);
      const l = Lb.build(mat);
      l.position.y = H - 5;
      this.g.add(l);
      return l;
    };
    this.legs = [mkLeg(), mkLeg(), mkLeg()];
    const mkArm = (s) => {
      const Ab = new Builder();
      Ab.cyl(0.2, 0.34, 26, 5, 0, [0, -13, 0]);
      const a = Ab.build(mat);
      a.position.set(s * 4.4, H - 1, 0);
      a.rotation.z = s * 0.28;
      this.g.add(a);
      return a;
    };
    this.arms = [mkArm(-1), mkArm(1)];
    scene.add(this.g);
    this.alive = true; this.phase = 'far'; this.ringT = 18; this.ringing = 0; this.walk = 0; this.fallT = 0;
    this.z = -560; this.x = roadX(this.z) + 60;
    this.tx = this.x; this.tz = this.z;
  }

  update(dt) {
    if (this.phase === 'fallen') return;
    if (this.fallT > 0) {
      this.fallT += dt;
      this.g.rotation.x = -Math.min(1.5, (this.fallT - 1) ** 2 * 0.2);
      this.g.position.y -= dt * this.fallT * 0.3;
      if (this.fallT > 3.8 && !this.landed) {
        this.landed = true; G.shake = 2; Sfx.bell(1); Sfx.explosion(this.x, this.z);
        Fx.blast({ x: this.x, y: this.g.position.y, z: this.z - 20 }, 40);
      }
      if (this.fallT > 5.5) { this.phase = 'fallen'; this.g.visible = false; }
      return;
    }
    const tank = G.tank;
    const arena = tank.pos.z < -1040;
    if (arena && this.phase === 'far') {
      this.phase = 'near';
      this.ringT = 8;
    }
    // Far away it just paces at the horizon. In the arena it walks at you.
    if (this.ringing > 0) {
      this.ringing -= dt;
      const swing = Math.sin(this.ringing * 3.1);
      this.bodyG.rotation.z = swing * 0.09;
      this.bodyG.rotation.y += dt * 0.02;
    } else {
      if (this.phase === 'far') {
        // Always the same distance ahead. You never get closer until it lets you.
        const tz = Math.max(tank.pos.z - 560, CHURCH_Z + 30);
        if (Math.hypot(this.x - this.tx, this.z - this.tz) < 12) this.tx = roadX(tz) + rand(-120, 120);
        this.tz = tz;
      } else {
        this.tx = tank.pos.x; this.tz = tank.pos.z;
      }
      const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz) || 1;
      const hold = this.phase === 'near' && d < 150;
      if (!hold) {
        const s = this.phase === 'far' ? 11 : 3;
        this.x += dx / d * s * dt; this.z += dz / d * s * dt;
        this.walk += dt * 0.9;
      }
      this.g.rotation.y = lerp(this.g.rotation.y, Math.atan2(-dx, -dz), dt * 0.3);
      this.bodyG.rotation.z *= 0.98;
      this.ringT -= dt;
      if (this.ringT <= 0) this.ring();
    }
    this.legs.forEach((l, i) => {
      const a = (i / 3) * Math.PI * 2;
      const stride = Math.sin(this.walk + a) * 0.1;
      l.position.x = Math.cos(a) * 3; l.position.z = Math.sin(a) * 3;
      l.rotation.set(Math.sin(a) * 0.14 + stride, 0, -Math.cos(a) * 0.14 + Math.cos(this.walk + a) * 0.04);
    });
    this.arms.forEach((a, i) => { a.rotation.x = Math.sin(this.walk * 1.3 + i * 2) * 0.1; });
    this.g.position.set(this.x, heightAt(this.x, this.z) + Math.abs(Math.sin(this.walk)) * 0.5, this.z);
  }

  ring() {
    this.ringT = this.phase === 'far' ? rand(40, 70) : 23;
    this.ringing = this.phase === 'far' ? 3 : 8;
    const s = Sfx.spatial(this.x, this.z, 1800);
    const near = this.phase === 'near';
    Sfx.bell(near ? 0.9 : 0.28 + s.vol * 0.3, s.pan);
    G.post.u.glitch.value = Math.max(G.post.u.glitch.value, near ? 0.8 : 0.25);
    G.dread = clamp(G.dread + (near ? 14 : 4), 0, 100);
    if (near) {
      G.shake = Math.max(G.shake, 0.6);
      setTimeout(() => G.director?.spawnNear(3), 800);
    }
  }

  hitBy(x, z) { return this.alive && Math.hypot(x - this.x, z - this.z) < 34; }

  kill() {
    this.alive = false; this.fallT = 0.01; this.landed = false;
    Sfx.bell(1);
  }
}
