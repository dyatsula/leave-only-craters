// Static battlefield: props, points of interest, gates, trees and pickups.
import * as THREE from 'three';
import { G, GATE_Z, MINE_Z, CAMP_Z, LEVEL_END_Z, TUNNEL_Z, TUNNEL_HALF_W, rand } from '../core/state.js';
import { Builder, solid, glowTexture, ps1 } from '../gfx/lowpoly.js';
import { COL, jerrycan, drum, crate, ammoBox, rifleProp, helmetProp, logHut, radioMast, watchtower, sentryBox, barrier, fence, fieldKitchen, cargoTruck, camoNet, firePit, earthBank } from './props.js';
import { buildTerrain, heightAt, roadX, halfW, crater } from './terrain.js';
import { Fx } from '../gfx/fx.js';
import { addSoldier } from '../gfx/human.js';
import { buildForest, fellTreesNear } from './forest.js';

export { fellTreesNear };

const RUST = 0x4a2f1e, OLIVE = 0x3a4028, WOOD = 0x2c231a, STONE = 0x55544f, CANVAS = 0x565040, BONE = 0x8a8676, DARK = 0x1a1815;
const CHUNK = 320;
const chunks = new Map();
const b = (z) => {
  const k = Math.floor(z / CHUNK);
  if (!chunks.has(k)) chunks.set(k, new Builder());
  return chunks.get(k);
};

export const fires = [];
const col = (x, z, r, gate = -1) => G.colliders.push({ x, z, r, gate });

// Places a prop on the ground and runs fn with a local transform pushed.
function at(x, z, rot, fn, dy = 0) {
  const B = b(z);
  B.push([x, heightAt(x, z) + dy, z], [0, rot, 0]);
  fn(B);
  B.pop();
}

function wire(B, n = 5) {
  for (let i = 0; i < n; i++) {
    const x = i * 2.4 - n * 1.2;
    B.box(0.08, 1.2, 0.08, DARK, [x, 0.5, 0], [0.5, 0, 0.3]).box(0.08, 1.2, 0.08, DARK, [x, 0.5, 0], [-0.5, 0, -0.3]);
    B.box(2.4, 0.03, 0.03, DARK, [x + 1.2, 0.8, 0.1], [0, 0, 0.1]).box(2.4, 0.03, 0.03, DARK, [x + 1.2, 0.45, -0.1], [0, 0, -0.08]);
  }
}
function cross(B) { B.box(0.12, 1.5, 0.08, WOOD, [0, 0.7, 0], [0.1, 0, 0.06]).box(0.8, 0.1, 0.08, WOOD, [0, 1.05, 0], [0.1, 0, 0.06]); }
function sandbags(B, n = 6) {
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    B.add(new THREE.CylinderGeometry(0.22, 0.22, 0.85, 7).scale(1, 1, 0.6), CANVAS, [i * 0.86 - n * 0.43 + (k ? 0.4 : 0), 0.14 + k * 0.25, 0], [0, rand(-0.1, 0.1), Math.PI / 2]);
  }
}
function truck(B) {
  B.box(4.2, 0.4, 1.9, RUST, [0, 0.8, 0]).box(1.4, 1.1, 1.8, OLIVE, [-1.4, 1.5, 0], [0, 0, 0.05]).box(2.6, 0.9, 1.9, CANVAS, [0.8, 1.45, 0], [0.04, 0, -0.06]);
  [[-1.4, 1], [-1.4, -1], [1.2, 1], [1.2, -1]].forEach(([x, z]) => B.cyl(0.45, 0.45, 0.3, 7, DARK, [x, 0.42, z], [Math.PI / 2, 0, 0]));
}
function addFire(x, z, big = 1) {
  const y = heightAt(x, z) + 0.8;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,220,130,1)', 'rgba(255,60,0,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.set(x, y, z); s.scale.setScalar(3 * big);
  G.scene.add(s);
  fires.push({ x, y, z, s, big });
}

// Forest floor clutter. The battle was at the camp; out here it's mostly the forest.
function scatter() {
  for (let z = 40; z > LEVEL_END_Z; z -= 7) {
    if (Math.abs(z - CAMP_Z) < 40 || Math.random() > 0.6) continue;
    const w = halfW(z), rx = roadX(z);
    const x = rx + (Math.random() < 0.5 ? -1 : 1) * rand(w - 2, w + 4);
    const r = Math.random(), rot = rand(0, 6.28);
    if (r < 0.35) at(x, z, rot, (B) => B.cyl(0.25, 0.35, rand(0.4, 1.2), 6, WOOD, [0, 0.3, 0]));            // stump
    else if (r < 0.6) at(x, z, Math.PI / 2 + rand(-0.3, 0.3), (B) => B.cyl(0.25, 0.3, rand(3, 6), 6, WOOD, [0, 0.25, 0], [0, 0, Math.PI / 2])); // fallen log, along the verge
    else if (r < 0.8) at(x, z, rot, (B) => B.ball(rand(0.4, 0.9), STONE, [0, 0.2, 0]));                      // rock
    else if (r < 0.9) at(x, z, rot, (B) => wire(B, 2 + Math.floor(rand(0, 3))));
    else at(x, z, rot, cross);
  }
  // An abandoned convoy along the verge.
  for (let i = 0; i < 4; i++) {
    const z = rand(-60, LEVEL_END_Z + 60), rx = roadX(z);
    if (GATE_Z.some((g) => Math.abs(z - g) < 50) || Math.abs(z - MINE_Z) < 50) continue;
    const x = rx + (Math.random() < 0.5 ? -1 : 1) * (halfW(z) - 1.5); // ditched on the verge
    at(x, z, rand(-0.25, 0.25), truck, -0.2);
    col(x, z, 2.6);
    if (Math.random() < 0.4) addFire(x, z, rand(0.6, 1));
  }
}

