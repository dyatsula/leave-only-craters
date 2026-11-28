// Props for the camp and the road, each built into a Builder at its current transform.
// Local space: +y up, the prop's front faces -z.
import * as THREE from 'three';
import { rand } from '../core/state.js';

export const COL = {
  wood: 0x3b2b1d, darkWood: 0x2a1e15, log: 0x3a2c20, canvas: 0x4f4a38, olive: 0x3d4130, grey: 0x4a4c45,
  steel: 0x2b2c29, rust: 0x4a2f1e, dark: 0x161411, earth: 0x2e261c, net: 0x2a3222, can: 0x434832,
};

// The German fuel can: pressed steel body with the X stamped in its sides, three handles, a spout.
export function jerrycan(B, color = COL.can) {
  B.box(0.16, 0.46, 0.34, color, [0, 0.23, 0], [0, 0, 0], 0.05);
  for (const s of [-1, 1]) {
    B.box(0.012, 0.42, 0.04, color, [s * 0.085, 0.23, 0], [0.62, 0, 0], 0.05);
    B.box(0.012, 0.42, 0.04, color, [s * 0.085, 0.23, 0], [-0.62, 0, 0], 0.05);
  }
  for (const z of [-0.08, 0, 0.08]) B.box(0.03, 0.05, 0.02, color, [0, 0.49, z]).box(0.03, 0.02, 0.03, color, [0, 0.515, z]);
  B.cyl(0.03, 0.03, 0.05, 8, COL.steel, [0, 0.5, -0.13], [0.5, 0, 0]);
}

export function drum(B, color = 0x3f3e2e) {
  B.cyl(0.29, 0.29, 0.88, 12, color, [0, 0.44, 0]);
  for (const y of [0.22, 0.66]) B.cyl(0.3, 0.3, 0.035, 12, COL.steel, [0, y, 0]);
  B.cyl(0.04, 0.04, 0.03, 6, COL.steel, [0.12, 0.89, 0]);
}

export function crate(B, w = 0.8, h = 0.55, d = 0.55, color = COL.wood) {
  B.box(w, h, d, color, [0, h / 2, 0], [0, 0, 0], 0.15);
  for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) B.box(0.06, h + 0.01, d + 0.01, COL.darkWood, [x, h / 2, 0]);
  B.box(w + 0.01, 0.05, d + 0.01, COL.darkWood, [0, h / 2, 0]);
}

export function ammoBox(B) {
  B.box(0.26, 0.15, 0.14, 0x3a3e2d, [0, 0.075, 0]).box(0.08, 0.02, 0.04, COL.steel, [0, 0.16, 0]);
}

export function rifleProp(B) {
  B.taper(0.05, 0.1, 0.32, 1, 0.8, COL.wood, [0, 0.05, 0.4], [Math.PI / 2, 0, 0], 0.08);
  B.box(0.045, 0.05, 0.55, COL.wood, [0, 0.04, -0.05]);
  B.cyl(0.011, 0.011, 0.4, 6, COL.steel, [0, 0.05, -0.5], [Math.PI / 2, 0, 0]);
}

export function helmetProp(B, german = true) {
  B.add(new THREE.SphereGeometry(german ? 0.19 : 0.17, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), german ? 0x3a3d37 : 0x434832, [0, 0.01, 0], [0.4, 0, 0.9]);
}

