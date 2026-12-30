import * as THREE from 'three';
import { QUAD_VS, LIVE_FS } from './glsl.js';
import { texture, standIn } from './art.js';

export class Plate {
  constructor(renderer) {
    this.r = renderer; this.live = false; this.eyePower = 0; this.hasMask = false; this.ver = -1; this.rt = new THREE.WebGLRenderTarget(1280, 720, { type: THREE.UnsignedByteType, depthBuffer: false });
    const V4 = () => new THREE.Vector4(); this.u = { tV: { value: null }, tM: { value: null }, uT: { value: 0 }, uEyes: { value: 0 }, uHasM: { value: 0 }, uA: { value: 16 / 9 }, uEye: { value: [V4(), V4()] }, uLid: { value: [new THREE.Vector2(), new THREE.Vector2()] } };
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader: LIVE_FS, uniforms: this.u, depthTest: false, blending: THREE.NoBlending })); m.frustumCulled = false; this.scene.add(m); this.cam = new THREE.Camera(); this.setStill(standIn());
  }
  setStill(ch) { this.still = ch; this.stillTex?.dispose(); this.eyeTex?.dispose(); this.stillTex = texture(ch.canvas); this.eyeTex = texture(ch.eyesArt); }
  setVideo(video) { this.video = video; this.live = !!video; if (!video) { this.vt?.dispose(); this.vt = null; return; } const w = video.videoWidth || 1280, h = video.videoHeight || 720; this.rt.setSize(w, h); this.vt = new THREE.VideoTexture(video); this.vt.colorSpace = THREE.NoColorSpace; this.u.tV.value = this.vt; this.u.uA.value = w / h; }
  get texture() { return this.live ? this.rt.texture : this.stillTex; }
  get aspect() { return this.live ? this.rt.width / this.rt.height : this.still.canvas.width / this.still.canvas.height; }
  get size() { return this.live ? [this.rt.width, this.rt.height] : [this.still.canvas.width, this.still.canvas.height]; }
  update(t, tracker) {
    if (!this.live) return; const u = this.u; u.uT.value = t; u.uEyes.value = this.eyePower; this.hasEyes = !!tracker?.hasEyes;
    tracker?.eyes.forEach((e, i) => { u.uEye.value[i].set(e.x, e.y, e.r, this.hasEyes ? 1 : 0); u.uLid.value[i].set(e.up, e.lo); });
    if (tracker?.mask && tracker.maskVersion !== this.ver) { this.ver = tracker.maskVersion; if (!this.mt || this.mt.image.data !== tracker.mask) { this.mt = new THREE.DataTexture(tracker.mask, tracker.maskW, tracker.maskH, THREE.RedFormat); this.mt.minFilter = this.mt.magFilter = THREE.LinearFilter; this.mt.unpackAlignment = 1; } this.mt.needsUpdate = true; u.tM.value = this.mt; this.hasMask = true; }
    u.uHasM.value = this.hasMask ? 1 : 0; this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null); this.track = tracker;
  }
  eyes() {
    if (!this.live) return { tex: this.eyeTex, x: .5, y: .5, sx: .49, sy: .49 * 1800 / 560, live: false };
    const A = this.aspect, [a, b] = this.track?.eyes || []; if (!a || this.track.eyeT < 0) return { tex: this.rt.texture, x: .5, y: .62, sx: .28, sy: .28 * A, live: true };
    const L = { x: 1 - b.x, y: 1 - b.y }, R = { x: 1 - a.x, y: 1 - a.y }, l = L.x < R.x ? L : R, r = l === L ? R : L, dx = r.x - l.x, dy = (r.y - l.y) / A, d = Math.max(.02, Math.hypot(dx, dy)), s = d / .82; return { tex: this.rt.texture, x: (l.x + r.x) / 2, y: (l.y + r.y) / 2, sx: s, sy: s * A, rot: -Math.atan2(dy, dx), live: true };
  }
}
