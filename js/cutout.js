const N = 512;
export class Cutout {
  constructor() { this.id = 0; this.jobs = new Map(); this.c = document.createElement('canvas'); this.c.width = this.c.height = N; this.g = this.c.getContext('2d', { willReadFrequently: true }); }
  prime() {
    if (this.w || this.dead) return;
    try { this.w = new Worker(new URL('./cutout-worker.js', import.meta.url)); this.w.onmessage = ({ data }) => { const r = this.jobs.get(data.id); this.jobs.delete(data.id); if (data.error) console.warn('Fine cut-out unavailable', data.error); r?.(data.mask || null); }; this.w.onerror = () => this.fail(); this.w.postMessage({ id: 0 }); }
    catch { this.fail(); }
  }
  fail() { this.dead = true; this.w?.terminate(); this.w = null; this.jobs.forEach(r => r(null)); this.jobs.clear(); }
  mask(canvas, points) {
    this.prime(); if (!this.w) return Promise.resolve(null);
    this.g.drawImage(canvas, 0, 0, N, N); const rgba = this.g.getImageData(0, 0, N, N).data, id = ++this.id;
    return new Promise(done => { this.jobs.set(id, done); setTimeout(() => { if (this.jobs.delete(id)) done(null); }, 2200); this.w.postMessage({ id, rgba, points }, [rgba.buffer]); });
  }
}
