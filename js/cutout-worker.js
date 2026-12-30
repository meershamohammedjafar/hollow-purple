const N = 512, base = new URL('../', self.location.href).href; let kit, tools, ready = false, broken = false;
const load = () => kit ||= (async () => {
  const lib = await import(base + 'vendor/litert/core.js'); self.Module = { locateFile: f => base + 'vendor/litert/' + f };
  await lib.loadLiteRt(base + 'vendor/litert/litert_wasm_internal.js'); const model = await lib.loadAndCompile(base + 'models/touch.tflite', { accelerator: 'wasm' }), hair = await lib.loadAndCompile(base + 'models/hair.tflite', { accelerator: 'wasm' }).catch(e => { console.warn('Hair detail unavailable', e); return null; }); return { lib, model, hair };
})();
async function trace(rgba, points) {
  const { lib, model } = await load(), x = new Float32Array(N * N * 4); for (let i = 0; i < x.length; i += 4) { x[i] = rgba[i] / 255; x[i + 1] = rgba[i + 1] / 255; x[i + 2] = rgba[i + 2] / 255; }
  for (const [u, v] of points) { const cx = u * N, cy = v * N; for (let j = Math.max(0, Math.floor(cy - 4)); j <= Math.min(N - 1, cy + 4); j++) for (let i = Math.max(0, Math.floor(cx - 4)); i <= Math.min(N - 1, cx + 4); i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= 17) x[(j * N + i) * 4 + 3] = 1; }
  const t = new lib.Tensor(x, [1, N, N, 4]), out = await model.run(t), mask = Float32Array.from(out[0].toTypedArray()); t.delete(); out.forEach(o => o.delete()); return mask;
}
async function strands(rgba) {
  const { lib, hair } = await load(); if (!hair) return null; const x = new Float32Array(N * N * 4); for (let i = 0; i < x.length; i += 4) { x[i] = rgba[i] / 255; x[i + 1] = rgba[i + 1] / 255; x[i + 2] = rgba[i + 2] / 255; }
  const t = new lib.Tensor(x, [1, N, N, 4]), out = await hair.run(t), o = out[0].toTypedArray(), mask = new Float32Array(N * N); for (let i = 0; i < mask.length; i++) mask[i] = 1 / (1 + Math.exp(o[i * 2] - o[i * 2 + 1])); t.delete(); out.forEach(q => q.delete()); return mask;
}
self.onmessage = async ({ data: { id, frame, info } }) => {
  try {
    tools ||= await import(base + 'js/carve.js');
    if (!frame) { await load().catch(e => { broken = true; console.warn('Fine cut-out unavailable', e); }); if (!broken) { await trace(new Uint8ClampedArray(N * N * 4), [[.5, .5]]); ready = true; } self.postMessage({ warm: true }); return; }
    const out = await tools.carve(frame, frame.width, frame.height, info, ready ? trace : null, strands); frame.close(); self.postMessage({ id, out }, [out.M.buffer, out.S.buffer]);
  } catch (e) { frame?.close(); self.postMessage({ id, error: String(e) }); }
};