function addPickup(type, x, z, id) {
  const y = heightAt(x, z);
  const B = new Builder();
  const c = { fuel: 0x4f5a32, batt: 0x2b2b2b, ammo: 0x4f4a2c, med: 0xb8b0a0, charge: 0x565040, kit: 0x7a3b22, cig: 0xc8b890, flare: 0xa84b2a, note: 0xd8d0b8, phone: 0x30301f }[type];
  if (type === 'fuel') jerrycan(B);
  else if (type === 'note') B.box(0.28, 0.02, 0.2, c, [0, 0.06, 0], [0, 0.4, 0], 0);
  else if (type === 'phone') B.box(0.36, 0.22, 0.26, c, [0, 0.11, 0]).box(0.32, 0.06, 0.07, DARK, [0, 0.26, 0]);
  else if (type === 'charge') B.cyl(0.11, 0.11, 0.4, 6, c, [0, 0.2, 0]);
  else if (type === 'flare') B.cyl(0.06, 0.06, 0.34, 5, c, [0, 0.1, 0], [1.4, 0, 0]);
  else if (type !== 'look') B.box(0.34, 0.24, 0.24, c, [0, 0.12, 0]);
  const m = B.build();
  m.position.set(x, y, z);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,230,.9)', 'rgba(255,255,200,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
  glint.position.set(0, type === 'look' ? 0.9 : 0.55, 0); glint.scale.setScalar(type === 'look' ? 0.35 : 0.5);
  m.add(glint);
  G.scene.add(m);
  const p = { id, type, x, y, z, mesh: m, glint, taken: false };
  G.pickups.push(p);
  return p;
}
export { addPickup };

const BLOOD = 0x2b0c0a;
const bloodPool = (B, r) => B.add(new THREE.CircleGeometry(r, 9), BLOOD, [0, 0.03, 0], [-Math.PI / 2, 0, 0], 0.05);

// An A-frame tent: a triangular prism with a vertex up, sitting on its base.
function tent(B, len, r, color, slump = 0) {
  B.add(new THREE.CylinderGeometry(r, r, len, 3), color, [0, r * 0.5 - slump * 0.6, 0], [-Math.PI / 2 + slump * 0.25, 0, Math.PI / 2], 0.1);
  B.cyl(0.04, 0.05, r * 1.6, 5, WOOD, [len / 2 + 0.05, r * 0.75, 0]).cyl(0.04, 0.05, r * 1.6, 5, WOOD, [-len / 2 - 0.05, r * 0.75, 0]);
  B.cyl(0.01, 0.01, 2.2, 3, 0x6b6250, [len / 2 + 0.9, 0.7, 0], [0, 0, 1.0]);
}

