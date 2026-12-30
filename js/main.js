import * as THREE from 'three';
import { Post } from './post.js';
import { Plate } from './plate.js';
import { Stage, STEP } from './stage.js';
import { Cutscene, CUT } from './cutscene.js';
import { Sound } from './audio.js';
import { Tracker } from './hands.js';
import { clamp, ss } from './util.js';

const $ = id => document.getElementById(id), canvas = $('view');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('hp.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hp.' + k, JSON.stringify(v)); } catch {  } } };

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch { $('fail').hidden = false; $('title').hidden = true; throw new Error('WebGL is unavailable'); }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(1);
const sound = new Sound(), post = new Post(renderer), plate = new Plate(renderer), stage = new Stage(renderer, post, sound, plate), cut = new Cutscene(renderer, post, sound, plate), tracker = new Tracker();
const app = { mode: 'title', cam: false, hold: false, quality: 1, video: null, t: 0, rec: null, clip: null };

function resize() {
  const w = innerWidth, h = innerHeight, H = Math.min(1080, h * Math.min(2, devicePixelRatio || 1)) * app.quality, W = Math.round(H * w / h), hh = Math.round(H);
  renderer.setSize(W, hh, false); post.setSize(W, hh); stage.resize(W, hh); cut.resize(W, hh);
}
addEventListener('resize', resize); resize();
const show = id => { for (const k of ['title', 'hud', 'end']) $(k).hidden = k !== id; $('bar').hidden = id === 'title'; };

function glyph(ext, flip) {
  const F = [[22, 62, -42, 26], [33, 40, -10, 33], [45, 37, -1, 37], [57, 39, 7, 34], [68, 45, 18, 27]];
  const fingers = F.map(([x, y, a, l], i) => { const r = a * Math.PI / 180, L = ext[i] ? l : 7, on = !ext[i] && i && i < 3 && ext[3] ? ' class="k"' : ''; return `<path${on} d="M${x} ${y}l${(Math.sin(r) * L).toFixed(1)} ${(-Math.cos(r) * L).toFixed(1)}"/>`; }).join('');
  return `<svg viewBox="0 0 90 100" aria-hidden="true"${flip ? ' style="transform:scaleX(-1)"' : ''}><path class="palm" d="M31 45Q50 36 69 48L66 76Q62 88 50 88T34 78Z"/>${fingers}</svg>`;
}
const OPEN = [1, 1, 1, 1, 1], POINT = [0, 1, 0, 0, 0], FOLD = [1, 0, 0, 1, 1];
const STEPS = {
  [STEP.BLUE]: ['Raise an open hand', 'Fingers apart, palm to the camera. Hold it there.', () => glyph(OPEN)],
  [STEP.RED]: ['Point with your other hand', 'Index finger out, the rest folded. Hold it.', () => glyph(POINT, true)],
  [STEP.COMBINE]: ['Bring Blue and Red together', 'Move your hands close and keep them there.', () => glyph(OPEN) + glyph(POINT, true)],
  [STEP.PREPARE]: ['Fold your index and middle fingers', 'A loose fist works too. Hold it steady.', () => glyph(FOLD)],
  [STEP.RELEASE]: ['Flick them open to fire', 'Keep them folded to build more power.', () => glyph(FOLD) + glyph(OPEN)]
};
let lastStep = -1;
function hud() {
  const s = Math.min(stage.step, STEP.RELEASE), p = [stage.b, stage.r, stage.m, clamp(stage.h), stage.output - 1][s];
  if (s !== lastStep) { lastStep = s; const [a, b, g] = STEPS[s]; if (app.cam) { $('do').textContent = a; $('how').textContent = b; $('pose').innerHTML = g(); } else { $('do').textContent = s === STEP.RELEASE ? 'Let go to fire' : s === 0 ? 'Press and hold anywhere' : 'Keep holding'; $('how').textContent = ['Blue draws space in.', 'Red pushes it out.', 'The two collapse into imaginary mass.', 'Steady.', 'Or keep holding for more power.'][s]; $('pose').innerHTML = ''; }
    $('hud').dataset.step = s; [...$('steps').children].forEach((li, i) => { li.className = i < Math.min(s, 3) ? 'done' : i === Math.min(s, 3) ? 'now' : ''; }); }
  $('fill').style.transform = `scaleX(${clamp(p).toFixed(3)})`; $('out').textContent = s === STEP.RELEASE ? `Output ${Math.round(stage.output * 100)}%` : '';
  $('lost').hidden = !(app.cam && s < STEP.RELEASE && !tracker.slots.some(h => h.seen) && performance.now() - app.since > 3500);
}

