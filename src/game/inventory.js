// What Walt carries. A hotbar (1-5 or the wheel), a held model for each item, and click to use.
// Tab opens the full inventory alongside the tank's state and the squad.
import * as THREE from 'three';
import { G, CREW, clamp, onFoot } from '../core/state.js';
import { Input } from '../core/input.js';
import { Sfx } from '../core/audio.js';
import { Builder } from '../gfx/lowpoly.js';
import { jerrycan } from '../world/props.js';
import { HUD } from './hud.js';
import { fireFlare } from './combat.js';

const POUR_TIME = 3.2, BANDAGE_TIME = 2.2;
const cap = new THREE.Vector3();
const p = () => G.player;

const SLOTS = [
  { id: 'pistol', key: '1', name: 'FP-45 PISTOL', has: () => true, count: () => `${p().ammo ? 'LOADED' : 'EMPTY'} +${p().mags}`,
    info: 'Single shot. Clearing the case and loading the next round takes a long time. R to reload.' },
  { id: 'fuel', key: '2', name: 'JERRYCAN', has: () => p().carrying === 'fuel', count: () => 'FULL',
    info: 'Twenty litres of petrol. Heavy: you can\'t run with it. Take it to the filler cap on the tank\'s back deck and hold click to pour.' },
  { id: 'bandage', key: '3', name: 'BANDAGES', has: () => p().bandages > 0, count: () => `x${p().bandages}`,
    info: 'Field dressings. Hold click to bind a wound.' },
  { id: 'cig', key: '4', name: 'CIGARETTES', has: () => p().cigs > 0, count: () => `x${p().cigs}`,
    info: 'Click to light one. Steadies the nerves. Also C.' },
  { id: 'flare', key: '5', name: 'FLARE PISTOL', has: () => p().flares > 0, count: () => `x${p().flares}`,
    info: 'Lights the area for a while. Everything else can see, too. Also G.' },
];

function vmMaterial() { return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); }
function buildHeld() {
  const can = new Builder();
  can.push([0, 0, 0], [0, Math.PI / 2, 0]); jerrycan(can); can.pop();
  can.add(new THREE.SphereGeometry(0.045, 8, 6).scale(0.9, 1.1, 1.1), 0x4a3b2c, [0, 0.52, 0]);
  can.cyl(0.045, 0.05, 0.36, 8, 0x4f5038, [0.02, 0.68, 0.08], [0.4, 0, 0]);
  const bandage = new Builder();
  bandage.cyl(0.05, 0.05, 0.09, 12, 0x9a938a, [0, 0, 0], [0, 0, Math.PI / 2]).box(0.09, 0.006, 0.2, 0x8f887e, [0, -0.05, 0.1]);
  bandage.add(new THREE.SphereGeometry(0.042, 8, 6).scale(0.85, 1.25, 1), 0x4a3b2c, [0.06, -0.03, 0.03]);
  bandage.cyl(0.042, 0.05, 0.3, 8, 0x4f5038, [0.08, -0.08, 0.2], [Math.PI / 2 - 0.25, 0, 0]);
  const cig = new Builder();
  cig.box(0.055, 0.085, 0.022, 0x7d7258, [0, 0, 0]).box(0.056, 0.03, 0.023, 0x8f2a22, [0, 0.01, 0]);
  cig.cyl(0.004, 0.004, 0.05, 5, 0xd8d2c4, [0.01, 0.055, 0]);
  cig.add(new THREE.SphereGeometry(0.042, 8, 6).scale(0.85, 1.25, 1), 0x4a3b2c, [0, -0.05, 0.01]);
  cig.cyl(0.042, 0.05, 0.3, 8, 0x4f5038, [0.02, -0.09, 0.18], [Math.PI / 2 - 0.25, 0, 0]);
  const flare = new Builder();
  flare.cyl(0.026, 0.026, 0.2, 10, 0x2b2c2e, [0, 0.03, -0.08], [Math.PI / 2, 0, 0]).taper(0.03, 0.1, 0.04, 1, 0.85, 0x5a3b22, [0, -0.04, 0.03], [0.3, 0, 0]);
  flare.add(new THREE.SphereGeometry(0.042, 8, 6).scale(0.85, 1.25, 1), 0x4a3b2c, [0, -0.05, 0.03]);
  flare.cyl(0.042, 0.05, 0.3, 8, 0x4f5038, [0.02, -0.09, 0.2], [Math.PI / 2 - 0.25, 0, 0]);
  return { fuel: can.build(vmMaterial()), bandage: bandage.build(vmMaterial()), cig: cig.build(vmMaterial()), flare: flare.build(vmMaterial()) };
}