// The German camp where it happened. Everything here tells the story of the firefight.
function camp() {
  const z0 = CAMP_Z, rx = roadX(z0);
  // Place a prop at (dx, dz) from the camp centre, turned by rot.
  const put = (dx, dz, rot, fn, dy = 0) => at(rx + dx, z0 + dz, rot, fn, dy);
  const netMat = ps1(new THREE.MeshLambertMaterial({ color: COL.net, side: THREE.DoubleSide, flatShading: true }));
  const net = (dx, dz, w, d, h, rot) => {
    const m = new THREE.Mesh(camoNet(w, d, 0.4), netMat);
    m.position.set(rx + dx, heightAt(rx + dx, z0 + dz) + h, z0 + dz); m.rotation.y = rot;
    G.scene.add(m);
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const c = Math.cos(rot), sn = Math.sin(rot), lx = px * (w / 2 - 0.3), lz = pz * (d / 2 - 0.3);
      put(dx + lx * c + lz * sn, dz - lx * sn + lz * c, 0, (B) => B.cyl(0.05, 0.07, h + 0.1, 5, COL.darkWood, [0, (h + 0.1) / 2, 0]));
    }
  };

  // South gate: wire fence either side of the road, a sentry box, the barrier pole left up.
  put(-10, 26, 0, (B) => fence(B, 11));
  put(10, 26, 0, (B) => fence(B, 11));
  put(-4.2, 26, 0, (B) => barrier(B, 8.5, 0.95));
  put(6, 27.5, Math.PI, sentryBox); col(rx + 6, z0 + 27.5, 0.9);
  // Wire down both flanks, among the first trees.
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) put(sx * 16.5, 18 - k * 11, Math.PI / 2, (B) => fence(B, 10.5));

  // Machine-gun nest just inside the gate, facing the road south. Its crew never left it.
  put(7, 21, Math.PI, (B) => {
    for (let a = 0; a < 8; a++) B.push([Math.cos(a * 0.62 - 0.6) * 1.9, 0, Math.sin(a * 0.62 - 0.6) * 1.9], [0, -(a * 0.62 - 0.6) + Math.PI / 2, 0]).add(new THREE.CylinderGeometry(0.22, 0.22, 0.85, 7).scale(1, 1, 0.6), COL.canvas, [0, 0.16, 0], [0, 0, Math.PI / 2]).add(new THREE.CylinderGeometry(0.22, 0.22, 0.85, 7).scale(1, 1, 0.6), COL.canvas, [0, 0.4, 0], [0, 0.3, Math.PI / 2]).pop();
    B.cyl(0.02, 0.025, 1.2, 6, DARK, [0, 0.62, -1.1], [Math.PI / 2 - 0.1, 0, 0]).box(0.12, 0.14, 0.5, DARK, [0, 0.6, -0.3]);
    B.cyl(0.015, 0.015, 0.5, 4, DARK, [0.15, 0.3, -1.4], [0.4, 0, 0.3]).cyl(0.015, 0.015, 0.5, 4, DARK, [-0.15, 0.3, -1.4], [0.4, 0, -0.3]);
    B.push([0.9, 0, 0.6]); ammoBox(B); B.pop(); B.push([1.1, 0, 0.2], [0, 0.6, 0]); ammoBox(B); B.pop();
    for (let k = 0; k < 14; k++) B.cyl(0.006, 0.006, 0.05, 4, 0x8a7440, [rand(-1, 1), 0.02, rand(-1.2, 0.4)], [Math.PI / 2, rand(0, 3), 0], 0);
  });
  put(6.2, 21.6, 0.4, (B) => { addSoldier(B, 'german', 'side'); bloodPool(B, 0.55); });
  put(8.1, 20.2, 2.6, (B) => { addSoldier(B, 'german', 'back', { helmetOff: true }); bloodPool(B, 0.5); });

  // West: a row of tents, the middle one burning.
  const tents = [[-12, 14, 0.05, false], [-12, 7, 0.1, true], [-12, 0, -0.05, false]];
  for (const [dx, dz, rot, burning] of tents) {
    put(dx, dz, Math.PI / 2 + rot, (B) => tent(B, 4.6, 1.75, burning ? 0x24211c : CANVAS, burning ? 1 : 0));
    col(rx + dx, z0 + dz, 2.2);
    if (burning) { addFire(rx + dx, z0 + dz, 1.5); addFire(rx + dx + 0.8, z0 + dz + 1.5, 0.8); }
  }
  // The command post: a log hut facing the road, its radio mast behind.
  put(-12, -10, -Math.PI / 2, (B) => logHut(B, 5, 4, 2.2)); col(rx - 12, z0 - 10, 3);
  put(-15.2, -12, 0, (B) => radioMast(B, 9));
  put(-8.5, -7.9, 0.2, (B) => { crate(B, 0.7, 0.45, 0.45); });
  put(-8.6, -12.2, -0.6, (B) => { addSoldier(B, 'german', 'side'); bloodPool(B, 0.5); B.push([0.6, 0, -0.8], [0, 1.2, 0]); rifleProp(B); B.pop(); });
  // Watchtower over the tank park.
  put(-14.5, -22, 0.2, (B) => watchtower(B, 5)); col(rx - 14.5, z0 - 22, 1.5);

  // The tank park: earth banks on both sides, a net overhead, the north end open to the road.
  for (const sx of [-1, 1]) put(sx * 4.3, -18, Math.PI / 2, (B) => earthBank(B, 9.5, 1.3, 2.4));
  net(0, -18, 7.5, 10, 4.5, 0);

  // East: the supply dump under a net. The jerrycans were kept here.
  put(12, 4, 0.2, (B) => {
    for (let k = 0; k < 6; k++) { B.push([(k % 3) * 0.66 - 0.66, 0, Math.floor(k / 3) * 0.66 - 0.3]); drum(B, k % 2 ? 0x3f3e2e : 0x3a3a2c); B.pop(); }
    for (let k = 0; k < 3; k++) { B.push([1.6, k > 1 ? 0.55 : 0, -0.4 + (k % 2) * 0.62], [0, rand(-0.1, 0.1), 0]); crate(B); B.pop(); }
    B.box(1.6, 0.06, 0.4, COL.wood, [-0.2, 0.7, 1.2]).box(0.06, 0.7, 0.4, COL.darkWood, [-1, 0.35, 1.2]).box(0.06, 0.7, 0.4, COL.darkWood, [0.6, 0.35, 1.2]);
    for (let k = 0; k < 2; k++) { B.push([-0.6 + k * 0.4, 0.73, 1.2], [0, Math.PI / 2, 0]); jerrycan(B); B.pop(); }
  });
  col(rx + 12, z0 + 4, 2.2);
  net(12, 4, 6, 5.5, 3.2, 0.2);
  // A cargo truck, burnt out.
  put(12.5, 15, 0.3, (B) => cargoTruck(B, true)); col(rx + 12.2, z0 + 14, 1.6); col(rx + 12.9, z0 + 16.4, 1.6);
  addFire(rx + 12.6, z0 + 15.8, 1.2); addFire(rx + 12.2, z0 + 13.3, 0.7);
  // The field kitchen.
  put(11, -8, 0.2, fieldKitchen); col(rx + 11, z0 - 8, 1.5);

  // Fire pit in the middle of camp, logs around it.
  put(-4, 6, 0.3, firePit);
  addFire(rx - 4, z0 + 6, 0.5);

  // Sergeant Hale: face down, shot running for the tank.
  put(1.5, -11, 0.15, (B) => { addSoldier(B, 'american', 'face'); bloodPool(B, 0.7); B.push([0.9, 0, -1.2], [0, 0.4, 0]); rifleProp(B); B.pop(); });
  // The grenade: a crater, two Americans thrown apart, the German who threw it shot down.
  const gx = rx - 6, gz = z0 - 4;
  crater(gx, gz, 2.2, 0.5, false);
  at(gx + 2.2, gz + 1.1, -1.1, (B) => addSoldier(B, 'american', 'sprawl'));
  at(gx - 2.1, gz - 1.3, 2.2, (B) => addSoldier(B, 'american', 'back', { helmetOff: true }));
  at(gx - 4.6, gz - 4, 0.9, (B) => { addSoldier(B, 'german', 'face'); bloodPool(B, 0.6); });
  at(gx + 0.6, gz - 2.2, 0, (B) => {
    for (let k = 0; k < 9; k++) B.add(new THREE.TetrahedronGeometry(rand(0.06, 0.18)), DARK, [rand(-2.4, 2.4), 0.05, rand(-2.4, 2.4)], [rand(0, 3), rand(0, 3), 0]);
    B.push([1.4, 0, 1.6], [0, 2.1, 0]); rifleProp(B); B.pop();
    B.push([-1.8, 0.05, -0.6]); helmetProp(B, false); B.pop();
  });
  // A German shot in the back, running for the trees.
  put(-16, 9, Math.PI / 2, (B) => { addSoldier(B, 'german', 'face'); bloodPool(B, 0.5); });

  // Things to examine. These have no model; the bodies above are what you're looking at.
  addPickup('look', rx + 1.5, z0 - 11, 'look-hale');
  addPickup('look', gx, gz, 'look-grenade');
  addPickup('look', rx + 7, z0 + 21, 'look-nest');
  addPickup('look', rx - 16, z0 + 9, 'look-back');
  // Supplies, all clear of anything solid so they can be reached.
  addPickup('fuel', rx + 9.6, z0 + 1.4, 'camp-fuel');
  addPickup('ammo', rx - 8.5, z0 - 7.4, 'camp-ammo-1');
  addPickup('ammo', rx + 5.4, z0 + 19.3, 'camp-ammo-2');
  addPickup('flare', rx - 8.6, z0 - 10.9, 'camp-flare');
  addPickup('med', rx - 9.4, z0 + 8.6, 'camp-bandage-1');
  addPickup('med', rx + 9, z0 - 5.9, 'camp-bandage-2');
  addPickup('cig', rx - 2.5, z0 + 6.6, 'camp-cig');
}

