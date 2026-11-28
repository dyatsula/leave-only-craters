// Low-res render target + VHS composite. The shader is the game's only "meter" for Dread and tape wear.
import * as THREE from 'three';

const W = 640, H = 480;

const FRAG = `
uniform sampler2D tex; uniform float t, dread, wear, glitch, fade;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
vec3 rgb2yiq(vec3 c){ return vec3(dot(c,vec3(.299,.587,.114)),dot(c,vec3(.596,-.274,-.322)),dot(c,vec3(.211,-.523,.312))); }
vec3 yiq2rgb(vec3 c){ return vec3(c.x+.956*c.y+.621*c.z,c.x-.272*c.y-.647*c.z,c.x-1.106*c.y+1.703*c.z); }
void main(){
  vec2 uv = vUv;
  vec2 cc = uv-.5; uv = .5 + cc*(1.0 + dot(cc,cc)*.07); // tube curvature
  // Calm by default: the tape only misbehaves when Dread, wear or a blast push it to.
  float amt = dread*dread*.6 + wear*.03 + glitch*.9;
  float line = floor(uv.y*480.0);
  uv.x += (hash(vec2(line,floor(t*24.)))-.5)*.0012*amt;
  float bandY = fract(t*.07 + sin(t*.21)*.3);
  float band = smoothstep(.04*amt,0.0,abs(uv.y-bandY));
  uv.x += band*(hash(vec2(line,t))-.5)*.03*amt;
  // Slight chroma smear.
  vec3 y = rgb2yiq(texture2D(tex,uv).rgb);
  vec3 ch = rgb2yiq(texture2D(tex,uv+vec2(-.0012,0.)).rgb);
  vec3 c = yiq2rgb(vec3(y.x, ch.y*.92, ch.z*.92));
  c = pow(max(c,0.0), vec3(1.0/2.2));
  float n = hash(uv*vec2(640.,480.)+t*61.);
  c += (n-.5)*(.012+.02*dread+.004*wear+glitch*.1);
  c += band*n*.08*amt;
  c = c*vec3(1.01,.99,.98)+vec3(.012,.013,.016);
  float v = 1.-dot(cc,cc)*(1.0+dread*.9);
  c *= v;
  c *= 1.-fade;
  if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) c = vec3(0.);
  gl_FragColor = vec4(c,1.);
}`;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.u = { tex: { value: this.rt.texture }, t: { value: 0 }, dread: { value: 0 }, wear: { value: 0 }, glitch: { value: 0 }, fade: { value: 0 } };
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
  begin() { this.r.setRenderTarget(this.rt); this.r.clear(); }
  end() { this.r.setRenderTarget(null); this.r.clear(); this.r.render(this.scene, this.cam); }
}
