// Boot, the game flow (title > tape > reels > ending), checkpoints, and the frame loop.
import * as THREE from 'three';
import { G, CREW, clamp, lerp, rand, GATE_Z } from './core/state.js';
import { Input } from './core/input.js';
import { Sfx } from './core/audio.js';
import { Post } from './gfx/post.js';
import { Fx } from './gfx/fx.js';
import { buildWorld, updateFires, addPickup } from './world/world.js';
import { roadX, heightAt } from './world/terrain.js';
import { Tank } from './tank/tank.js';
import { buildInterior, RACK, SHELL_Z } from './tank/interior.js';
import { Loader } from './tank/loader.js';
import { Drowned } from './actors/drowned.js';
import { StillDog, Bellringer } from './actors/bosses.js';
import { HUD } from './game/hud.js';
import { Player } from './game/player.js';
import { Story, say, resolveEnding } from './game/story.js';
import { Director } from './game/director.js';
import { updateShells, noise } from './game/combat.js';
import VOICES from './game/voicedata.js';

const SAVE = 'leave-only-craters-tape';
const params = new URLSearchParams(location.search);
G.debug = params.has('debug');

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.autoClear = false;
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight, false);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight, false);
  G.camera.aspect = 4 / 3; G.camera.updateProjectionMatrix();
});

G.post = new Post(renderer);
G.viewPos = new THREE.Vector3();
G.camera = new THREE.PerspectiveCamera(68, 4 / 3, 0.05, 2600);
G.hullSlots = [null, null, null, null, null];
G.tankInput = { throttle: 0, steer: 0 };
G.director = Director;
G.say = say;

const NIGHT_FOG = new THREE.Color(0x2c323b), DAWN_FOG = new THREE.Color(0x8d7f78);
const scene = new THREE.Scene();
scene.background = NIGHT_FOG.clone();
scene.fog = new THREE.Fog(NIGHT_FOG.clone(), 18, 170);
const hemi = new THREE.HemisphereLight(0x8090a8, 0x2c2622, 3);
const moon = new THREE.DirectionalLight(0xa8bcd8, 3.2); moon.position.set(-60, 90, 40);
scene.add(hemi, moon);

G.vmScene = new THREE.Scene();
G.vmScene.add(new THREE.AmbientLight(0xffffff, 0.45));
const vmKey = new THREE.DirectionalLight(0xffc890, 1.1); vmKey.position.set(-1, 1, 1); G.vmScene.add(vmKey);
const vmCam = new THREE.PerspectiveCamera(55, 4 / 3, 0.01, 5);

Fx.init(scene);
buildWorld(scene);
G.tank = new Tank(scene);
for (let i = 0; i < 16; i++) G.enemies.push(new Drowned(scene));
G.dog = new StillDog(scene);
G.bell = new Bellringer(scene);

const interior = buildInterior();
G.iScene = interior.scene;
Loader.parts = interior.parts;
Player.init(interior);

const slitCam = new THREE.PerspectiveCamera(48, 96 / 22, 0.5, 400);
G.spawnIntruder = () => Player.spawnIntruder();
G.spawnDog = () => {
  if (G.dog.alive) return;
  // Starts among the wrecks behind you, where you've already looked.
  const t = G.tank.pos;
  G.dog.spawn(roadX(t.z + 150) + rand(-24, 24), t.z + 150);
};

G.setMode = (m) => {
  G.mode = m;
  Player.onModeChange(m);
};

// ---- Checkpoints -----------------------------------------------------------

function snapshot() {
  const t = G.tank, p = G.player;
  return {
    reel: G.reel, wear: G.wear, fired: [...G.fired], lastFired: G.lastFired, story: { ...G.storyDone }, t: G.t,
    tank: { x: t.pos.x, z: t.pos.z, yaw: t.yaw, fuel: t.fuel, batt: Math.max(t.batt, 40), hull: t.hull },
    player: { hp: Math.max(p.hp, 50), ammo: p.ammo, mags: p.mags, charges: p.charges, flares: p.flares, cigs: p.cigs, torch: p.torch },
    taken: G.pickups.filter((q) => q.taken).map((q) => q.id),
    gates: G.gates.map((g) => g.alive),
    dog: G.dog.alive,
  };
}

function saveCheckpoint() {
  G.checkpoint = snapshot();
  try { localStorage.setItem(SAVE, JSON.stringify(G.checkpoint)); } catch { /* private window: this run still works */ }
}

