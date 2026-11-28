// Level 1, the forest road. The grounded tutorial: wake in the camp, fuel the tank, drive,
// blow the blockade, disarm the mine, break the German roadblock.
import * as THREE from 'three';
import { G, GATE_Z, MINE_Z, CAMP_Z, TUNNEL_Z, clamp, lerp, rand, onFoot, inWorldView } from '../core/state.js';
import { Input } from '../core/input.js';
import { Sfx } from '../core/audio.js';
import { Fx } from '../gfx/fx.js';
import { Builder } from '../gfx/lowpoly.js';
import { addSoldier } from '../gfx/human.js';
import { heightAt, roadX, crater, halfW } from '../world/terrain.js';
import { PILLBOX } from '../world/world.js';
import { HUD } from './hud.js';
import { say } from './story.js';
import { lines } from './script.js';
import { noise, hurtPlayer } from './combat.js';

const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const gate = (i) => G.gates[i];
const tankNear = (z, r) => Math.abs(G.tank.pos.z - z) < r;

// ---- What Walt finds in the camp -------------------------------------------------------

const EVIDENCE = {
  'look-hale': {
    title: 'An American sergeant',
    text: 'Shot twice in the chest. He was running toward the tank when he went down.\n\nThe name tape says HALE.',
    lines: lines('examine.hale'),
  },
  'look-grenade': {
    title: 'Where the grenade landed',
    text: 'A scorched crater. Two Americans were thrown apart by the blast. The German who threw it lies a few yards away, shot.\n\nYou were standing a few yards from here. You remember the flash, and nothing after.',
    lines: lines('examine.grenade'),
  },
  'look-nest': {
    title: 'The machine-gun nest',
    text: 'Two German gunners, shot at close range. They never left the gun.',
    lines: lines('examine.nest'),
  },
  'look-back': {
    title: 'A German by the trees',
    text: 'Shot in the back. He was running for the forest.',
    lines: lines('examine.back'),
  },
};

// ---- The machine gun in the pillbox ---------------------------------------------------------
// Short bursts through the slit at whatever comes up the road. Against the tank it does nothing
// but make noise; on foot it's deadly. It dies with the roadblock.

const MG = {
  burst: 0, shotT: 0, coolT: 0, n: 0,

  reset() { this.burst = 0; this.shotT = 0; this.coolT = rand(0.6, 1.2); this.n = 0; },

  muzzle() {
    const gz = GATE_Z[1], gx = roadX(gz);
    return tmp.set(gx + PILLBOX.dx + PILLBOX.gunX, heightAt(gx, gz) + PILLBOX.slitY, gz + PILLBOX.dz + 3.8);
  },

  update(dt) {
    if (!gate(1)?.alive) return;
    const from = this.muzzle();
    const target = onFoot() ? G.player.pos : G.tank.pos;
    const d = Math.hypot(target.x - from.x, target.z - from.z);
    // It opens up once the tank is close enough to see clearly through the slit.
    const engaged = d < MG_RANGE && target.z > from.z;
    if (this.burst > 0) {
      this.shotT -= dt;
      if (this.shotT <= 0) {
        this.shotT += 0.09;
        this.burst--;
        this.fire(from, target, d);
        if (!this.burst) this.coolT = rand(1.6, 3.0);
      }
      return;
    }
    if (!engaged) return;
    this.coolT -= dt;
    if (this.coolT <= 0) { this.burst = 5 + Math.floor(rand(0, 6)); this.shotT = 0; }
  },

  fire(from, target, d) {
    this.n++;
    const s = Sfx.spatial(from.x, from.z, 400);
    Sfx.shot(0.18 + s.vol * 0.4, s.pan);
    noise(from.x, from.z, 60);
    const aimY = onFoot() ? target.y - 0.3 : G.tank.pos.y + 1.6;
    const aim = tmp2.set(target.x + rand(-1.4, 1.4), aimY + rand(-0.5, 0.7), target.z + rand(-1.4, 1.4)).sub(from).normalize();
    Fx.spawn(from.clone().addScaledVector(aim, 0.4), { fire: true, size: 0.9, grow: -1, life: 0.06, op: 1 }); // muzzle flash
    if (this.n % 2) Fx.spawn(from.clone().addScaledVector(aim, 2), { fire: true, size: 0.35, grow: 0, life: Math.min(d / 300, 0.6), op: 1, vx: aim.x * 300, vy: aim.y * 300, vz: aim.z * 300 });
    Fx.lights.blast.position.copy(from); Fx.lights.blast.intensity = Math.max(Fx.lights.blast.intensity, 4);
    if (onFoot()) {
      if (Math.random() < 0.12) hurtPlayer(10, 'MACHINE GUN');
      return;
    }
    // Rounds against the armour: the odd spark and a dull tick through the hull.
    G.tank.damage(0.06, 'MACHINE GUN');
    if (this.n % 3 === 0) Sfx.knock(clamp(rand(-0.4, 0.4), -1, 1), 0.12);
    if (!G.storyDone.pinged) { G.storyDone.pinged = true; HUD.caption('MACHINE-GUN ROUNDS SPARK OFF THE ARMOUR. THEY CAN\'T GET THROUGH.', 3); }
  },
};
const MG_RANGE = 75;

