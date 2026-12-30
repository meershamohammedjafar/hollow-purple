import * as THREE from 'three';
import { Cutout } from './cutout.js';
import { W, H, SW, SH } from './carve.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const smooth = t => { t.minFilter = t.magFilter = THREE.LinearFilter; return t; };

export class Hero {
  constructor() {
    this.cutout = new Cutout(); this.turn = 0; this.version = 0;
    this.ring = Array.from({ length: 11 }, () => ({ c: cv(1280, 720), score: -1 })); this.i = 0; this.small = cv(160, 90); this.sg = this.small.getContext('2d', { willReadFrequently: true }); this.ready = false; this.eyes = null; this.color = null;
    this.shape = smooth(new THREE.DataTexture(new Uint8Array(SW * SH * 4), SW, SH)); this.matte = smooth(new THREE.DataTexture(new Uint8Array(W * H), W, H, THREE.RedFormat)); this.matte.unpackAlignment = 1;
  }
  clear() { this.turn++; this.ring.forEach(r => { r.score = -1; }); this.ready = false; this.score = 0; }
  shoot(video, tracker) {
    const s = this.ring[this.i = (this.i + 1) % this.ring.length], w = video.videoWidth, h = video.videoHeight; if (!w) return; if (s.c.width !== w || s.c.height !== h) { s.c.width = w; s.c.height = h; }
    s.c.getContext('2d').drawImage(video, 0, 0, w, h); this.sg.drawImage(s.c, 0, 0, 160, 90); const d = this.sg.getImageData(0, 0, 160, 90).data; let e = 0;
    for (let y = 8; y < 82; y++) for (let x = 24; x < 136; x++) { const i = (y * 160 + x) * 4 + 1, l = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - 640] - d[i + 640]; e += Math.min(l * l, 4000); }
    s.eyes = tracker?.hasEyes ? tracker.eyes.map(q => ({ ...q })) : null; const hands = (tracker?.slots || []).filter(q => q.seen && q.raw); s.hands = hands.map(q => q.raw); s.open = s.eyes ? Math.min(...s.eyes.map(q => (q.lo - q.up) / (q.r * w / h + 1e-5))) : 1;
    s.score = e * (s.open < .55 ? .4 : 1) * (hands.length ? 1 / (1 + 5 * Math.max(...hands.map(q => q.drift || 0))) : .5);
  }
  draft(tracker) { if (this.drafted === this.turn || this.ring.filter(r => r.score >= 0).length < 3) return; this.drafted = this.turn; this.develop(tracker, 4000).catch(() => {}); }
  async develop(tracker, budget = 1200, welcome = () => true) {
    const best = this.ring.reduce((a, b) => b.score > a.score ? b : a); if (best.score < 0) return false; if (this.ready && best.score < this.score * 1.15) return true;
    const turn = this.turn, score = best.score, c = cv(best.c.width, best.c.height); c.getContext('2d').drawImage(best.c, 0, 0); const held = best.hands || [], old = best.eyes, live = tracker.mask ? { data: Float32Array.from(tracker.mask, v => v / 255), w: tracker.maskW, h: tracker.maskH } : null;
    const job = tracker.still(c).catch(() => null), look = await (live ? Promise.race([job, new Promise(r => setTimeout(r, Math.min(2200, budget + 300), null))]) : job) || {}, mask = look.mask || live; if (!mask || turn !== this.turn) return false;
    const eyes = look.eyes || old, hands = (look.hands || []).map(l => l.map(p => [p.x, p.y])), r = await this.cutout.carve(c, { mask, eyes, hands, loose: hands.length ? [] : held, arms: look.arms || null, budget }); if (!r || turn !== this.turn || (this.ready && !welcome())) return false;
    this.matte.image.data.set(r.M); this.shape.image.data.set(r.S); this.matte.needsUpdate = this.shape.needsUpdate = true; this.score = score;
    this.color?.dispose(); this.color = smooth(new THREE.CanvasTexture(c)); this.color.colorSpace = THREE.NoColorSpace; this.color.generateMipmaps = false; this.color.needsUpdate = true;
    const up = hands.filter(l => Math.max(...l.map(p => p[1])) < .9).sort((a, b) => a[0][1] - b[0][1])[0]; this.hand = up ? Math.max(...up.map(p => p[1])) + .04 : null; this.handTop = up ? Math.min(...up.map(p => p[1])) : null; this.low = !!up && !!eyes && this.hand > (eyes[0].y + eyes[1].y) / 2 + .05;
    this.eyes = eyes; this.aspect = c.width / c.height; this.skin = r.skin; this.top = r.top; this.cropped = r.cropped; this.head = r.head; this.version++; return this.ready = true;
  }
}
