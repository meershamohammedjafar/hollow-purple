import * as THREE from 'three';
import { clamp } from './util.js';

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

export class Hero {
  constructor() {
    this.ring = Array.from({ length: 7 }, () => ({ c: cv(1280, 720), score: -1 })); this.i = 0; this.small = cv(160, 90); this.sg = this.small.getContext('2d', { willReadFrequently: true });
    this.mid = cv(W, H); this.mg = this.mid.getContext('2d', { willReadFrequently: true }); this.ready = false; this.eyes = null; this.color = null;
    this.shape = new THREE.DataTexture(new Uint8Array(SW * SH * 4), SW, SH); this.shape.minFilter = this.shape.magFilter = THREE.LinearFilter; this.matte = new THREE.DataTexture(new Uint8Array(W * H), W, H, THREE.RedFormat); this.matte.unpackAlignment = 1; this.matte.minFilter = this.matte.magFilter = THREE.LinearFilter;
  }
  clear() { this.ring.forEach(r => { r.score = -1; }); this.ready = false; }
  shoot(video, tracker) {
    const s = this.ring[this.i = (this.i + 1) % this.ring.length], w = video.videoWidth, h = video.videoHeight; if (!w) return; if (s.c.width !== w || s.c.height !== h) { s.c.width = w; s.c.height = h; }
    s.c.getContext('2d').drawImage(video, 0, 0, w, h); this.sg.drawImage(s.c, 0, 0, 160, 90); const d = this.sg.getImageData(0, 0, 160, 90).data; let e = 0;
    for (let y = 8; y < 82; y++) for (let x = 24; x < 136; x++) { const i = (y * 160 + x) * 4 + 1, l = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - 640] - d[i + 640]; e += Math.min(l * l, 4000); }
    s.score = e; s.eyes = tracker?.hasEyes ? tracker.eyes.map(q => ({ ...q })) : null; s.open = s.eyes ? Math.min(...s.eyes.map(q => (q.lo - q.up) / (q.r * w / h + 1e-5))) : 1; if (s.open < .55) s.score *= .4;
  }
  develop(tracker) {
    const best = this.ring.reduce((a, b) => b.score > a.score ? b : a); if (best.score < 0) return false;
    const c = best.c; this.mg.drawImage(c, 0, 0, W, H); const px = this.mg.getImageData(0, 0, W, H).data, n = W * H, I = new Float32Array(n); for (let i = 0; i < n; i++) I[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255;
    const m = tracker.segmentStill(c); if (!m) return false; let p = resample(m.data, m.w, m.h, W, H);
    for (const [r, eps] of [[9, .0009], [4, .0004]]) {
      const mI = box(I, W, H, r), mp = box(p, W, H, r), Ip = new Float32Array(n), II = new Float32Array(n); for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
      const cI = box(Ip, W, H, r), vI = box(II, W, H, r), a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = (cI[i] - mI[i] * mp[i]) / (vI[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
      const ma = box(a, W, H, r), mb = box(b, W, H, r); for (let i = 0; i < n; i++) p[i] = clamp(ma[i] * I[i] + mb[i]);
    }
    const M = this.matte.image.data; for (let i = 0; i < n; i++) { const v = clamp((p[i] - .28) / .5); M[i] = v * v * (3 - 2 * v) * 255; } this.matte.needsUpdate = true;
    const k = SW * SH, a = resample(Float32Array.from(M, v => v / 255), W, H, SW, SH), L = resample(I, W, H, SW, SH), la = new Float32Array(k); for (let i = 0; i < k; i++) la[i] = L[i] * a[i];
    const lb = blur(la, SW, SH, 13), wb = blur(a, SW, SH, 13), h = new Float32Array(k), b1 = blur(a, SW, SH, 4), b2 = blur(a, SW, SH, 11), b3 = blur(a, SW, SH, 26), db = blur(L, SW, SH, 2), dc = blur(L, SW, SH, 9);
    for (let i = 0; i < k; i++) h[i] = a[i] * (Math.sqrt(clamp(b1[i] * 2 - 1)) * 5 + Math.sqrt(clamp(b2[i] * 2 - 1)) * 13 + Math.sqrt(clamp(b3[i] * 1.6 - .5)) * 20) + (db[i] - dc[i]) * 16 * a[i];
    const hh = blur(h, SW, SH, 1), S = this.shape.image.data;
    for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = y * SW + x, gx = (hh[y * SW + Math.min(SW - 1, x + 1)] - hh[y * SW + Math.max(0, x - 1)]) / 2, gy = (hh[Math.min(SH - 1, y + 1) * SW + x] - hh[Math.max(0, y - 1) * SW + x]) / 2, q = 1 / Math.hypot(gx, gy, 1); S[i * 4] = (-gx * q * .5 + .5) * 255; S[i * 4 + 1] = (gy * q * .5 + .5) * 255; S[i * 4 + 2] = clamp(hh[i] / 40) * 255; S[i * 4 + 3] = clamp(lb[i] / (wb[i] + .02)) * 255; }
    this.shape.needsUpdate = true; if (!this.color || this.color.image !== c) { this.color?.dispose(); this.color = new THREE.CanvasTexture(c); this.color.colorSpace = THREE.NoColorSpace; this.color.generateMipmaps = false; this.color.minFilter = THREE.LinearFilter; } this.color.needsUpdate = true;
    this.eyes = best.eyes; this.aspect = c.width / c.height; let top = H; for (let y = 0; y < H && top === H; y++) { let q = 0; for (let x = 0; x < W; x++) q += M[y * W + x] > 128; if (q > 6) top = y; } this.top = top / H; const cx = this.eyes ? (this.eyes[0].x + this.eyes[1].x) / 2 : .5; this.cropped = M[W + Math.round(clamp(cx) * (W - 1))] > 128; return this.ready = true;
  }
}
