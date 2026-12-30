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
  update(t, tracker) {
    if (!this.live) return; const u = this.u; u.uT.value = t; u.uEyes.value = this.eyePower; const has = !!tracker?.hasEyes;
    tracker?.eyes.forEach((e, i) => { u.uEye.value[i].set(e.x, e.y, e.r, has ? 1 : 0); u.uLid.value[i].set(e.up, e.lo); });
    if (tracker?.mask && tracker.maskVersion !== this.ver) { this.ver = tracker.maskVersion; if (!this.mt || this.mt.image.data !== tracker.mask) { this.mt = new THREE.DataTexture(tracker.mask, tracker.maskW, tracker.maskH, THREE.RedFormat); this.mt.minFilter = this.mt.magFilter = THREE.LinearFilter; this.mt.unpackAlignment = 1; } this.mt.needsUpdate = true; u.tM.value = this.mt; this.hasMask = true; }
    u.uHasM.value = this.hasMask ? 1 : 0; this.r.setRenderTarget(this.rt); this.r.render(this.scene, this.cam); this.r.setRenderTarget(null);
  }
}
