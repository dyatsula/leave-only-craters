// Single shared game state. Every system reads and writes here.
import * as THREE from 'three';

// Walt and the three men who didn't get up. Only Walt is alive.
export const CREW = [
  { id: 'HALE', full: 'SGT. HALE', role: 'Squad leader' },
  { id: 'FINCH', full: 'CPL. FINCH', role: 'Tank man, British' },
  { id: 'PIKE', full: 'PVT. PIKE', role: 'The joker' },
];

// Level 1, the forest road. Z runs north into negative numbers.
export const CAMP_Z = 24;
export const GATE_Z = [-260, -780]; // log blockade, German roadblock
export const MINE_Z = -500;
export const LEVEL_END_Z = -860;
export const TUNNEL_Z = LEVEL_END_Z; // the tunnel mouth in the mountain at the end of the road
export const TUNNEL_HALF_W = 4.6;
export const CHURCH_Z = -1290; // Unused until later levels.

export const G = {
  mode: 'title', // title|intro|interior|driver|sight|periscope|crank|trolley|ram|foot|mine|dead|ending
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
    yaw: 0, pitch: 0, carrying: null, bandages: 0, charges: 3, tubeLoaded: true, tubeT: 0, tubeHold: false, flares: 2, cigs: 1, lastHit: 0,
  },
  usable: null,
  storyDone: {},
};

export const isFired = (id) => G.fired.includes(id);
export const inWorldView = () => ['driver', 'sight', 'periscope', 'foot', 'mine'].includes(G.mode);
export const onFoot = () => G.mode === 'foot' || G.mode === 'mine';
export const insideTank = () => !onFoot();

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
