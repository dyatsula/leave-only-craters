// Static battlefield: props, points of interest, gates, trees and pickups.
import * as THREE from 'three';
import { G, GATE_Z, CHURCH_Z, rand } from '../core/state.js';
import { Builder, solid, glowTexture } from '../gfx/lowpoly.js';
import { buildTerrain, heightAt, roadX, halfW } from './terrain.js';
import { Fx } from '../gfx/fx.js';

const MUD = 0x3b3226, STEEL = 0x34362e, RUST = 0x4a2f1e, OLIVE = 0x3a4028, WOOD = 0x2c231a, STONE = 0x55544f, CANVAS = 0x565040, BONE = 0x8a8676, DARK = 0x1a1815;
const CHUNK = 320;
const chunks = new Map();
const b = (z) => {
  const k = Math.floor(z / CHUNK);
  if (!chunks.has(k)) chunks.set(k, new Builder());
  return chunks.get(k);
};

export const fires = [];
let trees, treeData = [];
const col = (x, z, r, gate = -1) => G.colliders.push({ x, z, r, gate });
const dummy = new THREE.Object3D();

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
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) B.box(0.9, 0.3, 0.45, CANVAS, [i * 0.92 - n * 0.46 + (k ? 0.4 : 0), 0.15 + k * 0.3, 0], [0, rand(-0.1, 0.1), 0]);
}
function body(B, c = OLIVE) {
  const r = rand(-0.4, 0.4);
  B.push([0, 0.15, 0], [0, rand(0, 6.28), 0]);
  B.box(0.5, 0.26, 0.9, c, [0, 0, 0], [0, r, 0]).ball(0.17, BONE, [0, 0, -0.62]);
  B.box(0.14, 0.14, 0.78, c, [0.34, 0, 0.75], [0, 0.3, 0]).box(0.14, 0.14, 0.78, c, [-0.28, 0, 0.8], [0, -0.2, 0]);
  B.box(0.12, 0.12, 0.7, c, [0.5, 0, -0.5], [0, 1.1, 0]).box(0.12, 0.12, 0.7, c, [-0.42, 0, -0.1], [0, -0.7, 0]);
  B.pop();
}
function wreckTank(B, rust = RUST) {
  B.box(5.6, 1.1, 3, rust, [0, 1, 0]).box(5.2, 0.8, 0.5, DARK, [0, 0.5, 1.45]).box(5.2, 0.8, 0.5, DARK, [0, 0.5, -1.45]);
  B.taper(3, 1, 2.4, 0.75, 0.8, rust, [0.3, 2, 0], [0, 0, 0.05]);
  B.cyl(0.08, 0.1, 3.6, 5, DARK, [-2.2, 2.2, 0.2], [0.05, 0.1, 1.45]);
}
function truck(B) {
  B.box(4.2, 0.4, 1.9, RUST, [0, 0.8, 0]).box(1.4, 1.1, 1.8, OLIVE, [-1.4, 1.5, 0], [0, 0, 0.05]).box(2.6, 0.9, 1.9, CANVAS, [0.8, 1.45, 0], [0.04, 0, -0.06]);
  [[-1.4, 1], [-1.4, -1], [1.2, 1], [1.2, -1]].forEach(([x, z]) => B.cyl(0.45, 0.45, 0.3, 7, DARK, [x, 0.42, z], [Math.PI / 2, 0, 0]));
}
function wall(B, w, h, d = 0.6, c = STONE) {
  const seg = Math.max(2, Math.floor(w / 1.6));
  for (let i = 0; i < seg; i++) {
    const hh = h * rand(0.35, 1);
    B.box(w / seg + 0.02, hh, d, c, [i * (w / seg) - w / 2 + w / seg / 2, hh / 2, 0]);
  }
}

function addFire(x, z, big = 1) {
  const y = heightAt(x, z) + 0.8;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,220,130,1)', 'rgba(255,60,0,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.set(x, y, z); s.scale.setScalar(3 * big);
  G.scene.add(s);
  fires.push({ x, y, z, s, big });
}

