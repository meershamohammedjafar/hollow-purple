import * as THREE from 'three';
import { clamp } from './util.js';
import { Cutout } from './cutout.js';

const W = 640, H = 360, SW = 320, SH = 180;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function box(a, w, h, r, out = new Float32Array(a.length)) {
  const t = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { let s = 0, o = y * w; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return out;
}
const blur = (a, w, h, r) => box(box(a, w, h, r), w, h, Math.max(1, Math.round(r * .8)));
function resample(src, sw, sh, w, h) {
  const o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const v = clamp((y + .5) / h * sh - .5, 0, sh - 1), y0 = v | 0, fy = v - y0, y1 = Math.min(sh - 1, y0 + 1); for (let x = 0; x < w; x++) { const u = clamp((x + .5) / w * sw - .5, 0, sw - 1), x0 = u | 0, fx = u - x0, x1 = Math.min(sw - 1, x0 + 1); o[y * w + x] = (src[y0 * sw + x0] * (1 - fx) + src[y0 * sw + x1] * fx) * (1 - fy) + (src[y1 * sw + x0] * (1 - fx) + src[y1 * sw + x1] * fx) * fy; } }
  return o;
}

function grow(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, a[y * w + k]); t[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, t[k * w + x]); o[y * w + x] = m; }
  return o;
}
function joined(p, w, h, seeds) {
  const on = new Uint8Array(p.length), q = []; for (const [u, v] of seeds) { const i = clamp(Math.round(v * h), 0, h - 1) * w + clamp(Math.round(u * w), 0, w - 1); if (p[i] > .4 && !on[i]) { on[i] = 1; q.push(i); } }
  if (!q.length) return; while (q.length) { const i = q.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < p.length && !on[j] && p[j] > .4) { on[j] = 1; q.push(j); } }
  const keep = grow(on, w, h, 3); for (let i = 0; i < p.length; i++) p[i] *= keep[i];
}

