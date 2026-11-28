// Teaches by pointing: a chalk ring on the next thing to touch, an arrow when it's off screen,
// and Kowalski on the radio saying what it does, once per step. Fades out after a few loads.
import * as THREE from 'three';
import { G, GATE_Z } from '../core/state.js';
import { Loader } from '../tank/loader.js';
import { TRAY_X, TRAY_Y, SHELL_Z } from '../tank/interior.js';
import { HUD } from './hud.js';
import { say } from './story.js';
import { Level1, Mine } from './level1.js';

const rear = new THREE.Vector3();

export const GUIDED_LOADS = 3;

const TEACH = {
  breech: 'teach.breech',
  hook: 'teach.hook',
  winch: 'teach.winch',
  trolley: 'teach.trolley',
  rammer: 'teach.rammer',
  close: 'teach.close',
  fuse: 'teach.fuse',
  sight: 'teach.sight',
};

const LABELS = {
  driver: 'DRIVER\'S SEAT', breech: 'OPEN THE BREECH', hook: 'CHOOSE A ROUND', winch: 'WINCH', trolley: 'CHAIN',
  rammer: 'RAMMER', close: 'CLOSE THE BREECH', fuse: 'FUSE PIN', sight: 'MORTAR SIGHT', tray: 'TRAY', latch: 'HATCH', ladder: 'LADDER',
};

const v = new THREE.Vector3();
let rings = [], stations = [];

function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.strokeStyle = '#f4efd8'; x.lineWidth = 5; x.lineCap = 'round';
  x.beginPath();
  for (let i = 0; i <= 26; i++) {
    const a = (i / 26) * Math.PI * 2, r = 25 + Math.sin(i * 2.7) * 2.5; // hand-drawn wobble
    x[i ? 'lineTo' : 'moveTo'](32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const Guide = {
  step: null,

  init(iScene, stationList) {
    stations = stationList;
    const mat = new THREE.SpriteMaterial({ map: ringTexture(), transparent: true, depthTest: false, depthWrite: false, fog: false });
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Sprite(mat); s.visible = false; s.renderOrder = 10; iScene.add(s); rings.push(s);
    }
    this.mat = mat;
  },

  // Which step of the Ritual the player is on, whatever order they've wandered through it.
  loadStep() {
    if (Loader.isReady()) return 'sight';
    switch (Loader.phase) {
      case 'rack': return Loader.breechOpen ? 'hook' : 'breech';
      case 'hooked': return 'winch';
      case 'hoisted': return 'trolley';
      case 'tray': return Loader.breechOpen ? 'rammer' : 'breech';
      case 'chamber': return Loader.breechOpen ? 'close' : 'fuse';
      default: return null;
    }
  },

  points(step) {
    const at = (key) => stations.find((s) => s.key === key)?.at;
    if (step === 'hook') return G.shells.filter((s) => s.rack).map((s) => at(`shell-${s.id}`));
    if (step === 'close') return [at('breech')];
    if (step === 'tray') return [v.clone().set(TRAY_X, TRAY_Y + 0.05, SHELL_Z)];
    return [at(step === 'rammer' ? 'rammer' : step)];
  },

  loadingRelevant() {
    const loads = G.storyDone.loads || 0;
    if (loads >= GUIDED_LOADS) return false;
    if (Loader.phase !== 'rack' || Loader.breechOpen) return true;
    // Only near a gate that's still standing.
    return GATE_Z.some((z, i) => G.gates[i]?.alive && Math.abs(G.tank.pos.z - z) < 170);
  },

  // Getting moving comes first, then a trip outside for fuel, then the gun.
  target() {
    const t = G.tank;
    const p = G.player, S = G.storyDone;
    const can = G.pickups.find((q) => q.id === 'camp-fuel');
    if (G.mode === 'trolley') return { step: 'tray' };
    if (G.mode !== 'interior' && G.mode !== 'foot') return null;
    if (G.mode === 'foot') {
      if (Level1.waking()) return null;
      if (!S.fueled && !p.carrying && can && !can.taken) return { world: can, label: 'JERRYCAN' };
      if (p.carrying === 'fuel') {
        // The filler cap on the back deck.
        const back = rear.set(0, 1.6, 3.6); t.obj.localToWorld(back);
        return { world: { x: back.x, y: back.y - 0.6, z: back.z }, label: 'FILLER CAP' };
      }
      if (Mine.state === 'armed' && !G.gates[0].alive && Math.hypot(p.pos.x - Mine.x, p.pos.z - Mine.z) < 60) return { world: { x: Mine.x, y: Mine.y, z: Mine.z }, label: 'THE MINE' };
      if (S.fueled && !S.engine) return { world: { x: t.pos.x, y: t.pos.y + 2.4, z: t.pos.z }, label: 'CLIMB IN' };
      if (t.distToHull(p.pos.x, p.pos.z) > 12) return { world: { x: t.pos.x, y: t.pos.y + 2, z: t.pos.z }, label: 'THE TANK' };
      return null;
    }
    if (this.loadingRelevant()) return { step: this.loadStep(), teach: true };
    if (!t.engineOn && !S.engine) return { step: 'driver' };
    // Stopped short of the mine: get out and deal with it.
    if (Mine.state === 'armed' && !G.gates[0].alive && t.pos.z - Mine.z < 60 && Math.abs(t.speed) < 0.5) return { step: t.hatchOpen ? 'ladder' : 'latch' };
    return null;
  },

  update() {
    const tg = this.target();
    const pts = tg?.step ? this.points(tg.step) : [];
    this.step = tg?.step || null;
    rings.forEach((r, i) => {
      const p = pts[i];
      r.visible = !!p && G.mode !== 'foot';
      if (p) { r.position.copy(p); r.scale.setScalar((tg.step === 'hook' ? 0.3 : 0.26) * (1 + Math.sin(G.t * 5) * 0.12)); }
    });
    this.mat.opacity = 0.65 + Math.sin(G.t * 5) * 0.3;

    if (tg?.teach && tg.step && TEACH[tg.step] && !G.storyDone[`teach-${tg.step}`]) {
      G.storyDone[`teach-${tg.step}`] = true;
      const step = tg.step;
      say(TEACH[step], { force: true, front: true, valid: () => Guide.step === step });
    }

    const worldP = tg?.world;
    const aim = worldP ? v.set(worldP.x, worldP.y + 0.6, worldP.z) : pts[0];
    if (!aim) { HUD.guide(null); return; }
    const label = tg.label || LABELS[tg.step];
    v.copy(aim).project(G.camera);
    const behind = v.z > 1;
    const inView = !behind && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.85;
    if (inView) {
      // Close enough to use it: the [E] prompt takes over from the label.
      HUD.guide(G.usable && G.mode === 'interior' ? null : label, (v.x + 1) / 2, (1 - v.y) / 2 + 0.06, null);
      return;
    }
    let x = behind ? -v.x : v.x, y = behind ? -v.y : v.y;
    const m = Math.max(Math.abs(x), Math.abs(y), 0.001);
    x /= m; y /= m;
    HUD.guide(label, (x * 0.8 + 1) / 2, (1 - y * 0.72) / 2, Math.atan2(-y, x));
  },

  hide() { rings.forEach((r) => { r.visible = false; }); HUD.guide(null); },
};
