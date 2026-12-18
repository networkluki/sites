const $ = s => document.querySelector(s), E = KIT.esc;
const DR = [["kick","#ff7a85"],["snare","#ffb35a"],["clap","#ffd84d"],["hat","#46e0a0"],["open","#7cf2ff"],["tom","#c78bff"],["rim","#ff9ad5"]];
const SCALES = { minor:[0, 3, 5, 7, 10, 12, 15, 17], major:[0, 2, 4, 5, 7, 9, 11, 12], penta:[0, 2, 4, 7, 9, 12, 14, 16], blues:[0, 3, 5, 6, 7, 10, 12, 15], dorian:[0, 2, 3, 5, 7, 9, 10, 12] };
const NN = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const D = {
  sv:{title:"Beatlabbet",h:"Beatlabbet",back:"← Alla sidor",play:"▶ Spela",stop:"⏹ Stopp",vol:"Volym",scale:"Skala",drumsH:"🥁 Trummor",synthH:"🎹 Synt",bassH:"🎸 Bas",wave:"Vågform",cut:"Filter",clear:"🗑 Töm",rand:"🎲 Slumpa",save:"💾 Spara",load:"📂 Ladda",share:"🔗 Kopiera länk",wav:"⬇ Ladda ner WAV",
    dr:{kick:"Bastrumma",snare:"Virvel",clap:"Handklapp",hat:"Hi-hat",open:"Öppen hi-hat",tom:"Tom",rim:"Kantslag"},sc:{minor:"Moll",major:"Dur",penta:"Pentatonisk",blues:"Blues",dorian:"Dorisk"},
    presets:{"":"Förinställningar …",house:"House",hiphop:"Hiphop",techno:"Techno",synthpop:"Synthpop",dnb:"Drum & bass"},saved:"Sparat.",loaded:"Laddat.",none:"Inget sparat.",copied:"Länken är kopierad – den innehåller hela beatet.",copyFail:"Kopiera adressen i adressfältet.",rendering:"Skapar WAV …",done:"Klar!",mute:"Klicka på namnet för att tysta"},
  en:{title:"Beat lab",h:"Beat lab",back:"← All sites",play:"▶ Play",stop:"⏹ Stop",vol:"Volume",scale:"Scale",drumsH:"🥁 Drums",synthH:"🎹 Synth",bassH:"🎸 Bass",wave:"Waveform",cut:"Filter",clear:"🗑 Clear",rand:"🎲 Random",save:"💾 Save",load:"📂 Load",share:"🔗 Copy link",wav:"⬇ Download WAV",
    dr:{kick:"Kick",snare:"Snare",clap:"Clap",hat:"Hi-hat",open:"Open hi-hat",tom:"Tom",rim:"Rimshot"},sc:{minor:"Minor",major:"Major",penta:"Pentatonic",blues:"Blues",dorian:"Dorian"},
    presets:{"":"Presets …",house:"House",hiphop:"Hip-hop",techno:"Techno",synthpop:"Synth-pop",dnb:"Drum & bass"},saved:"Saved.",loaded:"Loaded.",none:"Nothing saved.",copied:"Link copied – it contains the whole beat.",copyFail:"Copy the address from the address bar.",rendering:"Rendering WAV …",done:"Done!",mute:"Click the name to mute"}
};
const t = (k, v) => KIT.t(k, v);
const mk = (n, w) => Array.from({ length:n }, () => Array(w || 16).fill(0));
let S = { bpm:110, swing:0, scale:"minor", wave:"sawtooth", cut:2200, dly:.25, drums:mk(7), synth:mk(8), bass:mk(8), mute:[] };
const bits = s => s.split("").map(Number);
const PRE = {
  house:{ bpm:124, d:["1000100010001000","0000100000001000","0000000000000000","0010001000100010","0000000000000000","0000000000000100","0000000000000000"], s:{0:[0,6],2:[3,10],4:[8],5:[14]}, b:{0:[0,3,8,11],2:[6,14]} },
  hiphop:{ bpm:90, swing:.2, d:["1000000110100000","0000100000001000","0000000000001000","1010101010101010","0000000000000000","0000000000000000","0000001000000010"], s:{3:[0],4:[4],2:[8],0:[12]}, b:{0:[0,7,10],3:[12]} },
  techno:{ bpm:132, d:["1000100010001000","0000000000000000","0000100000001000","0010001000100010","0000001000000010","0000000000000000","0001000000010000"], s:{0:[0,2,4,6,8,10,12,14],7:[3,11]}, b:{0:[2,6,10,14]} },
  synthpop:{ bpm:116, d:["1000000010100000","0000100000001000","0000100000001000","1010101010101010","0000000000000000","0000000000000001","0000000000000000"], s:{4:[0,3],5:[6],6:[8],4.1:[11],2:[12,14]}, b:{0:[0,2,4,6],3:[8,10],4:[12,14]} },
  dnb:{ bpm:172, d:["1000000000100000","0000100000001000","0000000000000000","1010101010101010","0000000100000000","0000000000000100","0000000000000000"], s:{5:[0],7:[6],4:[10],2:[12]}, b:{0:[0,10],5:[3],3:[14]} }
};
function applyPreset(k){ const p = PRE[k]; if (!p) return; S.bpm = p.bpm; S.swing = p.swing || 0; S.drums = p.d.map(bits); S.synth = mk(8); S.bass = mk(8); for (const [n, steps] of Object.entries(p.s)) steps.forEach(st => S.synth[7 - Math.floor(n)][st] = 1); for (const [n, steps] of Object.entries(p.b)) steps.forEach(st => S.bass[7 - +n][st] = 1); sync(); grid(); }
/* audio */
let ac = null, master, delay, fb, noiseBuf;
function audio(ctx){ const a = ctx || new (window.AudioContext || window.webkitAudioContext)(); const m = a.createGain(); m.gain.value = +$("#vol").value; m.connect(a.destination); const d = a.createDelay(1), f = a.createGain(); d.delayTime.value = 60 / S.bpm * .75; f.gain.value = S.dly; d.connect(f); f.connect(d); d.connect(m); const nb = a.createBuffer(1, a.sampleRate, a.sampleRate), ch = nb.getChannelData(0); for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1; return { a, m, d, f, nb }; }
function noise(A, time, dur, type, freq, gain){ const s = A.a.createBufferSource(); s.buffer = A.nb; const f = A.a.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = A.a.createGain(); g.gain.setValueAtTime(gain, time); g.gain.exponentialRampToValueAtTime(.001, time + dur); s.connect(f).connect(g).connect(A.m); s.start(time); s.stop(time + dur + .02); }
function tone(A, time, f0, f1, dur, gain, type){ const o = A.a.createOscillator(), g = A.a.createGain(); o.type = type || "sine"; o.frequency.setValueAtTime(f0, time); o.frequency.exponentialRampToValueAtTime(f1, time + dur); g.gain.setValueAtTime(gain, time); g.gain.exponentialRampToValueAtTime(.001, time + dur); o.connect(g).connect(A.m); o.start(time); o.stop(time + dur + .02); }
function drum(A, i, time){
  if (i === 0) tone(A, time, 150, 40, .4, 1);
  if (i === 1) { noise(A, time, .18, "highpass", 1200, .5); tone(A, time, 220, 120, .1, .35, "triangle"); }
  if (i === 2) [0, .012, .024].forEach(d => noise(A, time + d, .12, "bandpass", 1500, .45));
  if (i === 3) noise(A, time, .05, "highpass", 7000, .3);
  if (i === 4) noise(A, time, .3, "highpass", 6000, .25);
  if (i === 5) tone(A, time, 180, 90, .3, .6);
  if (i === 6) tone(A, time, 1700, 1600, .04, .3, "square");
}
const hz = midi => 440 * Math.pow(2, (midi - 69) / 12);
function note(A, midi, time, dur, bass){
  const o = A.a.createOscillator(), f = A.a.createBiquadFilter(), g = A.a.createGain();
  o.type = bass ? "square" : S.wave; o.frequency.value = hz(midi); f.type = "lowpass"; f.frequency.setValueAtTime(bass ? 600 : S.cut * 1.6, time); f.frequency.exponentialRampToValueAtTime(bass ? 200 : S.cut * .4, time + dur); f.Q.value = bass ? 4 : 6;
  g.gain.setValueAtTime(0, time); g.gain.linearRampToValueAtTime(bass ? .35 : .18, time + .01); g.gain.exponentialRampToValueAtTime(.001, time + dur);
  o.connect(f).connect(g).connect(A.m); if (!bass) g.connect(A.d); o.start(time); o.stop(time + dur + .05);
}
const rowMidi = (r, base) => base + SCALES[S.scale][7 - r];
function playStep(A, step, time){
  const sd = 60 / S.bpm / 4;
  S.drums.forEach((row, i) => { if (row[step] && !S.mute.includes("d" + i)) drum(A, i, time); });
  if (!S.mute.includes("synth")) S.synth.forEach((row, r) => { if (row[step]) note(A, rowMidi(r, 60), time, sd * 1.8, false); });
  if (!S.mute.includes("bass")) S.bass.forEach((row, r) => { if (row[step]) note(A, rowMidi(r, 36), time, sd * 1.5, true); });
}
let playing = false, step = 0, nextT = 0, timer = null, A = null;
function sched(){ const sd = 60 / S.bpm / 4; while (nextT < A.a.currentTime + .12) { const sw = step % 2 ? S.swing * sd : 0; playStep(A, step, nextT + sw); const s = step; setTimeout(() => mark(s), Math.max(0, (nextT + sw - A.a.currentTime) * 1000)); nextT += sd; step = (step + 1) % 16; } }
function mark(s){ document.querySelectorAll(".s.now").forEach(b => b.classList.remove("now")); if (playing) document.querySelectorAll(`.s[data-c="${s}"]`).forEach(b => b.classList.add("now")); }
$("#play").onclick = () => { if (!A) A = audio(); A.a.resume(); playing = !playing; if (playing) { step = 0; nextT = A.a.currentTime + .05; timer = setInterval(sched, 25); } else { clearInterval(timer); mark(-1); } $("#play").textContent = t(playing ? "stop" : "play"); };
/* UI */
function grid(){
  const cell = (k, r, c, on, col) => `<button type="button" class="s ${c % 4 === 0 ? "q" : ""} ${on ? "on" : ""}" style="--c:${col}" data-k="${k}" data-r="${r}" data-c="${c}" aria-pressed="${!!on}" aria-label="${k} ${r + 1}/${c + 1}"></button>`;
  $("#drums").innerHTML = S.drums.map((row, r) => `<div class="r"><span class="lab" data-m="d${r}" title="${E(t("mute"))}" style="${S.mute.includes("d" + r) ? "text-decoration:line-through" : ""}">${E(t("dr")[DR[r][0]])}</span>${row.map((v, c) => cell("drums", r, c, v, DR[r][1])).join("")}</div>`).join("");
  const roll = (k, base, col) => S[k].map((row, r) => { const m = rowMidi(r, base); return `<div class="r"><span class="lab" data-m="${k}" style="${S.mute.includes(k) ? "text-decoration:line-through" : ""}">${NN[m % 12]}${Math.floor(m / 12) - 1}</span>${row.map((v, c) => cell(k, r, c, v, col)).join("")}</div>`; }).join("");
  $("#synth").innerHTML = roll("synth", 60, "#c78bff"); $("#bass").innerHTML = roll("bass", 36, "#46e0a0");
}
document.addEventListener("click", e => { const b = e.target.closest(".s"); if (b) { const a = S[b.dataset.k][+b.dataset.r]; a[+b.dataset.c] ^= 1; b.classList.toggle("on"); b.setAttribute("aria-pressed", !!a[+b.dataset.c]); if (!playing && a[+b.dataset.c]) { if (!A) A = audio(); A.a.resume(); const tt = A.a.currentTime + .01, k = b.dataset.k, r = +b.dataset.r; k === "drums" ? drum(A, r, tt) : note(A, rowMidi(r, k === "bass" ? 36 : 60), tt, .25, k === "bass"); } return; }
  const l = e.target.closest(".lab"); if (l) { const m = l.dataset.m; S.mute = S.mute.includes(m) ? S.mute.filter(x => x !== m) : [...S.mute, m]; grid(); } });
