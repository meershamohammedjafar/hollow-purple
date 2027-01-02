import * as THREE from 'three';
import { NOISE, FIRE, UV_VS, ORB_FS } from './glsl.js';
import { PAL } from './palette.js';
import { Streaks, Bolts } from './fx.js';
import { POSE, START } from './hands.js';
import { clamp, lerp, ss, damp, rnd, outBack, inOut, outExpo } from './util.js';

const V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
export const STEP = { BLUE: 0, RED: 1, COMBINE: 2, PREPARE: 3, RELEASE: 4, FIRED: 5 };

export class Stage {
  constructor(renderer, post, audio, plate) {
    this.gl = renderer; this.post = post; this.audio = audio; this.plate = plate; this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10); this.t = 0; this.calm = false; this.asp = 1.78;
    const add = (m, o) => { m.renderOrder = o; m.frustumCulled = false; this.scene.add(m); return m; };
    this.L = { uLP: { value: [V2(), V2(), V2()] }, uLC: { value: [PAL.blue, PAL.red, PAL.purple] }, uLI: { value: [0, 0, 0] } };
    this.bgU = { uT: { value: 0 }, tP: { value: null }, tG: { value: null }, uScale: { value: V2(1, 1) }, uPow: { value: 0 }, uVoid: { value: 0 }, uAura: { value: 0 }, uE: { value: PAL.purple }, uHot: { value: PAL.purpleHot }, uA: { value: 1.78 }, ...this.L };
    this.bg = add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.bgU, vertexShader: UV_VS,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tP,tG; uniform vec2 uScale,uLP[3]; uniform vec3 uLC[3],uE,uHot; uniform float uLI[3],uT,uPow,uVoid,uAura,uA; ${NOISE}${FIRE}
        vec2 map(vec2 w){ return w/uScale*.5+.5; }
        void main(){ vec2 w=(vUv-.5)*vec2(uA,1.)*2.2; vec2 u=map(w); vec4 s=texture2D(tP,u); vec3 c=s.rgb; float m=s.a, l=lum(c);
          vec2 e=vec2(.006,0.)/uScale; vec2 g=vec2(lum(texture2D(tP,u+e).rgb)-lum(texture2D(tP,u-e).rgb),lum(texture2D(tP,u+e.yx*vec2(1.,1.)).rgb)-lum(texture2D(tP,u-e.yx).rgb));
          vec2 ga=vec2(texture2D(tP,u+e*2.).a-texture2D(tP,u-e*2.).a,texture2D(tP,u+e.yx*2.).a-texture2D(tP,u-e.yx*2.).a);
          float cov=1.-uVoid*(1.-m); vec3 base=c; c=mix(vec3(l),c,1.-.35*uPow)*(1.-uPow*mix(.68,.40,m))*mix(vec3(1.),vec3(.8,.88,1.12),uPow);
          if(uVoid>.005&&m<.99){ vec3 night=mix(vec3(.02,.03,.07),vec3(.07,.05,.16),fbm(w*1.6+uT*.05)); float st=step(.9975,hash(floor(w*210.))); night+=st*(.4+.6*hash(floor(w*210.)+floor(uT*3.)))*.9; c=mix(c,night,uVoid*(1.-m)); }
          for(int i=0;i<3;i++){ if(uLI[i]<.01) continue; vec2 d=uLP[i]-w; float q=length(d); float at=uLI[i]/(1.+q*q*5.); vec2 dir=d/(q+.001);
            c+=uLC[i]*at*(base*.85+.025)*(.55+clamp(dot(-g,dir)*5.,-.35,1.2))*mix(1.-uVoid*.8,1.,m); c+=mix(uLC[i],vec3(1.),.2)*at*max(0.,dot(-ga,dir))*.7*m; }
          float by=0.; if(uAura>.01&&m<.98){ vec2 gu=vec2(1.-u.x,1.-u.y); by=max(texture2D(tG,gu).r,max(texture2D(tG,gu+vec2(0.,.06)).r,texture2D(tG,gu+vec2(0.,.13)).r)); }
          if(by>.004){ float f=0.; float jt=hash(gl_FragCoord.xy*.37+fract(uT)); for(int i=0;i<9;i++){ float k=(float(i)+jt)/9.; float n=fbm(w*vec2(3.4,1.7)-vec2(0.,uT*(1.9+k))+float(i)*.13); vec2 o=vec2((n-.5)*.30*k,-k*.30*uAura*(.15+1.3*n*n)); f=max(f,texture2D(tP,clamp(map(w+o),0.,1.)).a*(1.-k)*(1.-k*.5)*(.35+n)); }
            vec4 fr=fireRamp(f*smoothstep(0.,.3,uAura),uE,uHot); c=mix(c,fr.rgb,fr.a*(1.-m)*.92); cov*=1.-fr.a*(1.-m)*.92; c+=uE*clamp(length(ga)*.9,0.,1.)*m*uAura*.6; }
          float mx_=max(c.r,max(c.g,c.b)); if(mx_>.78) c*=(.78+.3*(1.-exp(-(mx_-.78)*.9)))/mx_; gl_FragColor=vec4(c,cov); }`, blending: THREE.NoBlending })), 0);
    this.hands = [0, 1].map(() => add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uP: { value: Array.from({ length: 21 }, () => V2()) }, uS: { value: .2 }, uT: { value: 0 }, uV: { value: 0 }, uE: { value: PAL.blue.clone() }, uHot: { value: PAL.blueHot.clone() } },
      vertexShader: `varying vec2 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xy; gl_Position=projectionMatrix*viewMatrix*p; }`,
      fragmentShader: `varying vec2 w; uniform vec2 uP[21]; uniform float uS,uT,uV; uniform vec3 uE,uHot; ${NOISE}
        float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/(dot(d,d)+1e-6),0.,1.)); }
        float sdf(vec2 p){ float d=9.; for(int f=0;f<5;f++){ int k=f*4+1; d=min(d,seg(p,uP[0],uP[k])); for(int j=0;j<3;j++) d=min(d,seg(p,uP[k+j],uP[k+j+1])); } for(int i=5;i<17;i+=4) d=min(d,seg(p,uP[i],uP[i+4])); return d/uS; }
        void main(){ vec2 q=w/uS; float d0=sdf(w); if(d0>1.75) discard; float n=fbm(vec2(q.x*2.2,q.y*1.3-uT*2.6)), n2=vn(q*4.+vec2(0.,-uT*5.)); float d=sdf(w-vec2((n-.5)*.9,.55*n+.1)*uS);
          float f=(1.-smoothstep(0.,.62,min(d,d0*1.25)))*(.45+n*.95); f*=smoothstep(.17,.36,d0+.05*n2); float a=smoothstep(.2,.42,f), b=smoothstep(.45,.62,f);
          vec3 c=uE*a*.55+uHot*b*.3; c+=uE*exp(-max(0.,d0-.15)*3.2)*.16*smoothstep(.0,.3,d0); c+=mix(uE,uHot,.5)*smoothstep(.045,.0,abs(d0-.2-.05*n2))*.5; gl_FragColor=vec4(c*uV,1.); }`, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })), 3));
    this.orbs = [0, 1, 2].map(i => add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, vertexShader: UV_VS, fragmentShader: ORB_FS,
      uniforms: { uT: { value: 0 }, uE: { value: [PAL.blue, PAL.red, PAL.purple][i] }, uHot: { value: [PAL.blueHot, PAL.redHot, PAL.purpleHot][i] }, uMode: { value: i }, uHeat: { value: 1 }, uSeed: { value: i * 3.7 } } })), 5));
    const tint = (s, e, h) => { s.mat.uniforms.uE.value = e; s.mat.uniforms.uHot.value = h; s.mat.uniforms.uStretch.value = .05; add(s.mesh, 4); return s; };
    this.sB = tint(new Streaks(500), PAL.blue, PAL.blueHot); this.sR = tint(new Streaks(500), PAL.red, PAL.redHot); this.sP = tint(new Streaks(700), PAL.purple, PAL.purpleHot); this.bolts = tint2(new Bolts(2400), add); this.clear = [new THREE.Vector4(), new THREE.Vector4()]; for (const s of [this.sB, this.sR, this.sP]) s.mat.uniforms.uClear.value = this.clear;
    function tint2(b, add) { b.mat.uniforms.uE.value = PAL.purple; b.mat.uniforms.uHot.value = PAL.purpleHot; add(b.mesh, 6); return b; }
    this.reset();
  }
  reset() { Object.assign(this, { step: 0, b: 0, r: 0, m: 0, h: 0, output: 1, pb: V2(-.6, .1), pr: V2(.6, .1), pp: V2(0, 0), blueHand: -1, redHand: -1, foldHand: -1, foldT: -9, pulse: 9, pulseR: 9, side: 0, dwell: 0, poise: -1, apart: 0, primed: 0, flicks: 0, flickAt: 0, flickT: 0, alive: 1, slipping: false, drop: .5, away: { b: 0, r: 0, p: 0 }, near: 0, nearT: -9, active: false, speed: 0, vel: 0, cueT: [-9, -9] }); this.pow = 0; for (const s of [this.sB, this.sR, this.sP]) s.clear(); }
  resize(w, h) { this.asp = w / h; this.cam.left = -this.asp; this.cam.right = this.asp; this.cam.updateProjectionMatrix(); this.bg.scale.set(this.asp * 2.2, 2.2, 1); this.fit(); }
  fit(va = this.va || 16 / 9) { this.va = va; const s = Math.max(1, this.asp / va); this.bgU.uScale.value.set(va * s, s); this.bgU.uA.value = this.asp; this.map = (x, y) => ({ x: (1 - 2 * x) * va * s, y: (1 - 2 * y) * s }); }

  wane(dt, hands) {
    const A = this.away, up = h => !!h?.seen && h.held, any = hands.some(up), slip = (k, i) => { const h = hands[i], own = i >= 0 && h, near = this.step === STEP.COMBINE && own && !h.seen && h.held && (this.m > 0 || this.t - this.nearT < 1.5); if (own ? up(h) || (near && any) : any) A[k] = 0; else A[k] += dt * (own && h.seen ? 2.5 : near ? .6 : 1.4); return A[k] > 1; };
    if (this.step === STEP.BLUE) { A.b = A.r = A.p = 0; } else if (this.step < STEP.PREPARE) {
      const b = slip('b', this.blueHand), r = this.step === STEP.COMBINE && slip('r', this.redHand);
      if (b) Object.assign(this, { step: STEP.BLUE, b: Math.min(this.b, .98), blueHand: -1, redHand: -1, dwell: 0, poise: -1 }); else if (r) Object.assign(this, { step: STEP.RED, r: Math.min(this.r, .98), redHand: -1, dwell: 0, poise: -1 });
    } else if (this.step < STEP.FIRED) {
      if (any) { A.p = 0; this.alive = Math.min(1, this.alive + dt * 3); } else if ((A.p += dt * (hands.some(h => h.seen) ? 2.5 : 1.4)) > 1 && (this.alive -= dt / .6) <= 0) Object.assign(this, { step: STEP.BLUE, b: 0, r: 0, m: 0, h: 0, output: 1, alive: 1, blueHand: -1, redHand: -1, foldHand: -1, foldT: -9, pulse: 9, pulseR: 9, dwell: 0, poise: -1, flicks: 0 });
    }
    if (this.step < STEP.COMBINE) this.m = Math.max(0, this.m - dt * 2.5); if (this.step < STEP.RED) this.r = Math.max(0, this.r - dt * 1.8);
    if (this.step < STEP.COMBINE) A.r = 0; if (this.step >= STEP.PREPARE) A.b = A.r = 0;
    this.slipping = this.step > STEP.BLUE && Math.max(A.b, A.r, A.p) > .3; this.drop = up(hands[this.step === STEP.BLUE ? this.blueHand : this.redHand]) ? .5 : 1.8;
  }
  think(dt, hands) {
    const t = this.t, H = hands.filter(h => h.seen), up = h => h.palm.y > -.92; let ev = null; const ready = (test, time, first) => { const h = (first && (H.find(q => q.id === this.poise && test(q) && first(q)) || H.find(q => test(q) && first(q)))) || H.find(q => q.id === this.poise && test(q)) || H.find(test); if (!h) { this.dwell = Math.max(0, this.dwell - dt * 2); return false; } if (h.id !== this.poise) { this.poise = h.id; this.dwell = 0; } return (this.dwell += dt) >= time; }; const near = (v, p, k) => { v.x = damp(v.x, p.x, k, dt); v.y = damp(v.y, p.y, k, dt); };
    this.active = false; let v = H.length ? -1 : 0; for (const h of H) if (h.last !== h.pt) { v = Math.max(v, h.last - h.pt < 450 ? Math.hypot(h.palm.x - h.px, h.palm.y - h.py) / (h.last - h.pt) * 1000 : 0); h.px = h.palm.x; h.py = h.palm.y; h.pt = h.last; } if (v >= 0) this.vel = v; this.speed = damp(this.speed, clamp((this.vel - .8) / 3.2), this.vel > .8 ? 14 : 6, dt);
    this.wane(dt, hands);
    if (this.step === STEP.BLUE) {
      const fine = this.b > 0 || ready(START.open, .45), h = fine && (this.b > 0 ? H.find(h => POSE.open(h) && h.held && up(h) && (this.blueHand < 0 || h.id === this.blueHand || H.length < 2)) || H.find(h => START.open(h)) : hands[this.poise]);
      if (h) { if (this.b === 0) { this.pb.set(h.above.x, h.above.y); this.cue(0); } this.blueHand = h.id; this.b += dt / 1.65; this.active = true; } else this.b = Math.max(0, this.b - dt * this.drop);
      if (this.b >= 1) { this.b = 1; this.step = STEP.RED; this.pulse = 0; this.dwell = 0; this.poise = -1; this.audio?.blue(); }
    } else if (this.step === STEP.RED) {
      const fine = this.r > 0 || ready(START.point, .35, h => h.id !== this.blueHand), h = fine && (this.r > 0 ? H.find(h => POSE.point(h) && h.held && h.id !== this.blueHand) || H.find(h => POSE.point(h) && h.held) : hands[this.poise]);
      if (h) { if (this.r === 0) { this.pr.set(h.tip.x, h.tip.y); this.cue(1); } this.redHand = h.id; this.r += dt / 1.65; this.active = true; } else this.r = Math.max(0, this.r - dt * this.drop);
      if (this.r >= 1) { this.r = 1; this.step = STEP.COMBINE; this.pulseR = 0; this.apart = 0; this.audio?.red(); }
    } else if (this.step === STEP.COMBINE) {
      const a = hands[this.blueHand], b = hands[this.redHand], two = a !== b && a?.seen && b?.seen;
      const d = two ? Math.min(Math.hypot(a.palm.x - b.palm.x, a.palm.y - b.palm.y), Math.hypot(this.pb.x - this.pr.x, this.pb.y - this.pr.y)) : Math.hypot(this.pb.x - this.pr.x, this.pb.y - this.pr.y);
      const slim = this.asp < 1, base = slim ? this.asp * .6 : .62, lim = two ? Math.max(base, Math.min((a.size + b.size) * 1.5, slim ? this.asp * .9 : 9)) : Math.min(.6, base); if (!this.m) this.apart = Math.max(this.apart, d); const risen = h => this.m > 0 ? h.held : h.high, touch = two && Math.hypot(a.palm.x - b.palm.x, a.palm.y - b.palm.y) < (a.size + b.size) * .6; if ((touch || d < Math.max(slim ? .2 : .34, Math.min(lim, this.apart * .75)) + (this.m > 0 ? .12 : 0)) && (two ? risen(a) && risen(b) : H.some(risen))) this.nearT = t;
      if (t - this.nearT < 1.1) { this.m += dt / 1.8; this.active = true; } else this.m = Math.max(0, this.m - dt * .4);
      if (this.m >= 1) { this.m = 1; this.step = STEP.PREPARE; this.pulse = 0; this.pp.copy(this.pb).lerp(this.pr, .5); this.dwell = 0; this.poise = -1; this.primed = 0; this.audio?.merge(); }
    } else if (this.step === STEP.PREPARE || this.step === STEP.RELEASE) {
      if (H.some(h => h.high && h.ext[0] > .7 && h.ext[1] > .6)) this.primed += dt; const fine = this.h > 0 || (this.pulse > .7 && (this.primed > .2 || this.pulse > 4) && ready(START.fold, .3)), f = fine && H.find(h => POSE.fold(h) && h.held); if (f) { if (t - this.foldT > .7) this.h = Math.max(0, this.h - .3); this.foldHand = f.id; this.foldT = t; this.h += dt / .8; this.active = true; }
      if (this.h >= 1) { if (this.step === STEP.PREPARE) { this.step = STEP.RELEASE; this.audio?.ready(); } this.output = Math.min(2, 1 + Math.max(0, this.h - 1) * .8 / 4); }
      const k = hands[this.foldHand]; if (this.step === STEP.RELEASE && k?.seen && t - this.foldT < .9 && POSE.flick(k)) { if (k.last !== this.flickAt) { if (!this.flicks) this.flickT = t; this.flickAt = k.last; this.flicks++; } if (this.flicks > 1 && t - this.flickT > .09) ev = this.fire(); } else this.flicks = 0;
    }
    const bh = hands[this.blueHand], rh = hands[this.redHand];
    if (this.step <= STEP.RED || this.step === STEP.COMBINE) {
      if (bh?.seen && (this.blueHand !== this.redHand) && !(this.step === STEP.RED && POSE.point(bh) && H.length < 2)) near(this.pb, bh.above, 13);
      if (rh?.seen) near(this.pr, { x: rh.tip.x + rh.dir.x * rh.size * .35, y: rh.tip.y + rh.dir.y * rh.size * .35 }, 15);
    }
    if (this.step >= STEP.PREPARE && H.length) { const h = hands[this.foldHand]?.seen ? hands[this.foldHand] : H.reduce((a, b) => a.palm.y > b.palm.y ? a : b); near(this.pp, this.aside(h.above), 8); }
    for (const p of [this.pb, this.pr, this.pp]) { p.x = clamp(p.x, -this.asp + .15, this.asp - .15); p.y = clamp(p.y, -.8, .78); }
    return ev;
  }
  aside(p) {
    const f = this.clear[0]; if (f.w < .3) return p; const r = f.z * .82 + .2 * this.output, dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1; if (d >= r) { this.side = 0; return p; }
    if (!this.side || dx * this.side < -.35 * r) this.side = dx < 0 ? -1 : 1; const s = this.side; return { x: f.x + s * Math.sqrt(Math.max(0, r * r - dy * dy)), y: p.y };
  }
  cue(k) { if (this.t - this.cueT[k] > .4) this.audio?.spark(k); this.cueT[k] = this.t; }
  assist(dt) {
    this.active = true; this.alive = 1; this.slipping = false; this.away = { b: -2.5, r: -2.5, p: -2.5 }; const s = this.step; this.speed = damp(this.speed, 0, 6, dt);
    if (s === STEP.BLUE && this.b === 0) this.cue(0); else if (s === STEP.RED && this.r < .25 && this.r + dt / 1.65 >= .25) this.cue(1);
    if (s === STEP.BLUE && (this.b += dt / 1.65) >= 1) { this.b = 1; this.step = STEP.RED; this.pulse = 0; this.audio?.blue(); }
    else if (s === STEP.RED && (this.r += dt / 1.65) >= 1) { this.r = 1; this.step = STEP.COMBINE; this.pulseR = 0; this.audio?.red(); }
    else if (s === STEP.COMBINE && (this.m += dt / 2.2) >= 1) { this.m = 1; this.step = STEP.PREPARE; this.pulse = 0; this.pp.copy(this.pb).lerp(this.pr, .5); this.audio?.merge(); }
    else if (s >= STEP.PREPARE && s < STEP.FIRED) { this.h += dt / .9; if (this.h >= 1 && s === STEP.PREPARE) { this.step = STEP.RELEASE; this.audio?.ready(); } if (this.h > 1) this.output = Math.min(2, 1 + (this.h - 1) / 5); }
  }
  fire() { this.step = STEP.FIRED; return 'fire'; }

  draw(dt, hands, hasCam = true, eyes = null) {
    const G = this.post.u, sc = this.bgU.uScale.value, [face, fist] = this.clear;
    if (eyes) { const a = this.map(eyes[0].x, eyes[0].y), b = this.map(eyes[1].x, eyes[1].y), g = Math.hypot(a.x - b.x, a.y - b.y); face.set((a.x + b.x) / 2, (a.y + b.y) / 2 - g * .35, Math.max(.16, g * 2.1), damp(face.w, .92, 6, dt)); } else face.w = damp(face.w, 0, 3, dt);
    const hold = this.step >= STEP.PREPARE && hands[this.foldHand]?.seen ? hands[this.foldHand] : null; if (hold) fist.set(hold.palm.x, hold.palm.y, hold.size * 1.5, damp(fist.w, .85, 6, dt)); else fist.w = damp(fist.w, 0, 4, dt);
    this.t += dt; this.pulse += dt; this.pulseR += dt; const t = this.t, u = this.post.u, { b, r, m, h } = this; this.post.reset(); if (this.plate.hasMask && this.plate.guard) { G.tG.value = this.plate.guard; G.uGuard.value.set(.94, -this.asp / sc.x, -1 / sc.y); G.uFrom.value.set(.5, .5); } const calm = this.calm ? .3 : 1;
    G.tCam.value = this.plate.texture; G.uCam.value.set(this.asp / sc.x, 1 / sc.y, this.post.h < this.post.r.domElement.height ? 1 : .55, .6 / this.post.w * this.asp / sc.x);
    const done = this.step >= STEP.PREPARE ? 1 : 0, v = this.step < STEP.FIRED ? clamp(this.alive) : 1, pw = clamp(b * .3 + r * .25 + m * .3 + clamp(h) * .15); this.pow = damp(this.pow, pw, 4, dt);
    const U = this.bgU; U.uT.value = t; U.tP.value = this.plate.texture; U.tG.value = this.plate.guard || null; U.uPow.value = this.pow; this.void = damp(this.void || 0, done ? .8 * v : m * .35, 3, dt); U.uVoid.value = this.plate.hasMask ? this.void : 0; this.au = damp(this.au || 0, done ? v * (.4 + .35 * clamp(h) + (this.output - 1) * .4) : m * .4, 4, dt); U.uAura.value = this.plate.hasMask ? this.au : 0;
    hands.forEach((q, i) => { const o = this.hands[i], mu = o.material.uniforms; o.visible = q.vis > .02 && !!q.pts; if (!o.visible) return; q.pts.forEach((p, k) => mu.uP.value[k].set(p.x, p.y)); const s = q.size; mu.uS.value = s; mu.uT.value = t + i * 7; mu.uV.value = q.vis * (.35 + .65 * this.pow + (this.active ? .25 : 0));
      const isR = !done && i === this.redHand && (this.step >= STEP.COMBINE || r > 0), c = done ? 2 : isR ? 1 : 0; mu.uE.value.lerp([PAL.blue, PAL.red, PAL.purple][c], .12); mu.uHot.value.lerp([PAL.blueHot, PAL.redHot, PAL.purpleHot][c], .12); o.position.set(q.palm.x, q.palm.y + s * .5, 0); o.scale.set(s * 5.6, s * 6, 1); });
    let pb = this.pb.clone(), pr = this.pr.clone(); if (m > 0 && !done) { const mid = pb.clone().lerp(pr, .5), a0 = Math.atan2(pb.y - pr.y, pb.x - pr.x), R = pb.distanceTo(pr) / 2, k = inOut(m), a = a0 + m * m * 15, q = lerp(R, .02, k); pb.set(mid.x + Math.cos(a) * q, mid.y + Math.sin(a) * q); pr.set(mid.x - Math.cos(a) * q, mid.y - Math.sin(a) * q); this.mid = mid; }
    const put = (i, p, rad, li, heat = 1) => { const o = this.orbs[i]; o.visible = rad > .003; o.position.set(p.x, p.y, 0); o.scale.setScalar(rad / .34 * 2); o.material.uniforms.uT.value = t; o.material.uniforms.uHeat.value = heat; this.L.uLP.value[i].copy(p); this.L.uLI.value[i] = li; };
    const fl = 1 + Math.sin(t * 33) * .035 + Math.sin(t * 57) * .02, sz = p => .105 * p * (1 + .35 * Math.exp(-this.pulse * 5)); const gone = done ? 0 : 1, shrink = (1 - .35 * m) * (this.asp < 1 ? .82 : 1);
    put(0, pb, sz(b > 0 ? outBack(b) : 0) * fl * gone * shrink, 1.5 * b * gone); put(1, pr, (r > 0 ? outBack(r) : 0) * .095 * (1 + .5 * Math.exp(-this.pulseR * 5)) * fl * gone * shrink, 1.5 * r * gone);
    const pr0 = done ? .13 * outExpo(this.pulse * 2 + .15) * (1 + .3 * clamp(h) + (this.output - 1) * .5) : 0; put(2, this.pp, pr0 * fl * v, done * v * (2 + this.output * .8), 1);
    const uv = p => [p.x / this.asp * .5 + .5, p.y * .5 + .5], W = u.uWarp.value; const [bx, by] = uv(pb), [rx, ry] = uv(pr), [px, py] = uv(this.pp); W[0].set(bx, by, .19 + .1 * b, 1.25 * ss(0, 1, b) * gone); W[1].set(rx, ry, .2 + .06 * Math.sin(t * 9), -.52 * ss(0, 1, r) * gone); W[2].set(px, py, .26, done * v * (.36 + .12 * clamp(h)));
    const S = u.uShock.value; if (this.step === STEP.RED || (this.step === STEP.COMBINE && this.pulse < 2 && this.pulse < this.pulseR)) S[0].set(bx, by, Math.max(0, .7 - this.pulse * 1.1), this.pulse < .6 ? .7 : 0); if (this.step >= STEP.COMBINE) S[1].set(rx, ry, this.pulseR * 1.3, 1.1 * Math.max(0, 1 - this.pulseR * 1.2)); if (done) { S[0].set(px, py, this.pulse * 1.5, 1.4 * Math.max(0, 1 - this.pulse)); u.uFlash.value.set(.93, .86, 1, .75 * calm * Math.max(0, 1 - this.pulse * 4)); }
    if (r > .3 && !done && this.step >= STEP.RED) { const k = (t * 1.4) % 1; S[2].set(rx, ry, k * .4, .3 * r * (1 - k)); }
    if (dt > 0) {
      const ring = (st, p, n, out, sp) => { for (let i = Math.random(); i < n; i++) { const a = rnd(6.28); if (out) { const v = rnd(1.2, 3.4); st.emit(p.x + Math.cos(a) * .06, p.y + Math.sin(a) * .06, 0, Math.cos(a) * v, Math.sin(a) * v, 0, rnd(.18, .5), rnd(.003, .008)); } else { const d = rnd(.45, 1.3), life = rnd(.35, .6), v = d / life * .92; st.emit(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 0, -Math.cos(a) * v - Math.sin(a) * v * sp, -Math.sin(a) * v + Math.cos(a) * v * sp, 0, life, rnd(.003, .008)); } } };
      const f = dt * 60 * (this.asp < 1 ? .6 : 1); if (!done) { ring(this.sB, pb, 5 * b * f, false, .35); ring(this.sR, pr, 5 * r * f, true); } else { ring(this.sP, this.pp, (3 + 2.5 * clamp(h)) * f * v, false, .8); if (this.pulse < .12) ring(this.sP, this.pp, 40, true); }
      if (this.pulseR < .1) ring(this.sR, pr, 30, true);
      const pull = p => (i, P, V, dt) => { const dx = p.x - P[i], dy = p.y - P[i + 1], d = Math.hypot(dx, dy); if (d < .06) return false; V[i] += dx / d * 5 * dt; V[i + 1] += dy / d * 5 * dt; }; this.sB.update(dt, pull(pb)); this.sR.update(dt, null, 1.5); this.sP.update(dt, this.pulse > .3 ? pull(this.pp) : null, this.pulse > .3 ? 0 : 1);
    }
    const B = this.bolts; if ((this.bt = (this.bt || 0) + dt) > .05) { this.bt = 0; B.begin(); if (!done && b >= 1 && r > .2 && (this.step === STEP.COMBINE)) { const near = 1 - clamp((pb.distanceTo(pr) - .3) / 1.6); for (let i = 0; i < 1 + near * 2; i++) B.bolt(pb.x, pb.y, pr.x, pr.y, 0, .006 + .008 * near, .13, .35 + .65 * near); }
      if (done && v > .6) for (const q of hands) if (q.seen && q.pts) for (const k of [8, 12, 4]) if (Math.random() < .3 + .5 * clamp(h)) B.bolt(q.pts[k].x, q.pts[k].y, this.pp.x, this.pp.y, 0, .005, .16, .8); B.end(); }
    const mx = clamp(m * (1 - done) + (done ? v * (.35 + .4 * clamp(h) + (this.output - 1) * .5) : 0)); const [cx, cy] = done ? [px, py] : [(bx + rx) / 2, (by + ry) / 2]; u.uRad.value.set(cx, cy, .018 * mx); u.uChroma.value = .0008 * this.pow + .0014 * mx; u.uLines.value.set(cx, cy, done ? v * (.06 * clamp(h) + .20 * (this.output - 1)) : 0, 1); u.uVig.value = .15 + .45 * this.pow; u.uBloom.value = .4 + .15 * this.pow;
    const j = calm * .012 * (mx * mx + Math.exp(-this.pulseR * 6) * (this.step >= 2 && !done ? 1.5 : 0) + (done ? Math.exp(-this.pulse * 4) * 2 : 0)); this.cam.position.set(rnd(-j, j), rnd(-j, j), 1); G.uOff.value.set(this.cam.position.x / (2 * this.asp), this.cam.position.y / 2); this.plate.eyePower = damp(this.plate.eyePower, clamp((b + r) * .3 + m * .4), 3, dt);
    this.gl.setRenderTarget(this.post.main); this.gl.render(this.scene, this.cam); this.post.finish(null);
  }
}
