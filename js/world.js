import * as THREE from 'three';
import { NOISE, QUAD_VS, UV_VS, ORB_FS, AURA_FS } from './glsl.js';
import { PAL } from './palette.js';
import { Streaks, Bolts } from './fx.js';
import { colossus, texture } from './art.js';
import { seeded, clamp } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LIGHTS = `uniform vec3 uLP[3],uLC[3]; uniform float uLI[3];
vec3 orbLight(vec3 w,vec3 n){ vec3 s=vec3(0.); for(int i=0;i<3;i++){ vec3 d=uLP[i]-w; float l=length(d); s+=uLC[i]*uLI[i]*(.35+.65*max(0.,dot(n,d/l)))/(1.+l*l*.22); } return s; }`;
const FOG = `uniform vec3 uFog; uniform float uDim; vec3 fog(vec3 c,float d){ return mix(c,uFog,1.-exp(-d*.0125))*uDim; }`;

export const O = V3(0, 1.5, 1.0), TARGET = V3(-10, 24, 60), BEYOND = V3(-26, 62, 156);
export const pathAt = (u, out = V3()) => u < 1 ? out.lerpVectors(O, TARGET, u) : out.lerpVectors(TARGET, BEYOND, u - 1);

export class World {
  constructor() {
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(45, 16 / 9, .05, 600); this.t = 0;
    const L = this.L = { uLP: { value: [V3(), V3(), V3()] }, uLC: { value: [PAL.blue, PAL.red, PAL.purple] }, uLI: { value: [0, 0, 0] } };
    this.uT = { value: 0 }; this.uDim = { value: 1 }; const fog = { uFog: { value: PAL.sky2.clone().multiplyScalar(.62) }, uDim: this.uDim };
    const add = (m, order) => { m.renderOrder = order; m.frustumCulled = false; s.add(m); return m; };
    const plane = (fs, u, order, o = {}) => add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: UV_VS, fragmentShader: fs, uniforms: { uT: this.uT, ...u }, transparent: true, depthWrite: false, side: THREE.DoubleSide, ...o })), order);

    this.moon = V3(-8, 20, 60).normalize();
    this.sky = add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { uT: this.uT, uDim: this.uDim, uIP: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uM: { value: this.moon }, uClear: { value: 0 }, uFl: { value: 0 }, a: { value: PAL.sky0 }, b: { value: PAL.sky1 }, c: { value: PAL.sky2 }, m: { value: PAL.moon }, uV: { value: PAL.purple } },
      vertexShader: `varying vec3 vD; uniform mat4 uIP,uCW; void main(){ vec4 p=uIP*vec4(position.xy,1.,1.); vD=(uCW*vec4(p.xyz/p.w,0.)).xyz; gl_Position=vec4(position.xy,1.,1.); }`,
      fragmentShader: `varying vec3 vD; uniform float uT,uDim,uClear,uFl; uniform vec3 uM,a,b,c,m,uV; ${NOISE}
        void main(){ vec3 d=normalize(vD); float az=atan(d.x,d.z), el=d.y; if(d.z<0.&&az<0.) az+=6.2832;
          float ang=acos(clamp(dot(d,uM),-1.,1.)); vec2 q=vec2(az*2.,el*5.5);
          float w=fbm(q+uT*.025); float n=fbm(q*1.2+vec2(w*1.7+uT*.02,w)); float hole=uClear*smoothstep(.16+.5*uClear,.0,ang-.05); n-=hole*.6;
          vec3 k=mix(b,a,smoothstep(0.,.7,el)); k=mix(k,c*.72,exp(-max(0.,el)*5.5)*.8);
          float st=step(.9972,hash(floor(d.xy*260.)+floor(d.z*2.)))*smoothstep(.45,.3,n); k+=st*.8*vec3(.8,.9,1.);
          float disc=smoothstep(.213,.209,ang); vec2 mp=(d.xy-uM.xy)*9.; float cr=fbm(mp*1.3+4.); vec3 mo=m*(.62+.17*band(.5,cr)+.08*band(.62,cr))*(1.-.3*smoothstep(.1,.21,ang));
          k=mix(k,mo,disc*(1.-.72*smoothstep(.5,.62,n))); k+=m*.26*exp(-max(0.,ang-.2)*4.5)*(1.-disc);
          float cl=smoothstep(.5,.6,n); vec3 cc=mix(b*1.35,c*1.15,smoothstep(.62,.72,n)+.7*exp(-ang*2.6)); k=mix(k,cc,cl*(disc>.5?.55:.7)*smoothstep(-.02,.12,el));
          k+=uV*uFl*(cl*.9+.35)*exp(-ang*1.4); gl_FragColor=vec4(k*uDim,1.); }` })), 0);

    const g = add(new THREE.Mesh(new THREE.PlaneGeometry(700, 700), new THREE.ShaderMaterial({
      uniforms: { uT: this.uT, ...L, ...fog, uTr: { value: 0 }, uHeat: { value: 0 }, uPull: { value: 0 }, k: { value: PAL.rock }, uV: { value: PAL.purple }, uD: { value: new THREE.Vector2(TARGET.x, TARGET.z - 1).normalize() }, uMo: { value: PAL.moon } },
      vertexShader: `varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: `varying vec3 w; uniform float uT,uTr,uHeat,uPull; uniform vec3 k,uV,uMo; uniform vec2 uD; ${NOISE}${LIGHTS}${FOG}
        void main(){ vec2 p=w.xz; float n=fbm(p*.55), cr=ridge(p*.42+n); vec3 c=k*(.6+1.3*band(.5,n)+.5*band(.7,fbm(p*2.3))); c*=1.-.75*band(.86,cr);
          float dc=distance(w,cameraPosition); c+=uMo*.05*band(.6,n)*smoothstep(0.,40.,w.z);
          vec3 nn=normalize(vec3((n-.5)*1.2,1.,(cr-.5)*1.2)); vec3 L=orbLight(w,nn); c+=L*(.10+.35*n); c+=L*band(.86,cr)*.5;
          float al=dot(p,uD), ac=abs(dot(p,vec2(-uD.y,uD.x))+(vn(vec2(al*1.6,3.))-.5)*.5), wd=1.+al*.075; float in_=step(1.6,al)*step(al,1.6+uTr*62.);
          float tr=smoothstep(wd+.12,wd-.12,ac)*in_, lip=smoothstep(.7,0.,abs(ac-wd))*in_; float hot=uHeat*(.45+.55*smoothstep(12.,0.,1.6+uTr*62.-al));
          c=mix(c,vec3(.004,.004,.012)+uV*pow(max(0.,1.-ac/wd),2.)*1.7*hot*(.6+.8*vn(vec2(al*1.5,ac*6.-uT))),tr); c+=uV*lip*lip*1.6*hot; c+=vec3(.6,.7,1.)*.05*lip;
          gl_FragColor=vec4(fog(c,dc),1.); }` })), 1); g.rotation.x = -Math.PI / 2; this.ground = g;

    this.solid = new THREE.ShaderMaterial({ uniforms: { uT: this.uT, ...L, ...fog, k: { value: PAL.rock }, uMo: { value: PAL.moon }, uM: { value: this.moon } },
      vertexShader: `varying vec3 w; varying float h; void main(){ vec4 p=vec4(position,1.); h=position.y;
        #ifdef USE_INSTANCING
        p=instanceMatrix*p;
        #endif
        p=modelMatrix*p; w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: `varying vec3 w; varying float h; uniform float uT; uniform vec3 k,uMo,uM; ${NOISE}${LIGHTS}${FOG}
        void main(){ vec3 n=normalize(cross(dFdx(w),dFdy(w))); float m=max(0.,dot(n,uM)); vec3 c=k*(1.3+vn(w.xy*1.4+w.z)*.9)+uMo*(.05+.26*band(.35,m)); c+=orbLight(w,n)*.55;
          gl_FragColor=vec4(fog(c,distance(w,cameraPosition)),1.); }` });
    this.bone = this.solid.clone(); Object.assign(this.bone.uniforms, L, fog, { uT: this.uT, uM: { value: this.moon }, uMo: { value: PAL.moon.clone().multiplyScalar(1.6) }, k: { value: PAL.moon.clone().multiplyScalar(.16) } });
    const r = seeded(5), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
    const city = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.solid, 130), 2);
    for (let i = 0; i < 130; i++) { let a, d, x, z; do { a = r() * 6.283; d = 26 + r() * 95; x = Math.sin(a) * d; z = Math.cos(a) * d; } while ((z > 0 && Math.abs(x + z / 6) < 13 + z * .18) || (x > 0 && x < 66 && z > -12 && z < 84));
      const h = (6 + r() * r() * 34) * (d > 60 ? 1.3 : .75); E.set((r() - .5) * .24, r() * 3, (r() - .5) * .3); M.compose(V3(x, h * .36, z), Q.setFromEuler(E), V3(4 + r() * 8, h, 4 + r() * 8)); city.setMatrixAt(i, M); }
    this.N = 130; this.rocks = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), this.solid, this.N), 6);
    this.seed = Array.from({ length: this.N }, () => ({ a: r() * 6.283, d: 1.6 + r() * 9, h: r(), s: .04 + r() * r() * .3, w: r() * 2 - 1, p: r() * 6 }));

    this.col = plane(`varying vec2 vUv; uniform sampler2D t; uniform float uT,uEyes,uCr,uHo,uDis,uDim; uniform vec3 uMo,uV,uFog,k; ${NOISE}
      void main(){ vec2 u=vUv; u.x+=sin(uT*.7+u.y*5.)*.0025; vec4 s=texture2D(t,u); float a=s.a; if(a<.05) discard;
        vec2 e=vec2(.0035,0.); float gx=texture2D(t,u+e).a-texture2D(t,u-e).a, gy=texture2D(t,u+e.yx).a-texture2D(t,u-e.yx).a; vec2 wide=vec2(.012,0.); float g2=texture2D(t,u+wide.yx).a;
        float n=fbm(u*vec2(16.,11.)), f=ridge(u*vec2(26.,17.)+n); vec3 c=k*(.8+s.r*5.)*(.45+.9*n)+vec3(.02,.024,.05)*band(.72,f);
        c+=uMo*(length(vec2(gx,gy))*.42+(1.-g2)*.14); c=mix(c,uFog*1.05,.24+.55*smoothstep(.42,.0,u.y+.12*(fbm(vec2(u.x*5.+uT*.05,u.y*3.))-.5)));
        vec2 h=(u-vec2(.5,.5)); float l=length(h)*(1.+(n-.5)*.10);
        c+=vec3(1.,.93,.8)*s.b*uEyes*2.8; c+=uV*s.g*uCr*2.4*smoothstep(uCr*.55,uCr*.55-.15,l);
        if(uHo>0.){ if(l<uHo) discard; c+=uV*2.6*smoothstep(.035,0.,l-uHo)+vec3(1.)*1.6*smoothstep(.008,0.,l-uHo); }
        if(uDis>0.){ float q=n*.55+l*.9+(1.-u.y)*.12; float ed=q-uDis*1.35; if(ed<0.) discard; c+=uV*2.2*smoothstep(.05,0.,ed); }
        gl_FragColor=vec4(c*uDim,a); }`, { t: { value: texture(colossus()) }, uEyes: { value: 0 }, uCr: { value: 0 }, uHo: { value: 0 }, uDis: { value: 0 }, uDim: this.uDim, uMo: { value: PAL.moon }, uV: { value: PAL.purple }, uFog: fog.uFog, k: { value: PAL.rock } }, 3);
    this.col.scale.set(48, 48, 1); this.col.position.set(TARGET.x, 24, TARGET.z);

    const hu = this.hu = { tMap: { value: null }, uSil: { value: 0 }, uAmb: { value: .55 }, uDim: this.uDim, uMo: { value: PAL.moon }, uMR: { value: 0 }, uLive: { value: 1 }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uGlow: { value: 1 }, ...L };
    this.aura = plane(AURA_FS, { tMap: hu.tMap, uP: { value: 0 }, uPad: { value: .35 }, uE: { value: PAL.purple }, uHot: { value: PAL.purpleHot }, uAsp: { value: new THREE.Vector2(1, 1) } }, 7, { depthTest: false, blending: THREE.NormalBlending });
    this.hero = plane(`varying vec2 vUv; uniform sampler2D tMap; uniform float uT,uSil,uAmb,uMR,uDim,uLive; uniform vec2 uPx; uniform vec3 uMo; varying vec3 vW; ${NOISE}${LIGHTS}
      float A(vec2 u){ return texture2D(tMap,clamp(u,0.,1.)).a; }
      void main(){ vec4 s=texture2D(tMap,vUv); if(s.a<.02) discard; float a=s.a*(uLive>.5?smoothstep(0.,.025,vUv.x)*smoothstep(1.,.975,vUv.x):1.);
        vec2 g=vec2(0.); for(int i=1;i<4;i++){ float k=float(i)*float(i)+1.; g+=vec2(A(vUv+uPx*vec2(k,0.))-A(vUv-uPx*vec2(k,0.)),A(vUv+uPx*vec2(0.,k))-A(vUv-uPx*vec2(0.,k)))/3.; }
        vec2 px=uPx*3.; float bx=lum(texture2D(tMap,vUv+vec2(px.x,0.)).rgb)-lum(texture2D(tMap,vUv-vec2(px.x,0.)).rgb), by=lum(texture2D(tMap,vUv+vec2(0.,px.y)).rgb)-lum(texture2D(tMap,vUv-vec2(0.,px.y)).rgb);
        vec3 base=s.rgb; float l=lum(base); vec3 c=mix(vec3(l),base,.8)*vec3(.82,.9,1.08)*uAmb*(1.-uSil); float rim=clamp(length(g)*1.3,0.,1.);
        for(int i=0;i<3;i++){ vec3 d=uLP[i]-vW; float q=length(d); vec2 dir=normalize(vec2(dot(d,vR),d.y)+1e-4); float at=uLI[i]*.55/(1.+q*q*.55); float fr=max(0.,dot(d,vF))/q;
          c+=uLC[i]*at*(base*1.1+.06)*(.35+.55*fr+clamp(dot(-vec2(bx,by),dir)*4.,-.3,1.))*(1.-uSil*.8); c+=mix(uLC[i],vec3(1.),.25)*at*max(0.,dot(-g,dir))*1.9; }
        float mx_=max(c.r,max(c.g,c.b)); if(mx_>.78) c*=(.78+.3*(1.-exp(-(mx_-.78)*.9)))/mx_; vec2 nn=-g/(length(g)+.02); c+=uMo*pow(rim,1.6)*uMR*(.12+.75*max(0.,dot(nn,vec2(.55,.83)))); gl_FragColor=vec4(c*uDim,a); }`.replace('varying vec3 vW;', ''), hu, 8, { vertexShader: `varying vec2 vUv; varying vec3 vW,vR,vF; void main(){ vUv=uv; vec4 p=modelMatrix*vec4(position,1.); vW=p.xyz; vR=normalize(modelMatrix[0].xyz); vF=normalize(modelMatrix[2].xyz); gl_Position=projectionMatrix*viewMatrix*p; }`, depthTest: false });
    this.hero.material.fragmentShader = 'varying vec3 vW,vR,vF;\n' + this.hero.material.fragmentShader; this.heroH = 1.9; this.heroA = 16 / 9; this.bust = true; this.heroShow = true;

    this.inf = plane(`varying vec2 vUv; uniform float uT,uI; uniform vec4 uHit[6]; ${NOISE} void main(){ vec2 p=(vUv-.5)*vec2(9.,6.); float s=0.; for(int i=0;i<6;i++){ vec4 h=uHit[i]; if(h.z<=0.) continue; float d=length(p-h.xy); float r=fract(h.z*1.1);
        float a=atan(p.y-h.y,p.x-h.x); for(int k=0;k<7;k++){ float R=.05+pow(float(k)+r,1.7)*.035; float gap=smoothstep(.32,.5,vn(vec2(a*1.6+float(k)*4.,h.x*9.+float(k)))); s+=smoothstep(.012,0.,abs(d-R))*exp(-d*2.1)*h.w*gap; } s+=exp(-d*9.)*.8*h.w; }
        gl_FragColor=vec4(vec3(.62,.84,1.)*s*uI*1.5,1.); }`, { uI: { value: 0 }, uHit: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) } }, 7, { blending: THREE.AdditiveBlending, depthTest: false });
    this.inf.scale.set(9, 6, 1); this.inf.position.set(0, 2.2, 1.7);
    this.spikes = add(new THREE.InstancedMesh(new THREE.ConeGeometry(.17, 3.4, 5), this.bone, 6), 6);
    this.spikeAim = [[-.15, 1.95], [-1.25, 2.7], [.55, 2.75], [-2.3, 1.75], [-1.9, 3.5], [-.9, 1.35]];

    this.orbs = [0, 1, 2].map(i => plane(ORB_FS, { uE: { value: [PAL.blue, PAL.red, PAL.purple][i] }, uHot: { value: [PAL.blueHot, PAL.redHot, PAL.purpleHot][i] }, uMode: { value: i }, uHeat: { value: 1 }, uSeed: { value: i * 3.7 } }, 11, { depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
    this.wake = plane(`varying vec2 vUv; uniform float uT,uI; uniform vec3 uE,uHot; ${NOISE} void main(){ float v=abs(vUv.y-.5)*2., u=vUv.x; float n=fbm(vec2(u*9.-uT*5.,vUv.y*5.)); float f=(1.-v)*(.35+.9*n)*pow(u,1.4);
        vec3 c=uE*band(.16,f)*.7+uE*band(.36,f)*1.1+uHot*band(.6,f)*1.6; float hx=smoothstep(.05,0.,abs(vUv.y-.5-.3*sin(u*34.-uT*16.)*(1.-u*.4)))*u; c+=vec3(.15,.4,1.)*hx; hx=smoothstep(.05,0.,abs(vUv.y-.5+.3*sin(u*34.-uT*16.)*(1.-u*.4)))*u; c+=vec3(1.,.12,.22)*hx; gl_FragColor=vec4(c*uI,1.); }`,
      { uI: { value: 0 }, uA: { value: V3() }, uB: { value: V3() }, uW: { value: 1 }, uE: { value: PAL.purple }, uHot: { value: PAL.purpleHot } }, 10, { depthTest: false, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; uniform vec3 uA,uB; uniform float uW; void main(){ vUv=uv; vec3 p=mix(uA,uB,uv.x); vec3 s=normalize(cross(uB-uA,cameraPosition-p)); p+=s*(uv.y-.5)*2.*uW*(.35+.65*uv.x); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }` });
    const tint = (st, e, h) => { st.mat.uniforms.uE.value = e; st.mat.uniforms.uHot.value = h; add(st.mesh, 12); return st; };
    this.sB = tint(new Streaks(420), PAL.blue, PAL.blueHot); this.sR = tint(new Streaks(420), PAL.red, PAL.redHot); this.sP = tint(new Streaks(900), PAL.purple, PAL.purpleHot);
    this.bolts = tint(new Bolts(2400), PAL.purple, PAL.purpleHot); this.reset();
  }
  setHero(tex, aspect, bust, w, h) { this.hu.tMap.value = tex; this.heroA = aspect; this.bust = bust; this.hu.uLive.value = bust ? 1 : 0; this.hu.uPx.value.set(1 / w, 1 / h); this.aura.material.uniforms.uAsp.value.set(aspect * 1.1, 1.1); }
  reset() {
    this.uDim.value = 1; this.L.uLI.value.fill(0); this.orbs.forEach(o => { o.visible = false; }); this.wake.material.uniforms.uI.value = 0; this.inf.material.uniforms.uI.value = 0; this.spikes.visible = false; this.rocks.visible = false;
    const c = this.col.material.uniforms; c.uEyes.value = 0; c.uCr.value = 0; c.uHo.value = 0; c.uDis.value = 0; this.col.visible = true; const g = this.ground.material.uniforms; g.uTr.value = 0; g.uHeat.value = 0;
    this.sky.material.uniforms.uClear.value = 0; this.sky.material.uniforms.uFl.value = 0; this.hu.uSil.value = 0; this.hu.uAmb.value = .55; this.hu.uMR.value = 0; this.aura.material.uniforms.uP.value = 0; this.heroShow = true; this.bolts.begin(); this.bolts.end();
  }
  orb(i, pos, r, light = 1, heat = 1) { const o = this.orbs[i]; o.visible = r > .001; o.position.copy(pos); o.scale.setScalar(r / .34 * 2); o.material.uniforms.uHeat.value = heat; this.L.uLP.value[i].copy(pos); this.L.uLI.value[i] = light; }
  look(px, py, pz, tx, ty, tz, fov, roll = 0) {
    const c = this.cam, a = c.aspect; c.position.set(px, py, pz); c.fov = a < 1.5 ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * Math.min(1.9, 1.5 / a))) : fov;
    c.up.set(Math.sin(roll), Math.cos(roll), 0); c.lookAt(tx, ty, tz); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  setRocks(t, fn) { const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = V3(), s = V3(); this.rocks.visible = true; this.seed.forEach((d, i) => { const k = fn(d, i, p); e.set(t * d.w * 1.6 + d.p, t * d.w + d.a, d.p); M.compose(p, q.setFromEuler(e), s.set(k, k * .8, k * 1.15)); this.rocks.setMatrixAt(i, M); }); this.rocks.instanceMatrix.needsUpdate = true; }
  setSpikes(t0) {
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V3(0, 1, 0), hit = this.inf.material.uniforms.uHit.value; this.spikes.visible = true;
    this.spikeAim.forEach(([x, y], i) => { const t = t0 - i * .11, end = V3(x, y, 1.75), from = V3(-10 + (i - 3) * 14, 40 + (i % 3) * 14, 56), dir = from.clone().sub(end), L = dir.length(); dir.normalize();
      const fly = clamp(t / .42), dist = t < .42 ? L * (1 - fly) + .9 * fly : .9 * Math.exp(-(t - .42) * 1.15), k = t < 0 ? 0 : 1 + (1 - fly) * 5; const shake = t > .42 ? Math.exp(-(t - .42) * 2) * .03 : 0;
      const p = end.clone().addScaledVector(dir, dist + 1.7 * Math.max(.001, k)).add(V3((Math.random() - .5) * shake, (Math.random() - .5) * shake, 0)); M.compose(p, q.setFromUnitVectors(up, dir.clone().negate()), V3(k, k, k)); this.spikes.setMatrixAt(i, M);
      hit[i].set(x - this.inf.position.x, y - this.inf.position.y, Math.max(0, t - .42), t > .42 ? 1 : 0); });
    this.spikes.instanceMatrix.needsUpdate = true;
  }
  render(r, target, dt, force) {
    this.uT.value = this.t += dt; const c = this.cam, u = this.sky.material.uniforms; u.uIP.value.copy(c.projectionMatrixInverse); u.uCW.value.copy(c.matrixWorld);
    this.col.rotation.y = Math.atan2(c.position.x - this.col.position.x, c.position.z - this.col.position.z); this.inf.rotation.y = 0;
    const h = this.heroH, w = h * this.heroA; let y = 0;
    if (this.bust) { const f = V3(0, 0, -1).applyQuaternion(c.quaternion), d = Math.hypot(c.position.x, c.position.z), pitch = Math.asin(clamp(f.y, -1, 1)); const hf = THREE.MathUtils.degToRad(c.fov / 2); y = Math.min(1.1, c.position.y + d * Math.tan(pitch - hf) + d * Math.tan(hf) * .15 - .05); }
    const ry = Math.atan2(c.position.x, c.position.z); for (const m of [this.hero, this.aura]) { m.visible = this.heroShow; m.rotation.y = ry; }
    this.hero.scale.set(w, h, 1); this.hero.position.set(0, y + h / 2, 0); const pad = this.aura.material.uniforms.uPad.value; this.aura.scale.set(w * (1 + 2 * pad), h * (1 + 2 * pad), 1); this.aura.position.set(0, y + h / 2 + pad * .55 * h, 0); this.aura.visible = this.heroShow && this.aura.material.uniforms.uP.value > .01;
    this.orbs.forEach(o => o.quaternion.copy(c.quaternion)); for (const s of [this.sB, this.sR, this.sP]) s.update(dt, force);
    r.setRenderTarget(target); r.setClearColor(0, 1); r.clear(); r.render(this.scene, c);
  }
  project(p) { const v = p.clone().project(this.cam); return { x: v.x * .5 + .5, y: v.y * .5 + .5, z: v.z }; }
}
