let engine;
self.onmessage = async ({ data: { id, kind, frame, now, aspect, judge } }) => {
  const send = (m, move = []) => self.postMessage({ id, ...m }, move);
  try {
    if (kind === 'load') { if (!new OffscreenCanvas(1, 1).getContext('webgl2')) throw new Error('No worker WebGL'); const { Engine } = await import(new URL('./engine.js', self.location.href).href); engine = new Engine(); await engine.load(p => self.postMessage({ progress: p })); send({ out: { delegate: engine.delegate } }); await engine.loadPose(); return; }
    const out = engine[kind](frame, now, aspect, judge); frame.close(); send({ out }, out.mask ? [out.mask.data.buffer] : []);
  } catch (e) { frame?.close(); send({ error: String(e) }); }
};
