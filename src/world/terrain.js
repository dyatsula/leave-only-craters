// Deformable heightfield. Blasts dig real craters and every system samples this grid.
import * as THREE from 'three';
import { vcMat } from '../gfx/lowpoly.js';
import { CAMP_Z, LEVEL_END_Z, TUNNEL_Z, smooth, clamp } from '../core/state.js';

const CELL = 6, X0 = -360, Z0 = 100, NX = 121, NZ = 280;
const heights = new Float32Array(NX * NZ);
const colors = new Float32Array(NX * NZ * 3);
let geo;

function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, z) => vnoise(x, z) * 0.6 + vnoise(x * 2.1, z * 2.1) * 0.28 + vnoise(x * 4.3, z * 4.3) * 0.12;

export const roadX = (z) => 42 * Math.sin(z * 0.0058) + 18 * Math.sin(z * 0.017 + 1);

// Half-width of the playable corridor: a narrow road walled in by forest, opening into a small
// clearing for the camp. Gates are just the road being blocked.
export function halfW(z) {
  const w = 8.5 + 15 * Math.exp(-(((z - CAMP_Z) / 30) ** 2));
  // Funnels down to the tunnel mouth over the last 25 m.
  const k = smooth(TUNNEL_Z + 45, TUNNEL_Z, z);
  return w + (0.6 - w) * k;
}

function baseHeight(x, z) {
  const d = Math.abs(x - roadX(z));
  let h = (fbm(x * 0.012, z * 0.012) - 0.5) * 7 + (fbm(x * 0.06, z * 0.06) - 0.5) * 1.6;
  const roadH = (fbm(roadX(z) * 0.012, z * 0.012) - 0.5) * 7;
  h += (roadH - h) * (1 - smooth(7, 22, d));
  return h;
}

export function heightAt(x, z) {
  const u = clamp((x - X0) / CELL, 0, NX - 1.001), v = clamp((Z0 - z) / CELL, 0, NZ - 1.001);
  const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
  const a = heights[i + j * NX], b = heights[i + 1 + j * NX], c = heights[i + (j + 1) * NX], d = heights[i + 1 + (j + 1) * NX];
  return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
}

function paint(i, j) {
  const x = X0 + i * CELL, z = Z0 - j * CELL, k = (i + j * NX) * 3;
  const d = Math.abs(x - roadX(z));
  // Churned mud, darker where it's wet, with only a few patches of grey slush left.
  const slush = smooth(0.7, 0.82, fbm(x * 0.03 + 9, z * 0.03)) * 0.35;
  const wet = smooth(0.45, 0.65, fbm(x * 0.07 + 3, z * 0.07 - 5));
  const n = 0.85 + hash(i, j) * 0.3;
  let r = 0.075 - wet * 0.025, g = 0.058 - wet * 0.02, b = 0.04 - wet * 0.012;
  r += (0.17 - r) * slush; g += (0.165 - g) * slush; b += (0.16 - b) * slush;
  // The road is ruts and standing water.
  const road = 1 - smooth(4, 9, d);
  r += (0.042 - r) * road; g += (0.034 - g) * road; b += (0.028 - b) * road;
  colors[k] = r * n; colors[k + 1] = g * n; colors[k + 2] = b * n;
}

// Bowl with a raised rim. dirty=false defers the GPU upload during world generation.
export function crater(cx, cz, r, depth, dirty = true) {
  const i0 = Math.max(0, Math.floor((cx - r * 1.5 - X0) / CELL)), i1 = Math.min(NX - 1, Math.ceil((cx + r * 1.5 - X0) / CELL));
  const j0 = Math.max(0, Math.floor((Z0 - cz - r * 1.5) / CELL)), j1 = Math.min(NZ - 1, Math.ceil((Z0 - cz + r * 1.5) / CELL));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = X0 + i * CELL, z = Z0 - j * CELL, d = Math.hypot(x - cx, z - cz) / r;
    if (d >= 1.5) continue;
    const idx = i + j * NX;
    if (d < 1) {
      heights[idx] -= depth * (1 - d * d);
      const s = 0.3 + 0.5 * d;
      colors[idx * 3] *= s; colors[idx * 3 + 1] *= s; colors[idx * 3 + 2] *= s;
    } else heights[idx] += depth * 0.3 * Math.sin((d - 1) / 0.5 * Math.PI);
  }
  if (dirty && geo) syncGeometry();
}

function syncGeometry() {
  const p = geo.attributes.position;
  for (let i = 0; i < NX * NZ; i++) p.setY(i, heights[i]);
  p.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
  geo.computeBoundingSphere();
}

export function buildTerrain(craters) {
  const pos = new Float32Array(NX * NZ * 3);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + i * CELL, z = Z0 - j * CELL, idx = i + j * NX;
    heights[idx] = baseHeight(x, z);
    pos[idx * 3] = x; pos[idx * 3 + 2] = z;
    paint(i, j);
  }
  for (const c of craters) crater(c.x, c.z, c.r, c.d, false);
  for (let i = 0; i < NX * NZ; i++) pos[i * 3 + 1] = heights[i];
  const idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
  let q = 0;
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = i + j * NX, b = a + 1, c = a + NX, d = c + 1;
    idx[q++] = a; idx[q++] = b; idx[q++] = c; idx[q++] = b; idx[q++] = d; idx[q++] = c;
  }
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, vcMat);
  m.frustumCulled = false;
  return m;
}

// Keeps anything inside the corridor, returning true if it had to push.
export function clampToCorridor(p, margin = 6) {
  const w = halfW(p.z) + margin, rx = roadX(p.z);
  let hit = false;
  if (p.x > rx + w) { p.x = rx + w; hit = true; }
  if (p.x < rx - w) { p.x = rx - w; hit = true; }
  if (p.z > 66) { p.z = 66; hit = true; }
  if (p.z < LEVEL_END_Z - 12) { p.z = LEVEL_END_Z - 12; hit = true; }
  return hit;
}