export class Hero {
  constructor() {
    this.cutout = new Cutout(); this.turn = 0;
    this.ring = Array.from({ length: 7 }, () => ({ c: cv(1280, 720), score: -1 })); this.i = 0; this.small = cv(160, 90); this.sg = this.small.getContext('2d', { willReadFrequently: true });
    this.mid = cv(W, H); this.mg = this.mid.getContext('2d', { willReadFrequently: true }); this.ready = false; this.eyes = null; this.color = null;
    this.shape = new THREE.DataTexture(new Uint8Array(SW * SH * 4), SW, SH); this.shape.minFilter = this.shape.magFilter = THREE.LinearFilter; this.matte = new THREE.DataTexture(new Uint8Array(W * H), W, H, THREE.RedFormat); this.matte.unpackAlignment = 1; this.matte.minFilter = this.matte.magFilter = THREE.LinearFilter;
  }
  clear() { this.turn++; this.ring.forEach(r => { r.score = -1; }); this.ready = false; }
  shoot(video, tracker) {
    const s = this.ring[this.i = (this.i + 1) % this.ring.length], w = video.videoWidth, h = video.videoHeight; if (!w) return; if (s.c.width !== w || s.c.height !== h) { s.c.width = w; s.c.height = h; }
    s.c.getContext('2d').drawImage(video, 0, 0, w, h); this.sg.drawImage(s.c, 0, 0, 160, 90); const d = this.sg.getImageData(0, 0, 160, 90).data; let e = 0;
    for (let y = 8; y < 82; y++) for (let x = 24; x < 136; x++) { const i = (y * 160 + x) * 4 + 1, l = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - 640] - d[i + 640]; e += Math.min(l * l, 4000); }
    s.score = e; s.eyes = tracker?.hasEyes ? tracker.eyes.map(q => ({ ...q })) : null; s.hands = (tracker?.slots || []).filter(q => q.seen && q.raw).map(q => q.raw); s.open = s.eyes ? Math.min(...s.eyes.map(q => (q.lo - q.up) / (q.r * w / h + 1e-5))) : 1; if (s.open < .55) s.score *= .4;
  }
  seeds(shot, m, arms) {
    const A = shot.c.width / shot.c.height, hold = ([u, v]) => [clamp(u, .02, .98), clamp(v, .02, .97)];
    if (arms && arms[0].v > .6 && arms[1].v > .5 && arms[2].v > .5) { const [n, a, b] = arms, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, f = Math.hypot((x - n.x) * A, y - n.y); return { d: f / 3, points: [[n.x, n.y], [x, y + f * .45]].map(hold), hands: shot.hands }; }
    if (shot.eyes) {
      const [a, b] = shot.eyes, d = Math.hypot((a.x - b.x) * A, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
      return { d, points: [[x, y + d * .65], [x, y + d * 4.6]].map(hold), hands: shot.hands };
    }
    let s = 0, sx = 0, sy = 0; for (let i = 0; i < m.data.length; i++) { const v = m.data[i] > .6 ? 1 : 0; s += v; sx += v * (i % m.w); sy += v * (i / m.w | 0); }
    return { d: .1, points: s ? [hold([sx / s / m.w, sy / s / m.h])] : [], hands: shot.hands };
  }
  async develop(tracker) {
    const best = this.ring.reduce((a, b) => b.score > a.score ? b : a); if (best.score < 0) return false;
    const c = best.c; this.mg.drawImage(c, 0, 0, W, H); const px = this.mg.getImageData(0, 0, W, H).data, n = W * H, I = new Float32Array(n); for (let i = 0; i < n; i++) I[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255;
    const turn = this.turn, live = tracker.mask ? { data: Float32Array.from(tracker.mask, v => v / 255), w: tracker.maskW, h: tracker.maskH } : null, job = tracker.still(c).catch(() => null), look = await (live ? Promise.race([job, new Promise(r => setTimeout(r, 2200, null))]) : job) || { hands: [] }, m = look.mask || live; if (!m || turn !== this.turn) return false; if (look.eyes) best.eyes = look.eyes; if (look.hands.length) best.hands = look.hands.map(l => [(l[0].x + l[5].x + l[9].x + l[17].x) / 4, (l[0].y + l[5].y + l[9].y + l[17].y) / 4]); let p = resample(m.data, m.w, m.h, W, H);
    const { d, points, hands } = this.seeds(best, m, look.arms), seeds = [...points, ...hands], fine = seeds.length ? await this.cutout.mask(c, seeds) : null; if (turn !== this.turn) return false;
    if (fine) {
      const t = resample(fine, 512, 512, W, H), g = grow(t, W, H, Math.max(1, Math.round(d * H * .17))), R = d * H * 1.5, r2 = (d * H * .62) ** 2, limbs = [[1, 3], [3, 5], [2, 4], [4, 6]].filter(q => look.arms && q.every(i => look.arms[i].v > .5)).map(q => q.map(i => look.arms[i])).map(([a, b]) => { const dx = (b.x - a.x) * W, dy = (b.y - a.y) * H; return { x: a.x * W, y: a.y * H, dx, dy, n: dx * dx + dy * dy + 1e-6 }; });
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let k = clamp(g[i] * 2 - .3); for (const [u, v] of hands) if ((x - u * W) ** 2 + (y - v * H) ** 2 < R * R) k = 1; if (k < 1) for (const q of limbs) { const t = clamp(((x - q.x) * q.dx + (y - q.y) * q.dy) / q.n); if ((x - q.x - t * q.dx) ** 2 + (y - q.y - t * q.dy) ** 2 < r2) k = 1; } p[i] = Math.max(p[i] * k, clamp(t[i] * 1.6 - .7) * clamp(p[i] * 4)); }
      joined(p, W, H, seeds);
    }
    const rest = async () => { await new Promise(r => setTimeout(r)); return turn === this.turn; }; if (!await rest()) return false;
    for (const [r, eps] of [[9, .0009], [4, .0004]]) {
      const mI = box(I, W, H, r), mp = box(p, W, H, r), Ip = new Float32Array(n), II = new Float32Array(n); for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
      const cI = box(Ip, W, H, r), vI = box(II, W, H, r), a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = (cI[i] - mI[i] * mp[i]) / (vI[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
      const ma = box(a, W, H, r), mb = box(b, W, H, r); for (let i = 0; i < n; i++) p[i] = clamp(ma[i] * I[i] + mb[i]); if (!await rest()) return false;
    }
    const M = this.matte.image.data; for (let i = 0; i < n; i++) { const v = clamp((p[i] - .28) / .5); M[i] = v * v * (3 - 2 * v) * 255; } this.matte.needsUpdate = true;
    const k = SW * SH, a = resample(Float32Array.from(M, v => v / 255), W, H, SW, SH), L = resample(I, W, H, SW, SH), la = new Float32Array(k); for (let i = 0; i < k; i++) la[i] = L[i] * a[i];
    const lb = blur(la, SW, SH, 13), wb = blur(a, SW, SH, 13), h = new Float32Array(k), b1 = blur(a, SW, SH, 4), b2 = blur(a, SW, SH, 11), b3 = blur(a, SW, SH, 26), db = blur(L, SW, SH, 2), dc = blur(L, SW, SH, 9);
    for (let i = 0; i < k; i++) h[i] = a[i] * (Math.sqrt(clamp(b1[i] * 2 - 1)) * 5 + Math.sqrt(clamp(b2[i] * 2 - 1)) * 13 + Math.sqrt(clamp(b3[i] * 1.6 - .5)) * 20) + clamp(db[i] - dc[i], -.045, .045) * 16 * a[i];
    let ls = 0, ws = 0; for (let i = 0; i < k; i++) { ls += la[i]; ws += a[i]; } const floor = .8 * ls / (ws + 1);
    const hh = blur(h, SW, SH, 1), S = this.shape.image.data;
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = y * SW + x, gx = (hh[y * SW + Math.min(SW - 1, x + 1)] - hh[y * SW + Math.max(0, x - 1)]) / 2, gy = (hh[Math.min(SH - 1, y + 1) * SW + x] - hh[Math.max(0, y - 1) * SW + x]) / 2, q = 1 / Math.hypot(gx, gy, 1); S[i * 4] = (-gx * q * .5 + .5) * 255; S[i * 4 + 1] = (gy * q * .5 + .5) * 255; S[i * 4 + 2] = clamp(hh[i] / 40) * 255; S[i * 4 + 3] = clamp(Math.max(floor, lb[i] / (wb[i] + .02))) * 255; }
    this.shape.needsUpdate = true; if (!this.color || this.color.image !== c) { this.color?.dispose(); this.color = new THREE.CanvasTexture(c); this.color.colorSpace = THREE.NoColorSpace; this.color.generateMipmaps = false; this.color.minFilter = THREE.LinearFilter; } this.color.needsUpdate = true;
    this.skin = .25;
    if (best.eyes) { const [p0, p1] = best.eyes, g = Math.hypot(p0.x - p1.x, (p0.y - p1.y) * SH / SW) * SW, fx = (p0.x + p1.x) / 2 * SW, fy = (p0.y + p1.y) / 2 * SH + g * .5; let v = 0, c = 0; for (let y = Math.max(0, fy - g | 0); y < Math.min(SH, fy + g); y++) for (let x = Math.max(0, fx - g | 0); x < Math.min(SW, fx + g); x++) { const i = y * SW + x; if (a[i] < .8 || Math.hypot(x - fx, y - fy) > g) continue; v += L[i] / (1 + (S[i * 4 + 3] / 255 - 1) * .72 + .06) * .62; c++; } if (c > 20) this.skin = v / c; }
    this.eyes = best.eyes; this.aspect = c.width / c.height; let top = H; for (let y = 0; y < H && top === H; y++) { let q = 0; for (let x = 0; x < W; x++) q += M[y * W + x] > 128; if (q > 6) top = y; } this.top = top / H; const cx = this.eyes ? (this.eyes[0].x + this.eyes[1].x) / 2 : .5; this.cropped = M[W + Math.round(clamp(cx) * (W - 1))] > 128; this.head = null;
    if (this.eyes) { const e = this.eyes, gap = Math.abs(e[0].x - e[1].x) * W, row = clamp(Math.round(((e[0].y + e[1].y) / 2) * H - gap * .5), 0, H - 1) * W, c0 = clamp(Math.round(cx * W), 0, W - 1), far = Math.max(gap * 3.4, H * .24); let l = c0, r = c0; while (l > 0 && c0 - l < far && M[row + l - 1] > 128) l--; while (r < W - 1 && r - c0 < far && M[row + r + 1] > 128) r++; if (r - l > gap) this.head = { x: (l + r) / 2 / W, w: (r - l) / 2 / H }; } return this.ready = true;
  }
}