function sync(){ $("#bpm").value = S.bpm; $("#swing").value = S.swing; $("#scale").value = S.scale; $("#wave").value = S.wave; $("#cut").value = S.cut; $("#dly").value = S.dly; if (A) { A.d.delayTime.value = 60 / S.bpm * .75; A.f.gain.value = S.dly; } }
$("#bpm").oninput = () => { S.bpm = Math.max(60, Math.min(200, +$("#bpm").value || 110)); sync(); };
$("#swing").oninput = () => S.swing = +$("#swing").value;
$("#vol").oninput = () => { if (A) A.m.gain.value = +$("#vol").value; };
$("#scale").onchange = () => { S.scale = $("#scale").value; grid(); };
$("#wave").onchange = () => S.wave = $("#wave").value; $("#cut").oninput = () => S.cut = +$("#cut").value; $("#dly").oninput = () => { S.dly = +$("#dly").value; sync(); };
$("#preset").onchange = () => { applyPreset($("#preset").value); $("#preset").value = ""; };
$("#clear").onclick = () => { S.drums = mk(7); S.synth = mk(8); S.bass = mk(8); grid(); };
$("#rand").onclick = () => { const pr = [.9, .45, .2, .6, .12, .12, .12]; S.drums = S.drums.map((row, i) => row.map((_, c) => i === 0 ? +(c % 4 === 0 || Math.random() < .12) : i === 1 ? +(c % 8 === 4 || Math.random() < .08) : +(Math.random() < pr[i] * .5))); S.synth = mk(8); S.bass = mk(8); for (let c = 0; c < 16; c++) { if (Math.random() < .45) S.synth[Math.floor(Math.random() * 8)][c] = 1; if (c % 2 === 0 && Math.random() < .55) S.bass[4 + Math.floor(Math.random() * 4)][c] = 1; } grid(); };
const msg = k => { $("#msg").textContent = t(k); clearTimeout(msg.t); msg.t = setTimeout(() => $("#msg").textContent = "", 4000); };
const pack = () => { const enc = a => a.map(r => parseInt(r.join(""), 2).toString(36)).join("."); return [S.bpm, Math.round(S.swing * 100), S.scale, S.wave, S.cut, Math.round(S.dly * 100), enc(S.drums), enc(S.synth), enc(S.bass)].join("~"); };
function unpack(s){ try { const [bpm, sw, sc, wv, cut, dly, d, sy, b] = s.split("~"); const dec = (x, n) => { const r = x.split(".").map(v => parseInt(v, 36).toString(2).padStart(16, "0").slice(-16).split("").map(Number)); if (r.length !== n || r.some(row => row.some(isNaN))) throw 0; return r; };
  S = { ...S, bpm:Math.max(60, Math.min(200, +bpm || 110)), swing:Math.min(.5, (+sw || 0) / 100), scale:SCALES[sc] ? sc : "minor", wave:["sawtooth", "square", "triangle", "sine"].includes(wv) ? wv : "sawtooth", cut:Math.max(300, Math.min(8000, +cut || 2200)), dly:Math.min(.6, (+dly || 0) / 100), drums:dec(d, 7), synth:dec(sy, 8), bass:dec(b, 8) }; sync(); grid(); return true; } catch (e) { return false; } }
