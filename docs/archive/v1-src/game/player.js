// First-person control for every mode: cabin, driver's slit, mortar sight, winch, rail, rammer, on foot.
import * as THREE from 'three';
import { G, clamp, lerp, rand } from '../core/state.js';
import { Input } from '../core/input.js';
import { Sfx } from '../core/audio.js';
import { HUD } from './hud.js';
import { Loader, CRANK_LIMIT } from '../tank/loader.js';
import { buildStations, TRAY_X } from '../tank/interior.js';
import { noise, raycastEnemies, closeDefense, fireFlare, fireShell, predictRange, hurtPlayer } from './combat.js';
import { Fx } from '../gfx/fx.js';
import { heightAt, clampToCorridor } from '../world/terrain.js';
import { ITEM_NAMES } from '../world/world.js';
import { LETTERS, lastWords, say } from './story.js';
import { buildCorpse } from '../actors/drowned.js';
import { Guide } from './guide.js';

const SENS = 0.0021;
const WALK = { x0: -1.55, x1: -0.55, z0: -1.05, z1: 1.55 };
const dir = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
let stations = [], interior = null;
const PISTOL_RELOAD = 6.5, TUBE_RELOAD = 14;
let stepT = 0, face = null, faceT = 0, faceCool = 8, letterOpen = false, coughT = 0;
let vmGroup, bobT = 0, recoil = 0, lookX = 0, lookY = 0;