function scatter() {
  for (let z = 40; z > -1400; z -= 8) {
    if (Math.random() < 0.55) {
      const w = halfW(z), rx = roadX(z);
      const x = rx + (Math.random() < 0.5 ? -1 : 1) * rand(10, w + 6);
      const r = Math.random();
      const rot = rand(0, 6.28);
      if (r < 0.28) at(x, z, rot, (B) => wire(B, 3 + Math.floor(rand(0, 4))));
      else if (r < 0.46) at(x, z, rot, (B) => body(B));
      else if (r < 0.58) at(x, z, rot, cross);
      else if (r < 0.7) at(x, z, rot, (B) => sandbags(B, 4));
      else if (r < 0.8) at(x, z, rot, (B) => B.box(1, 0.7, 0.7, DARK, [0, 0.3, 0], [rand(-0.3, 0.3), 0, rand(-0.3, 0.3)]));
      else if (r < 0.9) at(x, z, rot, (B) => { B.cyl(0.2, 0.3, rand(0.5, 1.4), 5, WOOD, [0, 0.4, 0]); });
      else at(x, z, rot, (B) => B.box(2.2, 0.08, 1.2, RUST, [0, 0.2, 0], [0.2, 0, 0.3]));
    }
  }
  // Big wrecks that double as hiding spots and, later, make the Still Dog believable.
  for (let i = 0; i < 26; i++) {
    const z = rand(30, -1380), rx = roadX(z), w = halfW(z);
    const x = rx + (Math.random() < 0.5 ? -1 : 1) * rand(16, Math.max(18, w - 6));
    const rot = rand(0, 6.28);
    const isTank = Math.random() < 0.55;
    at(x, z, rot, isTank ? (B) => wreckTank(B) : truck, -0.2);
    col(x, z, isTank ? 3.2 : 2.6);
    if (Math.random() < 0.4) addFire(x + rand(-1, 1), z + rand(-1, 1), rand(0.7, 1.4));
  }
}

function buildTrees() {
  const B = new Builder();
  B.cyl(0.1, 0.28, 8, 5, 0x1d1813, [0, 4, 0]);
  B.cyl(0.03, 0.08, 2.4, 3, 0x1d1813, [0.7, 5.4, 0], [0, 0, -1]);
  B.cyl(0.02, 0.06, 1.9, 3, 0x1d1813, [-0.5, 6.6, 0.2], [0.3, 0, 0.9]);
  B.cyl(0.02, 0.05, 1.5, 3, 0x1d1813, [0.1, 7, -0.5], [-0.9, 0, 0]);
  const proto = B.build();
  const list = [];
  for (let i = 0; i < 260; i++) {
    const z = rand(55, -1395), w = halfW(z), rx = roadX(z);
    const x = rx + (Math.random() < 0.5 ? -1 : 1) * rand(13, w + 34);
    list.push({ x, z, s: rand(0.7, 1.6), y: rand(0, 6.28), fell: 0, tilt: rand(0, 0.25), felled: false });
  }
  trees = new THREE.InstancedMesh(proto.geometry, proto.material, list.length);
  trees.frustumCulled = false;
  treeData = list;
  list.forEach((_, i) => placeTree(i));
  G.scene.add(trees);
}

function placeTree(i) {
  const t = treeData[i];
  dummy.position.set(t.x, heightAt(t.x, t.z) - 0.2, t.z);
  dummy.rotation.set(t.tilt + t.fell, t.y, 0, 'YXZ');
  dummy.scale.set(t.s, t.felled ? t.s * 0.8 : t.s, t.s);
  dummy.updateMatrix();
  trees.setMatrixAt(i, dummy.matrix);
  trees.instanceMatrix.needsUpdate = true;
}

// Flatten trees the tank drives into, and any within a blast.
export function fellTreesNear(x, z, r, cb) {
  for (let i = 0; i < treeData.length; i++) {
    const t = treeData[i];
    if (t.felled) continue;
    if (Math.hypot(t.x - x, t.z - z) < r) { t.felled = true; t.fell = 1.45; placeTree(i); cb?.(); }
  }
}

function addPickup(type, x, z, id) {
  const y = heightAt(x, z);
  const B = new Builder();
  const c = { fuel: 0x4f5a32, batt: 0x2b2b2b, ammo: 0x4f4a2c, med: 0xb8b0a0, charge: 0x565040, kit: 0x7a3b22, cig: 0xc8b890, flare: 0xa84b2a, note: 0xd8d0b8, phone: 0x30301f }[type];
  if (type === 'fuel') B.box(0.42, 0.6, 0.24, c, [0, 0.3, 0]).box(0.12, 0.07, 0.07, DARK, [0.1, 0.63, 0]);
  else if (type === 'note') B.box(0.28, 0.02, 0.2, c, [0, 0.06, 0], [0, 0.4, 0], 0);
  else if (type === 'phone') B.box(0.36, 0.22, 0.26, c, [0, 0.11, 0]).box(0.32, 0.06, 0.07, DARK, [0, 0.26, 0]);
  else if (type === 'charge') B.cyl(0.11, 0.11, 0.4, 6, c, [0, 0.2, 0]);
  else if (type === 'flare') B.cyl(0.06, 0.06, 0.34, 5, c, [0, 0.1, 0], [1.4, 0, 0]);
  else B.box(0.34, 0.24, 0.24, c, [0, 0.12, 0]);
  const m = B.build();
  m.position.set(x, y, z);
  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,230,.9)', 'rgba(255,255,200,0)'), blending: THREE.AdditiveBlending, depthWrite: false }));
  glint.position.set(0, 0.55, 0); glint.scale.setScalar(0.5);
  m.add(glint);
  G.scene.add(m);
  const p = { id, type, x, y, z, mesh: m, glint, taken: false };
  G.pickups.push(p);
  return p;
}
export { addPickup };