function destroyGate(g) {
  g.alive = false;
  g.alive3d.visible = false; g.dead3d.visible = true;
  for (const c of G.colliders) if (c.gate === g.idx) c.dead = true;
}

function restore(s) {
  G.reel = s.reel; G.wear = s.wear; G.fired = [...s.fired]; G.lastFired = s.lastFired; G.storyDone = { ...s.story }; G.t = s.t;
  const t = G.tank, p = G.player;
  t.place(s.tank.x, s.tank.z, s.tank.yaw);
  Object.assign(t, { fuel: s.tank.fuel, batt: s.tank.batt, hull: s.tank.hull, engineOn: false, starting: 0, hatchOpen: false, hatchPry: 0, smoke: 0, lampOn: true, radioOn: true, ventOn: false, headlight: false, ring: 0, gunYaw: 0, gunEl: 0.05 });
  Object.assign(p, { hp: s.player.hp, ammo: s.player.ammo, mags: s.player.mags, charges: s.player.charges, flares: s.player.flares, cigs: s.player.cigs, torch: s.player.torch, torchOn: false, reload: 0, tubeLoaded: s.player.charges > 0, tubeT: 0, tubeHold: false });
  p.ipos.set(-1, 1.28, 0.6); p.yaw = 0; p.pitch = 0;
  for (const q of G.pickups) { q.taken = s.taken.includes(q.id); q.mesh.visible = !q.taken; }
  G.gates.forEach((g, i) => { if (!s.gates[i] && g.alive) destroyGate(g); });
  for (const e of G.enemies) { e.state = 'off'; e.g.visible = false; e.slot = -1; }
  G.hullSlots.fill(null);
  for (const i of G.intruders) G.iScene.remove(i.g);
  G.intruders = [];
  Loader.reset();
  for (const sh of G.shells) {
    const live = sh.id !== 'NOBODY' ? !G.fired.includes(sh.id) : (G.fired.length >= 6 && !G.fired.includes('NOBODY'));
    sh.rack = live; sh.mesh.visible = live;
    sh.mesh.position.set(sh.x, sh.y, SHELL_Z); sh.mesh.rotation.z = 0;
  }
  if (s.dog) { G.dog.alive = false; G.spawnDog(); } else { G.dog.alive = false; G.dog.g.visible = false; }
  G.dread = 10; G.shake = 0; G.flareT = 0;
  Story.reset(); Director.reset();
  G.setMode('interior');
}

// ---- Events ----------------------------------------------------------------

G.onGate = (g) => {
  destroyGate(g);
  const reel = g.idx + 1;
  G.reel = Math.max(G.reel, reel);
  setTimeout(() => {
    if (G.mode === 'dead') return;
    saveCheckpoint();
    HUD.objective('');
    G.post.u.glitch.value = 0.7;
    HUD.caption(`- END OF REEL ${reel} -`, 3);
  }, 4500);
};

G.onBellKilled = () => {
  if (G.reel < 2 || G.ending) return;
  G.bell.kill();
  G.ending = resolveEnding();
  G.endingT = 0;
  Story.reset();
};

const DEATHS = { 'THE STILL DOG': 'Killed by the Still Dog', 'THE PILLBOX': 'Killed by the pillbox gun', 'THE DROWNED': 'Killed by the Drowned', 'YOUR OWN ROUND': 'Caught in your own blast', 'HULL BREACHED': 'The hull gave way' };

G.onDeath = (why) => {
  if (G.mode === 'dead' || G.ending) return;
  G.mode = 'dead';
  G.wear++;
  HUD.visible(false);
  Sfx.thud(1); Sfx.deafen(2.5);
  G.post.u.glitch.value = 1.5;
  HUD.screen(`<h1>You died</h1><p>${DEATHS[why] || why}</p><p class="sm">Back to the start of reel ${G.reel + 1}</p>`, { dark: true });
  setTimeout(() => {
    if (G.checkpoint) G.checkpoint.wear = G.wear;
    try { localStorage.setItem(SAVE, JSON.stringify(G.checkpoint)); } catch { /* ignored */ }
    restore(G.checkpoint);
    HUD.hideScreen();
    HUD.visible(true);
    HUD.caption(`REEL ${G.reel + 1}. AGAIN.`, 3);
  }, 3000);
};

// ---- Flow ------------------------------------------------------------------

const CONTROLS = `WASD move · Mouse look · E use · Click shoot · R reload (slow) · F torch
G flare · C smoke · Tab notebook · Esc pause`;

