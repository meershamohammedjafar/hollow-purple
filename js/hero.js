import * as THREE from 'three';
import { Cutout } from './cutout.js';
import { shield } from './plate.js';
import { W, H, SW, SH } from './carve.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const smooth = t => { t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
const ORDER = { blue: ['blue', 'red', 'purple'], red: ['red', 'blue', 'purple'], purple: ['purple', 'red', 'blue'] };

function aim(l, A, tip) {
  const p = i => [l[i][0] * A, l[i][1]], a = p(tip ? 5 : 0), b = p(tip ? 8 : 9), dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, q = p(0), m = p(9), size = Math.max(Math.hypot(m[0] - q[0], m[1] - q[1]), Math.hypot(p(5)[0] - p(17)[0], p(5)[1] - p(17)[1]) * 1.25), k = size * (tip ? .45 : 1.6);
  return [(b[0] + dx / n * k) / A, b[1] + dy / n * k];
}

class Pose {
  constructor() { this.version = 0; this.done = -1; this.ready = false; this.score = 0; this.shape = smooth(new THREE.DataTexture(new Uint8Array(SW * SH * 4), SW, SH)); this.matte = smooth(new THREE.DataTexture(new Uint8Array(W * H), W, H, THREE.RedFormat)); this.matte.unpackAlignment = 1; }
  fill(c, r, eyes, hands, marks) {
    this.matte.image.data.set(r.M); this.shape.image.data.set(r.S); this.matte.needsUpdate = this.shape.needsUpdate = true; this.guard = shield(r.M, W, H, this.guard);
    this.color?.dispose(); this.color = smooth(new THREE.CanvasTexture(c)); this.color.colorSpace = THREE.NoColorSpace; this.color.generateMipmaps = false; this.color.needsUpdate = true;
    const A = this.aspect = c.width / c.height, near = m => { if (!m) return null; const q = hands.map(l => [Math.hypot((l[9][0] - m[9][0]) * A, l[9][1] - m[9][1]), l]).sort((a, b) => a[0] - b[0])[0]; return q && q[0] < .2 ? q[1] : null; }, b = near(marks.blue), d = near(marks.red);
    this.at = { blue: b && aim(b, A, false), red: d && d !== b ? aim(d, A, true) : null };
    this.hands = hands.map(l => ({ x0: Math.min(...l.map(p => p[0])), x1: Math.max(...l.map(p => p[0])), y0: Math.min(...l.map(p => p[1])), y1: Math.max(...l.map(p => p[1])) })).filter(q => q.y1 < .92);
    this.eyes = eyes; this.ey = eyes ? (eyes[0].y + eyes[1].y) / 2 : null; this.low = this.hands.length > 0 && this.ey !== null && Math.min(...this.hands.map(q => q.y1)) > this.ey + .01;
    this.skin = r.skin; this.top = r.top; this.cropped = r.cropped; this.head = r.head; this.version++; this.ready = true;
  }
}

