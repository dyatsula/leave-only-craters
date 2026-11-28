// The fighting compartment: geometry, lights, stations and interactive parts.
import * as THREE from 'three';
import { G, CREW } from '../core/state.js';
import { Builder, chalkTexture, solid } from '../gfx/lowpoly.js';

const PLATE = 0x8a8675, PLATE2 = 0x6d6a5c, DARK = 0x24231f, OIL = 0x3a3830, BRASS = 0x8a6d38, RED = 0x7a2418;
export const SHELL_R = 0.19, SHELL_L = 1.4;
// Rack on the right wall; tray runs along the mortar's axis.
export const RACK = [[0.85, 0.42], [1.27, 0.42], [1.7, 0.42], [0.85, 0.82], [1.27, 0.82], [1.7, 0.82]];
export const TRAY_X = 0.15, TRAY_Y = 0.98, RAIL_Y = 1.66, SHELL_Z = 0.25;

function shellMesh(label, blank) {
  const B = new Builder();
  B.cyl(SHELL_R, SHELL_R, SHELL_L * 0.72, 9, 0x54563f, [0, 0, 0.2], [Math.PI / 2, 0, 0]);
  // Nose tapers toward -z, so the tip enters the breech first.
  B.cyl(SHELL_R, SHELL_R * 0.3, SHELL_L * 0.28, 9, 0x626448, [0, 0, -0.5], [Math.PI / 2, 0, 0]);
  B.cyl(SHELL_R * 1.02, SHELL_R * 1.02, 0.08, 9, BRASS, [0, 0, 0.45], [Math.PI / 2, 0, 0]);
  B.box(0.06, 0.06, 0.06, DARK, [0, SHELL_R + 0.02, 0.05]);
  const m = B.build();
  if (!blank) {
    const mat = new THREE.MeshBasicMaterial({ map: chalkTexture(label), transparent: true, color: 0xbbbbbb });
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), mat);
    lab.position.set(-SHELL_R - 0.005, 0.02, 0.15); lab.rotation.y = -Math.PI / 2;
    m.add(lab);
    const top = lab.clone(); top.position.set(0, SHELL_R + 0.005, 0.15); top.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    m.add(top);
  }
  return m;
}