// A pitched-roof hut of stacked logs with a door gap, used as the command post.
export function logHut(B, w = 5, d = 4, h = 2.2) {
  const logs = Math.round(h / 0.26);
  for (let i = 0; i < logs; i++) {
    const y = 0.13 + i * 0.26;
    B.cyl(0.14, 0.14, w + 0.3, 6, i % 2 ? COL.log : 0x33271c, [0, y, d / 2], [0, 0, Math.PI / 2]);
    B.cyl(0.14, 0.14, d + 0.3, 6, i % 2 ? 0x33271c : COL.log, [w / 2, y + 0.13, 0], [Math.PI / 2, 0, 0]);
    B.cyl(0.14, 0.14, d + 0.3, 6, i % 2 ? 0x33271c : COL.log, [-w / 2, y + 0.13, 0], [Math.PI / 2, 0, 0]);
    // Front wall, broken by a doorway.
    if (y < 1.9) {
      B.cyl(0.14, 0.14, w / 2 - 0.5, 6, COL.log, [-(w / 4 + 0.25), y, -d / 2], [0, 0, Math.PI / 2]);
      B.cyl(0.14, 0.14, w / 2 - 0.5, 6, COL.log, [w / 4 + 0.25, y, -d / 2], [0, 0, Math.PI / 2]);
    } else B.cyl(0.14, 0.14, w + 0.3, 6, COL.log, [0, y, -d / 2], [0, 0, Math.PI / 2]);
  }
  // Roof: two planked slopes and a ridge beam.
  for (const s of [-1, 1]) B.box(w + 0.6, 0.08, d / 2 + 0.5, 0x2c241a, [0, h + 0.45, s * (d / 4 + 0.1)], [s * 0.42, 0, 0], 0.12);
  B.cyl(0.1, 0.1, w + 0.7, 6, COL.darkWood, [0, h + 0.85, 0], [0, 0, Math.PI / 2]);
  // Gable ends: logs shortening toward the ridge to close the triangle under the roof.
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) B.cyl(0.12, 0.12, (d - 0.2) * (1 - (k + 1) / 4), 6, 0x33271c, [sx * w / 2, h + 0.18 + k * 0.22, 0], [Math.PI / 2, 0, 0]);
  // A table and stool inside the door.
  B.box(1.1, 0.06, 0.6, COL.wood, [0.5, 0.75, 0.2]).box(0.06, 0.72, 0.06, COL.darkWood, [0.05, 0.36, 0]).box(0.06, 0.72, 0.06, COL.darkWood, [0.95, 0.36, 0.4]);
}

// Radio mast: a tall pole, guy wires, a crossbar.
export function radioMast(B, h = 8) {
  B.cyl(0.04, 0.07, h, 5, COL.steel, [0, h / 2, 0]).box(0.9, 0.03, 0.03, COL.steel, [0, h - 0.4, 0]);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2, r = h * 0.45;
    const len = Math.hypot(r, h * 0.7);
    B.cyl(0.006, 0.006, len, 3, 0x111111, [Math.cos(a) * r / 2, h * 0.35, Math.sin(a) * r / 2], [Math.sin(a) * Math.atan2(r, h * 0.7), 0, -Math.cos(a) * Math.atan2(r, h * 0.7)]);
  }
}

export function watchtower(B, h = 5) {
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.cyl(0.1, 0.13, h + 1.4, 5, COL.log, [x * 0.95, (h + 1.4) / 2, z * 0.95], [z * 0.06, 0, -x * 0.06]);
  for (const y of [1.6, 3.2]) for (const s of [-1, 1]) {
    B.cyl(0.05, 0.05, 2.6, 4, COL.darkWood, [0, y, s * 0.9], [0, 0, 0.75]);
    B.cyl(0.05, 0.05, 2.6, 4, COL.darkWood, [s * 0.9, y, 0], [0.75, 0, 0]);
  }
  B.box(2.4, 0.1, 2.4, COL.wood, [0, h, 0]);
  for (const s of [-1, 1]) B.box(2.4, 0.8, 0.06, COL.wood, [0, h + 0.45, s * 1.18]).box(0.06, 0.8, 2.4, COL.wood, [s * 1.18, h + 0.45, 0]);
  B.add(new THREE.ConeGeometry(1.9, 0.9, 4), 0x2c241a, [0, h + 1.85, 0], [0, Math.PI / 4, 0]);
  for (let k = 0; k < 8; k++) B.box(0.5, 0.05, 0.12, COL.darkWood, [1.2 + 0.0, 0.4 + k * 0.6, 0], [0, 0, 0]);
  B.cyl(0.03, 0.03, h, 4, COL.darkWood, [1.45, h / 2, -0.2]).cyl(0.03, 0.03, h, 4, COL.darkWood, [1.45, h / 2, 0.2]);
}

