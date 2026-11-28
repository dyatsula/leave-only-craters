// Paces the horror: spawns the Drowned from accumulated noise, plants phantom scares from Dread.
import { G, clamp, rand, lerp, insideTank } from '../core/state.js';
import { roadX, halfW } from '../world/terrain.js';
import { Sfx } from '../core/audio.js';

// The Drowned are switched off for now. Every spawn, including the bell's, goes through spawnNear.
const SPAWN_DROWNED = false;
const CAPS = [5, 8, 12];
let spawnT = 12, phantomT = 18;

export const Director = {
  reset() { spawnT = 14; phantomT = 18; G.heat = 0; },

  spawnNear(n = 1, min = 34, max = 80) {
    if (!SPAWN_DROWNED) return;
    const c = G.mode === 'foot' ? G.player.pos : G.tank.pos;
    for (let i = 0; i < n; i++) {
      const e = G.enemies.find((x) => x.state === 'off');
      if (!e) return;
      for (let tries = 0; tries < 8; tries++) {
        const a = Math.random() * Math.PI * 2, d = rand(min, max);
        const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        if (Math.abs(x - roadX(z)) > halfW(z) + 4) continue;
        if (G.colliders.some((k) => !k.dead && Math.hypot(k.x - x, k.z - z) < k.r + 1)) continue;
        e.spawn(x, z);
        e.hearNoise(G.tank.pos.x, G.tank.pos.z);
        break;
      }
    }
  },

  update(dt) {
    G.heat = Math.max(0, G.heat - dt * 1.6);
    spawnT -= dt;
    const alive = G.enemies.filter((e) => e.state !== 'off' && e.state !== 'dead').length;
    if (spawnT <= 0) {
      spawnT = lerp(22, 5, G.heat / 100) * rand(0.8, 1.25);
      const cap = CAPS[G.reel] + Math.floor(G.wear / 2);
      if (alive < cap && !(G.heat < 4 && G.t < 30)) this.spawnNear(1 + (G.heat > 55 ? 1 : 0));
    }
    this.updateDread(dt);
  },

  updateDread(dt) {
    const p = G.player, t = G.tank;
    let d = 0;
    if (insideTank()) {
      if (!t.lampOn && !p.torchOn) d += 1.1; else d -= 0.75;
      if (t.engineOn) d -= 0.15;
      if (t.radioOn && t.batt > 0 && !G.fired.length) d -= 0.2;
    } else {
      d += p.torchOn ? 0.5 : 1;
      const far = t.pos.distanceTo(p.pos);
      if (far > 60) d += 0.5;
    }
    const hull = G.hullSlots.filter(Boolean).length;
    d += hull * 0.8;
    if (G.intruders.length) d += 5;
    if (G.bell?.phase === 'near') d += 0.9;
    const c = insideTank() ? t.pos : p.pos;
    for (const e of G.enemies) {
      if (e.state === 'off' || e.state === 'dead') continue;
      if (Math.hypot(e.x - c.x, e.z - c.z) < 18) { d += 1; break; }
    }
    G.dread = clamp(G.dread + d * dt, 0, 100);

    // Phantoms: the tape can't tell what's real at high Dread, and neither can you.
    phantomT -= dt;
    if (phantomT <= 0 && G.dread > 48) {
      phantomT = rand(9, 26) * (1.4 - G.dread / 100);
      const r = Math.random();
      if (r < 0.5 && insideTank()) {
        const pan = rand(-1, 1);
        Sfx.knock(pan, 0.3); setTimeout(() => Sfx.knock(pan, 0.3), 280);
      } else if (r < 0.75) Sfx.whisper();
      else { Sfx.static(0.5, 0.2); G.post.u.glitch.value = Math.max(G.post.u.glitch.value, 0.5); }
    }
  },
};
