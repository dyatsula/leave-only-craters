// Low-poly soldiers: a jointed skeleton of tapered limbs, posed and merged into a Builder.
// Used for the dead in the camp and the riflemen at the roadblock.
import * as THREE from 'three';

const UNIFORM = {
  german: { coat: 0x4a4f45, trousers: 0x43483f, helmet: 0x3a3d37, belt: 0x1d1b17, boots: 0x16130f, skirt: true },
  american: { coat: 0x56573d, trousers: 0x4d4a36, helmet: 0x434832, belt: 0x6e6448, boots: 0x2a1f15, skirt: false },
};
const SKIN = 0x8a7867, WOOD = 0x3b2a1c, STEEL = 0x232523;

// Lathe profiles for the two helmets: the German flare, the American dome.
// Profiles run from the rim up to the crown, so the faces point outward.
const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 10);
const helmetGeo = {
  german: lathe([[0.205, -0.055], [0.19, -0.035], [0.165, 0.0], [0.158, 0.05], [0.14, 0.11], [0.09, 0.145], [0, 0.15]]),
  american: lathe([[0.172, -0.02], [0.172, -0.012], [0.158, 0.0], [0.145, 0.06], [0.1, 0.115], [0, 0.13]]),
};

// A tapered limb hanging down -y from the current joint.
function limb(B, len, r0, r1, color) {
  B.cyl(r0, r1, len, 7, color, [0, -len / 2, 0]);
}

function rifle(B) {
  // Kar 98k-ish: stock, wrist, fore-end, barrel, bolt. Points down -z.
  B.taper(0.05, 0.11, 0.3, 1, 0.8, WOOD, [0, -0.02, 0.18], [0, 0, 0], 0.08);
  B.box(0.045, 0.06, 0.5, WOOD, [0, 0.0, -0.22]);
  B.cyl(0.011, 0.011, 0.38, 6, STEEL, [0, 0.03, -0.62], [Math.PI / 2, 0, 0]);
  B.box(0.03, 0.03, 0.06, STEEL, [0.03, 0.04, -0.02]);
}

// Joint rotations in radians [x, y, z]. Positive x swings a limb forward; knees bend with negative x.
// The root turns the whole body: +PI/2 on x lays him on his back, -PI/2 face down.
const POSES = {
  // Standing, rifle shouldered and aimed down -z.
  aim: { root: [0, 0, 0], spine: [0.1, 0, 0], head: [0.12, 0.1, 0], armL: [1.5, 0, -0.35], foreL: [0.2, 0, 0], armR: [1.05, 0, 0.45], foreR: [1.1, 0, 0], legL: [0.12, 0, -0.06], kneeL: [-0.1, 0, 0], legR: [-0.12, 0, 0.08], kneeR: [-0.15, 0, 0], rifle: true },
  // Dead: on the back, arms flung out.
  back: { root: [Math.PI / 2, 0, 0], spine: [0.05, 0, 0.05], head: [0.25, 0.7, 0], armL: [0.1, 0, -1.35], foreL: [0.5, 0, 0], armR: [0.4, 0, 0.95], foreR: [0.2, 0, 0], legL: [0.05, 0, -0.2], kneeL: [-0.35, 0, 0], legR: [0.1, 0, 0.12], kneeR: [-0.1, 0, 0] },
  // Dead: face down, one arm flung past the head, one under the body.
  face: { root: [-Math.PI / 2, 0.15, 0], spine: [-0.1, 0, -0.08], head: [-0.2, 1.1, 0], armL: [2.8, 0, -0.3], foreL: [0.3, 0, 0], armR: [0.25, 0, 0.3], foreR: [1.3, 0, 0], legL: [0.05, 0, -0.14], kneeL: [-0.5, 0, 0], legR: [-0.05, 0, 0.18], kneeR: [-0.2, 0, 0] },
  // Dead: curled on the side, knees drawn up.
  side: { root: [0, 0, Math.PI / 2], spine: [0.45, 0, 0], head: [0.35, 0, 0.15], armL: [1.2, 0, -0.15], foreL: [1.1, 0, 0], armR: [0.9, 0, 0.25], foreR: [1.3, 0, 0], legL: [1.1, 0, 0], kneeL: [-1.5, 0, 0], legR: [0.7, 0, 0.1], kneeR: [-1.1, 0, 0] },
  // Dead: thrown on his back by a blast, twisted.
  sprawl: { root: [Math.PI / 2, 0.4, 0.25], spine: [0.25, 0.35, -0.15], head: [0.5, -0.9, 0.2], armL: [0.5, 0, -1.9], foreL: [0.9, 0, 0], armR: [2.6, 0, 0.5], foreR: [-0.4, 0, 0], legL: [0.45, 0, -0.45], kneeL: [-0.3, 0, 0], legR: [0.75, 0, 0.35], kneeR: [-1.2, 0, 0] },
};