function aidStation() {
  const z = -150, x = roadX(z) + 26;
  at(x, z, 0.4, (B) => {
    B.taper(8, 3, 5, 0.1, 1, CANVAS, [0, 1.5, 0]);
    B.box(1, 0.02, 0.6, 0x8a2020, [0, 3.03, 0], [0, 0, 0], 0).box(0.3, 0.02, 1.2, 0x8a2020, [0, 3.03, 0], [0, 0, 0], 0);
    for (let i = 0; i < 3; i++) { B.box(0.7, 0.4, 1.9, WOOD, [-2.4 + i * 2.2, 0.3, 0.2]); B.push([-2.4 + i * 2.2, 0.5, 0.2]); body(B, 0x6c6858); B.pop(); }
  });
  col(x, z, 3.2);
  addFire(x - 7, z + 4, 0.8);
  addPickup('fuel', x - 3.2, z + 5.4, 'a-fuel');
  addPickup('med', x + 2.6, z + 4.2, 'a-med');
  addPickup('note', x - 1.2, z + 4.3, 'note-1');
}

function plane() {
  const z = -300, x = roadX(z) - 42;
  at(x, z, 1, (B) => {
    B.cyl(1.6, 1.4, 12, 8, 0x3f4231, [0, 1.3, 0], [Math.PI / 2, 0, 0.15]);
    B.cyl(0.4, 1.6, 3, 8, 0x3f4231, [0, 1.7, -7], [Math.PI / 2 - 0.1, 0, 0]);
    B.box(11, 0.25, 2.8, 0x3f4231, [-5.8, 0.5, 1], [0, 0.1, 0.1]);
    B.box(4, 0.25, 2.6, 0x3f4231, [6, 1, 1.4], [0.1, -0.4, -0.3]);
    B.box(0.2, 3, 1.8, 0x3f4231, [0.2, 3.4, -6.4], [0, 0, 0.3]);
    B.cyl(0.8, 0.8, 1.8, 7, DARK, [-4.2, 0.7, 0.4], [Math.PI / 2, 0, 0]);
  });
  col(x, z, 4); col(x + 5, z + 3, 3); col(x - 4, z - 3, 3);
  addFire(x + 3, z - 3, 1.5);
  addPickup('charge', x + 5, z + 6, 'p-charge');
  addPickup('ammo', x + 3.5, z + 6.4, 'p-ammo');
  addPickup('flare', x + 6.5, z + 4.5, 'p-flare');
  addPickup('note', x + 2, z + 5.3, 'note-2');
}

function farmhouse() {
  const z = -540, x = roadX(z) + 34;
  at(x, z, -0.3, (B) => {
    B.push([0, 0, -4]); wall(B, 11, 5); B.pop();
    B.push([-5.4, 0, 0], [0, Math.PI / 2, 0]); wall(B, 8, 4.4); B.pop();
    B.push([5.4, 0, 0], [0, Math.PI / 2, 0]); wall(B, 8, 2.4); B.pop();
    for (let i = 0; i < 5; i++) B.box(0.16, 0.16, 6, WOOD, [-4 + i * 2, 4.2 - i * 0.4, -1], [0.75, 0, 0]);
    B.box(1.6, 0.8, 0.9, WOOD, [-2, 0.4, -2.2]);
  });
  col(x - 1, z - 3.8, 6);
  addPickup('phone', x - 1.8, z - 1.7, 'phone-1').y += 0.8;
  G.pickups.at(-1).mesh.position.y += 0.8;
  addPickup('batt', x + 2.2, z - 0.6, 'f-batt');
  addPickup('ammo', x - 3.6, z + 1.4, 'f-ammo');
  addFire(x + 3, z + 3, 0.8);
}

