/* Tal till text lokalt: Whisper / KB-Whisper speech recognition in a Web Worker (../_kit/ai.js). Audio never leaves the device. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Tal till text lokalt", h: "Tal till text lokalt", back: "← Alla sidor", h1: "Tal till text, helt lokalt",
    lead: "Den här sidan gör om tal till text med AI-modellen Whisper direkt i din webbläsare. Ljudet skickas aldrig någonstans. Bara själva modellen laddas ner första gången, och sedan sparas den i webbläsaren.",
    modelL: "Modell", langL: "Språk", sv: "svenska", en: "engelska", auto: "gissa själv", rec: "Spela in", stop: "Stoppa och tolka", file: "Välj ljudfil",
    outH: "Text", empty: "Inget ännu. Spela in något eller välj en ljudfil.",
    m: { kb: "KB-Whisper tiny – bäst på svenska (120 MB)", tiny: "Whisper tiny – flerspråkig, snabbast (41 MB)", base: "Whisper base – flerspråkig, bättre (77 MB)" },
    loading: "Laddar modellen …", dl: "Laddar ner modellen: {p} av {t} MB", ready: "Modellen är klar.", listening: "Spelar in … tryck igen när du är klar.", thinking: "Tolkar {s} sekunder ljud …",
    done: "Klart: {s} sekunder ljud tolkades på {t} sekunder.", noMic: "Kunde inte starta mikrofonen. Har sidan fått tillåtelse?", err: "Något gick fel: {e}", noSound: "Hittade inget tal i ljudet.",
    meta: "{m} · {s} s ljud · {t} s", unsupported: "Webbläsaren saknar stöd för inspelning eller Web Workers.",
    howH: "Så fungerar det", how1: "Whisper är en öppen AI-modell från OpenAI. KB-Whisper är samma modell vidaretränad på svenska av Kungliga biblioteket (KBLab) och blir mycket bättre på svenska. Modellerna körs med transformers.js och WebAssembly i en separat tråd, så sidan fryser inte.",
    how2: "Första gången laddas modellen ner från Hugging Face (41–120 MB) och körmotorn från jsdelivr (21 MB). Sedan finns allt i webbläsarens cache. Mikrofonljudet och dina filer lämnar aldrig datorn.",
    how3: "De små modellerna är snabba men gör fler fel än stora tjänster i molnet, särskilt med brus, dialekter och korta ord." },
  en: { title: "Local speech to text", h: "Local speech to text", back: "← All sites", h1: "Speech to text, fully local",
    lead: "This page turns speech into text with the Whisper AI model right in your browser. The audio is never sent anywhere. Only the model itself is downloaded the first time, and then it is kept in the browser.",
    modelL: "Model", langL: "Language", sv: "Swedish", en: "English", auto: "detect", rec: "Record", stop: "Stop and transcribe", file: "Pick an audio file",
    outH: "Text", empty: "Nothing yet. Record something or pick an audio file.",
    m: { kb: "KB-Whisper tiny – best at Swedish (120 MB)", tiny: "Whisper tiny – multilingual, fastest (41 MB)", base: "Whisper base – multilingual, better (77 MB)" },
    loading: "Loading the model …", dl: "Downloading the model: {p} of {t} MB", ready: "The model is ready.", listening: "Recording … press again when you are done.", thinking: "Transcribing {s} seconds of audio …",
    done: "Done: {s} seconds of audio transcribed in {t} seconds.", noMic: "Could not start the microphone. Has the page been allowed to use it?", err: "Something went wrong: {e}", noSound: "Found no speech in the audio.",
    meta: "{m} · {s} s audio · {t} s", unsupported: "The browser lacks support for recording or Web Workers.",
    howH: "How it works", how1: "Whisper is an open AI model from OpenAI. KB-Whisper is the same model trained further on Swedish by the National Library of Sweden (KBLab) and is much better at Swedish. The models run with transformers.js and WebAssembly in a separate thread, so the page does not freeze.",
    how2: "The first time, the model is downloaded from Hugging Face (41–120 MB) and the runtime from jsdelivr (21 MB). After that everything is in the browser cache. Microphone audio and your files never leave the computer.",
    how3: "The small models are fast but make more mistakes than large cloud services, especially with noise, dialects and short words." }
};
const MODELS = { kb: "KBLab/kb-whisper-tiny", tiny: "Xenova/whisper-tiny", base: "Xenova/whisper-base" };
let ai = null, rec = null, busy = false, meterIv = 0;
const getAi = async () => ai || (ai = await import("../_kit/ai.js"));
const nf = (n, d = 1) => new Intl.NumberFormat(KIT.lang === "sv" ? "sv-SE" : "en-GB", { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
const status = (k, v, bad) => { $("#status").textContent = k ? t(k, v) : ""; $("#status").className = "status small" + (bad ? " bad" : ""); };

async function transcribe(f32) {
  const a = await getAi(), key = $("#model").value, lang = $("#lang").value;
  const secs = f32.length / 16000;
  const off = a.progressTracker(p => {
    if (!p) return;
    $("#prog").hidden = p.ratio >= 1; $("#pfill").style.width = (p.ratio * 100).toFixed(1) + "%";
    $("#ptext").textContent = t("dl", { p: nf(p.loaded / 1e6, 0), t: nf(p.total / 1e6, 0) });
  });
  busy = true; $("#rec").disabled = true;
  try {
    status("loading");
    await a.preload("automatic-speech-recognition", MODELS[key]);
    $("#prog").hidden = true;
    status("thinking", { s: nf(secs) });
    const t0 = performance.now();
    const out = await a.run("automatic-speech-recognition", MODELS[key], f32, lang ? { language: lang, task: "transcribe" } : { task: "transcribe" }, [f32.buffer]);
    const took = (performance.now() - t0) / 1000, text = (out.text || "").trim();
    if (!text) { status("noSound"); return; }
    status("done", { s: nf(secs), t: nf(took) });
    $("#empty").hidden = true;
    const li = document.createElement("li");
    li.innerHTML = `<p class="txt"></p><p class="muted small">${E(t("meta", { m: $("#model").selectedOptions[0].textContent.split(" – ")[0], s: nf(secs), t: nf(took) }))}</p>`;
    li.querySelector(".txt").textContent = text;
    $("#results").prepend(li);
  } catch (e) { status("err", { e: e.message }, true); }
  finally { off(); busy = false; $("#rec").disabled = false; }
}
$("#rec").addEventListener("click", async () => {
  if (busy) return;
  const a = await getAi();
  if (rec) {
    const r = rec; rec = null; clearInterval(meterIv); $("#lvl").style.width = "0";
    $("#rec").classList.remove("on"); $("#recL").textContent = t("rec");
    const blob = await r.stop();
    try { await transcribe(await a.toMono16k(blob)); } catch (e) { status("err", { e: e.message }, true); }
    return;
  }
  try {
    a.preload("automatic-speech-recognition", MODELS[$("#model").value]).catch(() => {});
    rec = await a.startRecording();
  } catch (e) { status("noMic", null, true); return; }
  $("#rec").classList.add("on"); $("#recL").textContent = t("stop"); status("listening");
  const ac = new AudioContext(), an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(rec.stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  meterIv = setInterval(() => { if (!rec) { ac.close(); clearInterval(meterIv); return; } an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; $("#lvl").style.width = Math.min(100, Math.sqrt(s / buf.length) * 900) + "%"; }, 80);
});
$("#file").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f || busy) return;
  const a = await getAi();
  try { await transcribe(await a.toMono16k(f)); } catch (err) { status("err", { e: err.message }, true); }
  e.target.value = "";
});
function fill() {
  const m = t("m"), v = $("#model").value || (KIT.lang === "sv" ? "kb" : "tiny");
  $("#model").innerHTML = Object.keys(MODELS).map(k => `<option value="${k}">${E(m[k])}</option>`).join(""); $("#model").value = v;
}
$("#model").addEventListener("change", () => { if ($("#model").value === "kb") $("#lang").value = "swedish"; });
KIT.i18n(D, () => { fill(); if (!rec) $("#recL").textContent = t("rec"); });
if (!(navigator.mediaDevices && window.MediaRecorder && window.Worker)) { $("#rec").disabled = true; status("unsupported", null, true); }
if (KIT.lang === "en") $("#lang").value = "english";
