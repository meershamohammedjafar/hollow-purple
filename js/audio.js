import { clamp } from './util.js';

const LOOPS = ['blue', 'red', 'purple', 'air'], SHOTS = ['blue-start', 'blue-lock', 'red-start', 'red-lock', 'merge', 'ready', 'finale', 'clip'];
const CLIP = { blue: [1.02, 2.95], red: [3.96, 2.45], from: 5.4, at: 6.4, to: 20.3, gain: 2.5, under: .3 };
const PAD = .25, PERIOD = 8, LEVEL = .9;

export class Sound {
  constructor() {
    this.on = true; this.hasClip = false; this.own = false; this.buf = {}; this.loops = {};
    const get = this.get = n => fetch(new URL(`../sounds/${n}.mp3`, import.meta.url)).then(r => { if (!r.ok) throw new Error(`${n}: ${r.status}`); return r.arrayBuffer(); }).catch(e => { console.warn('Sound missing', e); return null; });
    this.raw = Object.fromEntries([...LOOPS.map(n => 'loop-' + n), ...SHOTS].map(n => [n, get(n)]));
  }
  init() {
    if (this.c) { this.c.resume(); return this.loaded; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.c = new C({ latencyHint: 'interactive' });
    this.out = c.createGain(); this.out.gain.value = this.on ? LEVEL : 0;
    const safe = c.createDynamicsCompressor(); safe.threshold.value = -5; safe.knee.value = 3; safe.ratio.value = 14; safe.attack.value = .002; safe.release.value = .12;
    this.bus = c.createGain(); this.bus.connect(safe); safe.connect(this.out); this.out.connect(c.destination);
    this.tap = c.createMediaStreamDestination(); this.out.connect(this.tap);
    this.live = c.createGain(); this.live.connect(this.bus);
    this.loaded = Promise.all(Object.entries(this.raw).map(async ([n, p]) => {
      const a = await p; if (!a) return;
      try { this.buf[n] = await c.decodeAudioData(a); } catch (e) { console.warn('Sound unreadable', n, e); return; }
      if (n === 'clip') this.hasClip = true;
      if (n.startsWith('loop-')) this.startLoop(n.slice(5), this.buf[n]);
    }));
    return this.loaded;
  }
  async setClip(bytes) {
    this.init(); const own = !!bytes, a = bytes || await this.get('clip'); this.buf.clip = a ? await this.c.decodeAudioData(a) : null; this.hasClip = !!a; this.own = own;
  }
  line(k) {
    const b = this.buf.clip; if (!this.hasClip || !b) return false; const [at, d] = CLIP[k], t = this.c.currentTime, s = this.c.createBufferSource(), g = this.c.createGain(); if (at + d > b.duration) return false;
    s.buffer = b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(CLIP.gain, t + .06); g.gain.setValueAtTime(CLIP.gain, t + d - .5); g.gain.linearRampToValueAtTime(0, t + d); s.connect(g); g.connect(this.live); s.start(t, at, d); return true;
  }
  startLoop(name, buffer) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), p = c.createStereoPanner?.() || c.createGain(), g = c.createGain();
    s.buffer = buffer; s.loop = true; s.loopStart = PAD; s.loopEnd = PAD + PERIOD; f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = .4; g.gain.value = 0;
    s.connect(f); f.connect(p); p.connect(g); g.connect(this.bus); s.start(0, PAD); this.loops[name] = { s, f, p, g };
  }
  set(name, gain, cut, rate = 1, pan = 0) {
    const l = this.loops[name]; if (!l) return; const t = this.c.currentTime;
    l.g.gain.setTargetAtTime(gain * .6, t, .06); l.f.frequency.setTargetAtTime(cut, t, .08); l.s.playbackRate.setTargetAtTime(rate, t, .1); l.p.pan?.setTargetAtTime(clamp(pan, -.8, .8), t, .08);
  }
  charge(s, asp) {
    if (!this.c) return; const done = s.m >= 1 ? 1 : 0, near = s.m * (1 - done), h = clamp(s.h), more = s.output - 1, x = p => asp ? p.x / asp * .8 : 0;
    this.set('blue', done ? 0 : 1.1 * Math.pow(s.b, .7) * (1 - .15 * s.r), 500 + 5500 * s.b * s.b + 9000 * near, .84 + .16 * s.b + .5 * near * near, asp ? x(s.pb) : -.35);
    this.set('red', done ? 0 : 1.05 * Math.pow(s.r, .7), 600 + 9000 * s.r * s.r + 6000 * near, .84 + .16 * s.r + .6 * near * near, asp ? x(s.pr) : .35);
    this.set('purple', done ? clamp(s.alive ?? 1) * (1.25 + .2 * h + .2 * more) : .5 * near, done ? 3000 + 4000 * h + 9000 * more : 1200, done ? .9 + .1 * h + .32 * more : .8, done ? x(s.pp) * .6 : 0);
    this.set('air', 1.3 * s.speed, 900 + 6000 * s.speed, .85 + .5 * s.speed);
  }
  shot(name, gain = 1, rate = 1) {
    const b = this.buf[name]; if (!b || this.c.state === 'closed') return; const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain * .72; s.connect(g); g.connect(this.live); s.start(); return s;
  }
  spark(k) { const own = this.line(k ? 'red' : 'blue'); this.shot(k ? 'red-start' : 'blue-start', own ? .4 : .8); }
  blue() { this.shot('blue-lock'); }
  red() { this.shot('red-lock'); }
  merge() { this.shot('merge'); }
  ready() { this.shot('ready'); }
  hush() {
    if (!this.c) return; const t = this.c.currentTime; for (const n of LOOPS) this.set(n, 0, 600);
    const g = this.live; this.live = this.c.createGain(); this.live.connect(this.bus); for (const n in this.loops) { const q = this.loops[n].g.gain; q.cancelScheduledValues(t); q.setTargetAtTime(0, t, .02); }
    g.gain.setTargetAtTime(0, t, .03); setTimeout(() => g.disconnect(), 400); this.stopTrack();
  }
  stopTrack() { const k = this.track; if (!k) return; const t = this.c.currentTime; this.track = null; for (const [n, g] of k.parts) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .04); try { n.stop(t + .3); } catch { continue; } } }
  finale(at = 0) {
    if (!this.c) return; this.stopTrack(); const b = this.buf.finale, clip = this.hasClip && this.buf.clip, skip = clip && clip.duration < CLIP.at + 1.5 ? 0 : CLIP.at, end = clip ? Math.min(CLIP.to, CLIP.from + clip.duration - skip) : 0, t = this.c.currentTime, parts = []; if (!b || at >= b.duration) return;
    const put = (buf, when, from, dur) => { const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = buf; s.connect(g); g.connect(this.bus); s.start(when, from, dur); parts.push([s, g]); return g.gain; };
    const v = put(b, t, at); v.setValueAtTime(at > .05 ? 0 : 1, t); const u = x => t + Math.max(0, x - at), inside = at > CLIP.from && at < end; if (at > .05) v.linearRampToValueAtTime(clip && inside ? CLIP.under : 1, t + .02);
    if (clip && at < end) {
      if (!inside) { v.setValueAtTime(1, u(CLIP.from - .1)); v.linearRampToValueAtTime(CLIP.under, u(CLIP.from + .3)); } v.setValueAtTime(CLIP.under, Math.max(u(CLIP.from + .3), u(end - .7))); v.linearRampToValueAtTime(1, u(end + .5));
      const w = u(CLIP.from), off = skip + Math.max(0, at - CLIP.from), left = end - Math.max(at, CLIP.from); if (left > .1) { const g = put(clip, w, off, left); g.setValueAtTime(0, w); g.linearRampToValueAtTime(CLIP.gain, w + .15); g.setValueAtTime(CLIP.gain, w + Math.max(.2, left - .5)); g.linearRampToValueAtTime(0, w + left); }
    }
    this.track = { parts, t0: t - at };
  }
  sync(t, dt) {
    const n = t + dt; if (!this.c || this.c.state !== 'running') return n; const k = this.track;
    if (!k) { if (this.buf.finale && n > .1) this.finale(n); return n; }
    const a = this.c.currentTime - k.t0; if (a < n - .6) { this.finale(n); return n; }
    return Math.abs(a - n) > .08 ? Math.max(a, t + dt * .25) : n;
  }
  pause(p) { if (this.c) p ? this.c.suspend() : this.c.resume(); }
  mute(m) { this.on = !m; if (this.c) this.out.gain.setTargetAtTime(m ? 0 : LEVEL, this.c.currentTime, .03); }
}
