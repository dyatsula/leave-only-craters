// Single shared game state. Every system reads and writes here.
import * as THREE from 'three';

export const CREW = [
  { id: 'HALE', full: 'SGT. HALE' },
  { id: 'REYES', full: 'PFC. REYES' },
  { id: 'KOWALSKI', full: 'T/5 KOWALSKI' },
  { id: 'DOC', full: 'DOC LUND' },
  { id: 'PIKE', full: 'PVT. PIKE' },
  { id: 'DUNN', full: 'CPL. W. DUNN' },
];

export const GATE_Z = [-430, -880];
export const CHURCH_Z = -1290;

export const G = {
  mode: 'title', // title|intro|interior|driver|sight|crank|trolley|ram|foot|dead|ending
  running: false,
  paused: false,
  t: 0,
  debug: false,
  reel: 0,
  wear: 0,
  dread: 0,
  heat: 0,
  shake: 0,
  fired: [], // crew ids in the order they were fired
  lastFired: null,
  gates: [],
  enemies: [],
  intruders: [],
  pickups: [],
  colliders: [],
  dog: null,
  bell: null,
  shells: [],
  player: {
    // ammo is the one chambered round of the single-shot pistol; mags is rounds in reserve.
    // The pistol starts empty: every round has to be found out on the field.
    hp: 100, ammo: 0, mags: 0, torch: 100, torchOn: false, stamina: 100, reload: 0,
    pos: new THREE.Vector3(), ipos: new THREE.Vector3(-1, 1.28, 0.6),
    yaw: 0, pitch: 0, charges: 3, tubeLoaded: true, tubeT: 0, tubeHold: false, flares: 2, cigs: 1, lastHit: 0,
  },
  usable: null,
  storyDone: {},
};

export const isFired = (id) => G.fired.includes(id);
export const inWorldView = () => ['driver', 'sight', 'periscope', 'foot'].includes(G.mode);
export const insideTank = () => G.mode !== 'foot';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
