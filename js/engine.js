const canvasOf = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

async function fetchBytes(url, onBytes = () => {}) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const reader = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
const lite = l => l.map(p => ({ x: p.x, y: p.y, z: p.z }));

export class Engine {
  constructor() { this.tick = 0; this.ts = 0; this.eyesLive = false; this.small = canvasOf(256, 144); this.sg = this.small.getContext('2d'); this.soft = null; this.probe = null; }
  async load(onProgress = () => {}) {
    const total = 14.75e6 + 7.82e6 + .25e6 + 3.76e6; let got = 0; const add = n => { got += n; onProgress(Math.min(.97, got / total)); };
    this.base = new URL('../', import.meta.url).href; const base = this.base;
    const [mod, wasm, hand, seg, face] = await Promise.all([
      import('../vendor/vision_bundle.mjs'), fetchBytes(base + 'vendor/vision_wasm_internal.wasm', add),
      fetchBytes(base + 'models/hand_landmarker.task', add), fetchBytes(base + 'models/selfie.tflite', add), fetchBytes(base + 'models/face_landmarker.task', add)]);
    let wasmBinaryPath = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }));
    try { await (await fetch(wasmBinaryPath)).body?.cancel(); } catch { wasmBinaryPath = base + 'vendor/vision_wasm_internal.wasm'; }
    const files = this.files = { wasmLoaderPath: base + 'vendor/vision_wasm_internal.js', wasmBinaryPath }; this.mod = mod;
    const make = async delegate => {
      const h = await mod.HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: hand.slice(), delegate }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: .5, minHandPresenceConfidence: .5, minTrackingConfidence: .5 });
      let s = null, f = null;
      try { s = await mod.ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetBuffer: seg.slice(), delegate }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }); }
      catch (e) { console.warn('Body mask unavailable, continuing without the aura on your body', e); }
      try { f = await mod.FaceLandmarker.createFromOptions(files, { baseOptions: { modelAssetBuffer: face.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1 }); }
      catch (e) { console.warn('Eye tracking unavailable', e); }
      return [h, s, f];
    };
    try { [this.hand, this.seg, this.face] = await make('GPU'); this.delegate = 'GPU'; }
    catch (e) { console.warn('GPU tracking unavailable, using CPU', e); [this.hand, this.seg, this.face] = await make('CPU'); this.delegate = 'CPU'; }
    try { this.sg.fillRect(0, 0, 256, 144); for (let i = 0; i < 2; i++) this.track(this.small, i, 16 / 9); this.eyes(this.small, 2, 16 / 9); this.soft = null; this.tick = 0; } catch (e) { console.warn('Tracking warm-up skipped', e); }
    onProgress(1);
  }
  async loadPose() {
    try { const buf = await fetchBytes(this.base + 'models/pose_landmarker_lite.task'); this.pose = await this.mod.PoseLandmarker.createFromOptions(this.files, { baseOptions: { modelAssetBuffer: buf, delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1 }); this.pose.detect(this.small); }
    catch (e) { this.pose = null; console.warn('Arm tracking unavailable', e); }
  }
  clock(now) { return this.ts = Math.max(this.ts + 1, Math.round(now)); }
  eyes(src, now, A) {
    const f = this.face?.detectForVideo(src, this.clock(now)).faceLandmarks?.[0]; if (!f) return null;
    const eye = (c, a, b, up, lo) => ({ x: f[c].x, y: f[c].y, r: Math.hypot(f[a].x - f[b].x, (f[a].y - f[b].y) / A) / 2, up: f[up].y, lo: f[lo].y });
    return [eye(468, 469, 471, 159, 145), eye(473, 474, 476, 386, 374)];
  }
  sharp(src) {
    this.probe ||= canvasOf(160, 90).getContext('2d', { willReadFrequently: true }); this.probe.drawImage(src, 0, 0, 160, 90); const d = this.probe.getImageData(0, 0, 160, 90).data; let e = 0;
    for (let y = 8; y < 82; y++) for (let x = 24; x < 136; x++) { const i = (y * 160 + x) * 4 + 1, l = 4 * d[i] - d[i - 4] - d[i + 4] - d[i - 640] - d[i + 640]; e += Math.min(l * l, 4000); } return e;
  }
  track(src, now, A, judge) {
    const out = { eyes: null, mask: null, sharp: judge ? this.sharp(src) : 0 }, r = this.hand.detectForVideo(src, this.clock(now)); this.tick++;
    out.hands = (r.landmarks || []).map(lite); out.worlds = (r.worldLandmarks || []).map(lite);
    if (this.seg && this.tick % 2 === 0) {
      this.sg.drawImage(src, 0, 0, 256, 144);
      this.seg.segmentForVideo(this.small, this.clock(now), q => {
        const m = q.confidenceMasks?.at(-1); if (!m) return; const f = m.getAsFloat32Array(); if (!this.soft || this.soft.length !== f.length) this.soft = new Float32Array(f.length);
        const s = this.soft, d = new Uint8Array(f.length); for (let i = 0; i < f.length; i++) d[i] = s[i] = s[i] * .3 + f[i] * 255 * .7; out.mask = { data: d, w: m.width, h: m.height };
      });
    }
    if (this.face && (this.tick % 2 === 1 || this.eyesLive)) out.eyes = this.eyes(src, now, A);
    return out;
  }
  still(src, now, A) {
    const out = { mask: null, eyes: null, hands: [], arms: null }, k = canvasOf(256, 256); k.getContext('2d').drawImage(src, 0, 0, 256, 256); if (!this.seg) return out;
    this.seg.segmentForVideo(k, this.clock(now), q => { const m = q.confidenceMasks?.at(-1); if (m) out.mask = { data: Float32Array.from(m.getAsFloat32Array()), w: m.width, h: m.height }; });
    const soft = f => { try { return f(); } catch (e) { console.warn('Final pose detail skipped', e); return null; } };
    out.eyes = soft(() => this.eyes(src, now, A)); out.hands = soft(() => (this.hand.detectForVideo(src, this.clock(now)).landmarks || []).map(lite)) || [];
    out.arms = soft(() => { const p = this.pose?.detect(src).landmarks?.[0]; return p ? [0, 11, 12, 13, 14, 15, 16].map(i => ({ x: p[i].x, y: p[i].y, v: p[i].visibility ?? 1 })) : null; });
    if (!out.eyes && out.arms?.[0].v > .6) out.eyes = soft(() => {
      const [n, a, b] = out.arms, w = src.width, h = src.height, s = Math.max(.12, Math.hypot(((a.x + b.x) / 2 - n.x) * A, (a.y + b.y) / 2 - n.y) * 2.4) * h, x0 = n.x * w - s / 2, y0 = n.y * h - s * .55, c = canvasOf(512, 512); c.getContext('2d').drawImage(src, x0, y0, s, s, 0, 0, 512, 512);
      const e = this.eyes(c, now, 1) || this.eyes(c, now, 1); return e && e.map(q => ({ x: (x0 + q.x * s) / w, y: (y0 + q.y * s) / h, r: q.r * s / w, up: (y0 + q.up * s) / h, lo: (y0 + q.lo * s) / h }));
    });
    return out;
  }
}