// ---- The mine ------------------------------------------------------------------------------

const STEPS = [
  { name: 'PROBE', label: 'PROBING', help: 'HOLD W TO PUSH THE PROBE INTO THE DIRT.\nKEEP THE MOUSE STILL.' },
  { name: 'UNCOVER', label: 'UNCOVERING', help: 'TAP A, THEN D, THEN A, SLOWLY, TO BRUSH THE DIRT AWAY.\nTOO FAST AND IT SHIFTS.' },
  { name: 'FUSE', label: 'UNSCREWING THE FUSE', help: 'CIRCLE THE MOUSE SLOWLY TO UNSCREW THE FUSE.\nTOO FAST AND IT CATCHES.' },
];

export const Mine = {
  state: 'armed', step: 0, prog: 0, shake: 0, lastKey: null, lastTap: 0, rate: 0,
  x: 0, z: 0, y: 0, mesh: null, fuse: null, mound: null,

  build(scene) {
    this.z = MINE_Z; this.x = roadX(MINE_Z) + 1.4; this.y = heightAt(this.x, this.z);
    const B = new Builder();
    B.cyl(0.17, 0.17, 0.09, 12, 0x3c4232, [0, 0, 0]);
    B.cyl(0.19, 0.19, 0.02, 12, 0x2f3428, [0, 0.03, 0]);
    this.mesh = B.build(); scene.add(this.mesh);
    const F = new Builder();
    F.cyl(0.05, 0.05, 0.03, 8, 0x55553f, [0, 0, 0]).box(0.07, 0.015, 0.015, 0x2b2b22, [0, 0.02, 0]);
    this.fuse = F.build(); scene.add(this.fuse);
    const M = new Builder();
    M.ball(0.42, 0x4a3b2a, [0, 0, 0]);
    this.mound = M.build(); this.mound.scale.set(1, 0.18, 1); scene.add(this.mound);
    this.reset('armed');
  },

  reset(state) {
    this.state = state; this.step = 0; this.prog = 0; this.shake = 0; this.rate = 0;
    const live = state !== 'exploded';
    this.mesh.visible = live; this.fuse.visible = state === 'armed'; this.mound.visible = state === 'armed';
    this.place(state === 'disarmed' ? 1 : 0);
  },

  // How far the mine has been dug out, 0 buried to 1 fully exposed.
  place(dug) {
    const y = heightAt(this.x, this.z);
    this.mesh.position.set(this.x, y - 0.05 + dug * 0.06, this.z);
    this.fuse.position.set(this.x, y + 0.03 + dug * 0.06, this.z);
    this.mound.position.set(this.x, y - 0.02, this.z);
    this.mound.scale.set(1 - dug * 0.6, 0.24 * (1 - dug * 0.8), 1 - dug * 0.6);
  },

  detonate(cause) {
    if (this.state !== 'armed') return;
    this.state = 'exploded';
    this.mesh.visible = false; this.fuse.visible = false; this.mound.visible = false;
    crater(this.x, this.z, 3, 1.1);
    Fx.blast({ x: this.x, y: this.y, z: this.z }, 10);
    Sfx.explosion(this.x, this.z);
    noise(this.x, this.z, 400);
    G.shake = Math.max(G.shake, 1.4);
    if (G.mode === 'mine') G.setMode('foot');
    const t = G.tank;
    if (t.distToHull(this.x, this.z) < 4) t.damage(cause === 'tank' ? 45 : 25, 'THE MINE');
    if (onFoot()) {
      const d = Math.hypot(G.player.pos.x - this.x, G.player.pos.z - this.z);
      if (d < 7) hurtPlayer(Math.round((7 - d) * 11), 'THE MINE');
    }
  },

  canDisarm() {
    return this.state === 'armed' && G.mode === 'foot' && Math.hypot(G.player.pos.x - this.x, G.player.pos.z - this.z) < 1.8;
  },

  // The minigame. The camera kneels beside the mine; each step has its own careful input.
  updateDisarm(dt) {
    const p = G.player, cam = G.camera;
    const away = Math.atan2(p.pos.x - this.x, p.pos.z - this.z);
    cam.position.set(this.x + Math.sin(away) * 0.7, this.y + 0.75, this.z + Math.cos(away) * 0.7);
    cam.lookAt(this.x, this.y, this.z);
    cam.updateMatrixWorld();
    G.viewPos.copy(cam.position);

    const step = STEPS[this.step];
    const wobble = Math.hypot(Input.dx, Input.dy);
    this.shake = Math.max(0, this.shake - dt * 0.35);
    if (this.step === 0) {
      if (Input.down('KeyW')) this.prog += dt / 4;
      if (wobble > 4) this.shake += (wobble - 4) * 0.006;
    } else if (this.step === 1) {
      for (const k of ['KeyA', 'KeyD']) {
        if (!Input.hit(k) || k === this.lastKey) continue;
        const gap = G.t - this.lastTap;
        this.lastKey = k; this.lastTap = G.t;
        if (gap < 0.3) this.shake += 0.38;
        else { this.prog += 0.12; Sfx.step(true); }
      }
    } else {
      const turns = Input.crankTurns; Input.crankTurns = 0;
      this.rate = lerp(this.rate, turns / Math.max(dt, 1e-3), clamp(dt * 6, 0, 1));
      this.prog += turns / 3;
      if (this.rate > 1.3) this.shake += (this.rate - 1.3) * dt * 1.4;
      this.fuse.rotation.y -= turns * Math.PI * 2;
    }
    this.place(this.step === 0 ? 0 : this.step === 1 ? clamp(this.prog, 0, 1) : 1);
    if (this.step === 2) this.fuse.position.y += clamp(this.prog, 0, 1) * 0.04;

    if (this.shake >= 1) { HUD.caption('THE PRESSURE PLATE SHIFTS UNDER YOUR HAND.', 2); this.detonate('slip'); return; }
    if (this.shake > 0.6 && !this.warned) { this.warned = true; Sfx.dryClick(); HUD.caption('SOMETHING INSIDE CLICKS. EASY.', 2); }
    if (this.prog >= 1) {
      this.step++; this.prog = 0; this.warned = false;
      Sfx.pin();
      if (this.step >= STEPS.length) {
        this.state = 'disarmed';
        this.fuse.visible = false; this.mound.visible = false;
        HUD.caption('THE FUSE COMES FREE IN YOUR FINGERS. THE MINE IS SAFE.', 3);
        G.setMode('foot');
        G.onMineDisarmed?.();
        return;
      }
    }
    HUD.prompt(`${step.help}\n[Q] STEP BACK`);
    HUD.bars(this.prog, this.shake, this.shake > 0.6, `${step.label}  (STEP ${this.step + 1} OF 3)`, 'STEADY HANDS');
    if (Input.hit('KeyQ')) G.setMode('foot');
  },

  update() {
    if (this.state === 'armed' && G.tank.distToHull(this.x, this.z) < 0.2) this.detonate('tank');
  },
};

