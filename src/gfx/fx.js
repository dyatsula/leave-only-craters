// Particles, snow, and the fixed pool of dynamic lights.
import * as THREE from 'three';
import { G, rand } from '../core/state.js';
import { glowTexture } from './lowpoly.js';

const SOFT = glowTexture('rgba(200,200,200,.9)', 'rgba(120,120,120,0)');
const FIRE = glowTexture('rgba(255,210,120,1)', 'rgba(255,60,0,0)');
const pool = [];
let scene, snow;

export const Fx = {
  lights: {},

  init(s) {
    scene = s;
    for (let i = 0; i < 90; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, transparent: true, depthWrite: false }));
      sp.visible = false; scene.add(sp);
      pool.push({ sp, life: 0, max: 1, v: new THREE.Vector3(), grow: 0, g: 0, base: 1, op: 1 });
    }
    const n = 220, pos = new Float32Array(n * 3);
    for (let i = 0; i < n * 3; i++) pos[i] = rand(-30, 30);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // Sparse ash and sleet drifting down, not a snowfall.
    snow = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x6d6862, size: 0.045, transparent: true, opacity: 0.55, depthWrite: false }));
    snow.frustumCulled = false; scene.add(snow);

    const L = this.lights;
    L.flare = new THREE.PointLight(0xffdfc8, 0, 200, 1.1); scene.add(L.flare);
    L.fire = new THREE.PointLight(0xff7a30, 0, 50, 1.4); scene.add(L.fire);
    L.blast = new THREE.PointLight(0xffc080, 0, 260, 1.1); scene.add(L.blast);
    L.spot = new THREE.SpotLight(0xfff0d0, 0, 70, 0.42, 0.55, 1.1);
    scene.add(L.spot); scene.add(L.spot.target);
  },

  spawn(p, o = {}) {
    const f = pool.find((x) => x.life <= 0);
    if (!f) return;
    f.sp.position.copy(p);
    f.sp.material.map = o.fire ? FIRE : SOFT;
    f.sp.material.blending = o.fire ? THREE.AdditiveBlending : THREE.NormalBlending;
    f.sp.material.color.set(o.color ?? 0xffffff);
    f.sp.visible = true;
    f.max = f.life = o.life ?? 1.5;
    f.base = o.size ?? 2; f.grow = o.grow ?? 1; f.op = o.op ?? 0.7; f.g = o.g ?? 0;
    f.v.set(o.vx ?? 0, o.vy ?? 0.8, o.vz ?? 0);
    f.sp.scale.setScalar(f.base);
  },

  smoke(p, n = 1, size = 3) {
    for (let i = 0; i < n; i++) {
      this.spawn(new THREE.Vector3(p.x + rand(-1, 1), p.y + rand(0, 1), p.z + rand(-1, 1)),
        { color: 0x3a3a3a, size, grow: 2.2, life: rand(2, 4), vy: rand(0.8, 2), vx: rand(-0.5, 0.5), vz: rand(-0.5, 0.5), op: 0.55 });
    }
  },

  blast(p, r) {
    const L = this.lights;
    L.blast.position.set(p.x, p.y + 12, p.z);
    L.blast.intensity = 900;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, s = rand(4, r * 0.55);
      this.spawn(new THREE.Vector3(p.x, p.y + 1, p.z), { fire: true, size: rand(8, r * 0.8), grow: 2.2, life: rand(0.4, 0.9), vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(5, 24), op: 1 });
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2, s = rand(1, r * 0.3);
      this.spawn(new THREE.Vector3(p.x, p.y + 1, p.z), { color: 0x2a2622, size: rand(7, 16), grow: 2.4, life: rand(3, 7), vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(3, 16), op: 0.8 });
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2, s = rand(6, 22);
      this.spawn(new THREE.Vector3(p.x, p.y + 1, p.z), { color: 0x1a1612, size: rand(0.5, 1.4), grow: 0, life: rand(1, 2.2), vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(10, 32), g: 26, op: 1 });
    }
  },

  update(dt) {
    for (const f of pool) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) { f.sp.visible = false; continue; }
      f.v.y -= f.g * dt;
      f.sp.position.addScaledVector(f.v, dt);
      const t = 1 - f.life / f.max;
      f.sp.scale.setScalar(f.base * (1 + f.grow * t));
      f.sp.material.opacity = f.op * (1 - t);
    }
    // Point size is scaled by the window, but we render to the tape, so undo that.
    snow.material.size = 0.07 * 480 / innerHeight;
    // Snow wraps in a box around the camera so it never runs out.
    const cam = G.viewPos, a = snow.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i) + Math.sin(G.t * 0.7 + i) * dt * 0.6 - dt * 1.1, y = a.getY(i) - dt * 1.5, z = a.getZ(i) - dt * 0.6;
      if (x - cam.x > 30) x -= 60; else if (x - cam.x < -30) x += 60;
      if (y - cam.y > 18) y -= 36; else if (y - cam.y < -18) y += 36;
      if (z - cam.z > 30) z -= 60; else if (z - cam.z < -30) z += 60;
      a.setXYZ(i, x, y, z);
    }
    a.needsUpdate = true;
    this.lights.blast.intensity *= Math.exp(-dt * 4);
  },
};
