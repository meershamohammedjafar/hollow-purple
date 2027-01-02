import * as THREE from 'three';
import { Post } from './post.js';
import { Plate } from './plate.js';
import { Stage, STEP } from './stage.js';
import { Finale, CUT } from './finale.js';
import { Hero } from './hero.js';
import { keep, recall, forget } from './shelf.js';
import { Sound } from './audio.js';
import { Tracker } from './hands.js';
import { clamp, ss } from './util.js';

const $ = id => document.getElementById(id), canvas = $('view');
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('hp.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('hp.' + k, JSON.stringify(v)); } catch {  } } };

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch { $('fail').hidden = false; $('title').hidden = true; throw new Error('WebGL is unavailable'); }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(1);
const sound = new Sound(), post = new Post(renderer), plate = new Plate(renderer), stage = new Stage(renderer, post, sound, plate), hero = new Hero(), cut = new Finale(renderer, post, sound, plate, hero), tracker = new Tracker();
const app = { mode: 'title', cam: false, hold: false, quality: 1, video: null, t: 0, shot: 0, shots: 0, run: 0, rec: null, clip: null };

function resize() {
  if (app.rec) { app.late = true; return; } app.late = false;
  const w = innerWidth, h = innerHeight, H = Math.min(h > w ? Math.min(1600, 1080 * h / w) : 1080, h * Math.min(h > w ? 3 : 2, devicePixelRatio || 1)); app.W = Math.round(H * w / h / 2) * 2; app.H = Math.round(H / 2) * 2;
  renderer.setSize(app.W, app.H, false); detail(app.quality);
}
function detail(q) { app.quality = q; const w = Math.round(app.W * q), h = Math.round(app.H * q); post.setSize(w, h); stage.resize(w, h); cut.resize(w, h); }
addEventListener('resize', resize); resize();
const show = id => { for (const k of ['title', 'hud', 'end']) $(k).hidden = k !== id; $('bar').hidden = id === 'title'; };

function glyph(ext, flip) {
  const F = [[22, 62, -42, 26], [33, 40, -10, 33], [45, 37, -1, 37], [57, 39, 7, 34], [68, 45, 18, 27]];
  const fingers = F.map(([x, y, a, l], i) => { const r = a * Math.PI / 180, L = ext[i] ? l : 7, on = !ext[i] && i && i < 3 && ext[3] ? ' class="k"' : ''; return `<path${on} d="M${x} ${y}l${(Math.sin(r) * L).toFixed(1)} ${(-Math.cos(r) * L).toFixed(1)}"/>`; }).join('');
  return `<svg viewBox="0 0 90 100" aria-hidden="true"${flip ? ' style="transform:scaleX(-1)"' : ''}><path class="palm" d="M31 45Q50 36 69 48L66 76Q62 88 50 88T34 78Z"/>${fingers}</svg>`;
}
const OPEN = [1, 1, 1, 1, 1], POINT = [0, 1, 0, 0, 0], FOLD = [1, 0, 0, 1, 1];
const STEPS = {
  [STEP.BLUE]: ['Raise an open hand beside your head', 'Fingers up, palm to the camera. Hold it there.', () => glyph(OPEN)],
  [STEP.RED]: ['Keep Blue up, point with your other hand', 'Index finger up, the rest folded. Hold it beside your head.', () => glyph(POINT, true)],
  [STEP.COMBINE]: ['Bring Blue and Red together', 'Move your hands close and keep them there.', () => glyph(OPEN) + glyph(POINT, true)],
  [STEP.PREPARE]: ['Fold your index and middle fingers', 'A loose fist works too. Hold it steady.', () => glyph(FOLD)],
  [STEP.RELEASE]: ['Flick them open to fire', 'Keep them folded to build more power.', () => glyph(FOLD) + glyph(OPEN)]
};
let lastStep = -1;
function hud() {
  const s = Math.min(stage.step, STEP.RELEASE), p = [stage.b, stage.r, stage.m, clamp(stage.h), stage.output - 1][s];
  if (s !== lastStep) { lastStep = s; const [a, b, g] = STEPS[s]; if (app.cam) { $('do').textContent = a; $('how').textContent = b; $('pose').innerHTML = g(); } else { $('do').textContent = s === STEP.RELEASE ? 'Let go to fire' : s === 0 ? 'Press and hold anywhere, or hold the space bar' : 'Keep holding'; $('how').textContent = ['Blue draws space in.', 'Red pushes it out.', 'The two collapse into imaginary mass.', 'Steady.', 'Or keep holding for more power.'][s]; $('pose').innerHTML = ''; }
    $('hud').dataset.step = s; [...$('steps').children].forEach((li, i) => { li.className = i < Math.min(s, 3) ? 'done' : i === Math.min(s, 3) ? 'now' : ''; }); }
  $('fill').style.transform = `scaleX(${clamp(p).toFixed(3)})`; const out = s === STEP.RELEASE ? `Output ${Math.round(stage.output * 100)}%` : ''; if ($('out').textContent !== out) $('out').textContent = out;
  const now = performance.now(), idle = app.cam && p === 0 && now - app.since > 3500, none = !tracker.slots.some(h => h.seen); if (!idle || none) app.stuck = now; const tip = app.cam && !app.hold && stage.slipping ? 'Keep your hands up, or the energy fades.' : !app.cam || s >= STEP.RELEASE || now - app.since < 3500 ? '' : none ? 'No hands in view. Step back until your hands and shoulders fit, with light on your face.' : p === 0 && now - (app.stuck || now) > 2500 ? [`Lift your hand beside your head, palm to the camera, and hold it still.`, 'Lift one finger beside your head and hold it still.', 'Move your raised hands apart, then bring them together.', 'Open your hand, then fold your index and middle fingers.'][s] : '';
  if ($('lost').textContent !== tip) $('lost').textContent = tip; $('lost').hidden = !tip;
}

function toStage(cam) {
  app.run++; app.shots = 0; $('wait').hidden = true; cut.stop(); cut.prime(); hero.clear();   stopRec(true); app.clip = null; $('save').hidden = true; $('saved').textContent = ''; sound.hush();  app.cam = cam; stage.reset(); lastStep = -1; app.mode = 'stage'; app.since = performance.now(); app.hold = false; plate.eyePower = 0; show('hud'); $('skip').hidden = false; awake(true); if ($('rec').checked) startRec();
}
async function fire() {
  const run = ++app.run; app.shots = app.cam ? 5 : 0; app.shotBy = performance.now() + 1400;
  post.capture(); sound.hush(); cut.name = $('name').value.trim(); app.mode = 'hold'; show(null); $('skip').hidden = true;
  if (!cut.ready) { $('wait').hidden = false; try { await cut.load(); } catch { if (run !== app.run) return; toTitle(); $('msg').textContent = 'The finale could not be loaded. Check your connection and try again.'; return; } if (run !== app.run) return; $('wait').hidden = true; }
  $('skip').hidden = false; app.mode = 'cut'; cut.start(stage.output);
}
function toEnd() { app.mode = 'end'; show('end'); const r = app.rec; if (r) setTimeout(() => { if (app.rec === r) stopRec(); }, 2300); $('again').focus(); }
function toTitle() { app.run++; app.shots = 0; $('wait').hidden = true; cut.stop(); stopCam(); stopRec(true); sound.hush(); app.mode = 'title'; show('title'); awake(false); }
function stopCam() { app.video?.srcObject?.getTracks().forEach(t => t.stop()); app.video = null; plate.setVideo(null); plate.hasMask = false; $('live').hidden = true; }

$('go').onclick = async () => {
  sound.init(); const b = $('go'), say = t => { $('msg').textContent = t; }; b.disabled = $('nocam').disabled = true; say('Allow the camera when your browser asks.'); hero.cutout.prime();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
    const ms = await navigator.mediaDevices.getUserMedia({ video: { ...(app.eased || app.heavy ? size(1280, 720) : size(1920, 1080)), facingMode: 'user' }, audio: false });
    const v = document.createElement('video'); v.playsInline = v.muted = true; v.srcObject = ms; app.video = v; v.onresize = () => { if (app.video === v && v.videoWidth) { plate.setVideo(v); stage.fit(v.videoWidth / v.videoHeight); } }; await v.play(); $('live').hidden = false; const tuned = tuneCamera(v);
    if (!tracker.hand) await tracker.load(p => say(`Loading hand tracking, ${Math.round(p * 100)}%`));
    say('Getting your camera ready.'); await tuned; plate.setVideo(v); stage.fit(v.videoWidth / v.videoHeight || 16 / 9); say(''); toStage(true);
  } catch (e) {
    console.warn(e); stopCam();
    say(e.name === 'NotAllowedError' ? 'The camera is blocked here. Allow it in your browser, or try without a camera.' : e.name === 'NotFoundError' ? 'No camera was found. You can still try it without one.' : e.name === 'NotReadableError' ? 'Another app is using the camera. Close it and try again.' : 'Hand tracking could not start. Reload to retry, or try without a camera.');
  } finally { b.disabled = $('nocam').disabled = false; }
};
$('nocam').onclick = () => { sound.init(); $('msg').textContent = ''; toStage(false); };
$('again').onclick = () => { app.video?.play(); toStage(app.cam); }; $('replay').onclick = () => { stopRec(); app.mode = 'cut'; show(null); cut.start(stage.output); }; $('quit').onclick = $('home').onclick = toTitle;
$('skip').onclick = () => { if (app.mode === 'stage') { stage.output = 1; fire(); } else if (app.mode === 'cut') { cut.stop(); sound.hush(); toEnd(); stopRec(); } };
$('mute').onclick = e => { if (e.detail) $('mute').blur(); const m = sound.on; sound.mute(m); $('mute').textContent = m ? 'Sound off' : 'Sound on'; };
const calm = v => { stage.calm = cut.calm = v; store.set('calm', v); };
$('calm').checked = store.get('calm', matchMedia('(prefers-reduced-motion: reduce)').matches); calm($('calm').checked); $('calm').onchange = e => calm(e.target.checked);
$('name').value = store.get('name', ''); $('name').oninput = e => store.set('name', e.target.value);