// ---- The watchers ---------------------------------------------------------------------------
// Now and then one of the Drowned stands up in the trees, past where Walt can walk, and watches.
// It never comes closer. It's gone the next time he looks away, or when he gets near.

const frustum = new THREE.Frustum(), projM = new THREE.Matrix4();
function inView(x, y, z) {
  if (!inWorldView()) return false;
  const cam = G.camera;
  cam.updateMatrixWorld();
  projM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  frustum.setFromProjectionMatrix(projM);
  return frustum.containsPoint(tmp.set(x, y, z));
}

const Watchers = {
  list: [], nextT: 20,

  reset() {
    for (const w of this.list) if (w.e.state === 'watch') { w.e.state = 'off'; w.e.g.visible = false; }
    this.list = []; this.nextT = rand(20, 40);
  },

  // Somewhere ahead and off to one side, up the bank among the trees, where nobody is looking.
  trySpawn() {
    const v = G.viewPos;
    for (let tries = 0; tries < 6; tries++) {
      const z = v.z - rand(35, 90), side = Math.random() < 0.5 ? -1 : 1;
      if (z < TUNNEL_Z + 10) continue;
      const x = roadX(z) + side * (halfW(z) + rand(9, 15)); // Walt can only reach halfW + 2.
      if (inView(x, heightAt(x, z) + 1.6, z)) continue;
      const e = G.enemies.find((n) => n.state === 'off');
      if (!e) return;
      this.list.push({ e: e.watch(x, z), age: 0 });
      return;
    }
  },

  update(dt) {
    const v = G.viewPos;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i], e = w.e;
      w.age += dt;
      if (e.state !== 'watch') {
        if (e.state === 'dead' && e.shotAt && !G.storyDone.shotWatcher && !G.storyDone.levelDone) { G.storyDone.shotWatcher = true; say('misc.shotWatcher'); }
        this.list.splice(i, 1);
        continue;
      }
      const near = Math.hypot(e.x - v.x, e.z - v.z) < 45;
      if ((near || w.age > 70) && !inView(e.x, e.y + 1.6, e.z)) { e.state = 'off'; e.g.visible = false; this.list.splice(i, 1); }
    }
    if (!G.storyDone.engine || G.storyDone.levelDone) return;
    this.nextT -= dt;
    if (this.nextT <= 0) {
      this.nextT = rand(35, 80);
      if (!this.list.length) this.trySpawn();
    }
  },
};

