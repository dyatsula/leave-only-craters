// The Ritual: hook, hoist, traverse, ram, close, arm. Each step has its own physical verb.
import { G, clamp, lerp } from '../core/state.js';
import { Input } from '../core/input.js';
import { Sfx } from '../core/audio.js';
import { noise } from '../game/combat.js';
import { HUD } from '../game/hud.js';
import { TRAY_X, TRAY_Y, RAIL_Y, SHELL_Z } from './interior.js';

export const CRANK_LIMIT = 2.7; // turns/sec before the pawl starts to slip
const HOIST_Y = 1.32;
const GRAV_L = 10.9; // g / pendulum length

export const Loader = {
  phase: 'rack', // rack > hooked (hoisting) > hoisted > tray > chamber
  shell: null,
  hoist: 0,
  breechOpen: false,
  armed: false,
  breechT: 0,
  ram: 0,
  rate: 0, slip: 0, turnAcc: 0, halfTick: 0, crankAngle: 0,
  x: 1, vx: 0, theta: 0, omega: 0, lowerT: 0, lastClang: 0, ramTick: 0,
  parts: null,

  reset() {
    Object.assign(this, { phase: 'rack', shell: null, hoist: 0, breechOpen: false, armed: false, breechT: 0, ram: 0, rate: 0, slip: 0, x: 1, vx: 0, theta: 0, omega: 0, lowerT: 0 });
  },

  isReady() { return this.phase === 'chamber' && !this.breechOpen && this.armed; },
  turnsNeeded() { return 28; },

  hook(s) {
    this.shell = s; s.rack = false; this.phase = 'hooked'; this.hoist = 0; this.x = s.x; this.vx = 0; this.theta = 0; this.omega = 0;
    Sfx.chain(0.3); Sfx.clang(0.14);
    noise(G.tank.pos.x, G.tank.pos.z, 30);
    G.onHook?.(s.id);
  },

  // Called while the player's hands are on the winch.
  updateCrank(dt) {
    let d = Input.crankTurns; Input.crankTurns = 0;
    if (Input.hit('KeyA') && this.halfTick !== 1) { d += 0.5; this.halfTick = 1; }
    if (Input.hit('KeyD') && this.halfTick !== 2) { d += 0.5; this.halfTick = 2; }
    d = Math.min(d, 0.5);
    this.rate = lerp(this.rate, d / Math.max(dt, 1e-3), clamp(dt * 7, 0, 1));
    this.crankAngle += d * Math.PI * 2;
    if (this.phase === 'hooked' && d > 0) {
      this.hoist = Math.min(1, this.hoist + d / this.turnsNeeded());
      this.turnAcc += d;
      if (this.turnAcc >= 0.5) {
        this.turnAcc = 0;
        Sfx.ratchet();
        noise(G.tank.pos.x, G.tank.pos.z, 58);
      }
    }
    if (this.rate > CRANK_LIMIT) this.slip += (this.rate - CRANK_LIMIT) * dt * 0.55;
    else this.slip = Math.max(0, this.slip - dt * 0.35);
    if (this.slip >= 1) {
      this.slip = 0; this.rate = 0;
      this.hoist = Math.max(0, this.hoist - 0.35);
      Sfx.clang(1); G.shake = 0.5;
      noise(G.tank.pos.x, G.tank.pos.z, 220);
      HUD.caption('YOU CRANKED TOO FAST. THE ROUND DROPS AND THE WHOLE HULL RINGS.', 3);
      G.onSlip?.();
    }
    if (this.hoist >= 1 && this.phase === 'hooked') {
      this.phase = 'hoisted';
      Sfx.chain(0.25);
      G.setMode('interior');
      HUD.caption('HOISTED. NOW WALK IT ACROSS THE RAIL TO THE TRAY.', 3);
    }
  },

  updateTrolley(dt) {
    const a = (Input.down('KeyD') ? 1.1 : 0) - (Input.down('KeyA') ? 1.1 : 0);
    this.vx = clamp(this.vx + a * dt, -0.9, 0.9) * Math.exp(-dt * 0.7);
    const px = this.x;
    this.x += this.vx * dt;
    if (this.x < -0.3 || this.x > 1.85) {
      this.x = clamp(this.x, -0.3, 1.85);
      if (Math.abs(this.vx) > 0.15) this.clang(0.4);
      this.omega += this.vx * 1.2;
      this.vx = 0;
    }
    if (Math.abs(this.x - px) > 0 && Math.random() < dt * 8) Sfx.chain(0.08);
    this.trolleyAccel = a;
    if (Input.hit('KeyE')) {
      if (this.aligned()) {
        this.phase = 'lowering'; this.lowerT = 0;
        G.setMode('interior');
      } else {
        this.clang(0.4);
        HUD.caption(this.settled() ? 'NOT OVER THE TRAY.' : 'STILL SWINGING. WAIT FOR IT.', 2);
      }
    }
    if (Input.hit('KeyQ')) G.setMode('interior');
  },

  shellOffset() { return this.x + Math.sin(this.theta) * 0.5; },
  settled() { return Math.abs(this.omega) < 0.32 && Math.abs(this.vx) < 0.12; },
  aligned() { return Math.abs(this.shellOffset() - TRAY_X) < 0.08 && this.settled(); },

  updateRam(dt) {
    const push = Math.max(0, -Input.dy) * 0.0012 + (Input.down('KeyW') ? dt * 0.24 : 0);
    if (push > 0) {
      this.ram = Math.min(1, this.ram + push);
      if (Math.floor(this.ram * 6) !== this.ramTick) {
        this.ramTick = Math.floor(this.ram * 6);
        Sfx.thud(0.3);
        noise(G.tank.pos.x, G.tank.pos.z, 75);
      }
    }
    if (this.ram >= 1) {
      this.phase = 'chamber'; this.shell.mesh.visible = false;
      Sfx.thud(0.7); Sfx.clang(0.3);
      noise(G.tank.pos.x, G.tank.pos.z, 90);
      G.setMode('interior');
      HUD.caption('ROUND SEATED. CLOSE THE BREECH, THEN PULL THE PIN.', 3);
    }
    if (Input.hit('KeyQ') || Input.hit('KeyE')) G.setMode('interior');
  },

  clang(v = 0.6) {
    if (G.t - this.lastClang < 0.4) return;
    this.lastClang = G.t;
    Sfx.clang(v);
    noise(G.tank.pos.x, G.tank.pos.z, 130 * v + 30);
  },

  // Runs every frame: pendulum physics, shake-induced drops, part animation.
  update(dt) {
    const hanging = this.phase === 'hooked' || this.phase === 'hoisted';
    if (hanging) {
      const tilt = G.tank.roll * this.hoist;
      const drive = (G.mode === 'trolley' ? this.trolleyAccel || 0 : 0) + clamp(G.tank.turn * G.tank.speed * 0.5, -3, 3) * this.hoist;
      const k = this.phase === 'hooked' ? 0.2 + this.hoist * 0.8 : 1;
      this.omega += (-GRAV_L * Math.sin(this.theta - tilt) - drive * 1.1 * Math.cos(this.theta) - this.omega * 0.55) * dt * k;
      this.theta = clamp(this.theta + this.omega * dt, -0.7, 0.7);
      if (Math.abs(this.theta) >= 0.38 && Math.abs(this.omega) > 0.5) { this.clang(0.45); this.omega *= -0.5; }
      // Moving with a hoisted round is how people lose feet.
      const jolt = Math.abs(G.tank.accel) > 1.1 || G.shake > 0.6;
      if (this.phase === 'hoisted' || this.hoist > 0.3) {
        if (Math.abs(G.tank.speed) > 2.5) this.omega += (Math.random() - 0.5) * dt * 7;
        if (jolt && Math.abs(this.theta) > 0.3) this.dropShell();
      }
    }
    if (this.phase === 'lowering') {
      this.lowerT += dt / 0.9;
      if (Math.random() < dt * 12) Sfx.chain(0.08);
      if (this.lowerT >= 1) {
        this.phase = 'tray'; this.ram = 0; this.ramTick = 0;
        Sfx.thud(0.8); noise(G.tank.pos.x, G.tank.pos.z, 100); G.shake = Math.max(G.shake, 0.2);
        HUD.caption('ON THE TRAY. RAM IT HOME FROM THE BACK.', 3);
      }
    }
    this.animate(dt);
  },

  dropShell() {
    this.phase = 'hooked'; this.hoist = 0; this.theta = 0; this.omega = 0;
    Sfx.clang(1.1); G.shake = 0.9;
    noise(G.tank.pos.x, G.tank.pos.z, 260);
    HUD.caption('THE CHAIN JUMPS. THE ROUND CRASHES BACK INTO THE RACK.', 3);
  },

  afterFire() {
    this.phase = 'rack'; this.shell = null; this.armed = false; this.hoist = 0; this.ram = 0;
    this.x = 1;
  },

  animate(dt) {
    const p = this.parts;
    if (!p) return;
    this.breechT = lerp(this.breechT, this.breechOpen ? 1 : 0, clamp(dt * 5, 0, 1));
    p.breech.position.x = TRAY_X + this.breechT * 0.62;
    p.bHandle.rotation.x = this.breechT * -1.2;
    p.pin.position.z = -0.72 + (this.armed ? 0.14 : 0);
    p.pin.rotation.z = this.armed ? 1 : 0;
    p.crank.rotation.x = this.crankAngle;
    p.chain.position.y = 1.56 + Math.sin(this.x * 20) * 0.015;
    p.rammer.position.z = 1.0 - this.ram * 0.95;

    let cableTop = this.x, cableLen = 0.25, sx = 0, sy = 0, sz = SHELL_Z;
    const s = this.shell;
    if (s && (this.phase === 'hooked' || this.phase === 'hoisted')) {
      const y = lerp(s.y, HOIST_Y, this.hoist);
      sx = this.x + Math.sin(this.theta) * 0.5 * Math.max(this.hoist, 0.1);
      sy = y;
      s.mesh.position.set(sx, sy, sz);
      s.mesh.rotation.z = this.theta * 0.5;
      cableLen = RAIL_Y - 0.08 - (y + 0.2);
    } else if (s && this.phase === 'lowering') {
      sx = lerp(this.shellOffset(), TRAY_X, this.lowerT);
      sy = lerp(HOIST_Y, TRAY_Y, this.lowerT);
      s.mesh.position.set(sx, sy, sz); s.mesh.rotation.z = 0;
      cableLen = RAIL_Y - 0.08 - (sy + 0.2);
    } else if (s && this.phase === 'tray') {
      s.mesh.position.set(TRAY_X, TRAY_Y, lerp(SHELL_Z, -0.7, this.ram));
      s.mesh.rotation.z = 0;
    }
    p.trolley.position.x = this.x;
    p.cable.position.set(cableTop + (sx ? (sx - this.x) / 2 : 0), RAIL_Y - 0.08 - cableLen / 2, SHELL_Z);
    p.cable.scale.y = Math.max(0.05, cableLen);
    p.cable.rotation.z = sx ? Math.atan2(sx - this.x, cableLen) : 0;
  },

  checklist() {
    const past = (...a) => a.includes(this.phase);
    const rows = [
      [this.breechOpen || past('chamber'), 'OPEN BREECH'],
      [this.phase !== 'rack', 'HOOK A ROUND'],
      [past('hoisted', 'lowering', 'tray', 'chamber'), 'HOIST'],
      [past('tray', 'chamber'), 'TRAVERSE + LOWER'],
      [past('chamber'), 'RAM'],
      [past('chamber') && !this.breechOpen, 'CLOSE BREECH'],
      [this.armed, 'PULL FUSE PIN'],
      [false, 'FIRE FROM SIGHT'],
    ];
    const next = rows.findIndex((r) => !r[0]);
    return ['LOADING CARD', ...rows.map((r, i) => `${i === next ? '>' : ' '}${r[0] ? '[X]' : '[ ]'} ${r[1]}`)].join('\n');
  },
};