export function sentryBox(B) {
  B.box(1.1, 2.1, 0.06, COL.wood, [0, 1.05, 0.55]).box(0.06, 2.1, 1.1, COL.wood, [0.55, 1.05, 0]).box(0.06, 2.1, 1.1, COL.wood, [-0.55, 1.05, 0]);
  B.add(new THREE.CylinderGeometry(0.85, 0.85, 1.4, 4), 0x2c241a, [0, 2.35, 0], [0, Math.PI / 4, 0], 0.1);
  B.box(1.1, 0.06, 1.1, COL.wood, [0, 0.03, 0]);
}

// The road barrier: two posts and a striped pole, left raised after the gate was rushed.
export function barrier(B, w = 6, raised = 0.6) {
  B.box(0.2, 1.2, 0.2, COL.wood, [0, 0.6, 0]).box(0.2, 0.9, 0.2, COL.wood, [w, 0.45, 0]);
  B.push([0, 1.05, 0], [0, 0, raised]);
  const seg = 6;
  for (let k = 0; k < seg; k++) B.box(w / seg, 0.12, 0.12, k % 2 ? 0x8c8574 : 0x3a1d16, [(k + 0.5) * (w / seg), 0, 0]);
  B.pop();
}

// Barbed wire on posts along local x, length len.
export function fence(B, len) {
  const n = Math.max(2, Math.round(len / 2.5));
  for (let k = 0; k <= n; k++) B.cyl(0.05, 0.06, 1.4, 4, COL.darkWood, [k * len / n - len / 2, 0.7, 0], [rand(-0.06, 0.06), 0, rand(-0.08, 0.08)]);
  for (const y of [0.35, 0.75, 1.15]) B.box(len, 0.015, 0.015, 0x1c1c1a, [0, y + rand(-0.04, 0.04), 0], [0, 0, rand(-0.01, 0.01)], 0);
  for (let k = 0; k < len * 2; k++) B.add(new THREE.TorusGeometry(0.14, 0.008, 3, 6), 0x1c1c1a, [k / 2 - len / 2, 0.55, 0], [0, Math.PI / 2, 0], 0);
}

// Field kitchen trailer: kettle on wheels with a chimney.
export function fieldKitchen(B) {
  B.box(2.2, 0.12, 1.1, COL.olive, [0, 0.75, 0]);
  B.cyl(0.42, 0.42, 0.75, 12, COL.olive, [-0.2, 1.2, 0]).cyl(0.45, 0.45, 0.05, 12, COL.steel, [-0.2, 1.6, 0]);
  B.cyl(0.08, 0.08, 1.4, 6, COL.steel, [0.7, 1.5, 0]).cyl(0.12, 0.12, 0.08, 6, COL.steel, [0.7, 2.2, 0]);
  B.box(0.5, 0.5, 0.9, COL.olive, [0.7, 1.05, 0]);
  for (const s of [-1, 1]) {
    B.cyl(0.38, 0.38, 0.1, 12, COL.dark, [0, 0.38, s * 0.62], [Math.PI / 2, 0, 0]);
    B.cyl(0.14, 0.14, 0.12, 8, COL.steel, [0, 0.38, s * 0.62], [Math.PI / 2, 0, 0]);
  }
  B.box(1.4, 0.06, 0.06, COL.steel, [-1.7, 0.6, 0], [0, 0, 0.25]);
}

