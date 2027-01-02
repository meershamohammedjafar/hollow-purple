import * as THREE from 'three';
import { NOISE, QUAD_VS } from './glsl.js';

const mat = (fs, u) => new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
const T = () => ({ value: null });

export class Post {
  constructor(renderer) {
    this.r = renderer; this.cam = new THREE.Camera(); this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 });
    this.freeze = new THREE.WebGLRenderTarget(4, 4, o);
    this.mips = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, o));
    this.down = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float k;
      void main(){ vec3 c=texture2D(t,vUv).rgb*.25;
        for(int i=0;i<4;i++){ vec2 d=vec2(i==0||i==3?-1.:1.,i<2?-1.:1.); c+=texture2D(t,vUv+d*px*1.5).rgb*.1875; }
        if(k>0.){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(k*.75,k*1.5,m); c=min(c,vec3(6.)); }
        gl_FragColor=vec4(c,1.); }`, { t: T(), px: { value: new THREE.Vector2() }, k: { value: 0 } });
    this.up = mat(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
      void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=w*texture2D(t,vUv+vec2(x,y)*px*1.3).rgb; } gl_FragColor=vec4(c,1.); }`,
      { t: T(), px: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    const V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
    this.u = {
      tS: T(), tB: T(), tO: T(), tG: T(), tCam: T(), uCam: { value: new THREE.Vector4(1, 1, 0, 0) }, uOff: { value: new THREE.Vector2() }, uGuard: { value: new THREE.Vector3(0, -1, -1) }, uFrom: { value: new THREE.Vector2(.5, .5) }, uSafe: { value: V4() }, uO: { value: 0 }, uT: { value: 0 }, uA: { value: 1 },
      uShock: { value: [V4(), V4(), V4()] }, uWarp: { value: [V4(), V4(), V4()] }, uRad: { value: new THREE.Vector3() }, uChroma: { value: 0 },
      uFlash: { value: V4() }, uInk: { value: 0 }, uE: { value: new THREE.Color() }, uD: { value: new THREE.Color() },
      uVig: { value: .5 }, uGrain: { value: .05 }, uBars: { value: 0 }, uLines: { value: V4() }, uBloom: { value: .9 }, uFade: { value: 0 }
    };
    this.comp = mat(`
      varying vec2 vUv; uniform sampler2D tS,tB,tO,tG,tCam; uniform vec4 uCam; uniform vec2 uOff; uniform vec3 uGuard; uniform vec2 uFrom; uniform vec4 uSafe; uniform float uO,uT,uA,uChroma,uInk,uVig,uGrain,uBars,uBloom,uFade;
      uniform vec4 uShock[3],uWarp[3],uFlash,uLines; uniform vec3 uRad,uE,uD;
      ${NOISE}
      float shield(vec2 p){ float a=uGuard.x>0.?uGuard.x*texture2D(tG,uFrom+(p-.5)*uGuard.yz).r:0.; if(uSafe.w>0.) a=max(a,uSafe.w*(1.-smoothstep(.55,1.5,length((p-uSafe.xy)*vec2(uA,1.))/uSafe.z))); return a; }
      vec3 S(vec2 u){ u=clamp(u,.001,.999); return texture2D(tS,u).rgb+texture2D(tB,u).rgb*uBloom*.55; }
      void main(){
        vec2 uv=vUv; float ring=0.; vec2 mv=vec2(0.);
        for(int i=0;i<3;i++){ vec4 w=uWarp[i]; if(w.w==0.) continue; vec2 d=(vUv-w.xy)*vec2(uA,1.); float l=length(d)/w.z;
          float k=w.w*exp(-l*l); float an=k*.7*step(0.,w.w); mat2 r=mat2(cos(an),-sin(an),sin(an),cos(an)); mv+=(r*d*(1.+k)-d)/vec2(uA,1.); }
        if(dot(mv,mv)>0.){ mv*=1.-shield(vUv); for(int i=0;i<5;i++){ vec2 q=vUv+mv, o=max(-q,q-1.); mv*=1.-.6*max(shield(q),smoothstep(-.01,.05,max(o.x,o.y))); } uv+=mv; }
        for(int i=0;i<3;i++){ vec4 s=uShock[i]; if(s.w<=0.) continue; vec2 d=(vUv-s.xy)*vec2(uA,1.); float l=length(d);
          float w=.05+s.z*.1; float k=smoothstep(w,0.,abs(l-s.z)); uv-=normalize(d+1e-5)/vec2(uA,1.)*k*s.w*.09; ring+=k*k*s.w; }
        vec3 c=vec3(0.); vec2 dir=uv-uRad.xy;
        if(uRad.z>.001){ float j=hash(vUv*913.+fract(uT)); for(int i=0;i<7;i++){ float k=(float(i)+j)/7.; c+=texture2D(tS,clamp(uv-dir*k*uRad.z,.001,.999)).rgb; } c=c/7.+texture2D(tB,clamp(uv-dir*.5*uRad.z,.001,.999)).rgb*uBloom*.55; }
        else c=S(uv);
        if(uChroma>.0002){ vec2 o=dir*uChroma; vec3 m0=S(uv); c.r=max(0.,c.r+S(uv+o).r-m0.r); c.b=max(0.,c.b+S(uv-o).b-m0.b); }
        if(uCam.z>0.){ vec2 k=(uv+uOff-.5)*uCam.xy+.5, h=vec2(uCam.w)*vec2(1.,uA*uCam.y/uCam.x); vec3 f=texture2D(tCam,k).rgb, g=(texture2D(tCam,k+h).rgb+texture2D(tCam,k-h).rgb+texture2D(tCam,k+h*vec2(1.,-1.)).rgb+texture2D(tCam,k-h*vec2(1.,-1.)).rgb)*.25; float top=max(c.r,max(c.g,c.b)); c=max(vec3(0.),c+(f-g)*clamp(lum(c)/(lum(g)+.05),0.,1.)*uCam.z*clamp(texture2D(tS,uv).a,0.,1.)*(1.-smoothstep(.7,1.,top))); }
        c+=uE*ring*.35;
        if(uLines.z>.001){ vec2 d=(vUv-uLines.xy)*vec2(uA,1.); float a=atan(d.y,d.x), l=length(d), st=floor(uT*12.);
          float n=vn(vec2(a*34.,st*7.3))*.65+vn(vec2(a*90.,st*3.1))*.45; float m=band(.74-uLines.z*.12,n)*smoothstep(.34-.1*uLines.z,.95,l+vn(vec2(a*20.,st))*.22);
          c=mix(c,uLines.w>.5?vec3(1.05):uD*.12,m*uLines.z*(1.-.9*shield(vUv))); }
        float h=max(c.r,max(c.g,c.b)); c+=max(0.,h-1.)*.22; vec3 x=max(vec3(0.),c-.72); c=min(c,.72)+.28*(1.-exp(-x/.28));
        float vg=dot((vUv-.5)*vec2(1.1,1.),(vUv-.5)*vec2(1.1,1.)); c*=1.-uVig*smoothstep(.08,.55,vg);
        if(uInk>.5){ float l=lum(c); float g=(vn(vUv*vec2(uA,1.)*420.)-.5)*.12; float b=band(.42,l+g);
          vec3 paper=vec3(1.), ink=vec3(.02); if(uInk>1.5) c=mix(paper,ink,b); else c=mix(ink,paper,b);
          float mid=band(.24,l+g)*(1.-b); c=mix(c,uE,mid*(uInk>2.5?1.:.85)); }
        c=mix(c,uFlash.rgb,uFlash.a);
        if(uO>.5){ vec4 o=texture2D(tO,vUv); c=c*(1.-o.a)+o.rgb; }
        c+=(hash(vUv*vec2(1921.,1083.)+fract(uT*7.))-.5)*uGrain;
        c*=step(uBars,vUv.y)*step(vUv.y,1.-uBars); c*=1.-uFade;
        gl_FragColor=vec4(c,1.);
      }`, this.u);
    this.copy = mat(`varying vec2 vUv; uniform sampler2D t,tCam; uniform vec4 uCam; uniform vec2 uOff; uniform float uA; float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); } void main(){ vec2 uv=vUv; vec3 c=texture2D(t,uv).rgb; if(uCam.z>0.){ vec2 k=(uv+uOff-.5)*uCam.xy+.5, h=vec2(uCam.w)*vec2(1.,uA*uCam.y/uCam.x); vec3 f=texture2D(tCam,k).rgb, g=(texture2D(tCam,k+h).rgb+texture2D(tCam,k-h).rgb+texture2D(tCam,k+h*vec2(1.,-1.)).rgb+texture2D(tCam,k-h*vec2(1.,-1.)).rgb)*.25; float top=max(c.r,max(c.g,c.b)); c=max(vec3(0.),c+(f-g)*clamp(lum(c)/(lum(g)+.05),0.,1.)*uCam.z*clamp(texture2D(t,uv).a,0.,1.)*(1.-smoothstep(.7,1.,top)));  } gl_FragColor=vec4(c,1.); }`, { t: T(), tCam: this.u.tCam, uCam: this.u.uCam, uOff: this.u.uOff, uA: this.u.uA });
  }
  setSize(w, h) {
    this.w = w; this.h = h; this.main.setSize(w, h); this.u.uA.value = w / h;
    this.mips.forEach((m, i) => m.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
  }
  pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  reset() {
    const u = this.u; u.uShock.value.forEach(v => v.set(.5, .5, 0, 0)); u.uWarp.value.forEach(v => v.set(.5, .5, 1, 0)); u.uRad.value.set(.5, .5, 0); u.uChroma.value = 0; u.uFlash.value.set(1, 1, 1, 0);
    u.uInk.value = 0; u.uVig.value = .5; u.uBars.value = 0; u.uLines.value.set(.5, .5, 0, 1); u.uBloom.value = .55; u.uOff.value.set(0, 0); u.uFade.value = 0; u.uO.value = 0; u.uGuard.value.x = u.uSafe.value.w = u.uCam.value.z = 0; u.uGrain.value = .022;
  }
  warm(extra = []) { for (const m of [this.down, this.up, this.copy, this.comp, ...extra]) { this.quad.material = m; this.r.compile(this.scene, this.cam); } }
  capture() { const c = this.r.domElement; this.freeze.setSize(c.width, c.height); this.copy.uniforms.t.value = this.main.texture; this.pass(this.copy, this.freeze); }
  finish(target = null) {
    const r = this.r, auto = r.autoClear; r.autoClear = false;
    let src = this.main;
    this.mips.forEach((m, i) => { const u = this.down.uniforms; u.t.value = src.texture; u.px.value.set(1 / src.width, 1 / src.height); u.k.value = i ? 0 : 1.2; this.pass(this.down, m); src = m; });
    for (let i = this.mips.length - 1; i > 0; i--) { const u = this.up.uniforms, s = this.mips[i]; u.t.value = s.texture; u.px.value.set(1 / s.width, 1 / s.height); this.pass(this.up, this.mips[i - 1]); }
    this.u.tS.value = this.main.texture; this.u.tB.value = this.mips[0].texture; this.pass(this.comp, target);
    r.setRenderTarget(null); r.autoClear = auto;
  }
}
