import * as THREE from 'three';
import { QUAD_VS, NOISE } from './glsl.js';
import { PAL, NAMES } from './palette.js';
import { World, O, TARGET, pathAt } from './world.js';
import { clamp, lerp, ss, outExpo, outBack, inCubic, inOut, rnd } from './util.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z), F = '"Dela Gothic One", "Arial Black", sans-serif', B = '"Zen Kaku Gothic New", system-ui, sans-serif';
export const CUT = { shatter: .55, wide: .6, eyes: 4.5, combine: 6.1, collapse: 8.1, silence: 9.0, fire: 9.9, side: 10.3, hit: 12.1, pierce: 12.45, crumble: 13.7, end: 14.9, title: 16.0, total: 20 };
const T = CUT;

export class Cutscene {
  constructor(renderer, post, audio, plate) {
    this.r = renderer; this.post = post; this.audio = audio; this.world = new World(); this.t = 0; this.output = 1; this.calm = false; this.playing = false; this.plate = plate;
    this.text = document.createElement('canvas'); this.g = this.text.getContext('2d'); this.textTex = new THREE.CanvasTexture(this.text); this.textTex.generateMipmaps = false; this.textTex.minFilter = THREE.LinearFilter; this.textTex.premultiplyAlpha = true;
    this.buildShards(); this.buildEyes();
    this.cues = [[0, a => a.freeze()], [T.shatter, a => a.shatter()], [T.wide + .1, a => a.drone(T.combine - T.wide)], [1.3, a => a.roar()], [2.35, a => a.stop()], [T.eyes, a => a.eyes()], [T.combine, a => a.riser(T.silence - T.combine)], [T.collapse, a => a.collapse()], [T.silence, a => a.silence()], [T.silence + .35, a => a.ping()],
      [T.fire - .05, a => a.fire()], [T.side + .1, a => a.travel(T.pierce - T.side)], [T.pierce, a => a.pierce()], [T.crumble, a => a.crumble()], [T.end, a => a.after(T.total - T.end)]];
  }
  resize(w, h) { this.world.cam.aspect = w / h; this.asp = w / h; const H = 900; this.text.width = Math.round(Math.min(2.4, this.asp) * H); this.text.height = Math.round(this.text.width / this.asp); this.textTex.dispose(); this.post.u.tO.value = this.textTex; this.eyeMat.uniforms.uA.value = this.asp; }
  buildShards() {
    const X = 13, Y = 8, pos = [], cen = [], rn = [], P = (i, j) => { const e = i === 0 || j === 0 || i === X || j === Y; const h = (k) => { const s = Math.sin((i * 127.1 + j * 311.7 + k * 74.7)) * 43758.5453; return s - Math.floor(s); }; return [((i + (e ? 0 : (h(1) - .5) * .8)) / X) * 2 - 1, ((j + (e ? 0 : (h(2) - .5) * .8)) / Y) * 2 - 1]; };
    for (let i = 0; i < X; i++) for (let j = 0; j < Y; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); for (const t of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3], r = [Math.random(), Math.random(), Math.random()]; t.forEach((v, k) => { pos.push(v[0], v[1], k); cen.push(...m); rn.push(...r); }); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('c', new THREE.Float32BufferAttribute(cen, 2)); g.setAttribute('r', new THREE.Float32BufferAttribute(rn, 3));
    this.shardMat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, side: THREE.DoubleSide, uniforms: { t: { value: this.post.freeze.texture }, uB: { value: 0 }, uC: { value: 0 }, uZ: { value: 1 }, uInk: { value: 1 }, uE: { value: PAL.purple }, uA: { value: 1.78 } },
      vertexShader: `attribute vec2 c; attribute vec3 r; uniform float uB,uZ,uA; varying vec2 vUv; varying vec3 bc; varying float vR; void main(){ vUv=(position.xy/uZ)*.5+.5; bc=vec3(step(position.z,.5),step(abs(position.z-1.),.5),step(1.5,position.z)); vR=r.x;
        float d=length(c); float b=max(0.,uB-d*.12); vec2 q=position.xy-c; float an=b*(r.x-.5)*7., tl=b*(r.y*5.+1.); q=mat2(cos(an),-sin(an),sin(an),cos(an))*(q*vec2(uA,1.))/vec2(uA,1.); q.x*=cos(tl);
        float z=1.+b*(1.6+r.z*3.); vec2 p=(c*(1.+b*(1.4+r.z*2.6))+vec2(0.,-b*b*.7)+q*z); gl_Position=vec4(p,0.,1.); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 bc; varying float vR; uniform sampler2D t; uniform float uB,uC,uInk; uniform vec3 uE; ${NOISE}
        void main(){ vec3 c=texture2D(t,vUv).rgb; float l=lum(min(c,vec3(1.))); { vec2 o=vec2(.0016*1.,.0028); float bl=0.; for(int i=0;i<8;i++){ float a=float(i)*.785; bl+=lum(min(texture2D(t,vUv+vec2(cos(a),sin(a))*o*5.).rgb,vec3(1.)))/8.; } l=l*.72+.10+(l-bl)*2.4; } vec3 ink=mix(vec3(.015,.01,.03),vec3(1.),band(.46,l)); ink=mix(ink,uE,band(.2,l)*(1.-band(.46,l))); c=mix(c,ink,uInk);
          float e=min(bc.x,min(bc.y,bc.z)); float w=fwidth(e); float ln=1.-smoothstep(w*.6,w*1.8,e); c=mix(c,vec3(1.6,1.5,1.9),ln*uC); c*=1.+uB*(vR-.3)*1.2; gl_FragColor=vec4(c,1.-smoothstep(.75,1.15,uB)); }` });
    this.shards = new THREE.Mesh(g, this.shardMat); this.shards.frustumCulled = false; this.over = new THREE.Scene(); this.over.add(this.shards); this.ocam = new THREE.Camera();
  }
  buildEyes() {
    this.eyeMat = new THREE.ShaderMaterial({ depthTest: false, transparent: true, vertexShader: QUAD_VS, uniforms: { t: { value: null }, uT: { value: 0 }, uP: { value: 0 }, uA: { value: 1.78 }, uC: { value: new THREE.Vector2(.5, .5) }, uS: { value: new THREE.Vector2(1, 1) }, uRot: { value: 0 }, uE: { value: PAL.blue }, uLive: { value: 1 } },
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform float uT,uP,uA,uRot,uLive; uniform vec2 uC,uS; uniform vec3 uE; ${NOISE}
        void main(){ vec2 p=(vUv-.5)*vec2(uA,1.); float sl=p.y-p.x*.10; float open=.235*smoothstep(0.,.16,uP)*(1.-smoothstep(.93,1.,uP)); float inb=smoothstep(open+.002,open-.002,abs(sl));
          vec2 q=p; q.x+=(.5-uP)*.05; q=mat2(cos(uRot),-sin(uRot),sin(uRot),cos(uRot))*q; vec2 u=uC+q*uS; vec3 c=texture2D(t,u).rgb; vec2 px=uS*.0022; vec3 bl=(texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u-vec2(px.x,-px.y)).rgb)*.25; float ed=lum(bl)-lum(c);
          float ice=smoothstep(.0,.22,c.b-c.r); if(uLive>.5){ float l=lum(c); vec3 gr=mix(vec3(.02,.03,.08),vec3(.7,.79,.98),smoothstep(.04,1.05,l-ed*2.6)); c=mix(gr,c*1.25,ice); } c*=.92+.08*sin(vUv.y*900.); c+=uE*.10*smoothstep(.1,.24,abs(sl));
          float st=floor(uT*16.); float n=vn(vec2(p.x*1.1+st*3.7,sl*70.+st*11.)); vec3 bg=mix(vec3(.01,.02,.06),uE*.55,band(.66,n)); bg=mix(bg,vec3(.8,.93,1.),band(.86,n));
          float rim=smoothstep(.008,.0,abs(abs(sl)-open))*step(.01,open); vec3 k=mix(bg,c,inb)+rim*vec3(1.2,1.4,1.6); gl_FragColor=vec4(k,1.); }` });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.eyeMat); m.frustumCulled = false; this.eyeScene = new THREE.Scene(); this.eyeScene.add(m);
  }
  start(output = 1) { this.output = output; this.t = 0; this.prev = -1e-3; this.playing = true; this.world.reset(); for (const s of [this.world.sB, this.world.sR, this.world.sP]) s.clear(); }
  update(dt) { if (!this.playing) return false; this.prev = this.t; this.t += dt; for (const [at, fn] of this.cues) if (at > this.prev - 1e-6 && at <= this.t && !(at === 0 && this.prev > 0)) this.audio && fn(this.audio);
    if ([T.eyes, T.combine, T.fire, T.side, T.hit, T.end].some(c => c > this.prev && c <= this.t)) for (const s of [this.world.sB, this.world.sR, this.world.sP]) s.clear();
    this.apply(this.t, dt); if (this.t >= T.total) this.playing = false; return this.playing; }

  charge(dt, b, r, m, prep) {
    const w = this.world, p = this.post, u = p.u, t = w.t; w.reset(); p.reset(); const k = b * .3 + r * .3 + m * .4;
    const sh = (this.calm ? .2 : 1) * k * .012; w.look(rnd(-sh, sh) + Math.sin(t * .3) * .25, 1.45 + rnd(-sh, sh), 4.1 - k * .5, 0, 1.45, 0, 40);
    w.hu.uAmb.value = .8 - k * .3; w.hu.uMR.value = .3; w.aura.material.uniforms.uP.value = m * .8; w.sky.material.uniforms.uFl.value = m * .5;
    this.pair(b, r, m, t, dt); if (prep) u.uRad.value.set(.5, .5, .05 + prep * .05);
    w.setRocks(t, (d, i, o) => { const y = (d.h * 3 + t * .25 * (1 + k)) % 3; o.set(Math.sin(d.a) * d.d, y * k * 1.3 - .1, -Math.abs(Math.cos(d.a) * d.d) - .4); return d.s * .7 * ss(0, .3, k); });
    w.render(this.r, p.main, dt); p.finish(null);
  }
  pair(b, r, m, t, dt) {
    const w = this.world, u = this.post.u, mid = V3(0, 1.42, .85), a = m * m * 16 + Math.PI, rad = 1.12 * (1 - inOut(clamp(m * 1.12))), done = ss(.9, .97, m);
    const pb = V3(mid.x + Math.cos(a) * rad, mid.y + .12 + Math.sin(a) * rad * .5, mid.z - .4 * (1 - m)), pr = V3(mid.x - Math.cos(a) * rad, mid.y + .12 - Math.sin(a) * rad * .5, mid.z - .4 * (1 - m)), f = 1 + Math.sin(t * 31) * .05;
    w.orb(0, pb, .2 * outBack(b) * (1 - done) * f, 1.5 * b * (1 - done)); w.orb(1, pr, .2 * outBack(r) * (1 - done) * f, 1.5 * r * (1 - done)); w.orb(2, mid, .24 * outBack(done) * f, 2.2 * done);
    const W = u.uWarp.value, sb = w.project(pb), sr = w.project(pr), sm = w.project(mid); W[0].set(sb.x, sb.y, .2, .9 * b * (1 - done)); W[1].set(sr.x, sr.y, .2, -.42 * r * (1 - done)); W[2].set(sm.x, sm.y, .3, .5 * done);
    if (dt > 0) { for (let i = 0; i < 4 * b * (1 - done); i++) { const an = rnd(6.28), d = rnd(.8, 2.2); w.sB.emit(pb.x + Math.cos(an) * d, pb.y + Math.sin(an) * d, pb.z, -Math.cos(an) * d * 2.1, -Math.sin(an) * d * 2.1, 0, .42, .012); } for (let i = 0; i < 4 * r * (1 - done); i++) { const an = rnd(6.28), v = rnd(2.5, 6); w.sR.emit(pr.x, pr.y, pr.z, Math.cos(an) * v, Math.sin(an) * v, 0, rnd(.2, .45), .012); }
      for (let i = 0; i < 5 * done; i++) { const an = rnd(6.28), d = rnd(.6, 2.6); w.sP.emit(mid.x + Math.cos(an) * d, mid.y + Math.sin(an) * d, mid.z, -Math.cos(an) * 2.4 - Math.sin(an) * 2, -Math.sin(an) * 2.4 + Math.cos(an) * 2, 0, .5, .013); } }
    if (m > .05 && done < 1) { const bl = w.bolts; bl.begin(); for (let i = 0; i < 3; i++) bl.bolt(pb.x, pb.y, pr.x, pr.y, pb.z, .012 + .012 * m, .16, .9); bl.end(); }
  }

  apply(t, dt = 0) {
    const w = this.world, p = this.post, u = p.u, calm = this.calm ? .3 : 1, out = this.output, W = u.uWarp.value, S = u.uShock.value; w.reset(); p.reset(); let eyes = false, shards = false, tx = false, force = null;
    const shake = a => rnd(-a, a) * calm, sky = w.sky.material.uniforms, col = w.col.material.uniforms, gr = w.ground.material.uniforms, ray = w.aura.material.uniforms.uP;
    u.uBars.value = .085 * ss(0, .3, t - T.shatter) * (1 - ss(T.total - .6, T.total, t) * 0);
    const drift = (d, i, o, amp) => { o.set(Math.sin(d.a) * d.d * 1.4, .05 + (d.h * 2.6 + w.t * .18) % 2.6 * amp, Math.cos(d.a) * d.d * 1.4 + 2); return d.s; };

    if (t < T.eyes) {
      const s = t - T.wide, k = ss(0, 3.9, s), roar = ss(.6, .9, s) * (1 - ss(1.5, 2.2, s)), stop = t - 2.35;
      w.look(-.95 + k * .16 + shake(.03 * roar), 1.75 + shake(.03 * roar), -2.75 + k * .35, -.75, 6.1 - k * .5, 20, 50, .02);
      w.hu.uSil.value = .72; w.hu.uAmb.value = .5; w.hu.uMR.value = 1.15; col.uEyes.value = ss(.25, .5, s) * (1 + roar * .8); w.setRocks(w.t, (d, i, o) => drift(d, i, o, .5));
      if (t > 1.6) { w.setSpikes(t - 1.93); w.inf.material.uniforms.uI.value = ss(0, .1, stop) * (1 - ss(1.6, 2.1, stop)); if (stop > 0) { S[0].set(.36, .47, stop * .9, 1.1 * Math.max(0, 1 - stop * 1.3)); u.uRad.value.set(.4, .45, .12 * Math.max(0, 1 - stop * 3)); } u.uLines.value.set(.62, .55, .55 * ss(1.65, 1.9, t) * (1 - ss(2.3, 2.45, t)), 0); }
      u.uChroma.value = .006 * roar; shards = t < T.shatter + 1.25; tx = true;
    } else if (t < T.combine) {
      eyes = true; tx = true; u.uChroma.value = .012 * Math.max(0, 1 - (t - T.eyes) * 4); u.uVig.value = .2; u.uBloom.value = .7;
    } else if (t < T.silence) {
      const s = t - T.combine, m = clamp(.12 + s / (T.collapse - T.combine) * .85), af = t - T.collapse, k = ss(0, 2, s);
      const sh = .01 + .03 * m; w.look(shake(sh) + lerp(.7, 0, inOut(clamp(s / 1.6))), lerp(1.05, 1.42, k) + shake(sh), lerp(4.3, 3.15, k), 0, 1.45, 0, 40, .05 * (1 - k));
      w.hu.uAmb.value = lerp(.5, .3, k); w.hu.uMR.value = .25; ray.value = .25 + .45 * m; sky.uFl.value = .25 + ss(-.05, .05, af) * .9;
      this.pair(1, 1, af > 0 ? 1 : Math.min(.95, m), w.t, dt); if (af > 0) { const g = 1 + .75 * outExpo(af * 1.4) * out; w.orb(2, V3(0, 1.42, .85), .24 * g * (1 + Math.sin(w.t * 34) * .04), 2.4); S[0].set(.5, .5, af * 1.5, 1.5 * Math.max(0, 1 - af * 1.2)); u.uFlash.value.set(.93, .86, 1, .85 * calm * Math.max(0, 1 - af * 5)); u.uChroma.value = .02 * Math.max(0, 1 - af * 2); }
      w.setRocks(w.t, (d, i, o) => { const a = d.a + w.t * (.25 + m), q = d.d * lerp(1, .55, m) + .9; o.set(Math.sin(a) * q, .1 + d.h * 3.1 * k, -Math.abs(Math.cos(a) * q) - .3); return d.s * .75; });
      u.uLines.value.set(.5, .5, .35 * m, 1); u.uRad.value.set(.5, .5, .03 + .05 * m); tx = true;
    } else if (t < T.fire) {
      const s = t - T.silence, k = s / (T.fire - T.silence); w.look(0, 1.44, lerp(2.9, 2.7, k), 0, 1.44, 0, 36); w.uDim.value = .16; w.hu.uAmb.value = .04; w.hu.uMR.value = 0; sky.uFl.value = 0; w.rocks.visible = false;
      w.orb(2, V3(0, 1.44, .85), lerp(.3, .045, outExpo(k * 1.6)) + .015 * Math.sin(w.t * 60), 3.4, .3); W[2].set(.5, .5, .22, .55 * k); u.uVig.value = .9; u.uBloom.value = 1.2; if (k > .86) { u.uRad.value.set(.5, .5, .4 * (k - .86) / .14); u.uChroma.value = .03; }
    } else if (t < T.side) {
      const s = t - T.fire, f = Math.floor(s * 15); w.look(shake(.05), 1.44 + shake(.05), 2.9, 0, 1.44, 0, 46 + s * 40); w.hu.uAmb.value = .5; ray.value = 1.2; sky.uFl.value = 1; w.orb(2, V3(0, 1.44, .85 + s * 2), .5 + inCubic(s / .4) * 1.5, 4); w.setRocks(w.t, (d, i, o) => { o.set(Math.sin(d.a) * d.d * (1 + s * 3), d.h * 3, -Math.abs(Math.cos(d.a) * d.d)); return d.s; });
      u.uLines.value.set(.5, .5, 1, f % 2); if (this.calm) { u.uFlash.value.set(.9, .85, 1, .25); } else u.uInk.value = [2, 1, 1, 2, 3, 3][Math.min(5, f)]; u.uRad.value.set(.5, .5, .16);
    } else if (t < T.hit) {
      const s = t - T.side, D = T.hit - T.side, q = inOut(clamp(s / D)) * .82 + .03, P = pathAt(q), r = lerp(1.7, 6.2, q) * lerp(.9, 1.15, out - 1); P.y = lerp(3.2, 21, q * q);
      w.look(40 + shake(.3), 17 + shake(.3), lerp(4, 22, clamp(s / D)), lerp(-3, -9, q), lerp(3, 11, q), lerp(15, 44, clamp(s / D)), 48, .06); w.heroShow = false; w.orb(2, P, r, 90 * (.6 + q)); col.uEyes.value = 1.3; gr.uTr.value = q; gr.uHeat.value = 1.2; sky.uFl.value = .7;
      const wk = w.wake.material.uniforms; wk.uI.value = 1; wk.uA.value.set(0, 1.6, 1); wk.uB.value.copy(P); wk.uW.value = r * .95;
      const sp = w.project(P); W[2].set(sp.x, sp.y, .22, .42); u.uChroma.value = .002; u.uRad.value.set(sp.x, sp.y, .05); u.uLines.value.set(sp.x, sp.y, .3, 0);
      if (dt > 0) for (let i = 0; i < 16; i++) { const a = rnd(6.28); w.sP.emit(P.x + Math.cos(a) * r, P.y + Math.sin(a) * r, P.z - r * .3, Math.cos(a) * rnd(4, 14), Math.sin(a) * rnd(4, 16), rnd(-22, -4), rnd(.3, .8), rnd(.08, .24)); }
      w.setRocks(w.t, (d, i, o) => { const u0 = (i / w.N) * .85, age = Math.max(0, (q - u0) * 2.4), b = pathAt(u0); const side = d.w; o.set(b.x + side * (2 + age * 16), .2 + (d.h * 22 + 7) * age - 13 * age * age, b.z - age * 5 * d.h); return q > u0 && o.y > -1 ? .35 + d.s * 4.2 : 0; });
    } else if (t < T.end) {
      const s = t - T.hit, h = t - T.pierce, k = clamp(s / (T.end - T.hit)), cr = t - T.crumble; w.heroShow = false; const j = h > 0 && h < .35 ? .5 * (1 - h / .35) : .03;
      w.look(-3 + shake(j), 8.5 + shake(j), lerp(9, 13, outExpo(clamp(s * .8))), -10, 24.5, 60, 41, .03); gr.uTr.value = .9; gr.uHeat.value = .8;
      const q = s < .35 ? lerp(.62, 1, s / .35) : 1 + (s - .35) * .55, P = pathAt(q), r = 6.4 * lerp(.92, 1.12, out - 1); w.orb(2, P, h > 0 ? r * Math.max(0, 1 - h * .35) : r, h > 0 ? 30 * Math.max(0, 1 - h) : 90);
      col.uEyes.value = cr > -.35 ? Math.max(0, -cr / .35) * 1.2 : 1.2; if (h > 0) { col.uHo.value = (.148 * lerp(.92, 1.12, out - 1)) * outExpo(h * 5); col.uCr.value = ss(.35, 1.3, h) * 1.1; w.orbs[2].renderOrder = 2; } else w.orbs[2].renderOrder = 11;
      col.uDis.value = ss(0, 1.15, cr) * .78; sky.uClear.value = ss(.2, 1.6, h) * .55; sky.uFl.value = h > 0 ? .9 * Math.max(0, 1 - h * .8) : .5; const c = w.project(TARGET);
      if (h > 0) { S[0].set(c.x, c.y, h * 1.25, 1.8 * Math.max(0, 1 - h * .9)); S[1].set(c.x, c.y, Math.max(0, h - .12) * .8, 1.1 * Math.max(0, 1 - h)); u.uFlash.value.set(.94, .88, 1, calm * Math.max(0, 1 - h * 7)); u.uChroma.value = .02 * Math.max(0, 1 - h * 1.6); u.uRad.value.set(c.x, c.y, .22 * Math.max(0, 1 - h * 2.4)); if (h < .2 && h > .066 && !this.calm) u.uInk.value = 1; } else u.uLines.value.set(c.x, c.y, .6, 0);
      if (dt > 0) { if (h > 0 && h < .2) for (let i = 0; i < 60; i++) { const a = rnd(6.28), v = rnd(8, 34); w.sP.emit(TARGET.x + Math.cos(a) * 6, TARGET.y + Math.sin(a) * 6, TARGET.z - 1, Math.cos(a) * v, Math.sin(a) * v, rnd(-12, 4), rnd(.5, 1.4), rnd(.08, .22)); } if (cr > 0) for (let i = 0; i < 14; i++) { const a = rnd(6.28), d = 5 + cr * 16 * Math.random(); w.sP.emit(TARGET.x + Math.cos(a) * d, TARGET.y + Math.sin(a) * d * 1.1, TARGET.z - 1, rnd(-2, 6), rnd(2, 12), rnd(-3, 3), rnd(.7, 1.6), rnd(.06, .2)); } }
      w.setRocks(w.t, (d, i, o) => { if (cr < 0 || i < 40) return drift(d, i, o, .4) * (i < 40 ? 1 : 0); const a = d.a, q2 = 4 + d.d * 1.7; o.set(TARGET.x + Math.sin(a) * q2, 24 + Math.cos(a) * q2 * 1.2 - cr * cr * 16 * (.6 + d.h), TARGET.z - 2 - d.h * 4); return (.4 + d.s * 5) * ss(0, .3, cr); });
    } else {
      const s = t - T.end, k = outExpo(clamp(s / 5)); w.look(lerp(-.7, -1.0, k), lerp(1.55, 1.8, k), lerp(-2.2, -3.1, k), lerp(-1.1, -.8, k), lerp(3.4, 4.3, k), 20, 48); w.hu.uSil.value = .6; w.hu.uAmb.value = .55; w.hu.uMR.value = 1.1; ray.value = .25 * (1 - ss(0, 3, s)); w.col.visible = false; gr.uTr.value = .95; gr.uHeat.value = lerp(1, .35, ss(0, 5, s)); sky.uClear.value = .55 + .45 * k; sky.uFl.value = .2 * (1 - k);
      if (dt > 0) for (let i = 0; i < 3; i++) w.sP.emit(rnd(-9, 9), rnd(5, 9), rnd(1, 16), rnd(-.6, .3), rnd(-1.3, -.4), rnd(-.4, .4), rnd(3, 6), rnd(.01, .03)); w.setRocks(w.t, (d, i, o) => { o.set(Math.sin(d.a) * d.d * 1.5, .02, Math.cos(d.a) * d.d * 1.5 + 4); return d.s * .8; });
      u.uFlash.value.set(.94, .9, 1, .9 * calm * Math.max(0, 1 - s * 2.2)); tx = true; w.orbs[2].renderOrder = 11;
    }
    this.shards.visible = shards; if (shards) { const m = this.shardMat.uniforms; m.t.value = p.freeze.texture; m.uB.value = Math.max(0, t - T.shatter) * 1.25; m.uC.value = ss(.3, .34, t) * .6 + ss(.44, .47, t) * .4; m.uZ.value = 1 + .1 * outExpo(t * 2); m.uInk.value = 1; m.uA.value = this.asp; if (t < T.shatter) { u.uLines.value.set(.5, .5, .5, 0); u.uBars.value = 0; u.uVig.value = 0; u.uWarp.value.forEach(q => { q.w = 0; }); } }
    if (eyes) this.renderEyes(t); else w.render(this.r, p.main, dt, force);
    if (shards) { const a = this.r.autoClear; this.r.autoClear = false; this.r.setRenderTarget(p.main); this.r.render(this.over, this.ocam); this.r.autoClear = a; }
    if (tx) { this.drawText(t); u.uO.value = 1; } p.finish(null);
  }
  renderEyes(t) {
    const m = this.eyeMat.uniforms, e = this.plate.eyes(); m.uT.value = t; m.uP.value = (t - T.eyes) / (T.combine - T.eyes); m.t.value = e.tex; m.uC.value.set(e.x, e.y); m.uS.value.set(e.sx, e.sy); m.uRot.value = e.rot || 0; m.uLive.value = e.live ? 1 : 0;
    this.r.setRenderTarget(this.post.main); this.r.render(this.eyeScene, this.ocam);
  }
  drawText(t) {
    const g = this.g, W = this.text.width, H = this.text.height, U = Math.min(H, W * .62) / 900; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.textBaseline = 'alphabetic';
    const put = (s, x, y, size, o = {}) => { g.save(); g.globalAlpha = o.a ?? 1; g.translate(x, y); g.rotate(o.rot || 0); g.scale(o.s || 1, o.s || 1); g.font = `${o.w || 400} ${size * U}px ${o.f || F}`; g.textAlign = o.al || 'left'; if (o.ls) g.letterSpacing = o.ls * U + 'px'; if (o.stroke) { g.lineJoin = 'round'; g.lineWidth = (o.sw || 14) * U; g.strokeStyle = o.stroke; g.strokeText(s, 0, 0); } g.fillStyle = o.fill || '#fff'; g.fillText(s, 0, 0); g.restore(); };
    const M = W * .06;
    if (t > 2.4 && t < T.eyes) { const k = outExpo((t - 2.4) * 2.2), a = 1 - ss(T.eyes - .5, T.eyes - .15, t); put('Infinity', W - M, H * .8, 92, { al: 'right', a: k * a, s: lerp(1.15, 1, k) }); put('Every attack runs out of distance.', W - M, H * .8 + 46 * U, 27, { al: 'right', f: B, w: 500, a: ss(.25, .6, t - 2.4) * a, fill: '#cfe0ff' }); }
    if (t >= T.eyes && t < T.combine) { const s = t - T.eyes, k = outBack(s * 3 - .3), a = ss(.1, .16, s) * (1 - ss(1.4, 1.55, s)); put('Six Eyes', W - M, H * .9 - 30 * U, 74, { al: 'right', a, s: Math.max(.01, k) }); put('六眼', M, H * .2 + 10 * U, 84, { a, s: Math.max(.01, k), fill: '#8fd0ff' }); }
    if (t > T.collapse && t < T.silence) { const s = t - T.collapse, k = outExpo(s * 4), jx = (1 - k) * 60 * U; g.save(); g.translate(W / 2, H * .84); g.transform(1, -.05, -.1, 1, 0, 0); put(NAMES.purple.name, jx, 0, 132, { al: 'center', s: lerp(1.7, 1, k), a: ss(0, .06, s), stroke: '#0a0316', sw: 26 }); g.restore(); put(NAMES.purple.kanji, W - M, H * .36, 210, { al: 'right', a: ss(.12, .2, s), s: lerp(1.4, 1, outExpo((s - .12) * 5)), fill: '#c79bff', stroke: '#0a0316', sw: 18 }); }
    if (t > T.title) { const s = t - T.title, k = outExpo(s * .9); put('Hollow', W - M, H * .63, 116, { al: 'right', a: k, s: lerp(1.05, 1, k) }); put('Purple', W - M, H * .63 + 108 * U, 116, { al: 'right', a: ss(.15, .7, s), fill: '#c9a0ff', s: lerp(1.05, 1, k) }); const who = this.name ? `Cast by ${this.name}` : 'Cast by you'; put(who, W - M, H * .63 + 158 * U, 34, { al: 'right', f: B, w: 700, a: ss(.6, 1.2, s) }); put('Fan-made. Limitless is from Jujutsu Kaisen by Gege Akutami.', W - M, H * .63 + 194 * U, 21, { al: 'right', f: B, w: 500, a: ss(1, 1.6, s) * .8, fill: '#d6dbec' }); }
    this.textTex.needsUpdate = true;
  }
}
