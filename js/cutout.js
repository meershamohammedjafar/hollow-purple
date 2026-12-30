import { carve } from './carve.js';

export class Cutout {
  constructor() { this.id = 0; this.jobs = new Map(); }
  prime() {
    if (this.w || this.dead) return;
    try {
      if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw new Error('No worker canvas');
      this.w = new Worker(new URL('./cutout-worker.js', import.meta.url)); this.w.onmessage = ({ data }) => { const r = this.jobs.get(data.id); this.jobs.delete(data.id); if (data.error) console.warn('Cut-out worker', data.error); r?.(data.out || null); }; this.w.onerror = () => this.fail(); this.w.postMessage({ id: 0 });
    } catch { this.fail(); }
  }
  fail() { this.dead = true; this.w?.terminate(); this.w = null; this.jobs.forEach(r => r(null)); this.jobs.clear(); }
  async carve(canvas, info) {
    this.prime(); let out = null;
    if (this.w) {
      const frame = await createImageBitmap(canvas), id = ++this.id;
      out = await new Promise(done => { this.jobs.set(id, done); setTimeout(() => { if (this.jobs.delete(id)) done(null); }, (info.budget ?? 4000) + 1500); if (this.w) this.w.postMessage({ id, frame, info }, [frame]); else done(null); });
    }
    return out || carve(canvas, canvas.width, canvas.height, info, null);
  }
}
