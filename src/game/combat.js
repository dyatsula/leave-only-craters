// Noise, blasts, the 38 cm round, small arms. Everything loud goes through noise().
import * as THREE from 'three';
import { G, clamp, rand } from '../core/state.js';
import { heightAt, crater } from '../world/terrain.js';
import { fellTreesNear } from '../world/world.js';
import { Sfx } from '../core/audio.js';
import { Fx } from '../gfx/fx.js';
import { HUD } from './hud.js';

export const BLAST_R = 34;

export function noise(x, z, r) {
  G.heat = clamp(G.heat + r / 90, 0, 100);
  for (const e of G.enemies) {
    if (e.state === 'off' || e.state === 'dead' || e.state === 'hull' || e.state === 'climb') continue;
    if (Math.hypot(e.x - x, e.z - z) < r) e.hearNoise(x, z);
  }
}

export function hurtPlayer(n, why) {
  const p = G.player;
  p.hp -= n;
  p.lastHit = G.t;
  G.dread = clamp(G.dread + n * 0.4, 0, 100);
  HUD.hurt();
  G.shake = Math.max(G.shake, 0.3);
  if (p.hp <= 0) { p.hp = 0; G.onDeath?.(why); }
}

const shells = [];
const shellGeo = new THREE.CylinderGeometry(0.2, 0.2, 1.3, 6).rotateX(Math.PI / 2);
const shellMat = new THREE.MeshBasicMaterial({ color: 0x1a1a14 });
let shellMesh;

export function fireShell(pos, dir) {
  if (!shellMesh) { shellMesh = new THREE.Mesh(shellGeo, shellMat); G.scene.add(shellMesh); }
  shellMesh.visible = true;
  shells.push({ p: pos.clone(), v: dir.clone().multiplyScalar(48), d: dir.clone(), t: 0, m: shellMesh });
}

const A_THRUST = 110, THRUST_T = 1.2, GRAV = 4;

// Runs the same ballistics forward with the tank's current aim, for the sight's range drum.
export function predictRange(pos, dir) {
  const p = pos.clone(), v = dir.clone().multiplyScalar(48);
  let t = 0;
  const step = 0.05;
  while (t < MAX_FLIGHT) {
    if (t < THRUST_T) v.addScaledVector(dir, A_THRUST * step);
    v.y -= GRAV * step;
    p.addScaledVector(v, step);
    t += step;
    if (p.y <= heightAt(p.x, p.z)) break;
    if (G.colliders.some((c) => !c.dead && Math.hypot(p.x - c.x, p.z - c.z) < c.r + 2 && p.y < heightAt(c.x, c.z) + 6)) break;
  }
  return Math.hypot(p.x - pos.x, p.z - pos.z);
}

const MAX_FLIGHT = 2.6; // seconds; about 400 m. Past the fog, the round just comes down.
const SUBSTEPS = 4; // At ~190 m/s a round crosses a 10 m obstacle inside one frame.

function shellHits(s) {
  if (s.p.y <= heightAt(s.p.x, s.p.z) || s.t > MAX_FLIGHT) return true;
  for (const c of G.colliders) {
    if (c.dead) continue;
    if (Math.hypot(s.p.x - c.x, s.p.z - c.z) < c.r && s.p.y < heightAt(c.x, c.z) + 6) return true;
  }
  return !!(G.dog?.alive && Math.hypot(s.p.x - G.dog.x, s.p.z - G.dog.z) < 5 && s.p.y < heightAt(G.dog.x, G.dog.z) + 4);
}

export function updateShells(dt) {
  const h = dt / SUBSTEPS;
  for (let i = shells.length - 1; i >= 0; i--) {
    const s = shells[i];
    let boom = false;
    for (let k = 0; k < SUBSTEPS && !boom; k++) {
      s.t += h;
      if (s.t < THRUST_T) s.v.addScaledVector(s.d, A_THRUST * h);
      s.v.y -= GRAV * h;
      s.p.addScaledVector(s.v, h);
      boom = shellHits(s);
    }
    s.m.position.copy(s.p);
    s.m.lookAt(s.p.clone().add(s.v));
    if (Math.random() < dt * 60) Fx.spawn(s.p.clone(), { fire: s.t < THRUST_T, color: 0x505050, size: s.t < THRUST_T ? 2.4 : 1.2, grow: 1.5, life: s.t < THRUST_T ? 0.5 : 1.2, vy: 0.2, op: 0.7 });
    if (boom) {
      s.m.visible = false;
      shells.splice(i, 1);
      explode(s.p.x, s.p.z);
    }
  }
}

