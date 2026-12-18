/* Client for the shared AI worker (_kit/ai-worker.js). Usage (from any page, also classic scripts via import()):
     const ai = await import("../_kit/ai.js");
     ai.onProgress(p => ...);                       // download progress of model files
     const r = await ai.run("tokenizer", "Xenova/gpt-4o", "Hej!");
     const f32 = await ai.toMono16k(blob);           // audio Blob -> Float32Array at 16 kHz
     const t = await ai.run("automatic-speech-recognition", "Xenova/whisper-tiny", f32, { language: "swedish" });
   Nothing is sent anywhere except the model downloads from huggingface.co. */
let worker = null, seq = 0;
const waiting = new Map(), listeners = new Set();
function w() {
  if (worker) return worker;
  worker = new Worker(new URL("./ai-worker.js", import.meta.url), { type: "module" });
  worker.onmessage = e => {
    const m = e.data;
    if (m.type === "progress") { listeners.forEach(f => { try { f(m); } catch (err) {} }); return; }
    const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id);
    m.type === "error" ? p.reject(new Error(m.message)) : p.resolve(m.out);
  };
  worker.onerror = e => { waiting.forEach(p => p.reject(new Error(e.message || "worker error"))); waiting.clear(); worker = null; };
  return worker;
}
export function onProgress(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function run(kind, model, input, options = {}, transfer = []) {
  return new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); w().postMessage({ id, kind, model, input, options }, transfer); });
}
export function preload(task, model) { return run("preload", model, null, { task }); }
export async function toMono16k(blob) {
  const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
  try {
    const buf = await ac.decodeAudioData(await blob.arrayBuffer());
    if (buf.numberOfChannels === 1) return buf.getChannelData(0).slice();
    const a = buf.getChannelData(0), b = buf.getChannelData(1), out = new Float32Array(a.length);
    for (let i = 0; i < a.length; i++) out[i] = (a[i] + b[i]) / 2;
    return out;
  } finally { ac.close(); }
}
/* Simple microphone recorder: const r = await startRecording(); ... const blob = await r.stop(); */
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
  const rec = new MediaRecorder(stream), chunks = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  rec.start();
  return {
    stream,
    stop: () => new Promise(res => { rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); res(new Blob(chunks, { type: rec.mimeType || "audio/webm" })); }; rec.stop(); })
  };
}
/* Total download progress across files of one model, 0..1 (null when nothing is downloading). */
export function progressTracker(cb) {
  const files = new Map();
  return onProgress(p => {
    if (p.status === "progress" && p.total) files.set(p.key + p.file, [p.loaded, p.total]);
    if (p.status === "done" && files.has(p.key + p.file)) { const [, tot] = files.get(p.key + p.file); files.set(p.key + p.file, [tot, tot]); }
    let l = 0, t = 0; files.forEach(([a, b]) => { l += a; t += b; });
    cb(t ? { loaded: l, total: t, ratio: l / t, status: p.status, file: p.file } : null);
  });
}