export function buildInterior() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050505);
  scene.fog = new THREE.FogExp2(0x4a4640, 0);
  const B = new Builder();

  // Shell of the cabin. Boxes face inward by being walls with thickness.
  B.box(4.2, 0.1, 4.4, 0x4c4a40, [0, -0.05, 0]);
  B.box(4.2, 0.1, 4.4, PLATE2, [0, 1.85, 0]);
  B.box(0.1, 2, 4.4, PLATE, [-1.95, 0.9, 0]);
  B.box(0.1, 2, 4.4, PLATE, [2.1, 0.9, 0]);
  B.box(4.2, 2, 0.1, PLATE, [0, 0.9, -2.15]);
  B.box(4.2, 2, 0.1, PLATE2, [0, 0.9, 2.05]);
  // Ribs and rivets give the eye scale, and the lamp something to catch.
  for (let z = -1.8; z <= 1.8; z += 0.9) {
    B.box(0.08, 1.9, 0.12, PLATE2, [-1.88, 0.9, z]).box(4, 0.1, 0.12, PLATE2, [0.08, 1.78, z]);
    for (let y = 0.2; y < 1.8; y += 0.32) B.box(0.03, 0.04, 0.04, DARK, [-1.84, y, z + 0.1]);
  }
  for (let x = -1.7; x < 2; x += 0.52) for (let z = -2; z < 2; z += 0.52) B.box(0.48, 0.02, 0.48, 0x3e3c33, [x, 0.01, z], [0, 0, 0], 0.2);
  B.cyl(0.03, 0.03, 3.6, 5, OIL, [-1.8, 1.55, 0], [Math.PI / 2, 0, 0]);
  B.cyl(0.02, 0.02, 3.6, 5, RED, [-1.84, 1.45, 0], [Math.PI / 2, 0, 0]);

  // Mortar: a huge drum in the middle of everything, with the tray behind it.
  B.cyl(0.46, 0.46, 1.3, 12, 0x5a5a4a, [TRAY_X, TRAY_Y, -1.5], [Math.PI / 2, 0, 0]);
  B.box(1.2, 1.1, 0.25, 0x4c4c3e, [TRAY_X, TRAY_Y, -0.85]);
  B.box(1.2, 0.1, 0.25, DARK, [TRAY_X, TRAY_Y + 0.56, -0.85]);
  // The chamber mouth, hidden behind the block until the breech opens.
  B.cyl(0.25, 0.25, 0.015, 12, BRASS, [TRAY_X, TRAY_Y, -0.722], [Math.PI / 2, 0, 0]);
  B.cyl(0.21, 0.21, 0.015, 12, 0x010101, [TRAY_X, TRAY_Y, -0.712], [Math.PI / 2, 0, 0], 0);
  B.box(0.3, 0.86, 0.3, OIL, [TRAY_X, 0.42, 0.2]);
  B.box(0.46, 0.05, 1.6, 0x5a5a4a, [TRAY_X, TRAY_Y - 0.21, SHELL_Z]);
  B.box(0.05, 0.1, 1.6, 0x5a5a4a, [TRAY_X - 0.22, TRAY_Y - 0.16, SHELL_Z]).box(0.05, 0.1, 1.6, 0x5a5a4a, [TRAY_X + 0.22, TRAY_Y - 0.16, SHELL_Z]);

  // Rack frame on the right wall.
  for (const y of [0.2, 0.6, 1.0]) B.box(1.45, 0.05, 1.7, OIL, [1.27, y, SHELL_Z]);
  for (const x of [0.6, 1.96]) for (const z of [-0.5, 1.0]) B.box(0.06, 1.1, 0.06, OIL, [x, 0.6, z]);

  // Overhead rail runs from over the rack across to the tray.
  B.box(2, 0.06, 0.1, 0x3a3830, [1, RAIL_Y, SHELL_Z]);
  B.box(0.06, 0.2, 0.06, OIL, [0.1, RAIL_Y + 0.1, SHELL_Z]).box(0.06, 0.2, 0.06, OIL, [1.9, RAIL_Y + 0.1, SHELL_Z]);

  // Driver's station.
  B.box(0.5, 0.1, 0.5, 0x4a3524, [-1.05, 0.5, -1.45]).box(0.5, 0.5, 0.08, 0x4a3524, [-1.05, 0.72, -1.2]).box(0.08, 0.5, 0.08, OIL, [-1.05, 0.25, -1.45]);
  B.box(0.04, 0.6, 0.04, DARK, [-1.3, 0.6, -1.85], [0.3, 0, 0]).box(0.04, 0.6, 0.04, DARK, [-0.8, 0.6, -1.85], [0.3, 0, 0]);
  B.ball(0.05, RED, [-1.3, 0.88, -1.76]).ball(0.05, RED, [-0.8, 0.88, -1.76]);
  B.box(0.8, 0.3, 0.3, OIL, [-1.05, 1.0, -2.0]);
  B.box(1.0, 0.24, 0.1, DARK, [-1.05, 1.34, -2.08]);
  B.box(0.3, 0.22, 0.05, OIL, [-1.5, 1.15, -2.07]);

  // Gunner's sight hanging from the roof.
  B.cyl(0.05, 0.05, 0.6, 6, DARK, [-0.62, 1.55, -0.5]);
  B.cyl(0.075, 0.09, 0.24, 7, DARK, [-0.62, 1.2, -0.5], [Math.PI / 2 - 0.15, 0, 0]);
  B.ball(0.05, 0x1a1a10, [-0.62, 1.22, -0.36]);
  B.box(0.3, 0.05, 0.3, 0x4a3524, [-0.62, 0.65, -0.1]).box(0.05, 0.65, 0.05, OIL, [-0.62, 0.32, -0.1]);

  // Periscope, also hanging from the roof, with two grips to turn it by.
  B.cyl(0.045, 0.045, 0.42, 6, DARK, [-1.05, 1.62, 0.62]);
  B.box(0.16, 0.11, 0.14, OIL, [-1.05, 1.38, 0.62]);
  B.box(0.34, 0.025, 0.025, BRASS, [-1.05, 1.32, 0.66]);

  // Winch frame beside the walkway.
  B.box(0.1, 1.0, 0.1, OIL, [-0.42, 0.5, 0.95]).cyl(0.09, 0.09, 0.3, 8, DARK, [-0.42, 1.02, 0.95], [0, 0, Math.PI / 2]);
  B.cyl(0.015, 0.015, 1.0, 4, DARK, [-0.1, 1.35, 0.6], [0.9, 0, -0.9]);

  // Radio on the left wall, and its removed antenna lead.
  B.box(0.2, 0.34, 0.5, 0x3d4530, [-1.8, 1.1, 0.3]);
  B.box(0.02, 0.2, 0.3, 0x1a1a1a, [-1.69, 1.13, 0.3]);
  B.cyl(0.03, 0.03, 0.02, 7, BRASS, [-1.68, 1.03, 0.2], [0, 0, Math.PI / 2]).cyl(0.03, 0.03, 0.02, 7, BRASS, [-1.68, 1.03, 0.4], [0, 0, Math.PI / 2]);
  B.cyl(0.006, 0.006, 0.4, 3, BRASS, [-1.76, 1.42, 0.45], [0.5, 0, 0.1]);
  B.box(0.03, 0.08, 0.05, DARK, [-1.87, 1.32, -0.2]);          // lamp switch plate
  B.box(0.03, 0.08, 0.05, DARK, [-1.87, 1.32, 0.75]);          // vent switch plate
  B.cyl(0.2, 0.2, 0.08, 8, OIL, [-1.87, 1.62, 1.1], [0, 0, Math.PI / 2]); // vent fan

  // Hatch and ladder.
  B.cyl(0.46, 0.46, 0.06, 9, DARK, [-1, 1.79, 1.2]);
  for (let i = 0; i < 4; i++) B.box(0.4, 0.03, 0.03, 0x6d6a5c, [-1, 0.45 + i * 0.32, 1.72]);
  B.box(0.03, 1.5, 0.03, 0x6d6a5c, [-1.2, 0.95, 1.73]).box(0.03, 1.5, 0.03, 0x6d6a5c, [-0.8, 0.95, 1.73]);
  // Close-defense launcher tube through the roof.
  B.cyl(0.08, 0.08, 0.4, 7, OIL, [-1.5, 1.64, 0.25]);

  // Personal touches. Five bedrolls, one of them still warm in your mind.
  for (let i = 0; i < 4; i++) B.cyl(0.13, 0.13, 0.7, 6, 0x4a4a32, [-1.82 + (i % 2) * 0.1, 0.17, -1 + i * 0.25], [0, 0, 0]);
  scene.add(B.build());

  // Moving parts --------------------------------------------------------------
  const p = {};
  const part = (color, fn) => { const b = new Builder(); fn(b, color); return b.build(); };

  // Breech block slides sideways to open.
  p.breech = part(0, (b) => { b.box(0.6, 0.6, 0.18, 0x3a3a2e, [0, 0, 0]); b.cyl(0.07, 0.07, 0.07, 7, BRASS, [0, 0, 0.1], [Math.PI / 2, 0, 0]); });
  p.breech.position.set(TRAY_X, TRAY_Y, -0.68); scene.add(p.breech);
  p.bHandle = part(0, (b) => b.box(0.05, 0.42, 0.05, RED, [0, -0.2, 0]));
  p.bHandle.position.set(-0.42, 1.28, -0.72); scene.add(p.bHandle);

  p.pin = part(0, (b) => { b.cyl(0.04, 0.04, 0.02, 8, BRASS, [0, 0, 0.14], [Math.PI / 2, 0, 0]); b.box(0.015, 0.015, 0.18, 0xaaaaaa, [0, 0, 0.05]); });
  p.pin.position.set(-0.38, 0.8, -0.72); scene.add(p.pin);

  // Winch crank spins while you turn it.
  p.crank = part(0, (b) => { b.box(0.03, 0.3, 0.03, 0x5a5a4a, [0, 0.13, 0]); b.box(0.16, 0.03, 0.03, RED, [-0.08, 0.28, 0]); });
  p.crank.position.set(-0.6, 1.02, 0.95); scene.add(p.crank);

  // Trolley + cable + hook.
  p.trolley = part(0, (b) => b.box(0.18, 0.08, 0.14, DARK, [0, 0, 0]));
  p.trolley.position.set(1, RAIL_Y - 0.06, SHELL_Z); scene.add(p.trolley);
  p.cable = new THREE.Mesh(new THREE.BoxGeometry(0.018, 1, 0.018), solid(0x111111));
  scene.add(p.cable);
  p.chain = part(0, (b) => { for (let i = 0; i < 6; i++) b.box(0.015, 0.1, 0.03, 0x70705f, [0, -i * 0.1, 0], [0, i % 2 ? 1.5 : 0, 0], 0); });
  p.chain.position.set(-0.5, 1.56, SHELL_Z); scene.add(p.chain);

  // Rammer pole at the back of the tray.
  p.rammer = part(0, (b) => { b.cyl(0.03, 0.03, 0.72, 5, 0x4a3524, [0, 0, 0.36], [Math.PI / 2, 0, 0]); b.cyl(0.12, 0.12, 0.05, 8, 0x3a3a2e, [0, 0, 0], [Math.PI / 2, 0, 0]); b.box(0.08, 0.3, 0.04, DARK, [0, 0, 0.72]); });
  p.rammer.position.set(TRAY_X, TRAY_Y, 1.05); scene.add(p.rammer);

  // Hatch lid swings up and lets the night in.
  p.hatch = part(0, (b) => { b.cyl(0.42, 0.42, 0.05, 9, 0x3e3c33, [0, 0, 0]); b.box(0.24, 0.05, 0.04, RED, [0, -0.05, 0]); });
  p.hatch.position.set(-1, 1.76, 1.2); scene.add(p.hatch);
  p.lever = part(0, (b) => b.box(0.03, 0.09, 0.03, RED, [0, 0.03, 0]));
  p.lever.position.set(-1.84, 1.32, -0.2); scene.add(p.lever);
  p.ventLever = part(0, (b) => b.box(0.03, 0.09, 0.03, 0xa0a090, [0, 0.03, 0]));
  p.ventLever.position.set(-1.84, 1.32, 0.75); scene.add(p.ventLever);
  p.cdHandle = part(0, (b) => { b.cyl(0.015, 0.015, 0.26, 4, DARK, [0, -0.13, 0]); b.ball(0.04, 0xc0a040, [0, -0.28, 0]); });
  p.cdHandle.position.set(-1.5, 1.45, 0.25); scene.add(p.cdHandle);
  p.radioLamp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.02), new THREE.MeshBasicMaterial({ color: 0x40ff60 }));
  p.radioLamp.position.set(-1.68, 1.25, 0.15); scene.add(p.radioLamp);
  p.sky = new THREE.Mesh(new THREE.CircleGeometry(0.38, 9), new THREE.MeshBasicMaterial({ color: 0x20252b }));
  p.sky.rotation.x = Math.PI / 2; p.sky.position.set(-1, 1.84, 1.2); scene.add(p.sky);

  // Slit glass carries a live, low-res view of the outside.
  p.slitRT = new THREE.WebGLRenderTarget(96, 22, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  p.slit = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.2), new THREE.MeshBasicMaterial({ map: p.slitRT.texture }));
  p.slit.position.set(-1.05, 1.34, -2.02); scene.add(p.slit);

  // Shells --------------------------------------------------------------------
  G.shells = CREW.map((c, i) => {
    const mesh = shellMesh(c.id);
    mesh.position.set(RACK[i][0], RACK[i][1], SHELL_Z);
    scene.add(mesh);
    return { id: c.id, mesh, x: RACK[i][0], y: RACK[i][1], rack: true };
  });
  const nobody = shellMesh('', true);
  nobody.position.set(RACK[0][0], RACK[0][1], SHELL_Z); nobody.visible = false;
  scene.add(nobody);
  G.shells.push({ id: 'NOBODY', mesh: nobody, x: RACK[0][0], y: RACK[0][1], rack: false });

  // Lights --------------------------------------------------------------------
  const L = {};
  L.amb = new THREE.AmbientLight(0x262a30, 1); scene.add(L.amb);
  L.lamp = new THREE.PointLight(0xffb060, 7, 7, 1.3); L.lamp.position.set(-0.6, 1.62, 0.1); scene.add(L.lamp);
  L.red = new THREE.PointLight(0xff2010, 0.35, 5, 1.2); L.red.position.set(0.5, 1.6, -1.2); scene.add(L.red);
  L.slit = new THREE.PointLight(0x8090a0, 0.5, 3, 1.3); L.slit.position.set(-1.05, 1.34, -1.8); scene.add(L.slit);
  L.flash = new THREE.PointLight(0xffc080, 0, 8, 1); L.flash.position.set(0.15, 1.2, -0.3); scene.add(L.flash);
  L.torch = new THREE.SpotLight(0xfff0d0, 0, 7, 0.5, 0.5, 1.1); scene.add(L.torch); scene.add(L.torch.target);
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.04, 0), new THREE.MeshBasicMaterial({ color: 0xffd090 }));
  bulb.position.copy(L.lamp.position); scene.add(bulb); L.bulb = bulb;

  return { scene, parts: p, lights: L };
}