// ---- The level ------------------------------------------------------------------------------

export const Level1 = {
  watchers: Watchers,
  mg: MG,
  wakeT: 0,

  build(scene) {
    Mine.build(scene);
    MG.reset();
  },

  // Where Walt comes to, a few yards from the grenade crater.
  wakeSpot() { const rx = roadX(CAMP_Z); return { x: rx - 3.2, z: CAMP_Z - 1.6, yaw: 0.9 }; },
  startWake() { this.wakeT = 5; },
  waking() { return this.wakeT > 0; },

  // Lying in the dirt, ears ringing, then sitting up. Overrides the on-foot camera.
  applyWake(dt, cam) {
    this.wakeT = Math.max(0, this.wakeT - dt);
    const k = 1 - this.wakeT / 5, up = clamp((k - 0.35) / 0.65, 0, 1);
    const ground = heightAt(G.player.pos.x, G.player.pos.z);
    cam.position.y = lerp(ground + 0.25, G.player.pos.y, up * up);
    cam.rotation.z = lerp(1.2, 0, up);
    cam.rotation.x = lerp(0.9, G.player.pitch, up);
    cam.updateMatrixWorld();
    G.dread = Math.max(G.dread, 40 * (1 - k));
  },

  examine(id) {
    const e = EVIDENCE[id];
    if (!e) return null;
    for (const id of e.lines) say(id);
    return e;
  },

  // Things the player can do on foot that aren't pickups: kneel by the mine.
  footAction() {
    if (Mine.canDisarm()) {
      if (Input.hit('KeyE')) { Mine.lastKey = null; Input.crankTurns = 0; G.setMode('mine'); }
      return '[E] KNEEL AND DISARM THE MINE';
    }
    return '';
  },

  onExplode(x, z, radius) {
    if (Mine.state === 'armed' && Math.hypot(Mine.x - x, Mine.z - z) < radius * 0.6) Mine.detonate('blast');
  },

  resetActors(roadblockAlive) {
    Watchers.reset();
    MG.reset();
  },

  update(dt) {
    Mine.update();
    Watchers.update(dt);
    MG.update(dt);
  },

  objective() {
    const t = G.tank, p = G.player, S = G.storyDone;
    if (S.levelDone) return '';
    let text, z = null;
    if (!S.fueled) text = p.carrying === 'fuel' ? 'POUR THE FUEL INTO THE TANK\n(BACK DECK)' : 'FIND FUEL IN THE CAMP';
    else if (!S.engine) text = onFoot() ? 'CLIMB INTO THE TANK' : 'START THE ENGINE';
    else if (gate(0).alive) { text = 'CLEAR THE BLOCKADE'; z = GATE_Z[0]; }
    else if (Mine.state === 'armed') { text = onFoot() ? 'DISARM THE MINE' : 'GET PAST THE MINE'; z = MINE_Z; }
    else if (gate(1).alive) { text = 'BREAK THROUGH THE ROADBLOCK'; z = GATE_Z[1]; }
    else { text = onFoot() ? 'GET BACK IN THE TANK' : 'DRIVE INTO THE TUNNEL'; z = TUNNEL_Z; }
    if (z !== null) text += `\n${Math.max(0, Math.round(t.pos.z - z))} M NORTH`;
    return text;
  },
};