function toStage(cam) {
  app.cam = cam; stage.reset(); lastStep = -1; app.mode = 'stage'; app.since = performance.now(); app.hold = false; plate.eyePower = 0; show('hud'); $('skip').hidden = false; if ($('rec').checked) startRec();
}
function fire() {
  post.capture(); sound.hush(); const ok = !plate.live || plate.hasMask, W = cut.world;
  if (ok) { const [w, h] = plate.size; W.setHero(plate.texture, plate.aspect, plate.live, w, h); } else W.setHero(plate.stillTex, .8, false, 1200, 1500);
  cut.name = $('name').value.trim(); app.mode = 'cut'; tracker.eyesLive = true; plate.eyePower = 1; show(null); cut.start(stage.output);
}
function toEnd() { app.mode = 'end'; stopRec(); show('end'); $('again').focus(); }
function toTitle() { stopCam(); stopRec(true); sound.hush(); app.mode = 'title'; show('title'); }
function stopCam() { app.video?.srcObject?.getTracks().forEach(t => t.stop()); app.video = null; plate.setVideo(null); plate.hasMask = false; $('live').hidden = true; }

$('go').onclick = async () => {
  sound.init(); const b = $('go'), say = t => { $('msg').textContent = t; }; b.disabled = $('nocam').disabled = true; say('Allow the camera when your browser asks.');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
    const ms = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user', frameRate: { ideal: 30 } }, audio: false });
    const v = document.createElement('video'); v.playsInline = v.muted = true; v.srcObject = ms; app.video = v; await v.play(); $('live').hidden = false;
    if (!tracker.hand) await tracker.load(p => say(`Loading hand tracking, ${Math.round(p * 100)}%`));
    plate.setVideo(v); stage.fit(v.videoWidth / v.videoHeight || 16 / 9); say(''); toStage(true);
  } catch (e) {
    console.warn(e); stopCam();
    say(e.name === 'NotAllowedError' ? 'The camera is blocked here. Allow it in your browser, or try without a camera.' : e.name === 'NotFoundError' ? 'No camera was found. You can still try it without one.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.' : 'Hand tracking could not start. Reload to retry, or try without a camera.');
  } finally { b.disabled = $('nocam').disabled = false; }
};
$('nocam').onclick = () => { sound.init(); $('msg').textContent = ''; toStage(false); };
$('again').onclick = () => toStage(app.cam); $('replay').onclick = () => { app.mode = 'cut'; tracker.eyesLive = true; show(null); cut.start(stage.output); }; $('quit').onclick = $('home').onclick = toTitle;
$('skip').onclick = () => { if (app.mode === 'stage') { stage.output = 1; fire(); } else if (app.mode === 'cut') { cut.playing = false; sound.hush(); toEnd(); } };
$('mute').onclick = () => { const m = sound.on; sound.mute(m); $('mute').setAttribute('aria-pressed', m); $('mute').textContent = m ? 'Sound off' : 'Sound on'; };
const calm = v => { stage.calm = cut.calm = v; store.set('calm', v); };
$('calm').checked = store.get('calm', matchMedia('(prefers-reduced-motion: reduce)').matches); calm($('calm').checked); $('calm').onchange = e => calm(e.target.checked);
$('name').value = store.get('name', ''); $('name').oninput = e => store.set('name', e.target.value);

const press = () => { if (app.mode === 'stage') { app.hold = true; } }, release = () => { if (!app.hold) return; app.hold = false; if (app.mode === 'stage' && stage.step === STEP.RELEASE && stage.h >= 1) { stage.fire(); fire(); } };
canvas.addEventListener('pointerdown', press); addEventListener('pointerup', release); addEventListener('pointercancel', () => { app.hold = false; }); addEventListener('blur', () => { app.hold = false; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
const typing = e => /INPUT|BUTTON|A/.test(e.target.tagName); addEventListener('keydown', e => { if (e.code === 'Space' && !typing(e)) { e.preventDefault(); if (!e.repeat) press(); } }); addEventListener('keyup', e => { if (e.code === 'Space') release(); });

function startRec() {
  app.clip = null; $('save').hidden = true; if (!window.MediaRecorder || !canvas.captureStream) return; const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) return;
  const s = canvas.captureStream(60); sound.tap?.stream.getAudioTracks().forEach(t => s.addTrack(t)); const parts = [], r = app.rec = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 14e6 });
  r.ondataavailable = e => e.data.size && parts.push(e.data); r.onstop = () => { $('recdot').hidden = true; if (r.drop) return; app.clip = new Blob(parts, { type }); app.ext = type.includes('mp4') ? 'mp4' : 'webm'; $('save').hidden = false; }; r.start(1000); $('recdot').hidden = false;
}
function stopRec(drop) { if (app.rec && app.rec.state !== 'inactive') { app.rec.drop = drop; app.rec.stop(); } app.rec = null; }
$('save').onclick = () => {
  const filename = `hollow-purple.${app.ext}`, note = t => { $('saved').textContent = t; };
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(app.clip); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); note('Check your downloads.'); }
  catch { note('The video could not be saved here.'); }
};

