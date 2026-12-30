import { carve } from './carve.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Cutout {
  constructor() { this.id = 0; this.jobs = new Map(); this.tail = Promise.resolve(); this.warm = false; }
  prime() {
    if (this.w || this.dead) return;
    try {
      if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw new Error('No worker canvas');
      this.w = new Worker(new URL('./cutout-worker.js', import.meta.url)); this.w.onerror = () => this.fail(); this.w.postMessage({ id: 0 });
      this.w.onmessage = ({ data }) => { if (data.warm) { this.warm = true; return; } const r = this.jobs.get(data.id); this.jobs.delete(data.id); if (data.error) console.warn('Cut-out worker', data.error); r?.(data.out || null); };
    } catch { this.fail(); }
  }
  fail() { this.dead = this.warm = true; this.w?.terminate(); this.w = null; this.jobs.forEach(r => r(null)); this.jobs.clear(); }
  carve(canvas, info, ask) { const job = this.tail.then(() => this.run(canvas, info, ask)); this.tail = job.catch(() => {}); return job; }
  async run(canvas, info, { wanted, covered, hurry }) {
    this.prime(); for (let i = 0; i < 100 && !this.warm && wanted() && !hurry(); i++) await sleep(100);
    if (!wanted()) return null; let out = null;
    if (this.w) {
      const frame = await createImageBitmap(canvas), id = ++this.id;
      out = await new Promise(done => { this.jobs.set(id, done); setTimeout(() => { if (this.jobs.delete(id)) done(null); }, (info.budget ?? 4000) + 2500); if (this.w) this.w.postMessage({ id, frame, info }, [frame]); else done(null); });
    }
    return out || (covered() || !wanted() ? null : carve(canvas, canvas.width, canvas.height, info, null));
  }
}