// ---- The script ---------------------------------------------------------------------------
// Written for Kokoro: short complete sentences, plain words. Run `npm run voices` after edits.

const alive = (i) => gate(i).alive;
const armed = () => Mine.state === 'armed';
const only = (...ids) => ids;
const spareCan = () => G.pickups.find((x) => x.id === 'mine-fuel');

export const BEATS = [
  // Walt comes to first. Then they talk.
  { id: 'wake', when: () => !Level1.waking() && G.t > 6, lines: lines('wake'), valid: () => !G.player.carrying && !G.storyDone.fueled },
  { id: 'gotFuel', when: () => G.player.carrying === 'fuel', lines: lines('gotFuel'), valid: () => G.player.carrying === 'fuel' },
  { id: 'fueledUp', when: () => G.storyDone.fueled, lines: lines('fueledUp'), valid: () => G.mode === 'foot' },
  { id: 'inside', when: () => G.storyDone.fueled && G.mode === 'interior' && !G.tank.engineOn, lines: lines('inside'), valid: () => G.mode === 'interior' },
  { id: 'seat', when: () => G.mode === 'driver' && !G.tank.engineOn, lines: lines('seat'), valid: () => !G.tank.engineOn },
  { id: 'engine', when: () => G.tank.engineOn, lines: lines('engine') },
  // Small talk once they're well down the road, and only while there's nothing else on.
  { id: 'banter', when: () => G.tank.pos.z < CAMP_Z - 75 && G.tank.pos.z > GATE_Z[0] + 150, lines: lines('banter'), chatter: true, valid: () => G.tank.pos.z > GATE_Z[0] + 95 },
  // The felled trees come out of the dark at about this range.
  { id: 'blockade', when: () => alive(0) && tankNear(GATE_Z[0], 95), lines: lines('blockade'), valid: () => alive(0) },
  { id: 'blockadeDone', when: () => !alive(0), lines: lines('blockadeDone'), valid: armed },
  { id: 'mineWarn', when: () => armed() && !alive(0) && G.tank.pos.z - MINE_Z < 48, lines: lines('mineWarn'), urgent: true, valid: armed },
  { id: 'mineClose', when: () => armed() && onFoot() && Math.hypot(G.player.pos.x - Mine.x, G.player.pos.z - Mine.z) < 10, lines: lines('mineClose'), valid: armed },
  { id: 'spareCan', when: () => { const q = spareCan(); return Mine.state === 'disarmed' && G.storyDone.mineDone && onFoot() && q && !q.taken; }, lines: lines('spareCan'), valid: () => onFoot() && !spareCan()?.taken },
  { id: 'mineDone', when: () => Mine.state === 'disarmed', lines: lines('mineDone') },
  { id: 'mineBoom', when: () => Mine.state === 'exploded' && G.mode !== 'dead', lines: lines('mineBoom'), urgent: true },
  // The pillbox comes into view; the joke waits until rounds start sparking off the armour.
  { id: 'roadblock', when: () => alive(1) && tankNear(GATE_Z[1], 100), lines: only('roadblock.1', 'roadblock.2'), valid: () => alive(1) },
  { id: 'roadblockPing', when: () => alive(1) && G.storyDone.pinged && G.storyDone.roadblock, lines: only('roadblock.3'), valid: () => alive(1) },
  { id: 'levelEnd', when: () => !alive(1), lines: lines('levelEnd'), urgent: true },
];
