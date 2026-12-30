const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), N = 512;
export const W = 960, H = 540, SW = 320, SH = 180;
const canvasOf = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function box(a, w, h, r, out = new Float32Array(a.length)) {
  const t = new Float32Array(a.length);
  for (let y = 0; y < h; y++) { let s = 0, o = y * w; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
  return out;
}
const blur = (a, w, h, r) => box(box(a, w, h, r), w, h, Math.max(1, Math.round(r * .8)));
function pick(src, sw, sh, u, v) { u = clamp(u * sw - .5, 0, sw - 1); v = clamp(v * sh - .5, 0, sh - 1); const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0, x1 = Math.min(sw - 1, x0 + 1), y1 = Math.min(sh - 1, y0 + 1); return (src[y0 * sw + x0] * (1 - fx) + src[y0 * sw + x1] * fx) * (1 - fy) + (src[y1 * sw + x0] * (1 - fx) + src[y1 * sw + x1] * fx) * fy; }
function resample(src, sw, sh, w, h) { const o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = pick(src, sw, sh, (x + .5) / w, (y + .5) / h); return o; }
function grow(a, w, h, r) {
  const t = new Float32Array(a.length), o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) m = Math.max(m, a[y * w + k]); t[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) m = Math.max(m, t[k * w + x]); o[y * w + x] = m; }
  return o;
}
function joined(p, w, h, seeds) {
  const on = new Uint8Array(p.length), q = []; for (const [u, v] of seeds) { const i = clamp(Math.round(v * h), 0, h - 1) * w + clamp(Math.round(u * w), 0, w - 1); if (p[i] > .4 && !on[i]) { on[i] = 1; q.push(i); } }
  if (!q.length) return; while (q.length) { const i = q.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < p.length && !on[j] && p[j] > .4) { on[j] = 1; q.push(j); } }
  const keep = grow(on, w, h, 4); for (let i = 0; i < p.length; i++) p[i] *= keep[i];
}
const segs = (list, r) => { const q = list.map(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return { x: a[0], y: a[1], dx, dy, n: dx * dx + dy * dy + 1e-6 }; }); return (x, y) => { let m = 1e9; for (const s of q) { const t = clamp(((x - s.x) * s.dx + (y - s.y) * s.dy) / s.n), d = (x - s.x - t * s.dx) ** 2 + (y - s.y - t * s.dy) ** 2; if (d < m) m = d; } return Math.sqrt(m) / r; }; };
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17], [0, 9], [0, 13]];