// Wet ground: wheel ruts down the road, puddles, and water standing in the craters.
function mud(craters) {
  const B = new Builder();
  for (let z = 60; z > LEVEL_END_Z + 6; z -= 2.4) {
    const rx = roadX(z), ahead = roadX(z - 2.4), yaw = Math.atan2(-(ahead - rx), 2.4);
    for (const off of [-1.55, 1.55]) {
      const x = rx + off * Math.cos(yaw);
      const pitch = Math.atan2(heightAt(x, z - 1.2) - heightAt(x, z + 1.2), 2.4);
      B.add(new THREE.PlaneGeometry(0.55, 2.6).rotateX(-Math.PI / 2), 0x110e0b, [x, heightAt(x, z) + 0.05, z], [pitch, yaw, 0], 0.3);
    }
    if (Math.random() < 0.18) {
      const x = rx + rand(-3, 3), r = rand(0.5, 1.5);
      B.add(new THREE.CircleGeometry(r, 9).scale(1, rand(0.5, 0.9), 1), 0x1d2023, [x, heightAt(x, z) + 0.06, z], [-Math.PI / 2, 0, rand(0, 3)], 0.1);
    }
  }
  // The camp ground is trampled to slop.
  for (let k = 0; k < 26; k++) {
    const x = roadX(CAMP_Z) + rand(-14, 14), z = CAMP_Z + rand(-24, 24), r = rand(0.6, 2.2);
    B.add(new THREE.CircleGeometry(r, 10).scale(1, rand(0.4, 0.9), 1), 0x1d2023, [x, heightAt(x, z) + 0.06, z], [-Math.PI / 2, 0, rand(0, 3)], 0.1);
  }
  for (const c of craters) {
    if (c.r < 3) continue;
    B.add(new THREE.CircleGeometry(c.r * 0.55, 12), 0x1a1d20, [c.x, heightAt(c.x, c.z) + c.d * 0.25, c.z], [-Math.PI / 2, 0, 0], 0.05);
  }
  // Matte on purpose: a glossy surface picked up the fires and moon as red and green smears.
  const wet = ps1(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  G.scene.add(B.build(wet));
}

// Where the roadblock's pillbox sits, relative to the middle of the road at GATE_Z[1]. The
// machine gun in level1.js fires from its slit.
export const PILLBOX = { dx: 6.5, dz: -3, slitY: 1.75, gunX: 0.5 };

// Two road gates: felled trees first, then a German roadblock: concrete teeth and a pillbox.
function gates() {
  let z = GATE_Z[0], x = roadX(z);
  const B1 = new Builder();
  B1.push([x, heightAt(x, z), z]);
  for (let i = -3; i <= 3; i++) {
    B1.cyl(0.38, 0.45, 11, 7, 0x2a2118, [i * 4.5, 0.45, rand(-1, 1)], [0, rand(-0.4, 0.4), Math.PI / 2]);
    if (Math.abs(i) < 2) B1.cyl(0.32, 0.38, 9, 7, 0x2a2118, [i * 4.5 + 2, 1.2, rand(-0.6, 0.6)], [0, rand(-0.3, 0.3), Math.PI / 2]);
    B1.cyl(0.05, 0.08, 2.2, 3, 0x2a2118, [i * 4.5 + 1, 1.3, 0.4], [0.6, 0, rand(-0.5, 0.5)]);
  }
  B1.pop();
  const alive1 = B1.build();
  const B1d = new Builder();
  B1d.push([x, heightAt(x, z), z]);
  for (let i = 0; i < 34; i++) B1d.cyl(0.2, 0.3, rand(1, 3), 5, 0x2a2118, [rand(-20, 20), 0.2, rand(-8, 8)], [rand(-0.3, 0.3), rand(0, 3), Math.PI / 2]);
  B1d.pop();
  const dead1 = B1d.build(); dead1.visible = false;
  G.scene.add(alive1, dead1);
  G.gates.push({ idx: 0, name: 'BLOCKADE', x, z, y: heightAt(x, z), r: 40, alive: true, alive3d: alive1, dead3d: dead1 });
  for (let i = -38; i <= 38; i += 6) col(x + i, z, 5, 0);

  z = GATE_Z[1]; x = roadX(z);
  const CONC = 0x77746a, CONC_D = 0x5a5850, SLIT = 0x0a0a09;
  const B2 = new Builder();
  B2.push([x, heightAt(x, z), z]);
  // One row of concrete teeth from the left verge to the pillbox, barbed wire strung in front.
  for (let i = -5; i <= 1; i++) B2.taper(1.6, 1.2, 1.6, 0.35, 0.35, i % 2 ? CONC : CONC_D, [i * 2.6 - 1, 0.6, 0], [0, rand(-0.15, 0.15), 0], 0.05);
  for (let i = -6; i <= 2; i++) {
    B2.push([i * 2.4, 0, 2.6]);
    B2.box(0.08, 1.3, 0.08, WOOD, [0, 0.55, 0], [0, 0, 0.5]).box(0.08, 1.3, 0.08, WOOD, [0, 0.55, 0], [0, 0, -0.5]);
    B2.pop();
  }
  B2.box(2.4 * 8.6, 0.03, 0.03, 0x3a3833, [-4.8, 0.95, 2.6], [0, 0, 0], 0).box(2.4 * 8.6, 0.03, 0.03, 0x3a3833, [-4.8, 0.55, 2.6], [0, 0.01, 0], 0);
  // The pillbox: an octagonal concrete drum with a heavy roof slab and a firing slit facing south.
  B2.push([PILLBOX.dx, 0, PILLBOX.dz]);
  B2.cyl(3.0, 3.25, 2.5, 8, CONC, [0, 1.25, 0], [0, Math.PI / 8, 0], 0.04);
  B2.cyl(3.6, 3.6, 0.55, 8, CONC_D, [0, 2.75, 0], [0, Math.PI / 8, 0], 0.04);
  B2.cyl(3.3, 3.5, 0.3, 8, 0x2e271e, [0, 3.15, 0], [0, Math.PI / 8, 0], 0.08); // earth piled on the roof
  B2.box(2.6, 0.34, 0.3, SLIT, [0, PILLBOX.slitY, 2.86], [0, 0, 0], 0);
  B2.box(2.9, 0.12, 0.5, CONC_D, [0, PILLBOX.slitY + 0.25, 2.95], [0, 0, 0], 0); // the lip over the slit
  // The gun itself, just showing through the slit.
  B2.cyl(0.05, 0.05, 1.0, 5, 0x141414, [PILLBOX.gunX, PILLBOX.slitY, 3.2], [Math.PI / 2, 0, 0], 0);
  B2.cyl(0.08, 0.08, 0.35, 6, 0x141414, [PILLBOX.gunX, PILLBOX.slitY, 3.55], [Math.PI / 2, 0, 0], 0);
  // Sandbags banked against the front, below the slit, and an earth bank around the back.
  B2.push([0, 0, 3.35]); sandbags(B2, 7); B2.pop();
  B2.push([-2.4, 0, 2.2], [0, 0.9, 0]); sandbags(B2, 3); B2.pop();
  B2.push([2.4, 0, 2.2], [0, -0.9, 0]); sandbags(B2, 3); B2.pop();
  B2.taper(8.5, 1.3, 4, 0.7, 0.6, 0x2c251c, [0, 0.55, -3.2]);
  B2.pop();
  B2.pop();
  const alive2 = B2.build();
  // Afterwards: the pillbox split open, its roof slab dropped in, concrete everywhere.
  const B2d = new Builder();
  B2d.push([x, heightAt(x, z), z]);
  B2d.push([PILLBOX.dx, 0, PILLBOX.dz]);
  B2d.cyl(2.9, 3.25, 1.1, 8, CONC_D, [0, 0.55, 0], [0, Math.PI / 8, 0], 0.2);
  B2d.cyl(3.4, 3.4, 0.5, 8, 0x4a4842, [0.4, 1.2, -0.3], [0.35, 0.3, 0.2], 0.15);
  for (let i = 0; i < 8; i++) B2d.box(rand(0.6, 1.6), rand(0.3, 1.2), rand(0.4, 1.0), CONC, [Math.cos(i) * 3.4, 0.4, Math.sin(i) * 3.4], [rand(-0.6, 0.6), rand(0, 3), rand(-0.6, 0.6)]);
  B2d.pop();
  for (let i = 0; i < 26; i++) B2d.box(rand(0.6, 1.8), rand(0.3, 0.9), rand(0.6, 1.8), i % 3 ? 0x4a4944 : CONC, [rand(-16, 14), rand(0, 0.3), rand(-6, 5)], [rand(-0.4, 0.4), rand(0, 3), rand(-0.4, 0.4)]);
  B2d.pop();
  const dead2 = B2d.build(); dead2.visible = false;
  G.scene.add(alive2, dead2);
  G.gates.push({ idx: 1, name: 'ROADBLOCK', x, z, y: heightAt(x, z), r: 42, alive: true, alive3d: alive2, dead3d: dead2 });
  for (let i = -38; i <= 38; i += 6) col(x + i, z, 5, 1);

}

// The end of the road: a mountain rising out of the forest, and a railway-style tunnel bored
// into it. Inside is nothing but dark. Driving into it ends the level.
function mountain() {
  const z0 = TUNNEL_Z, x0 = roadX(z0), y0 = heightAt(x0, z0);
  const ROCKS = [0x3a3935, 0x302f2c, 0x45433d, 0x37352f];
  const CONC = 0x6c6a62, CONC_D = 0x4d4c46;
  const HW = TUNNEL_HALF_W, TH = 6.2; // opening half-width and height
  const B = new Builder();
  B.push([x0, y0, z0]);
  // Tiers of rock stepping up and back into the fog, so it reads as a mountain, not a wall.
  for (let tier = 0; tier < 4; tier++) {
    const back = tier * 16, rise = tier * 13;
    for (let i = -14; i <= 14; i++) {
      const x = i * 8 + rand(-1.5, 1.5);
      if (tier === 0 && Math.abs(x) < HW + 5) continue; // the portal goes here
      const h = 22 + rise + Math.abs(i) * 0.6 + rand(-5, 7);
      // Faceted crags rather than blocks: stretched icosahedra, overlapping.
      B.add(new THREE.IcosahedronGeometry(1, 0).scale(rand(6, 8), h / 2, rand(8, 10)), ROCKS[(i + tier + 14) % 4],
        [x, h / 2 - 5, -10 - back + rand(-2, 2)], [rand(-0.2, 0.2), rand(0, 3), rand(-0.15, 0.15)]);
    }
  }
  // Boulders and scree at the foot of the face.
  for (let i = 0; i < 26; i++) {
    const x = rand(-60, 60);
    if (Math.abs(x) < HW + 3) continue;
    B.add(new THREE.DodecahedronGeometry(rand(0.8, 2.6), 0), ROCKS[i % 4], [x, rand(0, 0.6), rand(-1, 3)], [rand(0, 3), rand(0, 3), 0]);
  }
  // Rock around and above the opening.
  for (const s of [-1, 1]) B.add(new THREE.IcosahedronGeometry(1, 0).scale(4.6, TH + 3, 9), ROCKS[s > 0 ? 0 : 2], [s * (HW + 5.2), TH / 2, -9], [0, s * 0.3, 0]);
  B.add(new THREE.IcosahedronGeometry(1, 0).scale(HW + 10, 10, 10), ROCKS[1], [0, TH + 10.5, -9.5], [0.1, 0.4, 0]);
  // The concrete portal: two piers, a lintel with a cast date, wing walls.
  for (const s of [-1, 1]) {
    B.box(1.4, TH + 0.6, 1.6, CONC, [s * (HW + 0.7), (TH + 0.6) / 2 - 0.3, -0.3]);
    B.box(5, 3.2, 0.9, CONC_D, [s * (HW + 3.6), 1.3, -0.1], [0, s * -0.35, 0]);
  }
  B.box(2 * HW + 3, 1.5, 1.8, CONC, [0, TH + 0.95, -0.3]);
  B.box(2 * HW + 3.6, 0.35, 2.1, CONC_D, [0, TH + 1.85, -0.3]);
  B.box(2.2, 0.5, 0.1, 0x55534c, [0, TH + 0.95, 0.62]); // the date plate, too worn to read
  B.pop();
  const rock = B.build();
  G.scene.add(rock);

  // The bore: an inside-out black box. From outside you see straight into nothing.
  const dark = new THREE.Mesh(new THREE.BoxGeometry(2 * HW, TH, 16), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.BackSide, fog: false }));
  dark.position.set(x0, y0 + TH / 2 + 0.04, z0 - 8.6);
  G.scene.add(dark);
  // A black floor just over the dirt, so moonlight doesn't light the road inside.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * HW, 16), new THREE.MeshBasicMaterial({ color: 0x000000, fog: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(x0, y0 + 0.06, z0 - 8.6);
  G.scene.add(floor);

  // Shells burst on the rock face (but fly on into the dark through the opening).
  for (let x = -70; x <= 70; x += 7) if (Math.abs(x) > HW + 4) col(x0 + x, z0 - 3, 5);
}