const PELVIS = 0.95;

/**
 * Adds a posed soldier to Builder B at the current transform.
 * side: 'german' | 'american'. pose: a key of POSES. helmetOff drops the helmet beside him.
 */
export function addSoldier(B, side, pose = 'aim', { helmetOff = false } = {}) {
  const U = UNIFORM[side], P = POSES[pose];
  const lying = pose !== 'aim';
  // Lying figures rest on the ground: the pelvis sits a body-width up rather than at hip height.
  B.push([0, lying ? 0.14 : PELVIS, 0], P.root);
  B.add(new THREE.CylinderGeometry(0.16, 0.17, 0.2, 8).scale(1, 1, 0.72), U.trousers, [0, 0, 0]);
  B.add(new THREE.CylinderGeometry(0.175, 0.175, 0.06, 8).scale(1, 1, 0.74), U.belt, [0, 0.1, 0]);
  // Torso and coat.
  B.push([0, 0.1, 0], P.spine);
  B.add(new THREE.CylinderGeometry(0.21, 0.175, 0.5, 8).scale(1, 1, 0.7), U.coat, [0, 0.25, 0]);
  B.add(new THREE.SphereGeometry(0.07, 6, 4), U.coat, [0.2, 0.47, 0]).add(new THREE.SphereGeometry(0.07, 6, 4), U.coat, [-0.2, 0.47, 0]);
  B.box(0.08, 0.1, 0.06, U.belt, [0.12, 0.02, -0.13]).box(0.08, 0.1, 0.06, U.belt, [-0.12, 0.02, -0.13]);
  if (P.rifle) { B.push([0.13, 0.44, -0.12], [-0.1, 0.06, 0]); rifle(B); B.pop(); }
  // Neck, head, helmet.
  B.push([0, 0.52, 0], P.head);
  B.cyl(0.045, 0.05, 0.08, 6, SKIN, [0, 0.03, 0]);
  B.add(new THREE.IcosahedronGeometry(0.105, 1).scale(0.92, 1.08, 1), SKIN, [0, 0.16, -0.01]);
  if (!helmetOff) B.add(helmetGeo[side].clone(), U.helmet, [0, 0.19, 0.0], [0, 0, 0], 0.05);
  B.pop();
  // Arms.
  for (const [s, arm, fore] of [[1, P.armR, P.foreR], [-1, P.armL, P.foreL]]) {
    B.push([s * 0.22, 0.45, 0], arm);
    limb(B, 0.3, 0.06, 0.05, U.coat);
    B.push([0, -0.3, 0], fore);
    limb(B, 0.27, 0.05, 0.04, U.coat);
    B.add(new THREE.SphereGeometry(0.042, 6, 4).scale(1, 1.2, 0.8), SKIN, [0, -0.3, 0]);
    B.pop(); B.pop();
  }
  B.pop();
  // Greatcoat skirt for the Germans, hanging from the waist.
  if (U.skirt) B.add(new THREE.CylinderGeometry(0.18, 0.25, 0.42, 8, 1, true).scale(1, 1, 0.8), U.coat, [0, -0.25, 0]);
  // Legs.
  for (const [s, leg, knee] of [[1, P.legR, P.kneeR], [-1, P.legL, P.kneeL]]) {
    B.push([s * 0.095, -0.05, 0], leg);
    limb(B, 0.45, 0.085, 0.065, U.trousers);
    B.push([0, -0.45, 0], knee);
    limb(B, 0.42, 0.062, 0.048, side === 'german' ? U.boots : U.trousers);
    B.add(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 6).scale(0.9, 1, 1.2), U.boots, [0, -0.45, -0.05], [Math.PI / 2, 0, 0]);
    B.pop(); B.pop();
  }
  B.pop();
  if (helmetOff) B.add(helmetGeo[side].clone(), U.helmet, [0.7, 0.08, -0.5], [2.4, 0.3, 0.4], 0.05);
}