// Interactive parts, picked by whichever is closest to where you're looking.
export function buildStations(actions) {
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const list = [
    { key: 'driver', at: v(-1.05, 0.95, -1.6), prompt: () => 'DRIVER\'S SEAT', act: actions.seatDriver },
    { key: 'sight', at: v(-0.62, 1.22, -0.45), prompt: () => 'MORTAR SIGHT', act: actions.seatSight },
    { key: 'periscope', at: v(-1.05, 1.36, 0.62), prompt: () => 'PERISCOPE', act: actions.periscope },
    { key: 'breech', at: v(-0.42, 1.12, -0.72), prompt: actions.breechPrompt, act: actions.breech, on: actions.breechOn },
    { key: 'fuse', at: v(-0.38, 0.8, -0.65), prompt: actions.fusePrompt, act: actions.fuse, on: actions.fuseOn },
    { key: 'winch', at: v(-0.6, 1.1, 0.95), prompt: actions.winchPrompt, act: actions.winch, on: actions.winchOn },
    { key: 'trolley', at: v(-0.5, 1.28, 0.25), prompt: actions.trolleyPrompt, act: actions.trolley, on: actions.trolleyOn },
    { key: 'rammer', at: v(TRAY_X, TRAY_Y, 1.72), prompt: actions.ramPrompt, act: actions.ram, on: actions.ramOn },
    { key: 'radio', at: v(-1.7, 1.1, 0.3), prompt: () => (G.tank.radioOn ? 'RADIO: TURN OFF' : 'RADIO: TURN ON'), act: actions.radio },
    { key: 'lamp', at: v(-1.84, 1.33, -0.2), prompt: () => (G.tank.lampOn ? 'CABIN LAMP: OFF' : 'CABIN LAMP: ON'), act: actions.lamp },
    { key: 'vent', at: v(-1.84, 1.33, 0.75), prompt: () => (G.tank.ventOn ? 'VENT FAN: OFF' : 'VENT FAN: ON'), act: actions.vent },
    { key: 'latch', at: v(-1, 1.68, 1.2), prompt: () => (G.tank.hatchOpen ? 'SHUT AND LATCH HATCH' : 'UNLATCH HATCH'), act: actions.latch },
    { key: 'ladder', at: v(-1, 1, 1.68), prompt: () => (G.tank.hatchOpen ? 'CLIMB OUT' : 'CLIMB OUT (HATCH IS LATCHED)'), act: actions.ladder },
    { key: 'cd', at: v(-1.5, 1.2, 0.25), prompt: () => (G.player.tubeLoaded ? `FIRE THE ROOF MORTAR  (${G.player.charges} LEFT)` : G.player.charges > 0 ? `HOLD TO LOAD THE ROOF TUBE  (${G.player.charges} LEFT)` : 'ROOF TUBE: NO CHARGES'), act: actions.closeDefense },
  ];
  // One usable per shell, so the player has to look at the name they're choosing.
  for (const s of G.shells) {
    list.push({
      key: `shell-${s.id}`, at: v(s.x - SHELL_R, s.y + 0.05, SHELL_Z), reach: 3.2, tight: true,
      prompt: () => (s.id === 'NOBODY' ? 'HOOK THE ROUND. THE CHALK IS WIPED CLEAN.' : `HOOK THE ROUND CHALKED "${s.id}"`),
      act: () => actions.hook(s), on: () => actions.hookOn(s),
    });
  }
  return list;
}
