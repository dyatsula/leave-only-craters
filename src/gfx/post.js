// Low-res render target + a digital-artifact composite: grain, a little chroma smear, and blocky
// compression glitches. No screen curvature, scanlines or vignette; it should feel corrupted, not old.
import * as THREE from 'three';

const ROWS = 480; // internal resolution height; width follows the window's aspect

const FRAG = `
uniform sampler2D tex; uniform vec2 res; uniform float t, dread, wear, glitch, fade;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 uv = vUv;
  float amt = .1 + dread*.5 + wear*.03 + glitch;
  float frame = floor(t*18.);

  // Macroblocks: now and then a 16px block freezes to its corner colour or slips sideways,
  // the way a corrupted video stream does.
  vec2 blockPx = vec2(16.);
  vec2 block = floor(uv*res/blockPx);
  float bh = hash(block + frame*.37);
  float corrupt = step(1. - .0005*amt - .01*glitch, bh);
  vec2 buv = (block*blockPx + .5)/res;
  uv = mix(uv, buv + vec2((hash(block+frame)-.5)*.04*glitch, 0.), corrupt*step(.5, hash(block*1.7+frame)));

  // Occasional torn rows.
  float row = floor(uv.y*res.y/3.);
  float tear = step(1. - .0006*amt - .035*glitch, hash(vec2(row, frame)));
  uv.x += tear*(hash(vec2(row*1.3, frame))-.5)*.08;

  vec3 c = texture2D(tex, uv).rgb;
  // A small chroma split.
  float split = (.0008 + .003*glitch + .001*dread);
  c.r = texture2D(tex, uv + vec2(split, 0.)).r;
  c.b = texture2D(tex, uv - vec2(split, 0.)).b;
  c = mix(c, texture2D(tex, buv).rgb*vec3(1.05,.95,1.1), corrupt*.7);

  c = pow(max(c, 0.), vec3(1./2.2));
  // Grain: per pixel, re-rolled every frame, stronger in the dark like a real sensor.
  float n = hash(floor(uv*res) + fract(t*7.13)*91.);
  float luma = dot(c, vec3(.299,.587,.114));
  c += (n-.5)*(.014 + .018*dread + .14*glitch)*(1.2 - luma);
  // Colour noise speckle.
  c += (vec3(hash(uv*res+t), hash(uv*res+t*1.3), hash(uv*res+t*1.7))-.5)*.004*amt;
  c *= 1. - fade;
  gl_FragColor = vec4(c, 1.);
}`;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.u = { tex: { value: this.rt.texture }, res: { value: new THREE.Vector2(640, ROWS) }, t: { value: 0 }, dread: { value: 0 }, wear: { value: 0 }, glitch: { value: 0 }, fade: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.quad = new THREE.Mesh(g, this.mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.Camera();
  }
  // Keeps the internal resolution at a fixed height with the window's aspect ratio.
  resize(aspect) {
    const w = Math.round(ROWS * aspect);
    if (this.rt.width !== w) { this.rt.setSize(w, ROWS); this.u.res.value.set(w, ROWS); }
  }
  begin() { this.r.setRenderTarget(this.rt); this.r.clear(); }
}