// Opel Blitz-style cargo truck: rounded bonnet, cab, slatted bed under a tilt, dual rear wheels.
export function cargoTruck(B, burnt = false) {
  const paint = burnt ? 0x24201b : COL.grey, tilt = burnt ? 0x1d1a16 : COL.canvas;
  B.box(1.9, 0.2, 5.2, COL.dark, [0, 0.75, 0]);
  B.taper(1.55, 0.75, 1.4, 0.9, 0.95, paint, [0, 1.2, -1.9], [0, 0, 0], 0.08);
  B.box(1.5, 0.06, 0.1, COL.steel, [0, 1.0, -2.62]);
  for (const s of [-1, 1]) B.box(0.55, 0.35, 1.0, paint, [s * 0.75, 1.0, -1.85], [0, 0, s * 0.25], 0.08);
  B.box(1.85, 1.1, 1.1, paint, [0, 1.6, -0.75], [0, 0, 0], 0.08);
  B.box(1.6, 0.4, 0.04, burnt ? 0x0c0b0a : 0x22272a, [0, 1.85, -1.31], [0.1, 0, 0], 0);
  B.box(2.1, 0.6, 3.0, burnt ? 0x231d17 : COL.wood, [0, 1.25, 1.2], [0, 0, 0], 0.12);
  if (!burnt) {
    B.add(new THREE.CylinderGeometry(1.05, 1.05, 3.0, 8, 1, true, -Math.PI / 2, Math.PI), tilt, [0, 1.55, 1.2], [Math.PI / 2, 0, 0], 0.08);
  } else {
    for (let k = 0; k < 4; k++) B.add(new THREE.TorusGeometry(1.0, 0.025, 3, 8, Math.PI), COL.dark, [0, 1.55, 0.0 + k * 0.8], [0, 0, 0]);
  }
  for (const [z, dual] of [[-1.85, false], [1.6, true]]) for (const s of [-1, 1]) {
    for (let k = 0; k < (dual ? 2 : 1); k++) B.cyl(0.42, 0.42, 0.22, 12, COL.dark, [s * (0.85 + k * 0.24), 0.42, z], [0, 0, Math.PI / 2]);
    B.cyl(0.16, 0.16, 0.24, 8, COL.steel, [s * 0.88, 0.42, z], [0, 0, Math.PI / 2]);
  }
}

// A camouflage net hung over a frame: a sagging, ragged sheet, returned as its own geometry.
export function camoNet(w, d, sag = 0.5) {
  const g = new THREE.PlaneGeometry(w, d, 8, 8);
  g.rotateX(-Math.PI / 2);
  const a = g.attributes.position;
  for (let k = 0; k < a.count; k++) {
    const u = a.getX(k) / (w / 2), v = a.getZ(k) / (d / 2);
    a.setY(k, -sag * (1 - u * u) * (1 - v * v) + rand(-0.08, 0.08));
  }
  g.computeVertexNormals();
  return g;
}

export function firePit(B) {
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    B.ball(0.18, 0x3a3833, [Math.cos(a) * 0.75, 0.08, Math.sin(a) * 0.75]);
  }
  for (let k = 0; k < 4; k++) B.cyl(0.07, 0.08, 1, 5, 0x1a1410, [0, 0.12, 0], [Math.PI / 2, k * 0.8, 0.15]);
  for (const a of [0.4, 2.4, 4.2]) B.cyl(0.18, 0.2, 1.8, 6, COL.log, [Math.cos(a) * 2, 0.2, Math.sin(a) * 2], [0, -a, Math.PI / 2]);
}

export function sandbagWall(B, n = 6, rows = 2) {
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    B.add(new THREE.CylinderGeometry(0.22, 0.22, 0.85, 7).scale(1, 1, 0.6), COL.canvas, [i * 0.86 - n * 0.43 + (r % 2 ? 0.4 : 0), 0.14 + r * 0.25, 0], [0, rand(-0.1, 0.1), Math.PI / 2]);
  }
}

// An earth bank with a rounded top, length along local x.
export function earthBank(B, len, h = 1.4, w = 2.2) {
  // Half a cylinder lying on its cut face; its height comes from the x it had before turning.
  B.add(new THREE.CylinderGeometry(w / 2, w / 2, len, 8, 1, false, 0, Math.PI).scale(h / (w / 2), 1, 1), COL.earth, [0, 0, 0], [0, 0, Math.PI / 2], 0.18);
}