export const Player = {
  init(ints) {
    interior = ints;
    stations = buildStations({
      seatDriver: () => G.setMode('driver'),
      seatSight: () => G.setMode('sight'),
      periscope: () => G.setMode('periscope'),
      breechPrompt: () => (Loader.breechOpen ? 'CLOSE BREECH' : 'OPEN BREECH'),
      breech: () => {
        Loader.breechOpen = !Loader.breechOpen;
        Sfx.breech();
        noise(G.tank.pos.x, G.tank.pos.z, 40);
        if (Loader.breechOpen) { Loader.armed = false; if (G.tank.ring > 0) { G.tank.smoke = Math.min(1, G.tank.smoke + 0.55); G.tank.ring = 0; HUD.caption('HOT GAS ROLLS OUT OF THE BREECH.', 3); } }
      },
      breechOn: () => !(Loader.ram > 0 && Loader.ram < 1 && Loader.phase === 'tray'),
      fusePrompt: () => 'PULL THE FUSE PIN',
      fuse: () => { Loader.armed = true; Sfx.pin(); HUD.caption('ARMED. THE LEVER IS LIVE. GET TO THE SIGHT.', 3); G.onArmed?.(); },
      fuseOn: () => Loader.phase === 'chamber' && !Loader.breechOpen && !Loader.armed,
      winchPrompt: () => 'WORK THE WINCH', winch: () => G.setMode('crank'), winchOn: () => Loader.phase === 'hooked',
      trolleyPrompt: () => 'WALK THE ROUND ACROSS THE RAIL', trolley: () => G.setMode('trolley'), trolleyOn: () => Loader.phase === 'hoisted',
      ramPrompt: () => (Loader.breechOpen ? 'RAM THE ROUND' : 'RAM THE ROUND (OPEN THE BREECH FIRST)'),
      ram: () => { if (Loader.breechOpen) G.setMode('ram'); else { Sfx.thud(0.4); HUD.caption('THE BREECH IS SHUT.', 2); } },
      ramOn: () => Loader.phase === 'tray',
      radio: () => { G.tank.radioOn = !G.tank.radioOn; Sfx.switchClick(); if (G.tank.radioOn) Sfx.static(0.3); },
      lamp: () => { G.tank.lampOn = !G.tank.lampOn; Sfx.switchClick(); },
      vent: () => { G.tank.ventOn = !G.tank.ventOn; Sfx.switchClick(); },
      latch: () => {
        G.tank.hatchOpen = !G.tank.hatchOpen;
        Sfx.clang(0.32);
        noise(G.tank.pos.x, G.tank.pos.z, 35);
        if (!G.tank.hatchOpen) G.tank.hatchPry = 0;
      },
      ladder: () => {
        if (!G.tank.hatchOpen) { Sfx.thud(0.3); HUD.caption('THE HATCH IS LATCHED.', 2); return; }
        tmp.set(-3.2, 0, 0.6);
        G.tank.obj.localToWorld(tmp);
        G.player.pos.set(tmp.x, heightAt(tmp.x, tmp.z) + 1.65, tmp.z);
        G.player.yaw = G.tank.yaw; G.player.pitch = 0;
        Sfx.clang(0.2);
        G.setMode('foot');
      },
      closeDefense,
      hook: (s) => {
        if (Loader.phase === 'hooked' && Loader.shell === s) {
          s.rack = true; Loader.shell = null; Loader.phase = 'rack'; Sfx.chain(0.3);
          s.mesh.position.set(s.x, s.y, s.mesh.position.z); s.mesh.rotation.z = 0;
          return;
        }
        Loader.hook(s);
      },
      hookOn: (s) => (Loader.phase === 'rack' && s.rack) || (Loader.phase === 'hooked' && Loader.shell === s && Loader.hoist < 0.02),
    });

    Guide.init(interior.scene, stations);

    // A hand and a pistol, drawn over the scene.
    const m = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
    vmGroup = new THREE.Group();
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.2), m(0x2a2a2c)); slide.position.set(0, 0.02, -0.08);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.1, 0.045), m(0x4a3423)); grip.position.set(0, -0.05, 0); grip.rotation.x = 0.25;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.1), m(0x7a6250)); hand.position.set(0, -0.06, 0.02);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.34), m(0x3a4028)); arm.position.set(0.02, -0.08, 0.2);
    vmGroup.add(slide, grip, hand, arm);
    vmGroup.position.set(0.17, -0.15, -0.38);
    G.vmScene.add(vmGroup);

    const c = buildCorpse();
    c.head.position.set(0, 0, 0);
    face = c.head; face.visible = false; face.scale.setScalar(1.5);
    G.scene.add(face);
  },

  update(dt) {
    switch (G.mode) {
      case 'interior': this.interior(dt); break;
      case 'driver': this.driver(dt); break;
      case 'sight': this.sight(dt); break;
      case 'periscope': this.periscope(dt); break;
      case 'crank': case 'trolley': case 'ram': this.station(dt); break;
      case 'foot': this.foot(dt); break;
      default: break;
    }
    if (faceT > 0) { faceT -= dt; if (faceT <= 0) face.visible = false; }
    faceCool -= dt;
    Guide.update();
    this.updateVM(dt);
    this.updateIntruders(dt);
    this.tools(dt);
    if (G.tank.smoke > 0.45 && G.mode !== 'foot') {
      coughT -= dt;
      if (coughT <= 0) { coughT = rand(3, 7); Sfx.cough(); }
    }
    HUD.notebook(Input.down('Tab') && !letterOpen);
    if (letterOpen && (Input.hit('KeyE') || Input.down('KeyW') || Input.down('KeyS'))) { letterOpen = false; HUD.notebook(false); Input.pressed.delete('KeyE'); }
    HUD.card(['interior', 'crank', 'trolley', 'ram'].includes(G.mode) ? Loader.checklist() : '');
  },

  // Items available from most views.
  tools(dt) {
    const p = G.player;
    if (Input.hit('KeyC') && p.cigs > 0) {
      p.cigs--; G.dread = Math.max(0, G.dread - 32); Sfx.pin();
      HUD.caption('YOU LIGHT ONE OFF THE LAST. YOUR HANDS STOP FOR A MOMENT.', 3);
    }
    if (Input.hit('KeyG')) {
      if (p.flares > 0 && ['interior', 'driver', 'foot'].includes(G.mode)) { fireFlare(); HUD.caption('FLARE AWAY. EVERYTHING ELSE CAN SEE, TOO.', 3); } else Sfx.dryClick();
    }
    if (Input.hit('KeyF') && ['interior', 'foot'].includes(G.mode)) { p.torchOn = !p.torchOn; Sfx.switchClick(); }
    if (p.torchOn) { p.torch -= dt * 0.5; if (p.torch <= 0) { p.torch = 0; p.torchOn = false; Sfx.dryClick(); HUD.caption('THE TORCH DIES.', 2); } }
    else if (G.tank.engineOn && G.mode !== 'foot') p.torch = Math.min(100, p.torch + dt * 1.2);
    if (['interior', 'foot'].includes(G.mode)) {
      if (p.reload > 0) {
        p.reload -= dt;
        // Poke the spent case out, slide the block, thumb in a round, cock it.
        if (Math.floor(p.reload * 0.8) !== Math.floor((p.reload + dt) * 0.8)) Sfx.chain(0.28);
        if (p.reload <= 0) { p.reload = 0; p.ammo = 1; p.mags--; Sfx.dryClick(); }
      }
      if (Input.hit('KeyR') && p.ammo < 1 && p.mags > 0 && p.reload <= 0) { p.reload = PISTOL_RELOAD; Sfx.chain(0.3); }
      if (Input.lmbPressed) this.fire();
      let bar = p.reload > 0 ? 1 - p.reload / PISTOL_RELOAD : null;
      if (p.tubeHold) bar = p.tubeT;
      HUD.bars(bar, null, false, p.tubeHold ? 'LOADING ROOF TUBE' : 'RELOADING PISTOL');
    }
  },

  // Hand-loading the roof tube: stand under it, hold E, and listen to the clanks.
  loadTube(dt, held) {
    const p = G.player;
    p.tubeHold = held && !p.tubeLoaded && p.charges > 0;
    if (!p.tubeHold) return;
    const before = Math.floor(p.tubeT * 5);
    p.tubeT += dt / TUBE_RELOAD;
    if (Math.floor(p.tubeT * 5) !== before) { Sfx.thud(0.3); noise(G.tank.pos.x, G.tank.pos.z, 45); }
    if (p.tubeT >= 1) {
      p.tubeLoaded = true; p.tubeT = 0; p.tubeHold = false;
      Sfx.clang(0.3);
      HUD.caption('THE TUBE IS LOADED.', 2);
      Input.pressed.delete('KeyE');
      this.tubeLock = true;
    }
  },

  fire() {
    const p = G.player;
    if (p.reload > 0) return;
    if (p.ammo <= 0) { Sfx.dryClick(); HUD.caption(p.mags > 0 ? 'THE PISTOL IS EMPTY. [R] TO LOAD A ROUND.' : 'THE PISTOL IS EMPTY, AND YOU HAVE NO ROUNDS.', 2); return; }
    p.ammo--; recoil = 1;
    Sfx.shot(G.mode === 'foot' ? 0.75 : 0.95);
    G.camera.getWorldDirection(dir);
    if (G.mode === 'foot') {
      noise(p.pos.x, p.pos.z, 110);
      Fx.lights.blast.position.copy(G.camera.position); Fx.lights.blast.intensity = Math.max(Fx.lights.blast.intensity, 18);
      const e = raycastEnemies(G.camera.position, dir, 90);
      if (e) e.hit(3); // A .45 at arm's length. One shot is all you get, so it has to count.
    } else {
      noise(G.tank.pos.x, G.tank.pos.z, 45);
      interior.lights.flash.intensity = 9;
      for (const i of G.intruders) {
        tmp.set(i.x - G.camera.position.x, 0.95 - G.camera.position.y, i.z - G.camera.position.z);
        const t = tmp.dot(dir);
        if (t > 0 && tmp.lengthSq() - t * t < 0.5 * 0.5) {
          i.hp--; Sfx.groan(0, 0.6);
          if (i.hp <= 0) { i.dead = true; Sfx.splat(); HUD.caption('IT STOPS MOVING. YOU DON\'T LOOK AT IT.', 3); }
          break;
        }
      }
    }
  },

  look(dt, min = -1.25, max = 1.25) {
    const p = G.player;
    p.yaw -= Input.dx * SENS; p.pitch = clamp(p.pitch - Input.dy * SENS, min, max);
  },

  applyInteriorCam(dt) {
    const p = G.player, cam = G.camera;
    const s = G.shake;
    const vib = G.tank.engineOn ? 0.0035 + Math.abs(G.tank.speed) * 0.0011 : 0;
    cam.position.set(p.ipos.x + rand(-1, 1) * (vib + s * 0.03), p.ipos.y + rand(-1, 1) * (vib + s * 0.03), p.ipos.z + rand(-1, 1) * (vib + s * 0.03));
    cam.rotation.set(p.pitch + G.tank.pitch * 0.5, p.yaw, G.tank.roll * 0.8 + rand(-1, 1) * s * 0.012, 'YXZ');
    cam.updateMatrixWorld();
    G.viewPos.copy(G.tank.pos);
    const T = interior.lights.torch;
    T.intensity = p.torchOn ? 14 : 0;
    T.position.copy(cam.position);
    cam.getWorldDirection(dir);
    T.target.position.copy(cam.position).addScaledVector(dir, 2);
  },

  interior(dt) {
    const p = G.player;
    this.look(dt);
    const f = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0), r = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
    if (f || r) {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), v = 1.7 * dt;
      p.ipos.x += (-s * f + c * r) * v; p.ipos.z += (-c * f - s * r) * v;
      p.ipos.x = clamp(p.ipos.x, WALK.x0, WALK.x1); p.ipos.z = clamp(p.ipos.z, WALK.z0, WALK.z1);
      bobT += dt * 7;
      stepT -= dt;
      if (stepT <= 0) { stepT = 0.5; Sfx.step(false); }
    }
    p.ipos.y = 1.28 + Math.sin(bobT) * 0.012;
    this.applyInteriorCam(dt);

    // Whichever station is nearest the look direction, within arm's reach.
    let best = null, bs = 1e9;
    G.camera.getWorldDirection(dir);
    for (const st of stations) {
      if (st.on && !st.on()) continue;
      tmp.copy(st.at).sub(G.camera.position);
      const d = tmp.length();
      if (d > (st.reach || 2.0)) continue;
      const a = Math.acos(clamp(tmp.dot(dir) / d, -1, 1));
      const limit = st.tight ? 0.13 : 0.3;
      if (a < limit && a / limit < bs) { bs = a / limit; best = st; }
    }
    G.usable = best;
    HUD.prompt(best ? `[E] ${best.prompt()}` : '');
    if (!Input.down('KeyE')) this.tubeLock = false;
    this.loadTube(dt, best?.key === 'cd' && Input.down('KeyE') && !this.tubeLock);
    // Releasing E after a finished load must not also fire it.
    if (best && Input.hit('KeyE') && !letterOpen) best.act();
  },

  station(dt) {
    const p = G.player;
    const targets = {
      crank: { pos: [-0.98, 1.28, 0.95], look: [-0.6, 1.05, 0.95] },
      // Stand behind the rail and look forward, so A/D really do move the round left and right.
      trolley: { pos: [0.6, 1.28, 1.75], look: [0.6, 1.1, SHELLZ] },
      ram: { pos: [-0.55, 1.28, 1.5], look: [TRAY_X, 1, 0.1] },
    }[G.mode];
    const k = clamp(dt * 5, 0, 1);
    p.ipos.x = lerp(p.ipos.x, targets.pos[0], k); p.ipos.y = 1.28; p.ipos.z = lerp(p.ipos.z, targets.pos[2], k);
    tmp.set(...targets.look).sub(p.ipos).normalize();
    p.yaw = lerpAngle(p.yaw, Math.atan2(-tmp.x, -tmp.z), k);
    p.pitch = lerp(p.pitch, Math.asin(tmp.y), k);
    this.applyInteriorCam(dt);

    if (G.mode === 'crank') {
      Loader.updateCrank(dt);
      HUD.prompt('CIRCLE THE MOUSE (OR TAP A / D) TO CRANK.  KEEP THE LOWER BAR OUT OF THE RED.\n[Q] LET GO');
      HUD.bars(Loader.hoist, Loader.rate / (CRANK_LIMIT * 1.25), Loader.rate > CRANK_LIMIT, 'HOIST', 'CRANK SPEED');
      if (Input.hit('KeyQ') || Input.hit('KeyE')) G.setMode('interior');
    } else if (G.mode === 'trolley') {
      Loader.updateTrolley(dt);
      const off = Loader.shellOffset() - TRAY_X;
      HUD.prompt(`A / D: MOVE ALONG THE RAIL.   ${Loader.aligned() ? '[E] LOWER IT NOW' : Math.abs(off) < 0.08 ? 'HOLD. LET IT SETTLE.' : off > 0 ? 'TRAY IS LEFT' : 'TRAY IS RIGHT'}\n[Q] LET GO`);
      HUD.bars(1 - clamp(Math.abs(off) / 1.6, 0, 1), clamp(Math.abs(Loader.omega) / 1.2, 0, 1), !Loader.settled(), 'OVER THE TRAY', 'SWING');
    } else if (G.mode === 'ram') {
      Loader.updateRam(dt);
      HUD.prompt('PUSH THE MOUSE FORWARD (OR HOLD W) TO RAM IT HOME.\n[Q] LET GO');
      HUD.bars(Loader.ram, null, false, 'RAM');
    }
  },

  driver(dt) {
    const t = G.tank;
    lookX = clamp(lookX - Input.dx * SENS * 0.7, -0.7, 0.7);
    lookY = clamp(lookY - Input.dy * SENS * 0.7, -0.25, 0.25);
    const throttle = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0);
    const steer = (Input.down('KeyA') ? 1 : 0) - (Input.down('KeyD') ? 1 : 0);
    G.tankInput = { throttle, steer };
    if (Input.hit('KeyR')) {
      const r = t.startEngine();
      if (r === 'nofuel') HUD.caption('THE TANK IS DRY.', 3);
      if (r === 'nobatt') HUD.caption('THE STARTER GROANS. THE BATTERY IS FLAT. FIND ANOTHER.', 3);
    }
    if (Input.hit('KeyL')) { t.headlight = !t.headlight; Sfx.switchClick(); if (t.headlight) noise(t.pos.x, t.pos.z, 80); }
    const cam = G.camera;
    tmp.set(-0.72, 2.45, -3.0); t.obj.localToWorld(tmp);
    const s = G.shake;
    cam.position.set(tmp.x + rand(-1, 1) * s * 0.04, tmp.y + rand(-1, 1) * (s * 0.04 + Math.abs(t.speed) * 0.002), tmp.z);
    cam.rotation.set(t.pitch + lookY, t.yaw + lookX, t.roll, 'YXZ');
    cam.updateMatrixWorld();
    G.viewPos.copy(cam.position);

    this.faceScare(dt);
    const status = t.starting > 0 ? 'CRANKING...' : t.engineOn ? 'ENGINE RUNNING' : t.fuel <= 0 ? 'NO FUEL' : '[R] START ENGINE';
    HUD.prompt('');
    HUD.sightRead('');
    G.driverRead = `${status}   FUEL ${Math.round(t.fuel)}%   ${Math.round(Math.abs(t.speed) * 3.6)} KM/H   HULL ${Math.round(t.hull)}%`;
    HUD.prompt(`\n\n\n\n\n\n${G.driverRead}\nW/S DRIVE  A/D STEER  R ENGINE  L LIGHTS  E LEAVE SEAT`);
    if (Input.hit('KeyE') || Input.hit('KeyQ')) { G.tankInput = { throttle: 0, steer: 0 }; G.setMode('interior'); }
  },

  sight(dt) {
    const t = G.tank;
    const sway = G.dread * 0.00002;
    t.gunYaw = clamp(t.gunYaw - Input.dx * 0.0008, -0.175, 0.175);
    t.gunEl = clamp(t.gunEl - Input.dy * 0.0008, -0.02, 0.8);
    const y = t.yaw + t.gunYaw + Math.sin(G.t * 1.7) * sway * 8, e = t.pitch + t.gunEl + Math.sin(G.t * 2.3) * sway * 6;
    dir.set(-Math.sin(y) * Math.cos(e), Math.sin(e), -Math.cos(y) * Math.cos(e));
    const cam = G.camera;
    tmp.set(0.15, 3.4, -1.1); t.obj.localToWorld(tmp);
    cam.position.set(tmp.x, tmp.y, tmp.z);
    cam.rotation.set(e, y, 0, 'YXZ');
    cam.updateMatrixWorld();
    G.viewPos.copy(cam.position);
    tmp2.set(0.15, 2.3, -3.6); t.obj.localToWorld(tmp2);
    const range = predictRange(tmp2, dir);
    const trav = Math.round(t.gunYaw * 57.3);
    const ready = Loader.isReady();
    HUD.sightRead(`RANGE DRUM ${Math.round(range)} M   TRAVERSE ${trav > 0 ? 'L' : trav < 0 ? 'R' : ''}${Math.abs(-trav)} / 10\n${ready ? `ARMED: "${Loader.shell.id === 'NOBODY' ? '    ' : Loader.shell.id}"   LMB FIRES` : 'NOT LOADED'}   E LEAVE SIGHT\nMOUSE AIMS UP TO 10° EACH WAY. FOR MORE, DRIVE TO TURN THE HULL.`);
    HUD.prompt('');
    this.faceScare(dt);
    if (Input.lmbPressed) this.fireMortar(tmp2, dir);
    if (Input.hit('KeyE') || Input.hit('KeyQ')) G.setMode('interior');
  },

  // Turns all the way around, independent of the hull. It's the only way to see behind you from inside.
  periscope(dt) {
    const t = G.tank;
    lookX -= Input.dx * SENS * 0.8;
    lookY = clamp(lookY - Input.dy * SENS * 0.8, -0.35, 0.5);
    const cam = G.camera, s = G.shake;
    tmp.set(-1.05, 3.68, -0.3); t.obj.localToWorld(tmp);
    cam.position.set(tmp.x + rand(-1, 1) * s * 0.03, tmp.y + rand(-1, 1) * s * 0.03, tmp.z);
    const yaw = t.yaw + lookX;
    cam.rotation.set(lookY, yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
    G.viewPos.copy(cam.position);

    const deg = (a) => ((Math.round(a * 57.2958) % 360) + 360) % 360;
    const rel = deg(lookX); // Counts up as the view swings left of the bow.
    const side = rel < 45 || rel >= 315 ? 'FRONT' : rel < 135 ? 'LEFT' : rel < 225 ? 'REAR' : 'RIGHT';
    HUD.periRead(`HEADING ${String(deg(-yaw)).padStart(3, '0')}°   FACING ${side} OF HULL\nMOUSE LOOKS ALL THE WAY AROUND   E LEAVE PERISCOPE`);
    HUD.prompt('');
    this.faceScare(dt);
    if (Input.hit('KeyE') || Input.hit('KeyQ')) G.setMode('interior');
  },

  fireMortar(from, d) {
    const t = G.tank;
    if (!Loader.isReady()) {
      Sfx.dryClick();
      if (Loader.phase === 'chamber' && !Loader.breechOpen) HUD.caption('THE LEVER CLICKS. YOU NEVER PULLED THE PIN.', 3);
      else HUD.caption('THE LEVER CLICKS. NOTHING IN THE BREECH.', 3);
      return;
    }
    const id = Loader.shell.id;
    G.fired.push(id); G.lastFired = id;
    G.storyDone.loads = (G.storyDone.loads || 0) + 1;
    fireShell(from, d);
    Loader.afterFire();
    t.speed -= 1.5; t.smoke = Math.max(t.smoke, 0.45); t.ring = 1;
    G.shake = 2;
    G.dread = clamp(G.dread + 14, 0, 100);
    G.post.u.glitch.value = 1;
    Sfx.mortarFire();
    noise(t.pos.x, t.pos.z, 700);
    Fx.lights.blast.position.copy(from); Fx.lights.blast.intensity = 500;
    Fx.smoke(from, 8, 5);
    lastWords(id);
    if (!G.shells.some((s) => s.rack) && G.bell.alive) {
      const n = G.shells.find((s) => s.id === 'NOBODY');
      if (!G.fired.includes('NOBODY')) {
        n.rack = true; n.mesh.visible = true;
        setTimeout(() => say('???', 'There\'s one more round. There is always one more. Go and look.', { force: true }), 7000);
      }
    }
    setTimeout(() => { if (G.mode === 'sight') HUD.caption('The rack is lighter. So is the net.', 4); }, 9000);
  },

  faceScare(dt) {
    const anyHull = G.hullSlots.filter(Boolean).length;
    if (anyHull && faceCool <= 0 && faceT <= 0 && Math.random() < dt * 0.3) {
      faceCool = rand(14, 28); faceT = 0.55;
      G.camera.getWorldDirection(dir);
      face.position.copy(G.camera.position).addScaledVector(dir, G.mode === 'sight' ? 1.6 : 0.65);
      face.position.y -= 0.03;
      face.rotation.set(0, Math.atan2(dir.x, dir.z) + Math.PI, 0);
      face.visible = true;
      Sfx.sting();
      G.dread = clamp(G.dread + 9, 0, 100);
      G.post.u.glitch.value = 0.8;
    }
  },

  foot(dt) {
    const p = G.player;
    this.look(dt, -1.4, 1.4);
    const f = (Input.down('KeyW') ? 1 : 0) - (Input.down('KeyS') ? 1 : 0), r = (Input.down('KeyD') ? 1 : 0) - (Input.down('KeyA') ? 1 : 0);
    const moving = f || r;
    const sprint = Input.down('ShiftLeft') && p.stamina > 0 && moving;
    p.stamina = clamp(p.stamina + (sprint ? -22 : 11) * dt, 0, 100);
    const speed = sprint ? 6 : 3.1;
    if (moving) {
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), n = Math.hypot(f, r);
      p.pos.x += (-s * f + c * r) / n * speed * dt; p.pos.z += (-c * f - s * r) / n * speed * dt;
      bobT += dt * (sprint ? 12 : 8);
      stepT -= dt;
      if (stepT <= 0) { stepT = sprint ? 0.32 : 0.52; Sfx.step(!sprint); if (sprint) noise(p.pos.x, p.pos.z, 34); }
    }
    for (const c of G.colliders) {
      if (c.dead || c.gate >= 0) continue;
      const dx = p.pos.x - c.x, dz = p.pos.z - c.z, rr = c.r + 0.4;
      if (dx * dx + dz * dz < rr * rr) { const d = Math.hypot(dx, dz) || 0.1; p.pos.x = c.x + dx / d * rr; p.pos.z = c.z + dz / d * rr; }
    }
    G.tank.pushOut(p.pos);
    clampToCorridor(p.pos, 8);
    p.pos.y = heightAt(p.pos.x, p.pos.z) + 1.65 + Math.sin(bobT) * 0.035;
    const cam = G.camera, sh = G.shake;
    cam.position.set(p.pos.x + rand(-1, 1) * sh * 0.05, p.pos.y + rand(-1, 1) * sh * 0.05, p.pos.z);
    cam.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    cam.updateMatrixWorld();
    G.viewPos.copy(cam.position);

    // Prompt priority: re-enter the tank, otherwise the nearest item ahead of you.
    let prompt = '';
    cam.getWorldDirection(dir);
    let bestP = null, bd = 3;
    for (const q of G.pickups) {
      if (q.taken) continue;
      tmp.set(q.x - p.pos.x, q.y + 0.2 - p.pos.y, q.z - p.pos.z);
      const d = tmp.length();
      if (d < bd && tmp.normalize().dot(dir) > 0.8) { bd = d; bestP = q; }
    }
    const hd = G.tank.distToHull(p.pos.x, p.pos.z);
    if (bestP) {
      prompt = `[E] TAKE ${ITEM_NAMES[bestP.type]}`;
      if (Input.hit('KeyE') && !letterOpen) this.take(bestP);
    } else if (hd < 1.6) {
      prompt = '[E] CLIMB BACK INSIDE';
      if (Input.hit('KeyE') && !letterOpen) {
        p.ipos.set(-1, 1.28, 1.4); p.yaw = 0; p.pitch = 0;
        Sfx.clang(0.25);
        G.setMode('interior');
        if (G.tank.hatchOpen) HUD.caption('THE HATCH IS STILL OPEN ABOVE YOU.', 4);
      }
    }
    HUD.prompt(prompt);
    this.torchWorld();
  },

  torchWorld() {
    const p = G.player, L = Fx.lights.spot;
    if (G.mode === 'foot' && p.torchOn) {
      L.intensity = 70; L.distance = 70; L.angle = 0.42;
      L.position.copy(G.camera.position);
      G.camera.getWorldDirection(dir);
      L.target.position.copy(G.camera.position).addScaledVector(dir, 12);
      L.target.updateMatrixWorld();
    }
  },

  take(q) {
    const p = G.player, t = G.tank;
    q.taken = true; q.mesh.visible = false;
    Sfx.pickup();
    switch (q.type) {
      case 'fuel': t.fuel = Math.min(100, t.fuel + 38); HUD.caption('FUEL POURED: YOU CARRY IT BACK IN YOUR MIND. THE GAUGE CLIMBS.', 3); break;
      case 'batt': t.batt = Math.min(100, t.batt + 55); p.torch = 100; HUD.caption('FRESH CELLS. THE TORCH TOO.', 3); break;
      case 'ammo': p.mags += 2; HUD.caption('TWO .45 ROUNDS. [R] TO LOAD ONE. IT TAKES A WHILE.', 3); break;
      case 'med': p.hp = Math.min(100, p.hp + 45); HUD.caption('SULFA AND A STRIP OF GAUZE. BETTER.', 3); break;
      case 'charge': p.charges += 1; HUD.caption('ONE CHARGE FOR THE ROOF TUBE.', 2); break;
      case 'kit': t.hull = Math.min(100, t.hull + 30); HUD.caption('TOOLS. YOU KNOW WHERE TO HIT HER. HULL PATCHED.', 3); break;
      case 'cig': p.cigs += 2; HUD.caption('LUCKIES. [C] TO SMOKE ONE.', 3); break;
      case 'flare': p.flares += 1; HUD.caption('A SIGNAL FLARE. [G] TO FIRE IT.', 3); break;
      default: {
        const L = LETTERS[q.id];
        if (L) {
          HUD.letter(L.title, L.text);
          letterOpen = true;
          G.dread = clamp(G.dread + 6, 0, 100);
        }
      }
    }
  },

  updateVM(dt) {
    const show = G.mode === 'interior' || G.mode === 'foot';
    vmGroup.visible = show;
    if (!show) return;
    recoil = Math.max(0, recoil - dt * 7);
    const reload = G.player.reload > 0 ? Math.sin(G.player.reload * 1.85) * 0.3 : 0;
    vmGroup.position.set(0.22, -0.2 - reload * 0.5 + Math.sin(bobT) * 0.006, -0.62 + recoil * 0.04);
    vmGroup.rotation.x = recoil * 0.3 - reload;
  },

  spawnIntruder() {
    const c = buildCorpse();
    c.g.scale.setScalar(0.86);
    G.iScene.add(c.g);
    const i = { ...c, x: -1, z: 1.2, y: 1.3, hp: 1, atk: 1.2, dead: false, t: 0, deadT: 0 };
    G.intruders.push(i);
    Sfx.thud(0.9); Sfx.sting();
    G.shake = Math.max(G.shake, 0.5);
    G.post.u.glitch.value = 1;
    HUD.caption('SOMETHING DROPS THROUGH THE HATCH.', 3);
    if (['driver', 'sight', 'periscope'].includes(G.mode)) G.setMode('interior');
  },

  updateIntruders(dt) {
    if (G.mode === 'foot') return;
    for (let k = G.intruders.length - 1; k >= 0; k--) {
      const i = G.intruders[k];
      if (i.dead) {
        i.deadT += dt;
        i.g.rotation.x = Math.min(i.g.rotation.x + dt * 5, Math.PI / 2);
        i.g.position.y = Math.max(0.1, i.g.position.y - dt);
        if (i.deadT > 5) { G.iScene.remove(i.g); G.intruders.splice(k, 1); }
        continue;
      }
      i.t += dt;
      i.y = Math.max(0, i.y - dt * 4);
      const dx = G.player.ipos.x - i.x, dz = G.player.ipos.z - i.z, d = Math.hypot(dx, dz) || 1;
      if (d > 0.72) { i.x += dx / d * 1.25 * dt; i.z += dz / d * 1.25 * dt; }
      i.g.position.set(i.x, i.y, i.z);
      i.g.rotation.y = Math.atan2(-dx, -dz);
      const sw = Math.sin(i.t * 5);
      i.legL.rotation.x = sw * 0.5; i.legR.rotation.x = -sw * 0.5;
      i.armL.rotation.x = 1.5 + sw * 0.3; i.armR.rotation.x = 1.1 - sw * 0.3;
      i.head.rotation.z = Math.sin(i.t * 2.3) > 0.7 ? 0.6 : -0.15;
      i.atk -= dt;
      if (d <= 0.95 && i.atk <= 0) { i.atk = 1.1; hurtPlayer(16, 'THE DROWNED'); Sfx.groan(0, 0.8); }
    }
  },

  onModeChange(m) {
    const p = G.player, cam = G.camera;
    Input.crankTurns = 0; Loader.rate = 0;
    if (m === 'driver') { lookX = 0; lookY = 0; p.ipos.set(-1.05, 1.28, -1.02); p.yaw = 0; p.pitch = 0; }
    if (m === 'sight') { p.ipos.set(-0.85, 1.28, -0.2); p.yaw = 0; p.pitch = 0; }
    if (m === 'periscope') { lookX = 0; lookY = 0; p.ipos.set(-1.05, 1.28, 0.95); p.yaw = 0; p.pitch = 0; }
    if (m === 'interior') { p.ipos.x = clamp(p.ipos.x, WALK.x0, WALK.x1); p.ipos.z = clamp(p.ipos.z, WALK.z0, WALK.z1); }
    cam.fov = m === 'sight' ? 17 : m === 'driver' ? 62 : m === 'periscope' ? 44 : 68;
    cam.updateProjectionMatrix();
    HUD.masks(m);
    HUD.prompt('');
    HUD.bars(null, null);
    HUD.sightRead('');
    p.torchOn = p.torchOn && ['interior', 'foot', 'crank', 'trolley', 'ram'].includes(m);
    if (G.tankInput && m !== 'driver') G.tankInput = { throttle: 0, steer: 0 };
  },
};

const SHELLZ = 0.25;
function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