// A painted warning board: yellowed wood, a crude skull, ACHTUNG MINEN.
let signTex = null;
function mineSignTexture() {
  if (signTex) return signTex;
  const c = document.createElement('canvas'); c.width = 128; c.height = 96;
  const x = c.getContext('2d');
  x.fillStyle = '#b8ad86'; x.fillRect(0, 0, 128, 96);
  x.fillStyle = 'rgba(60,40,20,0.35)'; for (let i = 0; i < 6; i++) x.fillRect(0, i * 16 + 7, 128, 1); // planks
  x.strokeStyle = '#1c1a16'; x.lineWidth = 4; x.strokeRect(3, 3, 122, 90);
  // Skull.
  x.fillStyle = '#1c1a16';
  x.beginPath(); x.arc(64, 30, 13, 0, Math.PI * 2); x.fill(); x.fillRect(56, 38, 16, 9);
  x.fillStyle = '#b8ad86';
  x.beginPath(); x.arc(59, 29, 3.5, 0, Math.PI * 2); x.arc(69, 29, 3.5, 0, Math.PI * 2); x.fill();
  x.fillRect(59, 42, 2, 5); x.fillRect(63, 42, 2, 5); x.fillRect(67, 42, 2, 5);
  x.fillStyle = '#1c1a16'; x.font = 'bold 17px Arial, sans-serif'; x.textAlign = 'center';
  x.fillText('ACHTUNG!', 64, 68); x.fillText('MINEN', 64, 86);
  signTex = new THREE.CanvasTexture(c); signTex.magFilter = THREE.NearestFilter; signTex.colorSpace = THREE.SRGBColorSpace;
  return signTex;
}
function mineSign(x, z, yaw, lean = 0) {
  const y = heightAt(x, z);
  at(x, z, yaw, (B) => B.box(0.12, 1.9, 0.12, WOOD, [0, 0.9, -0.08], [lean, 0, 0]));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.86), ps1(new THREE.MeshLambertMaterial({ map: mineSignTexture(), side: THREE.DoubleSide })));
  m.position.set(x, y + 1.45, z); m.rotation.set(lean * 0.6, yaw, rand(-0.12, 0.12), 'YXZ');
  G.scene.add(m);
}

