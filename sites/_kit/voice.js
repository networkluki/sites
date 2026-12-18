/* Local speech recognition for the site (Whisper in a Web Worker, see ai.js). The audio never leaves the device;
   only the model is downloaded once from huggingface.co and cached by the browser.
     const v = await import("../_kit/voice.js");
     const job = v.listen({ lang: "sv", onState: (state, info) => ... });   // states: loading, listening, thinking
     job.stop();                     // optional: stop recording early
     const text = await job.promise; */
import * as ai from "./ai.js";
export const MODELS = { sv: { id: "KBLab/kb-whisper-tiny", mb: 120, language: "swedish" }, en: { id: "Xenova/whisper-tiny", mb: 41, language: "english" } };
const KEY = "kit-local-asr";
export function hasConsent(lang) { try { return !!JSON.parse(localStorage.getItem(KEY) || "{}")[lang]; } catch (e) { return false; } }
export function giveConsent(lang) { try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); o[lang] = true; localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }
export const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && window.Worker);
export function listen({ lang = "sv", model, onState = () => {}, maxMs = 12000, silenceMs = 1300 } = {}) {
  const m = model || MODELS[lang] || MODELS.sv;
  let stopFlag = false;
  const promise = (async () => {
    const off = ai.progressTracker(p => { if (p && p.ratio < 1) onState("loading", p); });
    try {
      onState("loading", null);
      await ai.preload("automatic-speech-recognition", m.id);
      off();
      const rec = await ai.startRecording();
      onState("listening", null);
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser();
      an.fftSize = 2048; ac.createMediaStreamSource(rec.stream).connect(an);
      const buf = new Float32Array(an.fftSize), t0 = performance.now();
      let spoke = false, quiet = t0;
      await new Promise(res => {
        const iv = setInterval(() => {
          an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
          const rms = Math.sqrt(s / buf.length), now = performance.now();
          if (rms > 0.015) { spoke = true; quiet = now; }
          onState("listening", { level: Math.min(1, rms * 12), spoke });
          if (stopFlag || (spoke && now - quiet > silenceMs) || now - t0 > maxMs) { clearInterval(iv); res(); }
        }, 80);
      });
      ac.close();
      const blob = await rec.stop();
      onState("thinking", null);
      const f32 = await ai.toMono16k(blob);
      const out = await ai.run("automatic-speech-recognition", m.id, f32, { language: m.language, task: "transcribe" });
      return (out.text || "").replace(/\s+/g, " ").trim();
    } finally { off(); }
  })();
  return { promise, stop: () => { stopFlag = true; } };
}