export function seedsFor({ eyes, arms, hands, loose = [], aspect: A }, m) {
  const hold = ([u, v]) => [clamp(u, .02, .98), clamp(v, .02, .97)], palms = [...hands, ...loose].map(l => [0, 5, 9, 13, 17].reduce((a, i) => [a[0] + l[i][0] / 5, a[1] + l[i][1] / 5], [0, 0]));
  if (arms && arms[0].v > .6 && arms[1].v > .5 && arms[2].v > .5) { const [n, a, b] = arms, x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, f = Math.hypot((x - n.x) * A, y - n.y); return { d: f / 3, face: [n.x, n.y], points: [[n.x, n.y], [x, y + f * .45]].map(hold), palms }; }
  if (eyes) { const [a, b] = eyes, d = Math.hypot((a.x - b.x) * A, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2; return { d, face: [x, y + d * .65], points: [[x, y + d * .65], [x, y + d * 4.6]].map(hold), palms }; }
  let s = 0, sx = 0, sy = 0; for (let i = 0; i < m.data.length; i++) { const v = m.data[i] > .6 ? 1 : 0; s += v; sx += v * (i % m.w); sy += v * (i / m.w | 0); }
  return { d: .1, face: null, points: s ? [hold([sx / s / m.w, sy / s / m.h])] : [], palms };
}

export async function carve(src, sw, sh, info, run, comb) {
  const began = performance.now(), spare = () => performance.now() - began < (info.budget ?? 4000);
  const n = W * H, k = canvasOf(W, H), kg = k.getContext('2d', { willReadFrequently: true }); kg.drawImage(src, 0, 0, W, H); const px = kg.getImageData(0, 0, W, H).data, I = new Float32Array(n); for (let i = 0; i < n; i++) I[i] = (px[i * 4] * .3 + px[i * 4 + 1] * .59 + px[i * 4 + 2] * .11) / 255;
  const m = info.mask, { eyes, arms, hands } = info, A = sw / sh, { d, face, points, palms } = seedsFor({ ...info, aspect: A }, m), p = resample(m.data, m.w, m.h, W, H), seeds = [...points, ...palms], g = d * H, X = A * H / W, D = Math.max(d, eyes ? Math.hypot((eyes[0].x - eyes[1].x) * A, eyes[0].y - eyes[1].y) : 0), G = D * H;
  const firm = new Float32Array(n), edge = new Float32Array(n);
  const look = async (cx, cy, side, pts, also) => {
    const c = canvasOf(N, N), q = c.getContext('2d', { willReadFrequently: true }), full = !side, s = side * sh, x0 = full ? 0 : cx * sw - s / 2, y0 = full ? 0 : cy * sh - s / 2, w = full ? sw : s, h = full ? sh : s; if (full) q.drawImage(src, 0, 0, N, N); else { const a = Math.max(0, x0), b = Math.max(0, y0), e = Math.min(sw, x0 + s), f = Math.min(sh, y0 + s), z = N / s; q.drawImage(src, a, b, e - a, f - b, (a - x0) * z, (b - y0) * z, (e - a) * z, (f - b) * z); }
    const at = ([u, v]) => [(u * sw - x0) / w, (v * sh - y0) / h], rgba = q.getImageData(0, 0, N, N).data, extra = also && await also(rgba).catch(() => null), mask = await run(rgba, pts.map(at).filter(([u, v]) => u > .01 && v > .01 && u < .99 && v < .99)); const read = m => (x, y) => { const [u, v] = at([(x + .5) / W, (y + .5) / H]); return u < 0 || v < 0 || u > 1 || v > 1 ? 0 : pick(m, N, N, u, v); }, f = mask && read(mask); if (f && extra) f.extra = read(extra); return f;
  };
  let hairy = null;
  if (run && seeds.length) {
    const fine = await look(0, 0, 0, seeds);
    if (fine) {
      const t = new Float32Array(n); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) t[y * W + x] = fine(x, y);
      const gr = grow(t, W, H, Math.max(1, Math.round(g * .17))), limb = arms ? segs([[1, 3], [3, 5], [2, 4], [4, 6]].filter(q => q.every(i => arms[i].v > .5)).map(q => q.map(i => [arms[i].x * W * X, arms[i].y * H])), g * .62) : null;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let c = clamp(gr[i] * 2 - .3); if (c < 1) for (const [u, v] of palms) if (((x - u * W) * X) ** 2 + (y - v * H) ** 2 < (g * 1.5) ** 2) c = 1; if (c < 1 && limb && limb(x * X, y) < 1) c = 1; p[i] = Math.max(p[i] * c, clamp(t[i] * 1.6 - .7) * clamp(p[i] * 4)); }
      if (face && spare()) {
        const [fx, fy] = face, near = await look(fx, fy + d * .35, d * 8.5, [[fx, fy], [fx, fy + d * .95], [fx, fy + d * 3.2]], comb);
        if (near) {
          const q = new Float32Array(n), R = 3.3 * g, cx = fx * W, cy = fy * H - g * .5; for (let y = Math.max(0, cy - R | 0); y < Math.min(H, cy + R); y++) for (let x = Math.max(0, cx - R / X | 0); x < Math.min(W, cx + R / X); x++) q[y * W + x] = near(x, y);
          const e = grow(q, W, H, Math.max(1, Math.round(g * .10))); let s = 0, o = 0; for (let y = Math.max(0, cy - g | 0); y < Math.min(H, cy + g); y++) for (let x = Math.max(0, cx - g * .7 / X | 0); x < Math.min(W, cx + g * .7 / X); x++) { s++; o += q[y * W + x] > .5; }
          if (near.extra && o / Math.max(1, s) > .7) hairy = new Float32Array(n);
          if (o / Math.max(1, s) > .7) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const l = Math.hypot((x - cx) * X, y - cy) / R; if (l >= 1) continue; const i = y * W + x, w = clamp((1 - l) * 4); p[i] += (Math.max(q[i], p[i] * clamp(e[i] * 2 - .3)) - p[i]) * w; if (near.extra) { const hr = hairy[i] = near.extra(x, y); firm[i] = clamp((.72 - l) * 6) * clamp(1 - hr * 4); edge[i] = Math.max(q[i], p[i] * clamp(t[i] * 4 - 1.6)); } }
        }
      }
      for (const l of hands) {
        if (!spare()) break;
        const xs = l.map(q => q[0] * A), ys = l.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), side = Math.max(x1 - x0, y1 - y0) * 1.9, close = await look((x0 + x1) / 2 / A, (y0 + y1) / 2, side, l); if (!close) continue;
        const P = l.map(q => [q[0] * W * X, q[1] * H]), size = Math.max(Math.hypot(P[9][0] - P[0][0], P[9][1] - P[0][1]), Math.hypot(P[5][0] - P[17][0], P[5][1] - P[17][1]) * 1.25), bone = segs(BONES.map(([a, b]) => [P[a], P[b]]), size), f = size * .6, fx = f / X;
        for (let y = Math.max(0, y0 * H - f | 0); y < Math.min(H, y1 * H + f); y++) for (let x = Math.max(0, x0 / A * W - fx | 0); x < Math.min(W, x1 / A * W + fx); x++) { const b = bone(x * X, y); if (b > .34) continue; const i = y * W + x, c = close(x, y), hull = clamp((.34 - b) * 12), sure = clamp((.10 - b) * 30); p[i] = Math.max(p[i] * (b < .24 && t[i] < .5 ? clamp(c * 2 + .15) : 1), c * hull, sure * .95); if (t[i] < .5) { firm[i] = Math.max(firm[i], clamp((.27 - b) * 10)); edge[i] = Math.max(c * hull, sure * .95); } }
      }
      if (arms) for (const [s, e, w] of [[1, 3, 5], [2, 4, 6]]) {
        const a = arms[s], b = arms[e], c = arms[w]; if (!spare() || a.v < .5 || b.v < .5 || c.v < .5 || b.x < 0 || b.x > 1 || b.y > 1) continue;
        const q = [[a.x, a.y], [b.x, b.y], [c.x, c.y]], xs = q.map(v => v[0] * A), ys = q.map(v => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), side = Math.max(x1 - x0, y1 - y0) + d * 3.2, mix = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t];
        const close = await look((x0 + x1) / 2 / A, (y0 + y1) / 2, side, [mix(q[0], q[1], .5), mix(q[0], q[1], .85), mix(q[1], q[2], .3), mix(q[1], q[2], .7)]); if (!close) continue;
        const P = q.map(v => [v[0] * W * X, v[1] * H]), bone = segs([[P[0], P[1]], [P[1], P[2]]], g), f = g * 1.3, fx = f / X;
        for (let y = Math.max(0, y0 * H - f | 0); y < Math.min(H, y1 * H + f); y++) for (let x = Math.max(0, x0 / A * W - fx | 0); x < Math.min(W, x1 / A * W + fx); x++) { const r = bone(x * X, y); if (r > 0.6) continue; const i = y * W + x; p[i] = Math.max(p[i], close(x, y) * clamp((0.6 - r) * 4), clamp((.34 - r) * 8) * .95); }
      }
      if (arms && face && arms[1].v > .6 && arms[2].v > .6 && spare()) {
        const at = i => [arms[i].x * W * X, arms[i].y * H], L = at(1), Q = at(2), mid = [(L[0] + Q[0]) / 2, (L[1] + Q[1]) / 2], fx = face[0] * W * X, fy = face[1] * H, wide = Math.hypot(L[0] - Q[0], L[1] - Q[1]) / 2, ex = fx + clamp(mid[0] - fx, -G * .5, G * .5);
        const limb = segs([[1, 3], [3, 5], [2, 4], [4, 6]].filter(q => q.every(i => arms[i].v > .3)).map(q => q.map(at)).concat([[L, Q]]), G), trunk = segs([[L, [L[0], L[1] + wide * 2.6]], [Q, [Q[0], Q[1] + wide * 2.6]], [mid, [mid[0], mid[1] + wide * 2.6]]], G), fist = [...hands, ...(info.loose || [])].map(l => { const q = l.map(v => [v[0] * W * X, v[1] * H]); return segs(BONES.map(([a, b]) => [q[a], q[b]]), Math.max(Math.hypot(q[9][0] - q[0][0], q[9][1] - q[0][1]), Math.hypot(q[5][0] - q[17][0], q[5][1] - q[17][1]) * 1.25)); });
        const C = 6, cw = Math.floor(W / C), ch = Math.floor(H / C), odd = new Uint8Array(cw * ch), low = Math.max(L[1], Q[1]) + wide * 1.6;
        if (Math.abs(L[1] - Q[1]) < wide && wide > G) for (let v = 0; v < ch; v++) for (let u = 0; u < cw; u++) { const x = u * C + 3, y = v * C + 3, i = y * W + x, a = x * X; if (y > low || (y < fy - G * .7 && Math.abs(a - ex) < G * 2.6) || p[i] < .5 || (hairy && hairy[i] > .3) || Math.hypot((a - ex) / 1.6, (y - fy + G * .55) / 2.2) < G || limb(a, y) < .75 || (y > Math.min(L[1], Q[1]) && trunk(a, y) < .8) || fist.some(f => f(a, y) < .35)) continue; odd[v * cw + u] = 1; }
        const heap = [], mark = new Uint8Array(odd.length); for (let k = 0; k < odd.length; k++) if (odd[k] && !mark[k]) { const q = [k]; mark[k] = 1; for (let z = 0; z < q.length; z++) { const c = q[z], u = c % cw; for (const e of [u ? c - 1 : -1, u < cw - 1 ? c + 1 : -1, c - cw, c + cw]) if (e >= 0 && e < odd.length && odd[e] && !mark[e]) { mark[e] = 1; q.push(e); } } if (q.length * C * C * X > G * G * .9) heap.push(q); }
        heap.sort((a, b) => b.length - a.length);
        for (const q of heap.slice(0, 2)) {
          if (!spare()) break; const own = new Set(q); let ring = q; for (;;) { const next = ring.filter(c => [c - 1, c + 1, c - cw, c + cw].every(e => own.has(e))); if (!next.length) break; own.clear(); next.forEach(c => own.add(c)); ring = next; }
          const c0 = ring[ring.length >> 1], sx = (c0 % cw * C + 3) / W, sy = ((c0 / cw | 0) * C + 3) / H, thing = await look(face[0], face[1] + D * 1.2, D * 10, [[sx, sy]]); if (!thing) continue;
          const share = (a, y, rad) => { let v = 0, m = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { v += thing((a + i * rad / 3) / X, y + j * rad / 3); m++; } return v / m; }, part = i => { const [a, y] = at(i); return arms[i].v > .3 && a > 0 && a < W * X && y < H ? share(a, y, G * .3) : 0; };
          const inside = q.reduce((v, c) => v + (thing(c % cw * C + 3, (c / cw | 0) * C + 3) > .5 ? 1 : 0), 0) / q.length; if (inside < .5 || share(fx, fy, G * .7) > .12 || share(mid[0], mid[1] + G * 1.3, G * .8) > .15 || [1.9, 2.7].some(k => share(ex, fy - G * k, G * .7) > .25) || Math.max(part(3), part(4), part(5), part(6)) > .4 || palms.some(([u, v]) => thing(u * W, v * H) > .5)) continue;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = clamp((thing(x, y) - .3) * 3); if (c <= 0) continue; const i = y * W + x; p[i] *= 1 - c; edge[i] *= 1 - c; }
        }
      }
      if (face) { const cx = face[0] * W, cy = face[1] * H; let on = 0, all = 0; for (let y = Math.max(0, cy - g * .5 | 0); y < Math.min(H, cy + g * .5); y += 2) for (let x = Math.max(0, cx - g * .5 / X | 0); x < Math.min(W, cx + g * .5 / X); x += 2) { all++; if (p[y * W + x] > .4) { on++; if (on === 1) seeds.push([(x + .5) / W, (y + .5) / H]); } } if (all && on / all > .3) joined(p, W, H, seeds); } else joined(p, W, H, seeds);
    }
  }
  for (const [r, eps] of [[8, .0012], [4, .0005]]) {
    const mI = box(I, W, H, r), mp = box(p, W, H, r), Ip = new Float32Array(n), II = new Float32Array(n); for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
    const cI = box(Ip, W, H, r), vI = box(II, W, H, r), a = new Float32Array(n), b = new Float32Array(n); for (let i = 0; i < n; i++) { a[i] = (cI[i] - mI[i] * mp[i]) / (vI[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
    const ma = box(a, W, H, r), mb = box(b, W, H, r); for (let i = 0; i < n; i++) p[i] = clamp(ma[i] * I[i] + mb[i]);
  }
  for (let i = 0; i < n; i++) if (firm[i] > 0) p[i] += (.28 + .5 * clamp((edge[i] - .35) / .4) - p[i]) * firm[i];
  const M = new Uint8Array(n); for (let i = 0; i < n; i++) { const v = clamp((p[i] - .28) / .5); M[i] = v * v * (3 - 2 * v) * 255; }
  const z = SW * SH, a = resample(Float32Array.from(M, v => v / 255), W, H, SW, SH), L = resample(box(I, W, H, 1), W, H, SW, SH), la = new Float32Array(z); for (let i = 0; i < z; i++) la[i] = L[i] * a[i];
  const lb = blur(la, SW, SH, 13), wb = blur(a, SW, SH, 13), h = new Float32Array(z), b1 = blur(a, SW, SH, 4), b2 = blur(a, SW, SH, 11), b3 = blur(a, SW, SH, 26), db = blur(L, SW, SH, 2), dc = blur(L, SW, SH, 9);
  for (let i = 0; i < z; i++) h[i] = a[i] * (Math.sqrt(clamp(b1[i] * 2 - 1)) * 5 + Math.sqrt(clamp(b2[i] * 2 - 1)) * 13 + Math.sqrt(clamp(b3[i] * 1.6 - .5)) * 20) + clamp(db[i] - dc[i], -.045, .045) * 16 * a[i];
  let ls = 0, ws = 0; for (let i = 0; i < z; i++) { ls += la[i]; ws += a[i]; } const floor = .8 * ls / (ws + 1);
  const hh = blur(h, SW, SH, 1), S = new Uint8Array(z * 4);
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = y * SW + x, gx = (hh[y * SW + Math.min(SW - 1, x + 1)] - hh[y * SW + Math.max(0, x - 1)]) / 2, gy = (hh[Math.min(SH - 1, y + 1) * SW + x] - hh[Math.max(0, y - 1) * SW + x]) / 2, q = 1 / Math.hypot(gx, gy, 1); S[i * 4] = (-gx * q * .5 + .5) * 255; S[i * 4 + 1] = (gy * q * .5 + .5) * 255; S[i * 4 + 2] = clamp(hh[i] / 40) * 255; S[i * 4 + 3] = clamp(Math.max(floor, lb[i] / (wb[i] + .02))) * 255; }
  const out = { M, S, skin: .25, top: 1, cropped: false, head: null };
  if (eyes) {
    const [p0, p1] = eyes, e = Math.hypot(p0.x - p1.x, (p0.y - p1.y) * SH / SW) * SW, fx = (p0.x + p1.x) / 2 * SW, fy = (p0.y + p1.y) / 2 * SH + e * .5; let v = 0, c = 0; for (let y = Math.max(0, fy - e | 0); y < Math.min(SH, fy + e); y++) for (let x = Math.max(0, fx - e | 0); x < Math.min(SW, fx + e); x++) { const i = y * SW + x; if (a[i] < .8 || Math.hypot(x - fx, y - fy) > e) continue; v += L[i] / (1 + (S[i * 4 + 3] / 255 - 1) * .72 + .06) * .62; c++; } if (c > 20) out.skin = v / c;
  }
  for (let y = 0; y < H && out.top === 1; y++) { let q = 0; for (let x = 0; x < W; x++) q += M[y * W + x] > 128; if (q > 9) out.top = y / H; }
  const cx = eyes ? (eyes[0].x + eyes[1].x) / 2 : .5; out.cropped = M[W + Math.round(clamp(cx) * (W - 1))] > 128;
  if (eyes) { const gap = Math.abs(eyes[0].x - eyes[1].x) * W, row = clamp(Math.round(((eyes[0].y + eyes[1].y) / 2) * H - gap * .5), 0, H - 1) * W, c0 = clamp(Math.round(cx * W), 0, W - 1), far = Math.max(gap * 3.4, H * .24); let l = c0, r = c0; while (l > 0 && c0 - l < far && M[row + l - 1] > 128) l--; while (r < W - 1 && r - c0 < far && M[row + r + 1] > 128) r++; if (r - l > gap) out.head = { x: (l + r) / 2 / W, w: (r - l) / 2 / H }; }
  return out;
}