function trench() {
  const z = -690, rx = roadX(z);
  for (let i = -5; i < 6; i++) {
    if (Math.abs(i) < 2) continue;
    at(rx + i * 8, z, 0, (B) => { B.box(8, 0.8, 0.5, WOOD, [0, 0.35, 2.2], [0.2, 0, 0]); sandbags(B, 8); });
  }
  const x = rx - 20;
  for (let i = 0; i < 5; i++) at(x + i * 1.6 - 3, z - 3, 0, (B) => body(B, OLIVE));
  addPickup('note', x, z - 2.2, 'note-3');
  addPickup('fuel', x + 5.5, z - 2.6, 't-fuel');
  addPickup('kit', x + 9, z - 3.4, 't-kit');
  addPickup('med', x - 6, z - 2.8, 't-med');
}

function graveyard() {
  const z = -1040, x = roadX(z) - 34;
  at(x, z, 0.2, (B) => {
    for (let i = 0; i < 5; i++) {
      B.box(1.1, 0.1, 2.3, DARK, [-5 + i * 2.5, 0.05, 2]);
      B.box(0.8, 1.2, 0.14, STONE, [-5 + i * 2.5, 0.6, 0.5]);
    }
    for (let i = 0; i < 15; i++) B.push([rand(-12, 12), 0, rand(-10, -2)], [0, rand(-0.3, 0.3), 0]).box(0.6, 0.9, 0.14, STONE, [0, 0.4, 0], [rand(-0.15, 0.15), 0, rand(-0.15, 0.15)]).pop();
    B.push([0, 0, 6]); wall(B, 24, 1.2, 0.5); B.pop();
  });
  addPickup('note', x, z + 2.2, 'note-4');
  addPickup('charge', x + 4, z + 3.2, 'g-charge');
  addPickup('fuel', x - 5, z + 3.4, 'g-fuel');
  addPickup('cig', x + 1.5, z + 3.8, 'g-cig');
}

function fieldKitchen() {
  const z = -1150, x = roadX(z) + 30;
  at(x, z, 2.4, (B) => { truck(B); B.cyl(0.5, 0.5, 1, 7, STEEL, [1, 2.2, 0]); B.box(1.8, 0.8, 0.8, WOOD, [3.4, 0.4, 1.2]); });
  col(x, z, 3);
  addFire(x + 3, z, 0.8);
  addPickup('kit', x + 3.4, z + 2.8, 'k-kit');
  addPickup('ammo', x + 4.6, z + 2.2, 'k-ammo');
  addPickup('med', x + 2, z + 3.4, 'k-med');
}

function startArea() {
  const rx = roadX(0);
  at(rx + 9, 6, 0.9, truck);
  col(rx + 9, 6, 2.4);
  addFire(rx + 9, 7, 1.4);
  for (let i = 0; i < 3; i++) at(rx + rand(-12, 12), rand(-14, 16), 0, (B) => body(B));
  addPickup('cig', rx + 7, 2, 's-cig');
}