function title() {
  G.mode = 'title';
  let has = null;
  try { has = JSON.parse(localStorage.getItem(SAVE)); } catch { /* ignored */ }
  HUD.screen(`
    <h1>LEAVE ONLY CRATERS</h1>
    <p>You are the last man in the tank.<br>The gun can erase anything.<br>Every round has a name on it.</p>
    <div>
      <button class="btn" id="b-new">New game</button>
      ${has ? `<button class="btn" id="b-cont">Continue: reel ${has.reel + 1}</button>` : ''}
    </div>
    <p class="sm">${CONTROLS}</p>
    <p class="sm">Best with headphones.</p>`);
  document.getElementById('b-new').onclick = () => { Sfx.init(); intro(); };
  const c = document.getElementById('b-cont');
  if (c) c.onclick = () => { Sfx.init(); Input.lock(); G.checkpoint = has; restore(has); begin(); };
}

const CARDS = [
  'Transferred from one unlabeled VHS cassette,\nestate of W. Dunn, Zanesville, Ohio. 1994.',
  'The date stamp on the recording reads NOV 13 1944.\nThe camcorder format it was recorded in went on sale in 1985.\n\nWe have not been able to explain this.',
  'Hürtgen Forest. Six men from an Army ordnance recovery team\nare sent to bring back a captured German assault mortar.\n\nBefore they set out, they chalk their names on six of its shells.\nOne each, for Berlin.',
];

function intro() {
  G.mode = 'intro';
  let i = 0, last = performance.now();
  const show = () => HUD.screen(`<p>${CARDS[i]}</p><p class="sm" style="margin-top:3em">Click or press any key</p>`, { dark: true });
  // The mouse is only captured on the final card: while captured, clicks can't reach page elements.
  const advance = () => {
    if (performance.now() - last < 250) return;
    last = performance.now();
    if (++i < CARDS.length) { show(); return; }
    removeEventListener('mousedown', advance);
    removeEventListener('keydown', advance);
    Input.lock();
    newGame();
  };
  addEventListener('mousedown', advance);
  addEventListener('keydown', advance);
  show();
}

function newGame() {
  try { localStorage.removeItem(SAVE); } catch { /* ignored */ }
  const z = 2;
  G.tank.place(roadX(z), z, 0.02);
  G.storyDone = {}; G.fired = []; G.lastFired = null; G.reel = 0; G.t = 0; G.wear = 0;
  G.player.ipos.set(-1, 1.28, 0.6);
  saveCheckpoint();
  G.setMode('interior');
  begin();
}

function begin() {
  HUD.hideScreen();
  HUD.visible(true);
  G.running = true; G.paused = false;
  G.post.u.glitch.value = 1.2;
  Input.lmbPressed = false; // The click that started the tape shouldn't also fire the pistol.
}

function pause() {
  if (!G.running || G.mode === 'dead' || G.ending) return;
  G.paused = true;
  document.body.style.cursor = '';
  Sfx.suspend();
  HUD.screen(`<h1>Paused</h1><p>Click anywhere to resume</p><p class="sm">${CONTROLS}</p><button class="btn" id="b-quit">Quit to title</button>`, {
    onClick: () => { G.paused = false; Sfx.resume(); HUD.hideScreen(); Input.lock(); },
  });
  document.getElementById('b-quit').onclick = (e) => { e.stopPropagation(); location.reload(); };
}
Input.init(canvas);
Input.onUnlock = pause;
HUD.init();

function runEnding(dt) {
  G.endingT += dt;
  const k = clamp((G.endingT - 5) / 8, 0, 1);
  scene.fog.color.copy(NIGHT_FOG).lerp(DAWN_FOG, k);
  scene.background.copy(scene.fog.color);
  scene.fog.far = lerp(170, 420, k);
  hemi.intensity = lerp(3, 6, k);
  if (G.endingT > 13 && !G.endingShown) {
    G.endingShown = true;
    G.running = false;
    HUD.visible(false);
    Input.unlock();
    try { localStorage.removeItem(SAVE); } catch { /* ignored */ }
    const e = G.ending;
    const roster = CREW.map((c) => (G.fired.includes(c.id) ? `<s>${c.id}</s>` : c.id)).join(' &nbsp; ');
    HUD.screen(`<h1 style="font-size:clamp(20px,4vh,40px)">${e.title}</h1><p>${e.text}</p><p class="sm" style="margin-top:2em">${roster}</p><button class="btn" id="b-end">Return to title</button>`, { dark: true });
    document.getElementById('b-end').onclick = () => location.reload();
  }
}

