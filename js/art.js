import * as THREE from 'three';
import { clamp, seeded } from './util.js';

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
export const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
const poly = (g, pts, fill) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } };
function limb(g, x1, y1, r1, x2, y2, r2, fill) {
  const a = Math.atan2(y2 - y1, x2 - x1), d = Math.hypot(x2 - x1, y2 - y1), b = Math.acos(clamp((r1 - r2) / d, -1, 1));
  g.beginPath(); g.arc(x1, y1, r1, a + b, a - b + Math.PI * 2); g.arc(x2, y2, r2, a - b, a + b); g.closePath(); g.fillStyle = fill; g.fill();
}

export function standIn() {
  const [c, g] = canvas(1200, 1500), X = 600;
  const coat = '#1a2036', coatHi = '#2b3454', coatLo = '#0e1220', skin = '#c9b3a6', skinLo = '#8d7a78', hair = '#3a4468', hairLo = '#20273f', line = '#070912';
  g.lineJoin = 'round';
  g.fillStyle = hairLo; g.beginPath(); g.moveTo(585, 215); g.bezierCurveTo(480, 235, 420, 330, 300, 330); g.bezierCurveTo(350, 350, 380, 352, 410, 345); g.bezierCurveTo(350, 400, 290, 410, 240, 400);
  g.bezierCurveTo(330, 450, 470, 420, 560, 320); g.closePath(); g.fill();
  poly(g, [[520, 720], [360, 1120], [250, 1330], [330, 1310], [345, 1375], [430, 1290], [470, 1350], [560, 1000]], coatLo);
  poly(g, [[680, 720], [860, 1080], [985, 1290], [895, 1275], [890, 1350], [790, 1270], [745, 1340], [640, 1000]], coatLo);
  limb(g, 560, 780, 62, 520, 1110, 44, '#141929'); limb(g, 520, 1110, 44, 500, 1400, 34, '#141929');
  limb(g, 645, 780, 62, 700, 1110, 44, '#10141f'); limb(g, 700, 1110, 44, 735, 1400, 34, '#10141f');
  poly(g, [[462, 1370], [540, 1370], [545, 1470], [420, 1472], [430, 1445]], '#0a0d16'); poly(g, [[700, 1370], [775, 1370], [812, 1445], [822, 1472], [698, 1470]], '#0a0d16');
  limb(g, 470, 400, 58, 330, 560, 44, coat); limb(g, 330, 560, 46, 190, 505, 40, coatHi);
  limb(g, 730, 400, 58, 870, 560, 44, coatLo); limb(g, 870, 560, 46, 1010, 505, 40, coat);
  for (const s of [-1, 1]) {
    const hx = X + s * 445, hy = 478; limb(g, X + s * 412, 497, 25, hx, hy, 24, skinLo); limb(g, hx, hy, 24, hx + s * 26, hy - 14, 18, skin);
    [[34, -66], [18, -76], [0, -78], [-17, -66]].forEach(([dx, dy], i) => limb(g, hx + s * (16 - i * 8), hy - 14, 9, hx + s * dx, hy + dy, 6, i % 2 ? skin : skinLo));
    limb(g, hx - s * 12, hy + 2, 9, hx - s * 38, hy - 30, 7, skin);
  }
  poly(g, [[478, 350], [722, 350], [752, 430], [690, 660], [705, 860], [495, 860], [510, 660], [448, 430]], coat);
  poly(g, [[600, 350], [722, 350], [752, 430], [690, 660], [705, 860], [610, 860]], coatLo);
  poly(g, [[478, 350], [448, 430], [500, 620], [520, 470]], coatHi);
  poly(g, [[495, 690], [705, 690], [698, 742], [502, 742]], '#30395e');
  poly(g, [[535, 735], [585, 735], [560, 985], [508, 1010]], '#3b4674');
  poly(g, [[590, 380], [612, 380], [622, 690], [600, 690]], '#3b4674');
  g.strokeStyle = line; g.lineWidth = 5; g.beginPath(); g.moveTo(606, 430); g.lineTo(612, 690); g.stroke();
  limb(g, 600, 330, 40, 600, 280, 38, skinLo);
  g.fillStyle = skin; g.beginPath(); g.moveTo(532, 170); g.bezierCurveTo(530, 250, 560, 305, 600, 322); g.bezierCurveTo(640, 305, 670, 250, 668, 170); g.closePath(); g.fill();
  g.fillStyle = skinLo; g.beginPath(); g.moveTo(612, 170); g.bezierCurveTo(622, 250, 612, 300, 600, 322); g.bezierCurveTo(640, 305, 670, 250, 668, 170); g.closePath(); g.fill();
  poly(g, [[500, 300], [560, 262], [600, 318], [588, 400], [505, 392]], coatHi); poly(g, [[700, 300], [640, 262], [600, 318], [612, 400], [695, 392]], coat);
  for (const s of [-1, 1]) { poly(g, [[X + s * 12, 236], [X + s * 50, 220], [X + s * 46, 238], [X + s * 18, 243]], '#eaf6ff'); poly(g, [[X + s * 22, 230], [X + s * 38, 224], [X + s * 37, 239], [X + s * 23, 241]], '#4fb4ff'); poly(g, [[X + s * 8, 226], [X + s * 54, 206], [X + s * 54, 213], [X + s * 10, 233]], line); }
  poly(g, [[520, 235], [508, 150], [545, 92], [610, 70], [668, 98], [694, 160], [682, 240], [664, 190], [652, 214], [634, 160], [612, 212], [596, 150], [574, 214], [556, 168], [540, 226]], hair);
  poly(g, [[610, 70], [668, 98], [694, 160], [682, 240], [664, 190], [652, 214], [634, 160], [640, 110]], hairLo);
  poly(g, [[545, 92], [530, 60], [580, 78]], hair); poly(g, [[610, 74], [640, 44], [660, 96]], hairLo);
  return { canvas: c, eyesArt: eyesArt() };
}