const press = () => { if (app.mode === 'stage') { app.hold = true; } }, release = () => { if (!app.hold) return; app.hold = false; if (app.mode === 'stage' && stage.step === STEP.RELEASE && stage.h >= 1) { stage.fire(); fire(); } };
canvas.addEventListener('touchstart', e => e.preventDefault(), { passive: false }); canvas.addEventListener('pointerdown', press); addEventListener('pointerup', release); addEventListener('pointercancel', () => { app.hold = false; }); addEventListener('blur', () => { app.hold = false; }); canvas.addEventListener('contextmenu', e => e.preventDefault());
const typing = e => /INPUT|BUTTON|A/.test(e.target.tagName); addEventListener('keydown', e => { if (e.code === 'Space' && !typing(e)) { e.preventDefault(); if (!e.repeat) press(); } }); addEventListener('keyup', e => { if (e.code === 'Space') release(); });

function startRec() {
  app.clip = null; $('save').hidden = true; if (!window.MediaRecorder || !canvas.captureStream) return; const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) return;
  const s = canvas.captureStream(60); sound.tap?.stream.getAudioTracks().forEach(t => s.addTrack(t)); const parts = [], r = app.rec = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: matchMedia('(pointer:coarse)').matches ? 7e6 : 14e6 });
  r.ondataavailable = e => e.data.size && parts.push(e.data); r.onstop = () => { if (!app.rec || app.rec === r) $('recdot').hidden = true; if (r.drop) return; app.clip = new Blob(parts, { type }); app.ext = type.includes('mp4') ? 'mp4' : 'webm'; $('save').hidden = false; }; r.start(1000); $('recdot').hidden = false;
}
function stopRec(drop) { if (app.rec && app.rec.state !== 'inactive') { app.rec.drop = drop; app.rec.stop(); } app.rec = null; if (app.late) resize(); }
$('save').onclick = async () => {
  const filename = `hollow-purple.${app.ext}`, note = t => { $('saved').textContent = t; }, file = new File([app.clip], filename, { type: app.clip.type.split(';')[0] });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); note('Done.'); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(app.clip); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); note('Check your downloads.'); }
  catch { note('The video could not be saved here.'); }
};
let lamp = null;
const awake = async on => { try { if (on && !lamp) { lamp = await navigator.wakeLock?.request('screen') ?? null; lamp?.addEventListener('release', () => { lamp = null; }); } else if (!on) { await lamp?.release(); lamp = null; } } catch { lamp = null; } };