// ---- Frame loop ------------------------------------------------------------

function stepWorld(dt) {
  G.t += dt;
  Input.edgeTurn(dt);
  G.shake = Math.max(0, G.shake - dt * 1.3 * Math.max(1, G.shake));
  const t = G.tank;
  t.update(dt, G.mode === 'driver' ? G.tankInput : { throttle: 0, steer: 0 });
  Loader.update(dt);
  Player.update(dt);
  for (const e of G.enemies) e.update(dt);
  G.dog.update(dt);
  G.bell.update(dt);
  updateShells(dt);
  Fx.update(dt);
  updateFires(dt, G.viewPos.x, G.viewPos.z);
  Director.update(dt);
  Story.update(dt);
  HUD.objective(Story.objective());
  Sfx.update(dt);
  HUD.update(dt);

  // The pillbox has one heavy gun and whoever's left to load it: one slow shot at a time.
  const pb = G.gates[1];
  if (pb.alive) {
    const c = G.mode === 'foot' ? G.player.pos : t.pos;
    const d = Math.hypot(c.x - pb.x, c.z - pb.z);
    if (d < 150 && c.z > pb.z) {
      G.pbT = (G.pbT ?? 3) - dt;
      if (G.pbT <= 0) {
        G.pbT = rand(9, 12);
        const dx = c.x - pb.x, dz = c.z - pb.z;
        Fx.spawn(new THREE.Vector3(pb.x, pb.y + 3, pb.z + 4.5), { fire: true, size: 1.6, grow: 0, life: Math.min(d / 170, 1), op: 1, vx: dx / d * 170, vy: 0, vz: dz / d * 170 });
        Sfx.dogFire(pb.x, pb.z);
        if (G.mode === 'foot') { if (Math.random() < 0.45) hurtOnFoot(); }
        else { Sfx.clang(0.7); t.damage(5, 'THE PILLBOX'); }
      }
    }
  }

  // Never let a dry tank end the run.
  G.fuelCheckT = (G.fuelCheckT || 0) - dt;
  if (G.fuelCheckT <= 0) {
    G.fuelCheckT = 5;
    if (t.fuel <= 0 && !G.pickups.some((q) => q.type === 'fuel' && !q.taken && Math.hypot(q.x - t.pos.x, q.z - t.pos.z) < 160)) {
      addPickup('fuel', t.pos.x + 7, t.pos.z + 3, `dry-${G.pickups.length}`);
      say('HALE', 'Out of fuel? Look beside the tank. There\'s always a can, Walt. Don\'t ask me why.');
    }
  }
  // Field phone ring near the farmhouse.
  const ph = G.pickups.find((q) => q.id === 'phone-1');
  if (ph && !ph.taken) {
    G.phoneT = (G.phoneT || 0) - dt;
    if (G.phoneT <= 0) {
      G.phoneT = 3;
      const c = G.viewPos;
      if (Math.hypot(ph.x - c.x, ph.z - c.z) < 90) Sfx.fieldPhone();
    }
  }
  for (const q of G.pickups) if (!q.taken) q.glint.material.opacity = 0.35 + Math.sin(G.t * 2.5 + q.x) * 0.3;

  // Cabin atmosphere.
  const L = interior.lights, P = interior.parts;
  const on = t.lampOn && t.batt > 0;
  const flick = t.engineOn ? 1 : 0.86 + Math.sin(G.t * 31) * 0.05 + (Math.sin(G.t * 3.7) > 0.96 ? -0.5 : 0);
  L.lamp.intensity = on ? 7 * flick : 0;
  L.bulb.visible = on;
  L.amb.intensity = on ? 1 : 0.45;
  L.flash.intensity *= Math.exp(-dt * 11);
  if (G.shake > 1) L.flash.intensity = Math.max(L.flash.intensity, 14);
  L.slit.intensity = 0.4 + (G.flareT > 0 ? 1.5 : 0);
  G.iScene.fog.density = t.smoke * 0.62;
  P.hatch.rotation.x = lerp(P.hatch.rotation.x, t.hatchOpen ? -1.9 : 0, clamp(dt * 7, 0, 1));
  P.hatch.position.z = lerp(P.hatch.position.z, t.hatchOpen ? 1.62 : 1.2, clamp(dt * 7, 0, 1));
  P.sky.visible = t.hatchOpen;
  P.hatch.rotation.z = !t.hatchOpen && t.hatchPry > 0 ? Math.sin(G.t * 28) * 0.03 * t.hatchPry : 0;
  P.lever.rotation.x = t.lampOn ? 0.5 : -0.5;
  P.ventLever.rotation.x = t.ventOn ? 0.5 : -0.5;
  P.radioLamp.visible = t.radioOn && t.batt > 0;

  // World atmosphere.
  G.flareT = Math.max(0, (G.flareT || 0) - dt);
  const FL = Fx.lights.flare;
  FL.intensity = G.flareT > 0 ? Math.min(G.flareT, 2) * 2800 * (0.9 + Math.sin(G.t * 19) * 0.1) : 0;
  if (G.flareT > 0) FL.position.y -= dt * 2.2;
  if (!G.ending) {
    let far = 170 * (1 - G.dread * 0.0034);
    if (G.mode === 'sight') far *= 2.1;
    if (G.flareT > 0) far *= 1.35;
    scene.fog.far = lerp(scene.fog.far, far, clamp(dt * 3, 0, 1));
    scene.fog.near = G.mode === 'sight' ? 40 : 18;
  }
  const spot = Fx.lights.spot;
  if (G.mode !== 'foot' || !G.player.torchOn) {
    if (t.headlight && t.batt > 0) {
      spot.intensity = 500; spot.angle = 0.5; spot.distance = 90;
      spot.position.set(t.pos.x + t.forward.x * 3.2, t.pos.y + 2, t.pos.z + t.forward.z * 3.2);
      spot.target.position.set(t.pos.x + t.forward.x * 20, t.pos.y + 0.5, t.pos.z + t.forward.z * 20);
      spot.target.updateMatrixWorld();
    } else spot.intensity = 0;
  }
  if (G.ending) runEnding(dt);
}