function eyesArt() {
  const [c, g] = canvas(1800, 560);
  g.fillStyle = '#b9a49c'; g.fillRect(0, 0, 1800, 560);
  poly(g, [[900, 0], [1800, 0], [1800, 560], [960, 560], [930, 380], [980, 300]], '#8f7c7e');
  poly(g, [[0, 420], [500, 560], [0, 560]], '#8f7c7e');
  g.fillStyle = '#6d5d66'; poly(g, [[890, 330], [935, 390], [925, 470], [870, 480]], '#7b6970');
  for (const s of [-1, 1]) {
    const x = v => 900 + s * v;
    const eye = () => { g.beginPath(); g.moveTo(x(170), 318); g.bezierCurveTo(x(260), 215, x(430), 175, x(610), 205); g.bezierCurveTo(x(585), 300, x(480), 372, x(330), 372); g.bezierCurveTo(x(255), 370, x(205), 350, x(170), 318); g.closePath(); };
    eye(); g.fillStyle = '#eef7ff'; g.fill(); g.save(); eye(); g.clip();
    const cx = x(395), cy = 278, gr = g.createRadialGradient(cx, cy, 8, cx, cy, 112);
    gr.addColorStop(0, '#f4fcff'); gr.addColorStop(.28, '#8fdcff'); gr.addColorStop(.62, '#2a86ff'); gr.addColorStop(1, '#0b2a8a');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, 112, 0, 7); g.fill();
    g.strokeStyle = 'rgba(235,250,255,.75)'; g.lineWidth = 4;
    for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, r = i % 3 ? 62 : 98; g.beginPath(); g.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke(); }
    g.beginPath(); for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 + .5; g.lineTo(cx + Math.cos(a) * 62, cy + Math.sin(a) * 62); } g.stroke();
    g.fillStyle = '#06122e'; g.beginPath(); g.arc(cx, cy, 24, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(cx - 38, cy - 40, 20, 0, 7); g.fill();
    g.fillStyle = 'rgba(20,30,70,.45)'; g.fillRect(0, 0, 1800, 236); g.restore();
    g.fillStyle = '#0a0d18'; g.beginPath(); g.moveTo(x(140), 330); g.bezierCurveTo(x(250), 195, x(430), 145, x(660), 170); g.lineTo(x(700), 128); g.lineTo(x(668), 208); g.bezierCurveTo(x(440), 190, x(270), 235, x(170), 324); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(x(120), 208); g.bezierCurveTo(x(260), 108, x(470), 52, x(720), 62); g.bezierCurveTo(x(480), 92, x(280), 146, x(132), 236); g.closePath(); g.fill();
    g.lineWidth = 5; g.strokeStyle = '#4a3b49'; g.beginPath(); g.moveTo(x(300), 384); g.quadraticCurveTo(x(420), 392, x(520), 350); g.stroke();
  }
  const r = seeded(8); g.fillStyle = '#2b3354';
  for (let i = 0; i < 15; i++) { const x = i * 130 - 40 + r() * 60, w = 46 + r() * 60, h = i === 7 ? 390 : 90 + r() * 170; poly(g, [[x, -10], [x + w, -10], [x + w * .55 + (x - 900) * .05, h]], i % 3 ? '#2b3354' : '#46517e'); }
  return c;
}