// A burnt-out Sherman that found the first mine: nosed into the ditch, turret blown off beside it,
// one track unrolled behind. Built facing -z (north), like the player's tank.
function deadSherman(B) {
  const HULL = 0x2b2a23, BURNT = 0x1b1916, RUSTY = 0x46301f, TRACK = 0x161513;
  B.box(2.6, 0.95, 5.4, BURNT, [0, 0.95, 0]);
  B.taper(2.6, 0.95, 4.0, 0.84, 0.78, HULL, [0, 1.9, 0.25]);
  B.box(2.5, 0.12, 1.7, HULL, [0, 1.6, -2.75], [-0.85, 0, 0]); // the sloped front plate
  B.box(1.3, 0.5, 0.1, RUSTY, [0, 1.95, 2.3]); // engine deck grille
  // The turret ring, open to the sky, scorched black.
  B.cyl(0.85, 0.85, 0.12, 10, 0x0d0c0b, [0, 2.4, -0.3]);
  // Left side: track still on, wheels showing. Right side: bare wheels, the track gone.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) B.cyl(0.36, 0.36, 0.3, 8, s < 0 ? BURNT : RUSTY, [s * 1.25, 0.45, -1.9 + i * 0.76], [0, 0, Math.PI / 2]);
    B.cyl(0.32, 0.32, 0.34, 8, BURNT, [s * 1.25, 0.95, -2.6], [0, 0, Math.PI / 2]); // sprocket
  }
  B.box(0.5, 0.12, 5.6, TRACK, [-1.5, 0.08, 0]).box(0.5, 0.12, 5.2, TRACK, [-1.5, 1.0, 0]);
  B.box(0.5, 0.95, 0.12, TRACK, [-1.5, 0.55, -2.85], [0.4, 0, 0]).box(0.5, 0.95, 0.12, TRACK, [-1.5, 0.55, 2.85], [-0.4, 0, 0]);
  // The turret, upside down in the mud a few metres off, gun still on it.
  B.push([2.4, 0.55, 3.6], [0, 0.9, Math.PI - 0.25]);
  B.cyl(1.0, 1.15, 0.85, 8, HULL, [0, 0, 0]).cyl(0.75, 1.0, 0.25, 8, BURNT, [0, 0.55, 0]);
  B.cyl(0.07, 0.09, 2.3, 6, BURNT, [0, 0, -2.0], [Math.PI / 2, 0, 0]);
  B.pop();
  // The right track, thrown off and lying flat behind.
  for (let i = 0; i < 9; i++) B.box(0.5, 0.06, 0.62, TRACK, [1.9 + Math.sin(i * 0.5) * 0.3, 0.04, 3.4 + i * 0.62], [0, Math.sin(i * 0.7) * 0.15, 0]);
}