document.addEventListener('visibilitychange', () => { sound.pause(document.hidden); if (!document.hidden && app.mode !== 'title') awake(true); });
let last = performance.now();
const P = { key: '', ms: [], sum: 0, wait: 0, from: null, hold: false, quick: 0, top: 1, vain: 0, test: 0, low: .5, tried: false };
async function rate(v, secs) {
  if (!v.requestVideoFrameCallback) return 30; let a = null, b = null, on = true; const tick = (_, f) => { if (!on) return; b = f; a ||= f; v.requestVideoFrameCallback(tick); }; v.requestVideoFrameCallback(tick);
  await new Promise(r => setTimeout(r, secs * 1000)); on = false; return document.hidden || v.paused || !a || b.presentationTime - a.presentationTime < secs * 500 ? 0 : (b.presentedFrames - a.presentedFrames) * 1000 / (b.presentationTime - a.presentationTime);
}
const size = (w, h) => ({ width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 } });
async function easeCamera() { app.heavy = false; const t = app.video?.srcObject?.getVideoTracks?.()[0], s = t?.getSettings?.(); if (!t || app.eased || Math.min(s.width, s.height) <= 720) return; app.eased = true; try { await t.applyConstraints(size(1280, 720)); } catch {  } }
async function tuneCamera(v) {
  const t = v.srcObject?.getVideoTracks?.()[0], s = t?.getSettings?.(); if (!t || app.tuned || app.eased || Math.min(s?.width || 0, s?.height || 0) <= 720) return; await new Promise(r => setTimeout(r, 600)); const full = await rate(v, 1.5); if (!full || app.video !== v) return; app.tuned = true; if (full > 21) return;
  try { await t.applyConstraints(size(1280, 720)); await new Promise(r => setTimeout(r, 600)); const low = await rate(v, 1.5); if (app.video !== v) return; if (low < full * 1.25) await t.applyConstraints(size(1920, 1080)); else app.eased = true; } catch {  }
}
function pace(raw) {
  if (app.heavy && app.cam && app.mode === 'stage' && stage.step === STEP.BLUE && stage.b <= 0 && !tracker.slots.some(h => h.seen)) easeCamera();
  const key = app.mode === 'stage' ? `${app.run}.${stage.step}` : `${app.run}.cut`;
  if (key !== P.key) { if (key.split('.')[0] !== P.key.split('.')[0]) P.top = 1, P.vain = 0, P.tried = false; Object.assign(P, { key, ms: [], sum: 0, from: null, hold: P.vain > 1, quick: 0, test: 0, wait: app.mode === 'stage' && stage.step === STEP.BLUE ? 1.5 : .3 }); }
  if (P.wait > 0) { P.wait -= raw; return; }
  P.ms.push(raw * 1000); P.sum += raw; if (P.sum < .8 || P.ms.length < 7) return; const ms = P.ms.sort((a, b) => a - b)[P.ms.length >> 1], q = app.quality; P.ms = []; P.sum = 0; if (P.hold) return;
  if (P.test) { if (ms * .94 > P.test) detail(P.low); else P.vain = 2; P.test = 0; P.hold = true; return; }
  tracker.rest = ms > 22 ? 52 : 0; if (ms > 30 && q <= .55 && app.mode === 'stage' && !app.eased) app.heavy = true;
  if (ms > 24) {
    P.quick = 0; if (P.rose) { P.top = P.rose; P.rose = 0; }
    if (q > .55) { P.from ||= { ms, q }; detail(Math.max(.5, q * .8)); } else if (P.from && ms > P.from.ms * .94) { detail(P.from.q); P.hold = true; P.vain++; } else if (!P.from && !P.tried) { P.tried = true; P.test = ms; P.low = q; detail(.8); }
  } else {
    P.from = null; P.rose = 0; if (ms < 18 && q < P.top && ++P.quick >= 4) { P.quick = 0; P.rose = q; detail(Math.min(P.top, q / .8)); }
  }
}
function frame(now) {
  requestAnimationFrame(frame); if (app.paused) { last = now; return; } const raw = (now - last) / 1000; last = now; step(Math.min(app.mode === 'cut' ? .25 : .1, raw), now);
  if (raw < .25 && (app.mode === 'stage' || app.mode === 'cut')) pace(raw);
}
hero.hurry = () => app.mode !== 'stage';
const marks = () => ({ blue: tracker.slots[stage.blueHand], red: tracker.slots[stage.redHand] });
async function snap(name) {
  const run = app.run; try { if (hero.phase !== name || !hero.ring.length) { const f = await createImageBitmap(app.video); if (run !== app.run && !app.shots) return f.close(); hero.enter(name); hero.shoot(f, 1, tracker, marks()); } await hero.develop(name, tracker); } catch {  }
}
function step(dt, now) {
  app.t += dt; const live = app.cam && app.video && app.mode === 'stage';
  if (live) { const st = stage.step, ph = st === STEP.BLUE ? stage.b > .35 && stage.active && 'blue' : st === STEP.RED ? stage.r > .35 && stage.active && 'red' : st >= STEP.PREPARE && stage.pulse > .6 && 'purple', due = ph && now - (app.shot || 0) > 170, run = app.run; tracker.update(app.video, now, stage.map, due ? (f, e) => { if (run !== app.run && !app.shots) { f.close(); return; } app.shot = performance.now(); hero.enter(app.shots ? 'purple' : ph); hero.shoot(f, e, tracker, marks()); } : null); plate.update(app.t, tracker);  if (stage.step === STEP.RELEASE && stage.h > 1.05) hero.draft(tracker); }
  if (app.shots > 0 && app.video && app.mode !== 'stage' && app.mode !== 'title') {
    const run = app.run, done = () => { app.shots = 0; hero.develop('purple', tracker, hero.ready ? 4000 : 1000, () => app.mode !== 'cut' || cut.t < (hero.poses.red.ready ? CUT.merge : CUT.lunge)).catch(() => {}); app.video?.pause(); };
    if (now > app.shotBy) { if (hero.ring.length) done(); else { app.shotBy = Infinity; createImageBitmap(app.video).then(f => { if (run !== app.run) return f.close(); hero.enter('purple'); hero.shoot(f, 1, tracker, marks()); done(); }, () => { app.shots = 0; }); } }
    else if (now - app.shot > 90) tracker.update(app.video, now, stage.map, (f, e) => { if (run !== app.run || app.shots < 1) { f.close(); return; } app.shot = performance.now(); hero.enter('purple'); hero.shoot(f, e, tracker, marks()); if (--app.shots === 0) done(); });
    else tracker.expire(now);
  }
  if (app.mode === 'title') { if (cut.poster) cut.title(dt); }
  else if (app.mode === 'stage') {
    const sd = Math.min(dt, .05), was = stage.step; let ev = null; if (app.hold) stage.assist(sd); else if (app.cam) ev = stage.think(sd, tracker.slots); sound.charge(stage, app.cam ? stage.asp : 0);
    if (app.cam && was > stage.step) hero.forget(); if (app.cam && was < stage.step) { if (was === STEP.BLUE) snap('blue'); else if (was === STEP.RED) snap('red'); } if (app.cam) stage.draw(sd, tracker.slots, true, tracker.hasEyes ? tracker.eyes : null); else if (cut.plates) { stage.pulse += sd; stage.t += sd; cut.output = stage.output; cut.charge(sd, stage.b, stage.r, stage.m, stage.step >= STEP.PREPARE ? stage.h : 0); }
    hud(); if (ev === 'fire') fire();
  } else if (app.mode === 'cut') { if (!cut.update(dt)) toEnd(); } else if (app.mode === 'end') cut.apply(CUT.total, dt);
}
document.fonts?.load('40px "Dela Gothic One"', 'Hollow Purple蒼赫茈六眼').catch(() => {}); document.fonts?.load('700 20px "Zen Kaku Gothic New"').catch(() => {});
cut.load().then(() => setTimeout(() => { if (app.mode !== 'title') return; post.warm(); for (const o of [stage, cut, plate]) renderer.compile(o.scene, o.cam); renderer.compile(cut.over, cut.oc); for (const t of [...cut.plates, cut.after]) renderer.initTexture(t); }, 400)).catch(e => console.warn('Finale not loaded yet', e));
const clipUi = on => { $('clip').textContent = on ? 'Back to the original audio' : 'Use a different audio clip'; $('clipnote').textContent = on ? 'Your clip is loaded. The finale plays it from 0:06, or from the start if it is short.' : ''; };
$('clip').onclick = async () => { sound.init(); if (sound.own) { await sound.setClip(null); await forget('clip'); clipUi(false); } else $('file').click(); };
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const b = await f.arrayBuffer(); await sound.setClip(b.slice(0)); clipUi(true); await keep('clip', b); } catch { $('clipnote').textContent = 'That file could not be read as audio.'; } };
recall('clip').then(b => { if (b) { sound.raw.clip = Promise.resolve(b); sound.own = true; clipUi(true); } });
show('title'); requestAnimationFrame(frame);
window.hp = { app, stage, cut, hero, tracker, plate, post, sound, step, fire, toStage, seek: (t, dt) => cut.seek(t, dt) };
