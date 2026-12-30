import * as THREE from 'three';
import { QUAD_VS, LIVE_FS } from './glsl.js';

export class Plate {
  constructor(renderer) {
    this.r = renderer; this.live = false; this.eyePower = 0; this.hasMask = false; this.ver = -1; this.rt = new THREE.WebGLRenderTarget(1280, 720, { type: THREE.UnsignedByteType, depthBuffer: false });
    const V4 = () => new THREE.Vector4(); this.u = { tV: { value: null }, tM: { value: null }, uT: { value: 0 }, uEyes: { value: 0 }, uHasM: { value: 0 }, uA: { value: 16 / 9 }, uEye: { value: [V4(), V4()] }, uLid: { value: [new THREE.Vector2(), new THREE.Vector2()] } };
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: LIVE_FS, uniforms: this.u, depthTest: false, blending: THREE.NoBlending })); m.frustumCulled = false; this.scene.add(m); this.cam = new THREE.Camera();
  }
  setVideo(video) { this.video = video; this.live = !!video; if (!video) { this.vt?.dispose(); this.vt = null; return; } const w = video.videoWidth || 1280, h = video.videoHeight || 720; this.rt.setSize(w, h); this.vt = new THREE.VideoTexture(video); this.vt.colorSpace = THREE.NoColorSpace; this.u.tV.value = this.vt; this.u.uA.value = w / h; }
  get texture() { return this.rt.texture; }
  shield(m, w, h) {
    const W = 64, H = 36, n = W * H; if (!this.guard) { this.guard = new THREE.DataTexture(new Uint8Array(n), W, H, THREE.RedFormat); this.guard.minFilter = this.guard.magFilter = THREE.LinearFilter; this.a = new Float32Array(n); this.b = new Float32Array(n); }
    let { a, b } = this; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = m[((y + .5) / H * h | 0) * w + ((x + .5) / W * w | 0)] > 120 ? 1 : 0;
    const run = (s, d, r, peak) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = 0, c = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = s[Math.min(H - 1, Math.max(0, y + j)) * W + Math.min(W - 1, Math.max(0, x + i))]; if (peak) v = Math.max(v, q); else v += q; c++; } d[y * W + x] = peak ? v : v / c; } };
    run(a, b, 1, true); run(b, a, 2); run(a, b, 2); const o = this.guard.image.data; for (let i = 0; i < n; i++) { const v = Math.min(1, b[i] * 1.15); o[i] = v * v * (3 - 2 * v) * 255; } this.guard.needsUpdate = true;
  }
  update(t, tracker) {
    if (!this.live) return; const u = this.u; u.uT.value = t; u.uEyes.value = this.eyePower; const has = !!tracker?.hasEyes;
    tracker?.eyes.forEach((e, i) => { u.uEye.value[i].set(e.x, e.y, e.r, has ? 1 : 0); u.uLid.value[i].set(e.up, e.lo); });
    if (tracker?.mask && tracker.maskVersion !== this.ver) { this.ver = tracker.maskVersion; const d = tracker.mask, w = tracker.maskW, h = tracker.maskH; if (!this.mt || this.mt.image.width !== w || this.mt.image.height !== h) { this.mt?.dispose(); this.mt = new THREE.DataTexture(d, w, h, THREE.RedFormat); this.mt.minFilter = this.mt.magFilter = THREE.LinearFilter; this.mt.unpackAlignment = 1; } else this.mt.image.data = d; this.mt.needsUpdate = true; u.tM.value = this.mt; this.hasMask = true; this.shield(tracker.mask, tracker.maskW, tracker.maskH); }
    u.uHasM.value = this.hasMask ? 1 : 0; this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null);
  }
}