// The mine stretch: a warning sign well before it, the crater and the wreck of the last tank
// that came this way, and the mine itself a few metres past them.
function mineSite() {
  const rx = roadX(MINE_Z);
  // First sign: the edge of the road, angled to face the tank coming north.
  mineSign(roadX(MINE_Z + 52) - 4.8, MINE_Z + 52, 0.25, 0.08);
  mineSign(roadX(MINE_Z + 15) + 6.2, MINE_Z + 15, -0.35, -0.12);
  // Scorch and torn-up dirt around the crater.
  const cx = roadX(MINE_Z + 12) + 2.6, cz = MINE_Z + 12;
  at(cx, cz, 0, (B) => {
    B.add(new THREE.CircleGeometry(4.2, 12), 0x14110e, [0, 0.07, 0], [-Math.PI / 2, 0, 0], 0.05);
    for (let i = 0; i < 10; i++) { const a = i * 0.63, r = rand(3.2, 5); B.ball(rand(0.25, 0.5), 0x2a2018, [Math.cos(a) * r, 0.05, Math.sin(a) * r]); }
  }, -0.4);
  // The Sherman slewed off the road into the ditch, still smouldering.
  const wx = rx + 7.6, wz = MINE_Z + 6;
  at(wx, wz, -0.55, (B) => { B.push([0, 0, 0], [0.06, 0, -0.1]); deadSherman(B); B.pop(); }, -0.25);
  col(wx, wz, 3.2);
  addFire(wx - 0.3, wz + 1.2, 0.45);
  // Its crew's spare fuel, still strapped to nothing. Pike points it out once the mine is safe.
  addPickup('fuel', rx + 5.2, MINE_Z - 1.5, 'mine-fuel');
}