export function colossus() {
  const [c, g] = canvas(1100, 1100), K = v => `rgb(${v},0,0)`;
  const r = seeded(21);
  for (let i = 0; i < 26; i++) { const t = i / 25, x = 240 + t * 620, y = 430 - Math.sin(t * Math.PI) * 190; const l = 70 + r() * 110; poly(g, [[x - 24, y + 50], [x + 24, y + 50], [x + (t - .5) * 150, y - l]], K(18 + r() * 20)); }
  limb(g, 270, 470, 120, 150, 760, 74, K(46)); limb(g, 150, 760, 78, 205, 1040, 60, K(60)); limb(g, 830, 470, 120, 960, 740, 74, K(30)); limb(g, 960, 740, 78, 900, 1040, 60, K(38));
  for (const [x, s] of [[205, 1], [900, -1]]) for (let i = 0; i < 4; i++) poly(g, [[x - 60 + i * 36, 1040], [x - 28 + i * 36, 1040], [x - 40 + i * 36 + s * 20, 1100]], K(70));
  poly(g, [[250, 370], [400, 290], [700, 290], [850, 370], [880, 560], [770, 800], [800, 1100], [300, 1100], [330, 800], [220, 560]], K(34));
  poly(g, [[300, 420], [520, 400], [540, 560], [380, 620]], K(70)); poly(g, [[800, 420], [580, 400], [560, 560], [720, 620]], K(52));
  for (let i = 0; i < 4; i++) { poly(g, [[420, 650 + i * 74], [540, 634 + i * 74], [540, 684 + i * 74], [440, 700 + i * 74]], K(58)); poly(g, [[680, 650 + i * 74], [560, 634 + i * 74], [560, 684 + i * 74], [660, 700 + i * 74]], K(44)); }
  limb(g, 550, 330, 80, 550, 270, 74, K(40)); poly(g, [[470, 210], [550, 160], [630, 210], [622, 310], [550, 385], [478, 310]], K(56)); poly(g, [[550, 160], [630, 210], [622, 310], [550, 385]], K(38));
  for (const s of [-1, 1]) { g.fillStyle = K(76); g.beginPath(); g.moveTo(550 + s * 60, 215); g.bezierCurveTo(550 + s * 200, 200, 550 + s * 250, 90, 550 + s * 190, 10); g.bezierCurveTo(550 + s * 190, 90, 550 + s * 130, 140, 550 + s * 30, 168); g.closePath(); g.fill(); }
  g.globalCompositeOperation = 'lighter';
  for (const s of [-1, 1]) { poly(g, [[550 + s * 14, 272], [550 + s * 60, 240], [550 + s * 56, 266], [550 + s * 22, 286]], 'rgb(0,0,255)'); poly(g, [[550 + s * 20, 292], [550 + s * 46, 284], [550 + s * 36, 300]], 'rgb(0,0,190)'); }
  g.strokeStyle = 'rgb(0,255,0)'; g.lineCap = 'round';
  g.globalCompositeOperation = 'source-atop';
  const crack = (x, y, a, l, w) => { if (l < 14) return; const nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; g.lineWidth = w; g.strokeStyle = `rgb(40,${120 + r() * 135 | 0},0)`; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); crack(nx, ny, a + (r() - .5) * 1.3, l * .86, w * .86); if (r() < .55) crack(nx, ny, a + (r() < .5 ? 1 : -1) * (.6 + r()), l * .62, w * .7); };
  for (let i = 0; i < 9; i++) crack(550 + r() * 30, 560 + r() * 30, i / 9 * 6.28 + r() * .4, 62, 6);
  return c;
}
