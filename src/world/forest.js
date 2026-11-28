// The forest: a wall of pines on both sides of the road, thickest at the edge, with undergrowth.
// Instanced in chunks along the road so only what's near the camera is drawn.
import * as THREE from 'three';
import { CAMP_Z, TUNNEL_Z, rand } from '../core/state.js';
import { Builder } from '../gfx/lowpoly.js';
import { heightAt, roadX, halfW } from './terrain.js';

const CHUNK = 60;
const dummy = new THREE.Object3D();
const chunks = new Map(); // key -> { meshes: [{ mesh, items }] }

// Living pines are dark and dull; dead ones have gone rust-brown and lost most of their needles.
function pine(tall, dead) {
  const B = new Builder();
  const h = tall ? 11 : 7.5;
  B.cyl(0.12, 0.26, h * (dead ? 0.85 : 0.45), 6, dead ? 0x2b2219 : 0x241b14, [0, h * (dead ? 0.42 : 0.22), 0]);
  if (dead) {
    // Thin, crooked clumps of brown needles hanging on, and bare branches between them.
    for (let i = 0; i < 4; i++) {
      const f = i / 4;
      B.add(new THREE.ConeGeometry(1.1 * (1 - f * 0.6), h * 0.17, 5), i % 2 ? 0x3a2b1e : 0x30271c, [rand(-0.15, 0.15), h * (0.3 + f * 0.55), rand(-0.15, 0.15)], [rand(-0.3, 0.3), i * 1.3, rand(-0.3, 0.3)], 0.25);
    }
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + rand(0, 0.6), y = h * rand(0.25, 0.7);
      B.cyl(0.015, 0.04, 1.4, 3, 0x2b2219, [Math.cos(a) * 0.5, y, Math.sin(a) * 0.5], [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2]);
    }
    return B.build();
  }
  const tiers = tall ? 5 : 4;
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers;
    const r = (tall ? 2.2 : 1.9) * (1 - f * 0.72), y = h * (0.3 + f * 0.6);
    B.add(new THREE.ConeGeometry(r, h * 0.3, 7), i % 2 ? 0x161d15 : 0x1a2118, [0, y, 0], [0, i * 0.7, 0], 0.22);
  }
  return B.build();
}
// Bare and stripped, branches broken off.
function snag() {
  const B = new Builder();
  B.cyl(0.07, 0.22, 8, 5, 0x231c16, [0, 4, 0]);
  B.cyl(0.03, 0.07, 2.2, 4, 0x231c16, [0.6, 4.6, 0], [0, 0, -1]);
  B.cyl(0.02, 0.06, 1.6, 4, 0x231c16, [-0.45, 5.6, 0.2], [0.3, 0, 0.9]);
  B.cyl(0.02, 0.05, 1.2, 4, 0x231c16, [0.1, 6.6, -0.4], [-0.9, 0, 0]);
  B.cyl(0.015, 0.04, 0.9, 3, 0x231c16, [-0.3, 3.2, -0.3], [-0.7, 0, 0.6]);
  return B.build();
}
// Snapped off by shellfire: a jagged stump, its top lying beside it.
function broken() {
  const B = new Builder();
  B.cyl(0.18, 0.26, 2.6, 6, 0x2a2018, [0, 1.3, 0]);
  for (let k = 0; k < 4; k++) B.add(new THREE.ConeGeometry(0.07, 0.6, 3), 0x5a4a36, [Math.cos(k * 1.6) * 0.1, 2.85, Math.sin(k * 1.6) * 0.1], [0, 0, (k - 1.5) * 0.25]);
  B.cyl(0.1, 0.18, 4.5, 5, 0x2a2018, [1.6, 0.25, 0.6], [0.2, 0.4, Math.PI / 2 - 0.1]);
  return B.build();
}
function bush() {
  const B = new Builder();
  B.add(new THREE.IcosahedronGeometry(0.8, 1).scale(1.2, 0.55, 1), 0x2a2419, [0, 0.3, 0], [0, 0, 0], 0.25);
  B.add(new THREE.IcosahedronGeometry(0.5, 1), 0x1e2219, [0.6, 0.4, 0.2], [0, 0, 0], 0.25);
  return B.build();
}