export function explode(x, z) {
  const y = heightAt(x, z);
  crater(x, z, 15, 3.4);
  Fx.blast({ x, y, z }, BLAST_R);
  Sfx.explosion(x, z);
  noise(x, z, 650);
  G.heat = clamp(G.heat + 40, 0, 100);
  fellTreesNear(x, z, BLAST_R * 0.8);
  const tank = G.tank;
  const dTank = Math.hypot(x - tank.pos.x, z - tank.pos.z);
  G.shake = Math.max(G.shake, clamp(1.6 - dTank / 300, 0.2, 1.8));
  if (dTank < 48) {
    tank.damage((48 - dTank) * 2.1, 'YOUR OWN ROUND');
    HUD.caption('TOO CLOSE. THE BLAST COMES BACK THROUGH THE ARMOR.', 3);
    Sfx.deafen(5);
  }
  for (const e of G.enemies) {
    if (e.state === 'off' || e.state === 'dead') continue;
    const d = Math.hypot(e.x - x, e.z - z);
    // The watchers stand well off the road: only a round aimed at one takes it.
    if (e.state === 'watch' ? d < 7 : d < BLAST_R) { if (e.state === 'watch') e.shotAt = true; e.kill(); }
  }
  if (G.mode === 'foot') {
    const d = Math.hypot(x - G.player.pos.x, z - G.player.pos.z);
    if (d < BLAST_R) hurtPlayer((BLAST_R - d) * 4, 'YOUR OWN ROUND');
  }
  for (const g of G.gates) {
    if (g.alive && Math.hypot(x - g.x, z - g.z) < g.r) G.onGate?.(g);
  }
  if (G.dog?.alive && Math.hypot(x - G.dog.x, z - G.dog.z) < 27) G.dog.kill();
  G.onExplode?.(x, z, BLAST_R);
}

// Hitscan vs the Drowned, used by the pistol. Returns the enemy hit, or null.
const oc = new THREE.Vector3();
export function raycastEnemies(origin, dir, maxD = 160) {
  let best = null, bd = maxD;
  for (const e of G.enemies) {
    if (['off', 'dead', 'rise'].includes(e.state)) continue;
    oc.set(e.x - origin.x, e.y + 1.1 - origin.y, e.z - origin.z);
    const t = oc.dot(dir);
    if (t < 0 || t > bd) continue;
    const perp = oc.lengthSq() - t * t;
    if (perp < 0.8 * 0.8) { best = e; bd = t; }
  }
  return best;
}

export function closeDefense() {
  const P = G.player;
  if (!P.tubeLoaded) { if (P.charges <= 0) { Sfx.dryClick(); HUD.caption('NO CHARGES LEFT FOR THE ROOF TUBE.', 2); } return; }
  P.charges--; P.tubeLoaded = false; P.tubeT = 0;
  const t = G.tank;
  Sfx.shot(1); Sfx.thud(1);
  setTimeout(() => {
    Sfx.explosion(t.pos.x, t.pos.z);
    Fx.blast({ x: t.pos.x, y: t.pos.y + 3, z: t.pos.z }, 12);
    G.shake = Math.max(G.shake, 0.7);
    let n = 0;
    for (const e of G.enemies) {
      if (e.state === 'off' || e.state === 'dead') continue;
      if (e.state === 'hull' || e.state === 'climb' || Math.hypot(e.x - t.pos.x, e.z - t.pos.z) < 11) { e.kill(); n++; }
    }
    t.hatchPry = Math.max(0, t.hatchPry - 0.5);
    HUD.caption(n ? 'SHRAPNEL RAKES THE ROOF. THE BANGING STOPS.' : 'SHRAPNEL RAKES THE ROOF. NOTHING WAS THERE.', 3);
  }, 450);
  noise(t.pos.x, t.pos.z, 260);
}

export function fireFlare() {
  const P = G.player;
  if (P.flares <= 0) { Sfx.dryClick(); return; }
  P.flares--;
  Sfx.flare();
  G.flareT = 22;
  noise(G.tank.pos.x, G.tank.pos.z, 170);
  const src = G.mode === 'foot' ? P.pos : G.tank.pos;
  Fx.lights.flare.position.set(src.x + rand(-20, 20), heightAt(src.x, src.z) + 65, src.z + rand(-40, -10));
}