function hurtOnFoot() {
  G.player.hp -= 34; G.player.lastHit = G.t;
  HUD.hurt();
  if (G.player.hp <= 0) G.onDeath('THE PILLBOX');
}

let last = performance.now(), frame = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now; frame++;
  if (G.running && !G.paused) {
    if (G.mode !== 'dead') stepWorld(dt);
    else { Fx.update(dt); Sfx.update(dt); }
  } else { Sfx.update(dt); }

  const u = G.post.u;
  u.t.value = now / 1000;
  u.dread.value = G.dread / 100;
  u.wear.value = G.wear;
  u.glitch.value = Math.max(0, u.glitch.value - dt * 0.9);
  u.fade.value = 0;

  // Size and letterbox: the tape is 4:3 whatever the window is.
  const vw = innerWidth, vh = innerHeight, a = 4 / 3;
  const w = Math.min(vw, vh * a), h = w / a;
  const inside = ['interior', 'crank', 'trolley', 'ram'].includes(G.mode);
  const fp = G.running ? G.mode !== 'dead' : false;

  if (fp && inside && frame % 5 === 0) {
    // The slit in the front plate shows the actual world, at very low resolution.
    const t = G.tank;
    const sc = slitCam;
    sc.position.set(t.pos.x + t.forward.x * 3, t.pos.y + 2.45, t.pos.z + t.forward.z * 3);
    sc.rotation.set(t.pitch, t.yaw, t.roll, 'YXZ');
    sc.updateMatrixWorld();
    renderer.setRenderTarget(interior.parts.slitRT);
    renderer.clear();
    renderer.render(scene, sc);
  }

  G.post.begin();
  if (fp) {
    if (inside) renderer.render(G.iScene, G.camera);
    else renderer.render(scene, G.camera);
    if (G.mode === 'interior' || G.mode === 'foot') {
      renderer.clearDepth();
      renderer.render(G.vmScene, vmCam);
    }
  }
  renderer.setRenderTarget(null);
  renderer.setViewport(0, 0, vw, vh);
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setViewport((vw - w) / 2, (vh - h) / 2, w, h);
  renderer.render(G.post.scene, G.post.cam);
  Input.endFrame();
}

// Test hooks. Only exposed with ?debug.
if (G.debug) {
  window.__G = { G, VOICES, Sfx, Loader, Input, Player, Story, Director, CREW, GATE_Z, RACK, heightAt, roadX, noise, newGame, restore, snapshot, step: (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { stepWorld(dt); Input.endFrame(); } } };
}

title();
if (params.has('skip')) { Sfx.init(); newGame(); Input.capture = true; }
requestAnimationFrame(loop);
