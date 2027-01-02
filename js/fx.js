import * as THREE from 'three';
import { rnd } from './util.js';

export class Streaks {
  constructor(max) {
    this.max = max; this.n = 0; this.head = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.d = new Float32Array(max * 4);
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.ap = new THREE.InstancedBufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage);
    this.av = new THREE.InstancedBufferAttribute(this.v, 3).setUsage(THREE.DynamicDrawUsage);
    this.ad = new THREE.InstancedBufferAttribute(this.d, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iP', this.ap); g.setAttribute('iV', this.av); g.setAttribute('iD', this.ad);
    g.instanceCount = max;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uE: { value: new THREE.Color() }, uHot: { value: new THREE.Color() }, uStretch: { value: .035 }, uGain: { value: 1 }, uClear: { value: [new THREE.Vector4(), new THREE.Vector4()] } },
      vertexShader: `attribute vec3 iP,iV; attribute vec4 iD; varying vec2 q; varying vec2 k; varying vec2 wp; uniform float uStretch;
        void main(){ q=position.xy; float a=iD.y>0.?clamp(iD.x/iD.y,0.,1.):0.; k=vec2(a,iD.w);
          vec4 c=viewMatrix*vec4(iP,1.); vec3 v=(viewMatrix*vec4(iV,0.)).xyz; float sp=length(v.xy); vec2 d=sp>1e-4?v.xy/sp:vec2(0.,1.);
          float w=iD.z*sqrt(a)*step(.0001,a); float l=w+sp*uStretch*step(.0001,a);
          c.xy+=d*q.x*l+vec2(-d.y,d.x)*q.y*w; wp=c.xy; gl_Position=projectionMatrix*c; }`,
      fragmentShader: `varying vec2 q; varying vec2 k; varying vec2 wp; uniform vec3 uE,uHot; uniform vec4 uClear[2]; uniform float uGain;
        void main(){ float cl=1.; for(int i=0;i<2;i++) if(uClear[i].z>0.) cl*=1.-uClear[i].w*(1.-smoothstep(.55,1.15,length(wp-uClear[i].xy)/uClear[i].z)); float s=(1.-abs(q.y))*(1.-q.x*q.x); s=smoothstep(.05,.5,s); if(k.x<=0.) discard;
          gl_FragColor=vec4(mix(uE*1.3,uHot*2.4,k.y)*s*min(1.,k.x*2.5)*uGain*cl,1.); }`
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false;
  }
  emit(x, y, z, vx, vy, vz, life, size, heat = Math.random()) {
    const i = this.head; this.head = (i + 1) % this.max;
    this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.d.set([life, life, size, heat], i * 4);
  }
  clear() { this.d.fill(0); }
  update(dt, force, drag = 0) {
    const { p, v, d } = this, k = Math.exp(-drag * dt);
    for (let i = 0; i < this.max; i++) {
      if (d[i * 4] <= 0) continue;
      d[i * 4] -= dt;
      if (force && force(i * 3, p, v, dt) === false) d[i * 4] = 0;
      for (let c = 0; c < 3; c++) { v[i * 3 + c] *= k; p[i * 3 + c] += v[i * 3 + c] * dt; }
    }
    this.ap.needsUpdate = this.av.needsUpdate = this.ad.needsUpdate = true;
  }
}

export class Bolts {
  constructor(maxVerts = 3000) {
    this.max = maxVerts; this.n = 0;
    this.pos = new Float32Array(maxVerts * 3); this.side = new Float32Array(maxVerts * 2);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', this.a = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('s', this.b = new THREE.BufferAttribute(this.side, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uE: { value: new THREE.Color() }, uHot: { value: new THREE.Color() } },
      vertexShader: `attribute vec2 s; varying vec2 k; void main(){ k=s; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 k; uniform vec3 uE,uHot; void main(){ float e=1.-abs(k.x);
        gl_FragColor=vec4((uE*smoothstep(0.,.6,e)*1.1+uHot*smoothstep(.45,.75,e)*2.6)*k.y,1.); }`
    });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; g.setDrawRange(0, 0);
  }
  begin() { this.n = 0; }
  bolt(x0, y0, x1, y1, z, width, jag, gain = 1, depth = 0) {
    const L = Math.hypot(x1 - x0, y1 - y0); if (L < 1e-4) return;
    const seg = Math.max(4, Math.min(22, Math.round(L / (width * 6)))), nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    let px = x0, py = y0, pw = width * .3;
    for (let i = 1; i <= seg; i++) {
      const t = i / seg, env = Math.sin(Math.PI * t), o = i === seg ? 0 : (Math.random() - .5) * 2 * jag * L * (0.35 + env * .65);
      const x = x0 + (x1 - x0) * t + nx * o, y = y0 + (y1 - y0) * t + ny * o, w = width * (0.35 + env * .65);
      this.quad(px, py, pw, x, y, w, z, gain); px = x; py = y; pw = w;
      if (depth < 2 && Math.random() < .16) {
        const a = Math.atan2(y1 - y0, x1 - x0) + rnd(-1, 1), l = L * rnd(.12, .32);
        this.bolt(x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, z, width * .55, jag, gain * .8, depth + 1);
      }
    }
  }
  quad(x0, y0, w0, x1, y1, w1, z, g) {
    if (this.n + 6 > this.max) return;
    const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
    const P = [[x0 + nx * w0, y0 + ny * w0, 1], [x0 - nx * w0, y0 - ny * w0, -1], [x1 + nx * w1, y1 + ny * w1, 1],
      [x1 + nx * w1, y1 + ny * w1, 1], [x0 - nx * w0, y0 - ny * w0, -1], [x1 - nx * w1, y1 - ny * w1, -1]];
    for (const [x, y, s] of P) { this.pos.set([x, y, z], this.n * 3); this.side.set([s, g], this.n * 2); this.n++; }
  }
  end() { this.geo.setDrawRange(0, this.n); this.a.needsUpdate = this.b.needsUpdate = true; }
}
