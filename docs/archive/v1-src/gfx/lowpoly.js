// Low-poly mesh builder and PS1-style vertex snapping.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const SNAP = 'vec2(480.0,360.0)';

export function ps1(mat) {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
       if (gl_Position.w > 0.0) gl_Position.xy = floor(gl_Position.xy / gl_Position.w * ${SNAP}) / ${SNAP} * gl_Position.w;`,
    );
  };
  return mat;
}

export const solid = (color, o = {}) => ps1(new THREE.MeshLambertMaterial({ color, flatShading: true, ...o }));
export const vcMat = ps1(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));

const tmpC = new THREE.Color();
const tmpM = new THREE.Matrix4();
const tmpE = new THREE.Euler();
const tmpQ = new THREE.Quaternion();
const ONE = new THREE.Vector3(1, 1, 1);

// Accumulates primitives with per-face color jitter, then merges them into one draw call.
export class Builder {
  constructor() { this.geos = []; this.m = new THREE.Matrix4(); this.stack = []; }

  push(p = [0, 0, 0], r = [0, 0, 0]) {
    this.stack.push(this.m.clone());
    tmpQ.setFromEuler(tmpE.set(r[0], r[1], r[2], 'YXZ'));
    tmpM.compose(new THREE.Vector3(...p), tmpQ, ONE);
    this.m.multiply(tmpM);
    return this;
  }
  pop() { this.m = this.stack.pop(); return this; }

  add(geo, color, p = [0, 0, 0], r = [0, 0, 0], jitter = 0.12) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    tmpQ.setFromEuler(tmpE.set(r[0], r[1], r[2], 'YXZ'));
    tmpM.compose(new THREE.Vector3(...p), tmpQ, ONE);
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(this.m, tmpM));
    tmpC.set(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 3) {
      const k = 1 + (Math.random() - 0.5) * jitter * 2;
      for (let v = 0; v < 3; v++) {
        col[(i + v) * 3] = tmpC.r * k; col[(i + v) * 3 + 1] = tmpC.g * k; col[(i + v) * 3 + 2] = tmpC.b * k;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.geos.push(g);
    return this;
  }

  box(w, h, d, c, p, r, j) { return this.add(new THREE.BoxGeometry(w, h, d), c, p, r, j); }
  cyl(rt, rb, h, seg, c, p, r, j) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), c, p, r, j); }
  ball(rad, c, p, r, j) { return this.add(new THREE.IcosahedronGeometry(rad, 0), c, p, r, j); }
  // Box whose top face is scaled, for casemates and sloped plates.
  taper(w, h, d, topX, topZ, c, p, r, j) {
    const g = new THREE.BoxGeometry(w, h, d);
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) if (a.getY(i) > 0) { a.setX(i, a.getX(i) * topX); a.setZ(i, a.getZ(i) * topZ); }
    return this.add(g, c, p, r, j);
  }

  build(mat = vcMat) {
    if (!this.geos.length) return new THREE.Group();
    const mesh = new THREE.Mesh(mergeGeometries(this.geos, false), mat);
    this.geos = [];
    return mesh;
  }
}

export function chalkTexture(text, opts = {}) {
  const c = document.createElement('canvas');
  c.width = opts.w || 128; c.height = opts.h || 32;
  const x = c.getContext('2d');
  x.fillStyle = opts.bg || 'rgba(0,0,0,0)';
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = opts.fg || '#ddd8c8';
  x.font = `italic bold ${Math.floor(c.height * 0.62)}px "Comic Sans MS","Segoe Print",cursive`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(16, 16, 1, 16, 16, 16);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