function chunkOf(z) {
  const k = Math.floor(z / CHUNK);
  if (!chunks.has(k)) chunks.set(k, { lists: [[], [], [], [], [], []] });
  return chunks.get(k);
}

export function buildForest(scene) {
  const protos = [pine(true, false), pine(false, false), snag(), bush(), pine(true, true), broken()];
  // Rows every few metres, spaced so you can see a long way between the trunks.
  // Behind the camp the forest closes across the road; at the far end it runs up to the mountain.
  for (let z = 120; z > TUNNEL_Z + 2; z -= 3) {
    const rx = roadX(z), w = z > 68 ? 0 : Math.max(halfW(z), z < TUNNEL_Z + 30 ? 6 : 0);
    const inCamp = Math.abs(z - CAMP_Z) < 34;
    for (const side of [-1, 1]) {
      let d = w + rand(0.5, 2);
      while (d < w + 95) {
        const x = rx + side * d, zz = z + rand(-0.9, 0.9);
        // Shelling tore up the verges: near the road it's mostly dead, snapped and stripped trees.
        const r = Math.random(), verge = d - w < 7;
        const kind = verge
          ? (r < 0.1 ? 0 : r < 0.18 ? 1 : r < 0.42 ? 4 : r < 0.75 ? 2 : 5)
          : (r < 0.3 ? 0 : r < 0.5 ? 1 : r < 0.68 ? 4 : r < 0.88 ? 2 : 5);
        chunkOf(zz).lists[kind].push({ x, z: zz, s: rand(0.75, 1.3), y: rand(0, 6.28), tilt: rand(-0.06, 0.06), felled: false });
        d += rand(3.2, 5.5) + (d - w) * 0.05;
      }
      // Undergrowth crowding the road edge.
      if (!inCamp && w > 0 && Math.random() < 0.5) chunkOf(z).lists[3].push({ x: rx + side * (w + rand(-1.5, 2)), z, s: rand(0.7, 1.4), y: rand(0, 6.28), tilt: 0, felled: false, bush: true });
    }
  }
  for (const c of chunks.values()) {
    c.meshes = c.lists.map((items, kind) => {
      if (!items.length) return null;
      const m = new THREE.InstancedMesh(protos[kind].geometry, protos[kind].material, items.length);
      items.forEach((t, i) => place(m, t, i));
      m.computeBoundingSphere();
      scene.add(m);
      return { mesh: m, items };
    }).filter(Boolean);
  }
}

function place(mesh, t, i) {
  dummy.position.set(t.x, heightAt(t.x, t.z) - 0.25, t.z);
  dummy.rotation.set(t.felled ? 1.45 : t.tilt, t.y, t.felled ? 0 : t.tilt, 'YXZ');
  dummy.scale.setScalar(t.felled && t.bush ? 0.01 : t.s);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
  mesh.instanceMatrix.needsUpdate = true;
}

// Knocks over anything the tank drives into or a blast reaches.
export function fellTreesNear(x, z, r, cb) {
  for (let k = Math.floor((z - r) / CHUNK); k <= Math.floor((z + r) / CHUNK); k++) {
    const c = chunks.get(k);
    if (!c) continue;
    for (const { mesh, items } of c.meshes) {
      items.forEach((t, i) => {
        if (t.felled || Math.hypot(t.x - x, t.z - z) >= r) return;
        t.felled = true; place(mesh, t, i); cb?.();
      });
    }
  }
}

export const forestCount = () => [...chunks.values()].reduce((a, c) => a + c.lists.reduce((b, l) => b + l.length, 0), 0);