export const Inventory = {
  slot: 'pistol',
  act: null, actT: 0, bar: null, barShown: false, glugT: 0,
  held: {},

  init(vmScene, fire) {
    this.fire = fire;
    this.held = buildHeld();
    for (const m of Object.values(this.held)) { m.visible = false; vmScene.add(m); }
    this.hotbar = document.getElementById('hotbar');
    this.panelEl = document.getElementById('notebook');
  },

  select(id) {
    const s = SLOTS.find((x) => x.id === id);
    if (!s || !s.has() || this.slot === id) return;
    this.slot = id; this.act = null; this.actT = 0;
    Sfx.switchClick();
  },

  // The filler cap sits on the engine deck. Close enough to reach it from the ground behind the tank.
  nearCap() {
    if (!onFoot() || G.mode !== 'foot') return false;
    cap.set(0, 2.06, 2.75); G.tank.obj.localToWorld(cap);
    return Math.hypot(cap.x - p().pos.x, cap.z - p().pos.z) < 2.7;
  },

  footPrompt() {
    if (this.slot !== 'fuel' || p().carrying !== 'fuel') return '';
    if (this.nearCap()) return 'HOLD CLICK (OR E) TO POUR THE FUEL IN';
    return '';
  },

  smoke() {
    const P = p();
    if (P.cigs <= 0) return;
    P.cigs--; G.dread = Math.max(0, G.dread - 32); Sfx.pin();
    HUD.caption('YOU LIGHT ONE OFF THE LAST. YOUR HANDS STOP FOR A MOMENT.', 3);
  },

  flare() {
    if (p().flares > 0 && ['interior', 'driver', 'foot'].includes(G.mode)) { fireFlare(); HUD.caption('FLARE AWAY. EVERYTHING ELSE CAN SEE, TOO.', 3); } else Sfx.dryClick();
  },

  update(dt) {
    const P = p();
    if (!SLOTS.find((x) => x.id === this.slot).has()) this.slot = 'pistol';
    const active = (G.mode === 'foot' || G.mode === 'interior');
    this.hotbar.style.display = active && G.running ? 'flex' : 'none';
    for (const [id, m] of Object.entries(this.held)) m.visible = active && this.slot === id && !G.levelShown;
    if (!active) { this.act = null; return; }

    for (const s of SLOTS) if (Input.hit(`Digit${s.key}`)) this.select(s.id);
    if (Input.wheel) {
      const avail = SLOTS.filter((s) => s.has());
      const i = avail.findIndex((s) => s.id === this.slot);
      this.select(avail[(i + Math.sign(Input.wheel) + avail.length) % avail.length].id);
    }
    if (Input.hit('KeyC')) this.smoke();
    if (Input.hit('KeyG')) this.flare();

    // Use whatever is in hand.
    const hold = Input.lmb || (this.slot === 'fuel' && Input.down('KeyE'));
    let own = null;
    if (this.slot === 'pistol') { if (Input.lmbPressed) this.fire(); }
    else if (this.slot === 'cig') { if (Input.lmbPressed) this.smoke(); }
    else if (this.slot === 'flare') { if (Input.lmbPressed) this.flare(); }
    else if (this.slot === 'fuel') {
      if (hold && this.nearCap()) {
        this.act = 'pour'; this.actT += dt / POUR_TIME;
        this.glugT -= dt;
        if (this.glugT <= 0) { this.glugT = 0.3; Sfx.chain(0.12); Sfx.step(true); }
        own = { v: this.actT, label: 'POURING' };
        if (this.actT >= 1) {
          P.carrying = null; this.act = null; this.actT = 0; this.slot = 'pistol';
          G.tank.fuel = Math.min(100, G.tank.fuel + 45);
          G.storyDone.fueled = true;
          Sfx.clang(0.2);
          HUD.caption('THE LAST OF THE PETROL GURGLES IN. YOU DROP THE EMPTY CAN. THE GAUGE CLIMBS.', 3);
        }
      } else {
        if (Input.lmbPressed) HUD.caption(G.mode === 'foot' ? 'TAKE IT TO THE FILLER CAP ON THE BACK DECK OF THE TANK.' : 'YOU CAN\'T FUEL HER FROM IN HERE.', 2.5);
        this.act = null; this.actT = 0;
      }
    } else if (this.slot === 'bandage') {
      if (hold && P.bandages > 0 && P.hp < 100) {
        this.act = 'bandage'; this.actT += dt / BANDAGE_TIME;
        own = { v: this.actT, label: 'BINDING A WOUND' };
        if (this.actT >= 1) { P.bandages--; P.hp = Math.min(100, P.hp + 35); this.act = null; this.actT = 0; Sfx.pin(); HUD.caption('YOU WRAP THE WORST OF IT. BETTER.', 2.5); }
      } else {
        if (Input.lmbPressed && P.hp >= 100) HUD.caption('YOU\'RE NOT HURT.', 1.5);
        this.act = null; this.actT = 0;
      }
    }

    // One progress bar on screen at a time: this action's, or the reload or roof tube's.
    const bar = own || this.bar;
    if (bar) { HUD.bars(bar.v, null, false, bar.label); this.barShown = true; }
    else if (this.barShown) { HUD.bars(null, null); this.barShown = false; }
    this.bar = null;

    this.animate(dt);
    this.drawHotbar();
  },

  animate() {
    const bob = Math.sin(G.t * 6) * 0.004;
    const can = this.held.fuel;
    if (can.visible) {
      const tilt = this.act === 'pour' ? clamp(this.actT * 4, 0, 1) : 0;
      can.position.set(0.2 - tilt * 0.15, -0.62 + bob + tilt * 0.3, -0.62 - tilt * 0.1);
      can.rotation.set(-tilt * 1.1, -0.35 + tilt * 0.3, tilt * 0.4);
      can.scale.setScalar(0.85);
    }
    const b = this.held.bandage;
    if (b.visible) { b.position.set(0.2, -0.2 + bob, -0.45); b.rotation.set(0, -0.3, this.act === 'bandage' ? Math.sin(G.t * 9) * 0.5 : 0); }
    const c = this.held.cig;
    if (c.visible) { c.position.set(0.18, -0.17 + bob, -0.4); c.rotation.set(0.2, -0.3, 0); }
    const f = this.held.flare;
    if (f.visible) { f.position.set(0.21, -0.17 + bob, -0.5); f.rotation.set(0, 0, 0); }
  },

  drawHotbar() {
    this.drawT = (this.drawT || 0) - 1;
    if (this.drawT > 0) return;
    this.drawT = 6;
    const html = SLOTS.map((s) => {
      const has = s.has();
      return `<div class="slot${s.id === this.slot ? ' sel' : ''}${has ? '' : ' empty'}"><b>${s.key}</b><span>${s.name}</span><i>${has ? s.count() : '—'}</i></div>`;
    }).join('');
    if (this.hotbar.innerHTML !== html) this.hotbar.innerHTML = html;
  },

  // The Tab screen: everything Walt has, the tank's state, and the men who are with him.
  panel(show) {
    const el = this.panelEl;
    el.style.display = show ? 'block' : 'none';
    if (!show) return;
    const P = p(), t = G.tank;
    const items = SLOTS.filter((s) => s.has()).map((s) => `<div class="inv-item${s.id === this.slot ? ' sel' : ''}"><div><b>${s.key}</b> ${s.name}<span>${s.count()}</span></div><p>${s.info}</p></div>`).join('');
    const bar = (label, v) => `<div class="inv-stat"><span>${label}</span><div><i style="width:${clamp(v, 0, 100)}%"></i></div><em>${Math.round(v)}%</em></div>`;
    el.style.whiteSpace = 'normal'; el.style.maxWidth = '760px';
    el.innerHTML = `<div class="inv"><div><h3>INVENTORY</h3>${items}<div class="inv-item"><div>TORCH<span>${Math.round(P.torch)}%</span></div><p>F to switch it on and off.</p></div></div>`
      + `<div><h3>WALT</h3>${bar('HEALTH', P.hp)}<h3>THE TANK</h3>${bar('HULL', t.hull)}${bar('FUEL', t.fuel)}${bar('BATTERY', t.batt)}`
      + `<div class="inv-stat"><span>ROUNDS</span><em>${G.shells.filter((s) => s.rack).length} IN THE RACK</em></div>`
      + `<h3>THE SQUAD</h3>${CREW.map((c) => `<div class="inv-crew">${c.full}<span>${c.role}</span></div>`).join('')}</div></div>`;
  },
};