export function buildWorld(scene) {
  G.scene = scene;
  const craters = [];
  for (let i = 0; i < 70; i++) {
    // The shelling was heaviest around the camp.
    const z = i < 30 ? CAMP_Z + rand(-45, 45) : rand(40, LEVEL_END_Z), rx = roadX(z), w = halfW(z);
    const x = rx + rand(-w, w);
    const onRoad = Math.abs(x - rx) < 10;
    if (onRoad && Math.abs(z - MINE_Z) < 30) continue;
    craters.push({ x, z, r: onRoad ? rand(2, 4) : rand(4, 9), d: onRoad ? rand(0.2, 0.5) : rand(0.6, 2) });
  }
  // The hole the last mine left, where the Sherman in the ditch found it.
  craters.push({ x: roadX(MINE_Z + 12) + 2.6, z: MINE_Z + 12, r: 3.4, d: 0.9 });
  scene.add(buildTerrain(craters));
  camp();
  mud(craters);
  scatter();
  buildForest(scene);
  gates();
  mineSite();
  mountain();
  for (const B of chunks.values()) scene.add(B.build());
}

// Moves the single fire light to the nearest fire, and flickers all of them.
export function updateFires(dt, px, pz) {
  let best = null, bd = 1e9;
  for (const f of fires) {
    const d = (f.x - px) ** 2 + (f.z - pz) ** 2;
    if (d < bd) { bd = d; best = f; }
    if (d < 90000) {
      f.s.scale.setScalar((3.4 + Math.sin(G.t * 11 + f.x) * 0.5 + Math.sin(G.t * 23 + f.z) * 0.3) * f.big);
      if (Math.random() < dt * 2) Fx.smoke(f, 1, 1.6 * f.big);
    }
  }
  const L = Fx.lights.fire;
  if (best) {
    L.position.set(best.x, best.y + 2, best.z);
    L.intensity = (55 + Math.sin(G.t * 13) * 12) * best.big;
  }
}

export const ITEM_NAMES = { fuel: 'JERRYCAN', batt: 'BATTERY', ammo: 'PISTOL ROUNDS', med: 'BANDAGES', look: 'LOOK CLOSER', charge: 'CLOSE-DEFENSE CHARGE', kit: 'TOOLKIT', cig: 'CIGARETTES', flare: 'SIGNAL FLARE', note: 'LETTER', phone: 'FIELD PHONE' };