export class Hero {
  constructor() {
    this.cutout = new Cutout(); this.turn = 0; this.poses = { blue: new Pose(), red: new Pose(), purple: new Pose() }; this.phase = ''; this.hurry = () => false;
    this.ring = Array.from({ length: 11 }, () => ({ c: cv(1280, 720), score: -1 })); this.i = 0; this.small = cv(160, 90); this.sg = this.small.getContext('2d', { willReadFrequently: true });
  }
  get ready() { const p = this.poses; return p.blue.ready || p.red.ready || p.purple.ready; }
  pick(name) { const n = ORDER[name].find(k => this.poses[k].ready); return n ? this.poses[n] : null; }
  empty() { this.ring.forEach(r => { r.score = -1; }); }
  clear() { this.turn++; this.phase = ''; this.empty(); for (const k in this.poses) { this.poses[k].ready = false; this.poses[k].score = 0; } }
  forget() { this.phase = ''; this.drafted = -1; this.empty(); for (const k in this.poses) this.poses[k].score = 0; }
  enter(phase) { if (phase === this.phase) return; this.phase = phase; this.empty(); }
  shoot(video, tracker, marks = {}) {
    const s = this.ring[this.i = (this.i + 1) % this.ring.length], w = video.videoWidth, h = video.videoHeight; if (!w) return; if (s.c.width !== w || s.c.height !== h) { s.c.width = w; s.c.height = h; }
    s.c.getContext('2d').drawImage(video, 0, 0, w, h); this.sg.drawImage(s.c, 0, 0, 160, 90); const d = this.sg.getImageData(0, 0, 160, 90).data; let e = 0;
    for (let y = 8; y < 82; y++) for (let x = 24; x < 136; x++) { const i = (y * 160 + x) * 4 + 1, l = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - 640] - d[i + 640]; e += Math.min(l * l, 4000); }
    s.eyes = tracker?.hasEyes ? tracker.eyes.map(q => ({ ...q })) : null; const hands = (tracker?.slots || []).filter(q => q.seen && q.raw); s.hands = hands.map(q => q.raw); s.open = s.eyes ? Math.min(...s.eyes.map(q => (q.lo - q.up) / (q.r * w / h + 1e-5))) : 1;
    const same = marks.red && marks.red === marks.blue, late = this.phase !== 'blue'; s.marks = { blue: marks.blue?.seen && !(same && late) ? marks.blue.raw : null, red: marks.red?.seen && !(same && !late) ? marks.red.raw : null }; const spread = hands.length ? Math.max(...hands.map(q => q.ext.reduce((a, v) => a + v, 0) / 4)) : 0;
    s.score = e * (!s.eyes ? .5 : s.open < .55 ? .4 : 1) * (hands.length ? 1 / (1 + 5 * Math.max(...hands.map(q => q.drift || 0))) : .5) * (this.phase === 'red' ? (hands.length > 1 ? 1 : .6) : this.phase === 'purple' ? .7 + .3 * spread : 1);
  }
  draft(tracker) { if (this.drafted === this.turn || this.ring.filter(r => r.score >= 0).length < 3) return; this.drafted = this.turn; this.develop('purple', tracker).catch(() => {}); }
  async develop(name, tracker, budget = 4000, welcome = () => true) {
    const pose = this.poses[name], best = this.ring.reduce((a, b) => b.score > a.score ? b : a); if (best.score < 0) return false; if (pose.ready && best.score < pose.score * 1.15) return true;
    const turn = this.turn, mine = pose.ask = (pose.ask || 0) + 1, { score, marks } = best, c = cv(best.c.width, best.c.height); c.getContext('2d').drawImage(best.c, 0, 0); const held = best.hands || [], old = best.eyes, live = tracker.mask ? { data: Float32Array.from(tracker.mask, v => v / 255), w: tracker.maskW, h: tracker.maskH } : null;
    const job = tracker.still(c).catch(() => null), look = await (live ? Promise.race([job, new Promise(r => setTimeout(r, Math.min(2200, budget + 300), null))]) : job) || {}, mask = look.mask || live; if (!mask || turn !== this.turn) return false;
    const eyes = look.eyes || old, hands = (look.hands || []).map(l => l.map(p => [p.x, p.y])), r = await this.cutout.carve(c, { mask, eyes, hands, loose: held.filter(h => !hands.some(l => Math.hypot(l[9][0] - h[9][0], l[9][1] - h[9][1]) < .15)), arms: look.arms || null, budget }, { wanted: () => turn === this.turn && pose.ask === mine, covered: () => pose.ready, hurry: () => this.hurry() }); if (!r || turn !== this.turn || (pose.ready && (!welcome() || pose.score > score))) return false;
    pose.fill(c, r, eyes, hands.length >= held.length ? hands : held, marks); pose.score = score; return true;
  }
}
