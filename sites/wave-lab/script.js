const $ = s => document.querySelector(s), E = KIT.esc;
const D = {
  sv:{title:"Våglabbet",h:"Våglabbet",back:"← Alla sidor",tabs:["〰️ Interferens","🚑 Dopplereffekt","🎤 Spektrum"],
    freq:"Frekvens",sep:"Avstånd mellan källorna",phase:"Fasskillnad",speed:"Källans fart (andel av ljudets fart)",play:"▶ Spela ljud",stop:"⏹ Stoppa",mic:"🎤 Starta mikrofon",micStop:"⏹ Stoppa mikrofon",tone:"Tongenerator",waveT:"Vågform",vol:"Volym",log:"Logaritmisk frekvensskala",
    iRead:"Våglängd {l} px · ljusa band = förstärkning, mörka = utsläckning",dRead:"Mach {m} · framför: {f1} Hz · bakom: {f2} Hz (källan sänder {f} Hz)",boom:"💥 Överljud – stötvåg (Mach-kon)!",sRead:"Starkaste frekvens: {f} Hz ≈ {n}",sIdle:"Starta mikrofonen eller tongeneratorn.",micErr:"Kunde inte starta mikrofonen: {e}",
    exH:["Interferens","Dopplereffekten","Frekvensspektrum"],
    ex:["<p>När två vågor möts adderas de. Där en vågtopp möter en vågtopp blir det <b>konstruktiv interferens</b> (starkare), där en topp möter en dal blir det <b>destruktiv interferens</b> (utsläckning). Mönstret av ljusa och mörka band är samma fenomen som i Youngs dubbelspaltförsök med ljus – och som brusreducerande hörlurar använder.</p><p>Klicka eller dra i bilden för att flytta källorna.</p>",
        "<p>När en ljudkälla rör sig trycks vågorna ihop framför den (högre ton) och dras isär bakom (lägre ton). Därför låter en ambulans ljusare när den kommer emot dig och mörkare när den åker iväg.</p><p>Formel: f′ = f · c / (c ∓ v). När källan går fortare än ljudet (Mach > 1) hinner vågorna inte undan – de bildar en kon: en <b>överljudsknall</b>.</p>",
        "<p>Ett ljud består av många frekvenser samtidigt. Webbläsaren gör en <b>Fouriertransform</b> (FFT) som delar upp ljudet i dess frekvenser. Vissla, sjung eller spela ett instrument – den starkaste frekvensen och närmaste ton visas.</p><p>Mikrofonljudet analyseras bara lokalt och spelas inte in.</p>"]},
  en:{title:"Wave lab",h:"Wave lab",back:"← All sites",tabs:["〰️ Interference","🚑 Doppler effect","🎤 Spectrum"],
    freq:"Frequency",sep:"Distance between sources",phase:"Phase difference",speed:"Source speed (fraction of sound speed)",play:"▶ Play sound",stop:"⏹ Stop",mic:"🎤 Start microphone",micStop:"⏹ Stop microphone",tone:"Tone generator",waveT:"Waveform",vol:"Volume",log:"Logarithmic frequency scale",
    iRead:"Wavelength {l} px · bright bands = reinforcement, dark = cancellation",dRead:"Mach {m} · ahead: {f1} Hz · behind: {f2} Hz (source emits {f} Hz)",boom:"💥 Supersonic – shock wave (Mach cone)!",sRead:"Strongest frequency: {f} Hz ≈ {n}",sIdle:"Start the microphone or the tone generator.",micErr:"Could not start the microphone: {e}",
    exH:["Interference","The Doppler effect","Frequency spectrum"],
    ex:["<p>When two waves meet they add up. Where a crest meets a crest you get <b>constructive interference</b> (stronger); where a crest meets a trough you get <b>destructive interference</b> (cancellation). The pattern of bright and dark bands is the same as in Young's double-slit experiment with light – and what noise-cancelling headphones use.</p><p>Click or drag the image to move the sources.</p>",
        "<p>When a sound source moves, waves are squeezed in front of it (higher pitch) and stretched behind (lower pitch). That's why an ambulance sounds higher coming towards you and lower driving away.</p><p>Formula: f′ = f · c / (c ∓ v). When the source is faster than sound (Mach > 1) the waves can't get away – they form a cone: a <b>sonic boom</b>.</p>",
        "<p>A sound contains many frequencies at once. The browser runs a <b>Fourier transform</b> (FFT) that splits the sound into its frequencies. Whistle, sing or play an instrument – the strongest frequency and nearest note are shown.</p><p>Microphone audio is only analysed locally and never recorded.</p>"]}
};
const t = (k, v) => KIT.t(k, v);
let tab = 0, T0 = performance.now();
const cv = $("#cv"), g = cv.getContext("2d"); let W = 0, H = 0;
function size(){ const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); }
const st = { f:3, sep:120, ph:0, src:null, v:.5, f0:440, tf:440, wave:"sine", vol:.2, log:true };
/* --- audio --- */
let ac = null, osc = null, gain = null, an = null, micStream = null, src = null;
function actx(){ if (!ac) { ac = new AudioContext(); an = ac.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = .7; } ac.resume(); return ac; }
function toneOn(){ actx(); toneOff(); osc = ac.createOscillator(); gain = ac.createGain(); osc.type = st.wave; osc.frequency.value = st.tf; gain.gain.value = st.vol; osc.connect(gain); gain.connect(ac.destination); gain.connect(an); osc.start(); }
function toneOff(){ if (osc) { try { osc.stop(); } catch (e) {} osc = null; } }
async function micOn(){ actx(); try { micStream = await navigator.mediaDevices.getUserMedia({ audio:true }); src = ac.createMediaStreamSource(micStream); src.connect(an); ctl(); } catch (e) { $("#readout").textContent = t("micErr", { e:e.message }); } }
function micOff(){ if (micStream) micStream.getTracks().forEach(x => x.stop()); micStream = null; if (src) src.disconnect(); src = null; ctl(); }
let dopOsc = null;
function dopplerSound(on){ if (!on) { if (dopOsc) { try { dopOsc.o.stop(); } catch (e) {} dopOsc = null; } return; } actx(); const o = ac.createOscillator(), gn = ac.createGain(); o.type = "triangle"; gn.gain.value = .12; o.connect(gn).connect(ac.destination); o.start(); dopOsc = { o, gn }; }
/* --- controls --- */
function slider(id, label, min, max, step, val, fmt){ return `<label>${E(label)} <output id="${id}O">${fmt(val)}</output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></label>`; }
function ctl(){
  const c = $("#ctl");
  if (tab === 0) c.innerHTML = slider("f", t("freq"), 1, 8, .1, st.f, v => (+v).toFixed(1)) + slider("sep", t("sep"), 0, 300, 2, st.sep, v => v + " px") + slider("ph", t("phase"), 0, 360, 5, st.ph, v => v + "°");
  else if (tab === 1) c.innerHTML = slider("v", t("speed"), 0, 1.6, .02, st.v, v => "Mach " + (+v).toFixed(2)) + slider("f0", t("freq"), 200, 1000, 10, st.f0, v => v + " Hz") + `<button type="button" id="dsnd">${E(dopOsc ? t("stop") : t("play"))}</button>`;
  else c.innerHTML = `<button type="button" class="primary" id="micB">${E(micStream ? t("micStop") : t("mic"))}</button><h3>${E(t("tone"))}</h3>` + slider("tf", t("freq"), 50, 4000, 1, st.tf, v => v + " Hz") + `<label>${E(t("waveT"))}<select id="wave">${["sine", "square", "triangle", "sawtooth"].map(w => `<option ${w === st.wave ? "selected" : ""}>${w}</option>`).join("")}</select></label>` + slider("vol", t("vol"), 0, .6, .01, st.vol, v => Math.round(v * 100) + " %") + `<button type="button" id="toneB">${E(osc ? t("stop") : t("play"))}</button><label class="row"><input type="checkbox" id="log" ${st.log ? "checked" : ""}> <span>${E(t("log"))}</span></label>`;
  c.querySelectorAll("input[type=range]").forEach(i => i.oninput = () => { st[i.id] = +i.value; const o = $("#" + i.id + "O"); o.textContent = i.id === "sep" ? i.value + " px" : i.id === "ph" ? i.value + "°" : i.id === "v" ? "Mach " + (+i.value).toFixed(2) : i.id === "vol" ? Math.round(i.value * 100) + " %" : ["f0", "tf"].includes(i.id) ? i.value + " Hz" : (+i.value).toFixed(1); if (osc) { osc.frequency.value = st.tf; gain.gain.value = st.vol; } });
  const ds = $("#dsnd"); if (ds) ds.onclick = () => { dopplerSound(!dopOsc); ctl(); };
  const mb = $("#micB"); if (mb) mb.onclick = () => micStream ? micOff() : micOn();
  const tb = $("#toneB"); if (tb) tb.onclick = () => { osc ? toneOff() : toneOn(); ctl(); };
  const wv = $("#wave"); if (wv) wv.onchange = () => { st.wave = wv.value; if (osc) osc.type = st.wave; };
  const lg = $("#log"); if (lg) lg.onchange = () => st.log = lg.checked;
}
function tabs(){ $("#tabs").innerHTML = t("tabs").map((x, i) => `<button type="button" role="tab" aria-selected="${i === tab}" data-i="${i}">${E(x)}</button>`).join(""); $("#exH").textContent = t("exH")[tab]; $("#ex").innerHTML = t("ex")[tab]; }
$("#tabs").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; tab = +b.dataset.i; if (tab !== 1) dopplerSound(false); if (tab !== 2) { toneOff(); micOff(); } tabs(); ctl(); });
/* --- interference: low-res field rendered into an offscreen buffer --- */
const off = document.createElement("canvas"), og = off.getContext("2d");
function interference(time){
  const sc = 3, w = Math.ceil(W / sc), h = Math.ceil(H / sc); if (off.width !== w || off.height !== h) { off.width = w; off.height = h; }
  const img = og.createImageData(w, h), cx = W / 2, cy = H / 2, s1 = st.src || [cx, cy], a = [s1[0] - st.sep / 2, s1[1]], b = [s1[0] + st.sep / 2, s1[1]];
  const k = 2 * Math.PI / (60 / st.f * 2.2), om = time * 4, ph = st.ph * Math.PI / 180;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const px = x * sc, py = y * sc, r1 = Math.hypot(px - a[0], py - a[1]) + 1, r2 = Math.hypot(px - b[0], py - b[1]) + 1;
    const v = Math.sin(k * r1 - om) / Math.sqrt(r1 / 40 + 1) + Math.sin(k * r2 - om + ph) / Math.sqrt(r2 / 40 + 1), i = (y * w + x) * 4, n = Math.max(-1, Math.min(1, v / 1.6));
    img.data[i] = n > 0 ? 40 + n * 120 : 10; img.data[i + 1] = n > 0 ? 80 + n * 175 : 20 + -n * 40; img.data[i + 2] = n > 0 ? 160 + n * 95 : 40 + -n * 140; img.data[i + 3] = 255; }
  og.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(off, 0, 0, W, H);
  [a, b].forEach(p => { g.fillStyle = "#ffb35a"; g.beginPath(); g.arc(p[0], p[1], 6, 0, 7); g.fill(); });
  $("#readout").textContent = t("iRead", { l:Math.round(2 * Math.PI / k) });
}
/* --- doppler: rings emitted from a moving source --- */
let rings = [], srcX = 0, lastEmit = 0;
function doppler(time, dt){
  const c = 160, v = st.v * c, y = H / 2; srcX += v * dt; if (srcX > W + 60) { srcX = -60; rings = []; }
  if (time - lastEmit > .12) { rings.push({ x:srcX, t:time }); lastEmit = time; } rings = rings.filter(r => (time - r.t) * c < W * 1.5);
  g.fillStyle = "#05080f"; g.fillRect(0, 0, W, H);
  rings.forEach(r => { const rad = (time - r.t) * c; g.strokeStyle = `rgba(90,176,255,${Math.max(.08, 1 - rad / (W * .8))})`; g.lineWidth = 1.5; g.beginPath(); g.arc(r.x, y, rad, 0, 7); g.stroke(); });
  g.fillStyle = "#ffb35a"; g.beginPath(); g.arc(srcX, y, 9, 0, 7); g.fill(); g.font = "22px system-ui"; g.fillText("🚑", srcX - 13, y - 14);
  ["👂", "👂"].forEach((e, i) => g.fillText(e, i ? 14 : W - 40, y + 8));
  const f1 = st.v < 1 ? st.f0 / (1 - st.v) : Infinity, f2 = st.f0 / (1 + st.v);
  $("#readout").textContent = st.v >= 1 ? t("boom") : t("dRead", { m:st.v.toFixed(2), f1:Math.round(f1), f2:Math.round(f2), f:st.f0 });
  if (dopOsc) { const ahead = srcX < W - 40; dopOsc.o.frequency.setTargetAtTime(Math.min(4000, ahead ? (st.v < 1 ? f1 : 2000) : f2), ac.currentTime, .05); }
}
/* --- spectrum --- */
const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
let spec = null, specImg = null;
function spectrum(){
  g.fillStyle = "#05080f"; g.fillRect(0, 0, W, H);
  if (!an || (!micStream && !osc)) { $("#readout").textContent = t("sIdle"); return; }
  const n = an.frequencyBinCount, data = new Uint8Array(n); an.getByteFrequencyData(data); const ny = ac.sampleRate / 2, fmin = 40, fmax = Math.min(12000, ny);
  const xOf = f => st.log ? Math.log(f / fmin) / Math.log(fmax / fmin) * W : (f - fmin) / (fmax - fmin) * W;
  const sh = H * .45; // spectrogram on top half, bars on bottom
  if (!spec || spec.width !== Math.round(W)) { spec = document.createElement("canvas"); spec.width = Math.round(W); spec.height = Math.round(sh); }
  const sg = spec.getContext("2d"); sg.drawImage(spec, 0, -1); // scroll up
  let best = 0, bi = 0;
  for (let i = 1; i < n; i++) { const f = i * ny / n; if (f < fmin || f > fmax) continue; const x = xOf(f), v = data[i] / 255; if (data[i] > best) { best = data[i]; bi = i; } sg.fillStyle = `hsl(${260 - v * 220},90%,${v * 60}%)`; sg.fillRect(x, spec.height - 1, Math.max(1, xOf((i + 1) * ny / n) - x + 1), 1); }
  g.drawImage(spec, 0, 0);
  g.fillStyle = "#46e0a0"; for (let i = 1; i < n; i++) { const f = i * ny / n; if (f < fmin || f > fmax) continue; const x = xOf(f), bh = data[i] / 255 * (H - sh - 30); g.fillRect(x, H - 20 - bh, Math.max(1, xOf((i + 1) * ny / n) - x), bh); }
  g.fillStyle = "#8c99b3"; g.font = "11px system-ui"; [50, 100, 200, 500, 1000, 2000, 5000, 10000].forEach(f => { if (f > fmax) return; const x = xOf(f); g.fillText(f >= 1000 ? f / 1000 + "k" : f, x + 2, H - 6); g.fillRect(x, H - 20, 1, 4); });
  if (best > 40) { const f = bi * ny / n, m = Math.round(12 * Math.log2(f / 440) + 69); $("#readout").textContent = t("sRead", { f:Math.round(f), n:NOTES[(m % 12 + 12) % 12] + (Math.floor(m / 12) - 1) }); }
}
let drag = false;
cv.addEventListener("pointerdown", e => { if (tab !== 0) return; drag = true; const r = cv.getBoundingClientRect(); st.src = [e.clientX - r.left, e.clientY - r.top]; });
cv.addEventListener("pointermove", e => { if (!drag) return; const r = cv.getBoundingClientRect(); st.src = [e.clientX - r.left, e.clientY - r.top]; });
addEventListener("pointerup", () => drag = false);
let last = performance.now();
function frame(now){ const time = (now - T0) / 1000, dt = Math.min(.05, (now - last) / 1000); last = now; if (tab === 0) interference(time); else if (tab === 1) doppler(time, dt); else spectrum(); requestAnimationFrame(frame); }
addEventListener("resize", () => { size(); spec = null; });
KIT.i18n(D, () => { tabs(); ctl(); });
size(); requestAnimationFrame(frame);