$("#save").onclick = () => { KIT.store.set("ms-save", pack()); msg("saved"); };
$("#load").onclick = () => { const s = KIT.store.get("ms-save", null); msg(s && unpack(s) ? "loaded" : "none"); };
$("#share").onclick = async () => { history.replaceState(null, "", "#b=" + pack()); try { await navigator.clipboard.writeText(location.href); msg("copied"); } catch (e) { msg("copyFail"); } };
$("#wav").onclick = async () => { msg("rendering"); const bars = 4, sd = 60 / S.bpm / 4, len = bars * 16 * sd + 1.5, sr = 44100, oc = new OfflineAudioContext(2, Math.ceil(len * sr), sr), OA = audio(oc); OA.m.gain.value = +$("#vol").value;
  for (let i = 0; i < bars * 16; i++) playStep(OA, i % 16, .05 + i * sd + (i % 2 ? S.swing * sd : 0));
  const buf = await oc.startRendering(), wav = toWav(buf), a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([wav], { type:"audio/wav" })); a.download = "beat.wav"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); msg("done"); };
function toWav(b){ const n = b.length, ch = b.numberOfChannels, out = new DataView(new ArrayBuffer(44 + n * ch * 2)), ws = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  ws(0, "RIFF"); out.setUint32(4, 36 + n * ch * 2, true); ws(8, "WAVE"); ws(12, "fmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true); out.setUint32(24, b.sampleRate, true); out.setUint32(28, b.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); ws(36, "data"); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => b.getChannelData(c)); let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); out.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2; } return out.buffer; }
KIT.i18n(D, () => { $("#preset").innerHTML = Object.entries(t("presets")).map(([k, v]) => `<option value="${k}">${E(v)}</option>`).join(""); $("#scale").innerHTML = Object.keys(SCALES).map(k => `<option value="${k}">${E(t("sc")[k])}</option>`).join(""); $("#scale").value = S.scale; $("#play").textContent = t(playing ? "stop" : "play"); grid(); });
if (location.hash.startsWith("#b=") && unpack(location.hash.slice(3))) {} else applyPreset("house");