function gates() {
  // Gate 1: roadblock across the Kessel Bridge choke.
  let z = GATE_Z[0], x = roadX(z);
  const B1 = new Builder();
  B1.push([x, heightAt(x, z), z]);
  for (let i = -5; i <= 5; i++) {
    B1.taper(2.2, 2.1, 2.2, 0.35, 0.35, 0x6a685f, [i * 3.6, 1, 0], [0, rand(-0.2, 0.2), 0]);
    B1.taper(2.2, 1.9, 2.2, 0.35, 0.35, 0x6a685f, [i * 3.6 + 1.8, 0.9, 3.4], [0, rand(-0.2, 0.2), 0]);
  }
  B1.push([-5, 1.7, -2], [0, 0.4, 0.08]); truck(B1); B1.pop();
  B1.push([7, 1.7, -2], [0, -0.3, -0.06]); wreckTank(B1); B1.pop();
  B1.pop();
  const alive1 = B1.build();
  const B1d = new Builder();
  B1d.push([x, heightAt(x, z), z]);
  for (let i = 0; i < 40; i++) B1d.box(rand(0.8, 2.4), rand(0.3, 0.9), rand(0.8, 2.4), 0x4a4944, [rand(-22, 22), rand(0, 0.4), rand(-7, 7)], [rand(-0.4, 0.4), rand(0, 3), rand(-0.4, 0.4)]);
  B1d.pop();
  const dead1 = B1d.build(); dead1.visible = false;
  G.scene.add(alive1, dead1);
  G.gates.push({ idx: 0, name: 'ROADBLOCK', x, z, y: heightAt(x, z), r: 44, alive: true, alive3d: alive1, dead3d: dead1 });
  for (let i = -44; i <= 44; i += 7) col(x + i, z, 6, 0);
  addFire(x - 8, z + 8, 1.6); addFire(x + 9, z + 7, 1.3);

  // Gate 2: concrete pillbox and wall.
  z = GATE_Z[1]; x = roadX(z);
  const B2 = new Builder();
  B2.push([x, heightAt(x, z), z]);
  B2.taper(13, 4.6, 10, 0.8, 0.8, 0x56554e, [0, 2.2, 0]);
  B2.box(5, 0.5, 0.5, 0x0a0a0a, [0, 3, 4.1], [0, 0, 0], 0);
  B2.cyl(0.08, 0.1, 1.2, 5, DARK, [0.4, 3, 4.5], [Math.PI / 2, 0, 0]);
  for (let i = -5; i <= 5; i++) { if (Math.abs(i) < 1) continue; B2.taper(5.6, 2.8, 2.2, 0.8, 0.5, 0x56554e, [i * 6.2, 1.3, 0]); }
  B2.pop();
  const alive2 = B2.build();
  const B2d = new Builder();
  B2d.push([x, heightAt(x, z), z]);
  B2d.box(9, 1, 7, 0x302f2b, [0, 0.5, 0], [0.1, 0, 0.1]);
  for (let i = 0; i < 40; i++) B2d.box(rand(0.8, 3), rand(0.3, 1.1), rand(0.8, 3), 0x4a4944, [rand(-26, 26), rand(0, 0.5), rand(-8, 8)], [rand(-0.5, 0.5), rand(0, 3), rand(-0.5, 0.5)]);
  B2d.pop();
  const dead2 = B2d.build(); dead2.visible = false;
  G.scene.add(alive2, dead2);
  G.gates.push({ idx: 1, name: 'PILLBOX', x, z, y: heightAt(x, z), r: 42, alive: true, alive3d: alive2, dead3d: dead2 });
  for (let i = -40; i <= 40; i += 7) col(x + i, z, 6, 1);
  addFire(x - 15, z + 6, 1.2);
}

function church() {
  const z = CHURCH_Z, x = roadX(z);
  at(x, z, 0.05, (B) => {
    B.push([0, 0, 10]); wall(B, 15, 9, 0.9, 0x4c4b47); B.pop();
    B.push([0, 0, -13]); wall(B, 15, 8, 0.9, 0x4c4b47); B.pop();
    B.push([-7.5, 0, -1.5], [0, Math.PI / 2, 0]); wall(B, 24, 9, 0.9, 0x4c4b47); B.pop();
    B.push([7.5, 0, -1.5], [0, Math.PI / 2, 0]); wall(B, 24, 6, 0.9, 0x4c4b47); B.pop();
    B.box(6, 22, 6, 0x4c4b47, [-4.5, 11, 12]).taper(6.3, 8, 6.3, 0.08, 0.08, 0x2b2a28, [-4.5, 26, 12]);
    B.box(0.5, 3, 0.2, 0x2b2a28, [-4.5, 31, 12]).box(1.8, 0.4, 0.2, 0x2b2a28, [-4.5, 31.6, 12]);
  });
  col(x - 4.5, z + 12, 5); col(x, z - 12, 7); col(x, z + 10, 7); col(x - 8, z, 7); col(x + 8, z, 7);
  addFire(x + 11, z + 15, 1.4); addFire(x - 13, z + 17, 1.2);
}

export function buildWorld(scene) {
  G.scene = scene;
  const craters = [];
  for (let i = 0; i < 190; i++) {
    const z = rand(55, -1395), rx = roadX(z), w = halfW(z);
    const x = rx + rand(-w, w);
    const onRoad = Math.abs(x - rx) < 10;
    craters.push({ x, z, r: onRoad ? rand(3, 5) : rand(5, 13), d: onRoad ? rand(0.3, 0.7) : rand(0.8, 2.6) });
  }
  scene.add(buildTerrain(craters));
  scatter();
  buildTrees();
  startArea(); aidStation(); plane(); farmhouse(); trench(); graveyard(); fieldKitchen();
  gates(); church();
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

export const ITEM_NAMES = { fuel: 'JERRYCAN', batt: 'BATTERY', ammo: 'PISTOL ROUNDS', med: 'MEDICAL KIT', charge: 'CLOSE-DEFENSE CHARGE', kit: 'TOOLKIT', cig: 'CIGARETTES', flare: 'SIGNAL FLARE', note: 'LETTER', phone: 'FIELD PHONE' };
