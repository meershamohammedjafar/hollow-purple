import { clamp, lerp } from './util.js';

const TIPS = [8, 12, 16, 20], PIPS = [6, 10, 14, 18], MCPS = [5, 9, 13, 17];

async function fetchBytes(url, onBytes) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const reader = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}

export function fingerExt(w, i) {
  const m = w[MCPS[i]], p = w[PIPS[i]], t = w[TIPS[i]];
  const a = [p.x - m.x, p.y - m.y, p.z - m.z], b = [t.x - p.x, t.y - p.y, t.z - p.z];
  const d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / ((Math.hypot(...a) * Math.hypot(...b)) || 1);
  return clamp((d + .1) / .95);
}

export class Tracker {
  constructor() {
    this.slots = [0, 1].map(id => ({ id, seen: false, last: -1e9, pts: null, ext: [0, 0, 0, 0], palm: { x: 0, y: 0 }, tip: { x: 0, y: 0 }, above: { x: 0, y: 0 }, size: .2, vis: 0 }));
    this.mask = null; this.maskW = 0; this.maskH = 0; this.maskVersion = 0; this.tick = 0; this.lastTime = -1;
    this.eyes = [0, 1].map(() => ({ x: .5, y: .4, r: .01, up: .39, lo: .41 })); this.eyeT = -1e9; this.eyeTick = -99; this.eyesLive = false;
    this.small = document.createElement('canvas'); this.small.width = 256; this.small.height = 144; this.sctx = this.small.getContext('2d', { willReadFrequently: false });
  }
  async load(onProgress = () => {}) {
    const total = 14.75e6 + 7.82e6 + .25e6 + 3.76e6; let got = 0; const add = n => { got += n; onProgress(Math.min(.97, got / total)); };
    const base = new URL('../', import.meta.url).href;
    const [mod, wasm, hand, seg, face] = await Promise.all([
      import('../vendor/vision_bundle.mjs'), fetchBytes(base + 'vendor/vision_wasm_internal.wasm', add),
      fetchBytes(base + 'models/hand_landmarker.task', add), fetchBytes(base + 'models/selfie.tflite', add), fetchBytes(base + 'models/face_landmarker.task', add)]);
    let wasmBinaryPath = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    try { await (await fetch(wasmBinaryPath)).body?.cancel(); } catch { wasmBinaryPath = base + 'vendor/vision_wasm_internal.wasm'; }
    const files = { wasmLoaderPath: base + 'vendor/vision_wasm_internal.js', wasmBinaryPath };
    const make = async delegate => {
      const h = await mod.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: hand.slice(), delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
      let s = null;
      try { s = await mod.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetBuffer: seg.slice(), delegate }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }); }
      catch (e) { console.warn('Body mask unavailable, continuing without the aura on your body', e); }
      let f = null;
      try { f = await mod.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: face.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1 }); }
      catch (e) { console.warn('Eye tracking unavailable', e); }
      return [h, s, f];
    };
    try { [this.hand, this.seg, this.face] = await make('GPU'); this.delegate = 'GPU'; }
    catch (e) { console.warn('GPU tracking unavailable, using CPU', e); [this.hand, this.seg, this.face] = await make('CPU'); this.delegate = 'CPU'; }
    onProgress(1);
  }
  update(video, now, map) {
    if (!this.hand || video.readyState < 2 || video.currentTime === this.lastTime) return this.expire(now);
    this.lastTime = video.currentTime; this.tick++;
    const res = this.hand.detectForVideo(video, now);
    this.assign(res.landmarks || [], res.worldLandmarks || [], now, map);
    if (this.seg && this.tick % 2 === 0) {
      this.sctx.drawImage(video, 0, 0, 256, 144);
      this.seg.segmentForVideo(this.small, now, r => {
        const m = r.confidenceMasks?.[r.confidenceMasks.length - 1]; if (!m) return;
        const f = m.getAsFloat32Array();
        if (!this.mask || this.mask.length !== f.length) { this.mask = new Uint8Array(f.length); this.maskW = m.width; this.maskH = m.height; }
        for (let i = 0; i < f.length; i++) this.mask[i] = this.mask[i] * .45 + f[i] * 255 * .55;
        this.maskVersion++;
      });
    }
    if (this.face && (this.tick % 2 === 1 || this.eyesLive)) {
      const f = this.face.detectForVideo(video, now).faceLandmarks?.[0];
      if (f) {
        const A = video.videoWidth / video.videoHeight || 1.78, eye = (c, a, b, up, lo) => ({ x: f[c].x, y: f[c].y, r: Math.hypot(f[a].x - f[b].x, (f[a].y - f[b].y) / A) / 2, up: f[up].y, lo: f[lo].y });
        const n = [eye(468, 469, 471, 159, 145), eye(473, 474, 476, 386, 374)], k = now - this.eyeT > 500 ? 1 : .6;
        n.forEach((e, i) => { const o = this.eyes[i]; for (const q in e) o[q] = lerp(o[q], e[q], k); }); this.eyeT = now; this.eyeTick = this.tick;
      }
    }
    this.expire(now);
  }
  segmentStill(c) {
    if (!this.seg) return null; let out = null; const k = document.createElement('canvas'); k.width = 256; k.height = 256; k.getContext('2d').drawImage(c, 0, 0, 256, 256);
    this.seg.segmentForVideo(k, Math.max(performance.now(), (this.lastSeg || 0) + 1), r => { const m = r.confidenceMasks?.[r.confidenceMasks.length - 1]; if (m) out = { data: Float32Array.from(m.getAsFloat32Array()), w: m.width, h: m.height }; }); return out;
  }
  get hasEyes() { return this.tick - this.eyeTick < 14; }
  expire(now) { for (const s of this.slots) { s.seen = now - s.last < 260; s.vis = lerp(s.vis, s.seen ? 1 : 0, .18); } }
  assign(lms, worlds, now, map) {
    const found = lms.map((l, i) => {
      const pts = l.map(p => map(p.x, p.y)), c = [0, 5, 9, 13, 17];
      const palm = { x: c.reduce((a, k) => a + pts[k].x, 0) / 5, y: c.reduce((a, k) => a + pts[k].y, 0) / 5 };
      return { pts, palm, w: worlds[i] || l, raw: [c.reduce((a, k) => a + l[k].x, 0) / 5, c.reduce((a, k) => a + l[k].y, 0) / 5] };
    });
    const free = new Set(this.slots), take = (f, s) => { free.delete(s); this.fill(s, f, now); };
    const pairs = []; found.forEach(f => this.slots.forEach(s => pairs.push([now - s.last < 700 ? Math.hypot(f.palm.x - s.palm.x, f.palm.y - s.palm.y) : 5, f, s])));
    pairs.sort((a, b) => a[0] - b[0]); const done = new Set();
    for (const [, f, s] of pairs) if (!done.has(f) && free.has(s)) { done.add(f); take(f, s); }
  }
  fill(s, f, now) {
    const fresh = now - s.last > 700 || !s.pts; s.raw = f.raw;
    s.pts = fresh ? f.pts : s.pts.map((p, i) => { const q = f.pts[i], d = Math.hypot(p.x - q.x, p.y - q.y), k = clamp(.35 + d * 9, 0, .95); return { x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k) }; });
    for (let i = 0; i < 4; i++) s.ext[i] = fresh ? fingerExt(f.w, i) : lerp(s.ext[i], fingerExt(f.w, i), .55);
    const P = s.pts, c = [0, 5, 9, 13, 17];
    s.palm = { x: c.reduce((a, k) => a + P[k].x, 0) / 5, y: c.reduce((a, k) => a + P[k].y, 0) / 5 };
    s.size = Math.max(Math.hypot(P[9].x - P[0].x, P[9].y - P[0].y), Math.hypot(P[5].x - P[17].x, P[5].y - P[17].y) * 1.25);
    s.tip = P[8]; const dx = P[9].x - P[0].x, dy = P[9].y - P[0].y, L = Math.hypot(dx, dy) || 1;
    s.dir = { x: dx / L, y: dy / L }; s.above = { x: P[9].x + s.dir.x * s.size * 1.9, y: P[9].y + s.dir.y * s.size * 1.9 };
    s.last = now; s.seen = true;
  }
}

export const POSE = {
  open: h => h.seen && Math.min(...h.ext) > .6,
  point: h => h.seen && h.ext[0] > .62 && h.ext[1] < .55 && (h.ext[1] + h.ext[2] + h.ext[3]) / 3 < .48,
  fold: h => h.seen && h.ext[0] < .5 && h.ext[1] < .5,
  flick: h => h.seen && h.ext[0] > .68 && h.ext[1] > .6
};
