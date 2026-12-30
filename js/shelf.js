const open = () => new Promise((ok, no) => { const r = indexedDB.open('hollow-purple', 1); r.onupgradeneeded = () => r.result.createObjectStore('shelf'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { try { const db = await open(); return await new Promise((ok, no) => { const q = f(db.transaction('shelf', mode).objectStore('shelf')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } catch (e) { console.warn('Nothing can be remembered in this browser', e); return null; } };
export const keep = (k, v) => run('readwrite', s => s.put(v, k));
export const recall = k => run('readonly', s => s.get(k));
export const forget = k => run('readwrite', s => s.delete(k));
