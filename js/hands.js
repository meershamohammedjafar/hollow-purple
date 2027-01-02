import { clamp, lerp } from './util.js';
import { Engine } from './engine.js';

const TIPS = [8, 12, 16, 20], PIPS = [6, 10, 14, 18], MCPS = [5, 9, 13, 17];

export function fingerExt(w, i) {
  const m = w[MCPS[i]], p = w[PIPS[i]], t = w[TIPS[i]];
  const a = [p.x - m.x, p.y - m.y, p.z - m.z], b = [t.x - p.x, t.y - p.y, t.z - p.z];
  const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((Math.hypot(...a) * Math.hypot(...b)) || 1);
  return clamp((d + .1) / .95);
}

export function stance(w) {
  const v = (a, b) => [w[b].x - w[a].x, w[b].y - w[a].y, w[b].z - w[a].z], d = v(0, 9), p = v(0, 5), q = v(0, 17), n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  return { up: -d[1] / (Math.hypot(...d) || 1), flat: Math.abs(n[2]) / (Math.hypot(...n) || 1) };
}

export class Tracker {
  constructor() {
    this.slots = [0, 1].map(id => ({ id, seen: false, last: -1e9, pts: null, ext: [0, 0, 0, 0], palm: { x: 0, y: 0 }, tip: { x: 0, y: 0 }, above: { x: 0, y: 0 }, size: .2, vis: 0, up: 0, flat: 0, high: false, held: false }));
    this.mask = null; this.maskW = 0; this.maskH = 0; this.maskVersion = 0; this.tick = 0; this.lastTime = -1;
    this.eyes = [0, 1].map(() => ({ x: .5, y: .4, r: .01, up: .39, lo: .41 })); this.gaze = this.eyes.map(e => ({ ...e })); this.look = [{ x: 0, y: 0 }, { x: 0, y: 0 }]; this.eyeT = -1e9; this.eyesLive = false;
    this.busy = false; this.jobs = new Map(); this.id = 0;
  }
  async load(onProgress = () => {}) {
    try { await this.remote(onProgress); }
    catch (e) { await this.local(e, onProgress); }
    this.hand = true;
  }
  async local(why, onProgress) { console.warn('Tracking on the main thread', why); this.drop(); const e = new Engine(); await e.load(onProgress); e.loadPose(); this.delegate = e.delegate; this.engine = e; }
  async remote(onProgress) {
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('No worker canvas');
    const ua = navigator.userAgent, old = /Safari/.test(ua) && !/Chrome/.test(ua) && !(+(ua.match(/Version\/(\d+).*Safari/) || [])[1] >= 17); if (old || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) throw new Error('No worker tracking here');
    const w = this.worker = new Worker(new URL('./track-worker.js', import.meta.url));
    w.onmessage = ({ data }) => { if (data.progress !== undefined) return onProgress(data.progress); const j = this.jobs.get(data.id); this.jobs.delete(data.id); if (data.error) j?.no(new Error(data.error)); else j?.ok(data.out); };
    w.onerror = e => { e.preventDefault?.(); this.jobs.forEach(j => j.no(new Error(e.message || 'Tracking worker failed'))); this.jobs.clear(); };
    this.delegate = (await this.ask('load')).delegate;
  }
  drop() { this.worker?.terminate(); this.worker = null; this.jobs.clear(); }
  ask(kind, frame, now, aspect, judge) { return new Promise((ok, no) => { const id = ++this.id; this.jobs.set(id, { ok, no }); if (frame) setTimeout(() => { if (this.jobs.delete(id)) no(new Error('Tracking timed out')); }, kind === 'track' ? 6000 : 15000); this.worker.postMessage({ id, kind, frame, now, aspect, judge }, frame ? [frame] : []); }); }
  update(video, now, map, shot = null) {
    this.expire(now); if (!this.hand || this.busy || now - (this.sent || 0) < (this.rest || 0) || video.readyState < 2) return; const id = this.frameOf(video); if (id === this.lastTime) return;
    this.lastTime = id; this.sent = now; const full = shot ? createImageBitmap(video) : null; const A = this.aspect = video.videoWidth / video.videoHeight || 1.78;
    if (this.engine) { this.engine.eyesLive = this.eyesLive; const r = this.engine.track(video, now, A, !!shot); this.take(r, performance.now(), map); full?.then(f => shot(f, r.sharp), () => {}); return; }
    if (!this.worker) return; this.busy = true; const w = Math.min(960, video.videoWidth);
    createImageBitmap(video, { resizeWidth: w, resizeHeight: Math.round(w / A), resizeQuality: 'low' }).then(f => this.ask('track', f, now, A, !!shot)).then(async r => { this.fails = 0; this.take(r, performance.now(), map); if (full) { const f = await full.catch(() => null); if (f) shot(f, r.sharp); } }, e => { full?.then(f => f.close(), () => {}); this.fails = (this.fails || 0) + 1; if (this.fails >= 3) return this.local(e); }).finally(() => { this.busy = false; });
  }
  frameOf(video) {
    if (!('requestVideoFrameCallback' in video)) return video.currentTime;
    if (this.source !== video) { this.source = video; this.frames = 0; this.lastTime = -1; const tick = () => { if (this.source !== video) return; this.frames++; video.requestVideoFrameCallback(tick); }; video.requestVideoFrameCallback(tick); }
    return this.frames;
  }
  take(r, now, map) {
    const d = now - (this.at || 0); this.at = now; if (d < 1000) this.gap = this.gap ? lerp(this.gap, d, .3) : d; this.tick++; this.assign(r.hands, r.worlds, now, map);
    if (r.mask) { this.mask = r.mask.data; this.maskW = r.mask.w; this.maskH = r.mask.h; this.maskVersion++; }
    if (r.eyes) { const k = now - this.eyeT > 500 ? 1 : .6; r.eyes.forEach((e, i) => { const o = this.gaze[i], v = this.look[i], x = o.x, y = o.y, h = Math.max(.02, (now - this.eyeT) / 1000); for (const q in e) o[q] = lerp(o[q], e[q], k); if (k === 1) { Object.assign(this.eyes[i], o); v.x = v.y = 0; } else { v.x = lerp(v.x, (o.x - x) / h, .5); v.y = lerp(v.y, (o.y - y) / h, .5); } }); this.eyeT = now; }
    const e = this.gaze, seen = this.hasEyes, A = this.aspect || 1.78, gap = Math.hypot((e[0].x - e[1].x) * A, e[0].y - e[1].y), span = this.span = seen ? Math.max(gap, (this.span || 0) * Math.exp(-Math.min(d, 1000) / 8000)) : 0; for (const s of this.slots) if (s.raw && s.last === now) { const y = [0, 5, 9, 13, 17].reduce((a, i) => a + s.raw[i][1] / 5, 0); const low = (y - (e[0].y + e[1].y) / 2) / (span || 1); s.high = span > .02 ? low < 5.5 : y < .7; s.held = span > .02 ? low < 6.8 : y < .78; }
  }
  async still(c) {
    const A = c.width / c.height; if (this.engine) return this.engine.still(c, performance.now(), A); if (!this.worker) return null;
    return this.ask('still', await createImageBitmap(c), performance.now(), A);
  }
  get hasEyes() { return performance.now() - this.eyeT < clamp((this.gap || 0) * 4.5, 600, 1500); }
  expire(now) { const dt = clamp((now - (this.beat || now)) / 1000, 0, .1); this.beat = now; const w = clamp((this.gap || 0) * 2.2, 260, 900); for (const s of this.slots) { s.seen = now - s.last < w; s.vis = lerp(s.vis, s.seen ? 1 : 0, 1 - Math.exp(-dt * 12)); if (s.goal) this.glide(s, dt); } const k = 1 - Math.exp(-dt * 24); const ahead = this.hasEyes ? .045 : 0; this.eyes.forEach((e, i) => { const g = this.gaze[i], v = this.look[i], x = clamp(v.x, -1, 1) * ahead, y = clamp(v.y, -1, 1) * ahead; e.x = lerp(e.x, g.x + x, k); e.y = lerp(e.y, g.y + y, k); e.r = lerp(e.r, g.r, k); e.up = lerp(e.up, g.up + y, k); e.lo = lerp(e.lo, g.lo + y, k); }); }
  glide(s, dt) { const k = 1 - Math.exp(-dt * 26), lead = s.seen ? .045 : 0, x = clamp(s.vx, -3, 3) * lead, y = clamp(s.vy, -3, 3) * lead; s.pts.forEach((p, i) => { p.x = lerp(p.x, s.goal[i].x + x, k); p.y = lerp(p.y, s.goal[i].y + y, k); }); this.shape(s); }
  assign(lms, worlds, now, map) {
    const found = lms.map((l, i) => {
      const pts = l.map(p => map(p.x, p.y)), c = [0, 5, 9, 13, 17];
      const palm = { x: c.reduce((a, k) => a + pts[k].x, 0) / 5, y: c.reduce((a, k) => a + pts[k].y, 0) / 5 };
      return { pts, palm, w: worlds[i] || l, raw: l.map(p => [p.x, p.y]) };
    });
    const free = new Set(this.slots), take = (f, s) => { free.delete(s); this.fill(s, f, now); };
    const pairs = []; found.forEach(f => this.slots.forEach(s => pairs.push([now - s.last < 700 ? Math.hypot(f.palm.x - s.palm.x, f.palm.y - s.palm.y) : 5, f, s])));
    pairs.sort((a, b) => a[0] - b[0]); const done = new Set();
    for (const [, f, s] of pairs) if (!done.has(f) && free.has(s)) { done.add(f); take(f, s); }
  }
  fill(s, f, now) {
    const fresh = now - s.last > 700 || !s.pts; if (!fresh && s.raw) { const v = Math.hypot(f.raw[9][0] - s.raw[9][0], f.raw[9][1] - s.raw[9][1]) + Math.hypot(f.raw[12][0] - s.raw[12][0], f.raw[12][1] - s.raw[12][1]); s.drift = v / Math.max(.03, (now - s.last) / 1000); } else s.drift = 0; s.raw = f.raw;
    const was = s.goal; s.goal = fresh ? f.pts : s.goal.map((p, i) => { const q = f.pts[i], d = Math.hypot(p.x - q.x, p.y - q.y), k = clamp(.35 + d * 9, 0, .95); return { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) }; });
    for (let i = 0; i < 4; i++) s.ext[i] = fresh ? fingerExt(f.w, i) : lerp(s.ext[i], fingerExt(f.w, i), .55);
    const g = stance(f.w), k = fresh ? 1 : .5; s.up = lerp(s.up, g.up, k); s.flat = lerp(s.flat, g.flat, k);
    if (fresh) { s.pts = f.pts.map(p => ({ ...p })); s.vx = s.vy = 0; } else { const h = Math.max(.02, (now - s.last) / 1000), m = [0, 5, 9, 13, 17]; s.vx = lerp(s.vx, m.reduce((a, i) => a + s.goal[i].x - was[i].x, 0) / 5 / h, .5); s.vy = lerp(s.vy, m.reduce((a, i) => a + s.goal[i].y - was[i].y, 0) / 5 / h, .5); }
    this.shape(s);
    s.last = now; s.seen = true;
  }
  shape(s) {
    const P = s.pts, c = [0, 5, 9, 13, 17];
    s.palm = { x: c.reduce((a, k) => a + P[k].x, 0) / 5, y: c.reduce((a, k) => a + P[k].y, 0) / 5 };
    s.size = Math.max(Math.hypot(P[9].x - P[0].x, P[9].y - P[0].y), Math.hypot(P[5].x - P[17].x, P[5].y - P[17].y) * 1.25);
    s.tip = P[8]; const dx = P[9].x - P[0].x, dy = P[9].y - P[0].y, L = Math.hypot(dx, dy) || 1;
    s.dir = { x: dx / L, y: dy / L }; s.above = { x: P[9].x + s.dir.x * s.size * 1.9, y: P[9].y + s.dir.y * s.size * 1.9 };
  }
}

export const START = {
  open: h => h.seen && h.high && h.up > .66 && h.flat > .45 && Math.min(...h.ext) > .75,
  point: h => POSE.point(h) && h.high && h.up > .6 && h.ext[0] > .7 && Math.max(h.ext[1], h.ext[2], h.ext[3]) < .6,
  fold: h => h.seen && h.high && h.up > .45 && h.ext[0] < .42 && h.ext[1] < .42
};
export const POSE = {
  open: h => h.seen && Math.min(...h.ext) > .6,
  point: h => h.seen && h.ext[0] > .62 && h.ext[1] < .55 && (h.ext[1] + h.ext[2] + h.ext[3]) / 3 < .48,
  fold: h => h.seen && h.ext[0] < .5 && h.ext[1] < .5,
  flick: h => h.seen && h.ext[0] > .68 && h.ext[1] > .6
};