function attract(dt) {
  const w = cut.world, u = post.u, t = w.t, P = innerWidth < innerHeight; w.reset(); post.reset(); w.heroShow = false; w.look(-1 + Math.sin(t * .1) * .3, 1.75, -2.8, P ? -3 : -.2, P ? 7 : 6, 20, 50, .02); const bob = Math.sin(t * .9) * .06, B = new THREE.Vector3(P ? -.2 : -2.15, 2.75 + bob, .4), R = new THREE.Vector3(P ? -1.85 : -3.5, (P ? 2.55 : 2.2) - bob, .6);
  w.orb(0, B, .3, 1.8); w.orb(1, R, .27, 1.7); const a = w.project(B), b = w.project(R); u.uWarp.value[0].set(a.x, a.y, .2, 1); u.uWarp.value[1].set(b.x, b.y, .2, -.45); w.col.material.uniforms.uEyes.value = 1; w.setRocks(t, (d, i, o) => { o.set(Math.sin(d.a) * d.d * 1.5, .05 + (d.h * 3 + t * .12) % 3 * .6, Math.cos(d.a) * d.d * 1.5 + 4); return d.s * .8; });
  if (dt > 0) for (let i = 0; i < 3; i++) { let q = Math.random() * 6.28, d = 1 + Math.random(); w.sB.emit(B.x + Math.cos(q) * d, B.y + Math.sin(q) * d, B.z, -Math.cos(q) * d * 1.9, -Math.sin(q) * d * 1.9, 0, .45, .01); q = Math.random() * 6.28; w.sR.emit(R.x, R.y, R.z, Math.cos(q) * 3.4, Math.sin(q) * 3.4, 0, .35, .01); }
  u.uVig.value = .7; w.render(renderer, post.main, dt); post.finish(null);
}
let last = performance.now(), slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame); if (app.paused) { last = now; return; } const raw = (now - last) / 1000; last = now; step(Math.min(.1, raw), now);
  if (raw < .25) { slow += raw; if (++frames === 90) { const ms = slow / 90 * 1000; if (ms > 27 && app.quality > .5) { app.quality = Math.max(.5, app.quality * .82); resize(); } slow = frames = 0; } }
}
function step(dt, now) {
  app.t += dt; if (app.cam && app.video && app.mode !== 'title') { tracker.update(app.video, now, stage.map); plate.update(app.t, tracker); }
  if (app.mode === 'title') attract(dt);
  else if (app.mode === 'stage') {
    const sd = Math.min(dt, .05); let ev = null; if (app.hold) stage.assist(sd); else if (app.cam) ev = stage.think(sd, tracker.slots); sound.charge(stage.b, stage.r, stage.m, stage.h, stage.output);
    if (app.cam) stage.draw(sd, tracker.slots); else { const W = cut.world; if (W.hu.tMap.value !== plate.stillTex) W.setHero(plate.stillTex, .8, false, 1200, 1500); stage.pulse += sd; cut.charge(sd, stage.b, stage.r, stage.m, stage.step >= STEP.PREPARE ? stage.h : 0); }
    hud(); if (ev === 'fire') fire();
  } else if (app.mode === 'cut') { if (!cut.update(dt)) toEnd(); } else if (app.mode === 'end') cut.apply(CUT.total, dt);
}
document.fonts?.load('40px "Dela Gothic One"', 'Hollow Purple蒼赫茈六眼').catch(() => {}); document.fonts?.load('700 20px "Zen Kaku Gothic New"').catch(() => {});
show('title'); requestAnimationFrame(frame);
window.hp = { app, stage, cut, tracker, plate, post, step, fire, toStage, seek(t, dt = 1 / 60) { cut.apply(t, dt); } };
