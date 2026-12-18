/* Vad avslöjar din webbläsare?: collects common fingerprinting signals locally, hashes them (SHA-256) and gives a rough
   uniqueness estimate from rule-of-thumb entropy values. Nothing is sent anywhere; the last id is kept in localStorage
   only to show whether it changes. */
"use strict";
const $ = s => document.querySelector(s), E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Vad avslöjar din webbläsare?", h: "Vad avslöjar din webbläsare?", back: "← Alla sidor", h1: "Vad avslöjar din webbläsare?",
    lead: "Varje webbplats kan läsa av en mängd detaljer om din webbläsare utan att fråga: skärmstorlek, tidszon, språk, grafikkort och vilka typsnitt du har. Tillsammans blir de ett fingeravtryck som kan känna igen dig även om du rensar dina kakor. Den här sidan visar vad som syns. Inget sparas på någon server och inget skickas.",
    idL: "Ditt fingeravtryck", listH: "Det här ser alla webbplatser", thWhat: "Egenskap", thVal: "Ditt värde", thBits: "Ungefärlig unikhet",
    bitsNote: "”Bitar” är ett mått på hur mycket en egenskap skiljer mellan webbläsare. 1 bit delar alla i två lika stora grupper, och 10 bitar ger ungefär 1 av 1 000. Värdena är grova schabloner baserade på hur vanliga olika värden brukar vara. Det är inte en mätning mot en databas.",
    uniq: "Om egenskaperna vore oberoende skulle de tillsammans ge cirka {b} bitar. Det är mer än de cirka 32 bitar som behövs för att skilja ut en webbläsare bland alla i världen. I verkligheten hänger många ihop, till exempel webbläsare och grafikkort, så den verkliga unikheten är lägre. Stora studier har funnit att mellan en tredjedel och nästan 90 % av webbläsarna var unika, beroende på vilka som mättes.",
    same: "Samma fingeravtryck som förra gången du var här ({d}), trots att sidan inte använder kakor för att känna igen dig.", diff: "Fingeravtrycket har ändrats sedan förra gången ({d}). Något i webbläsaren har uppdaterats eller ändrats.", first: "Prova att öppna sidan i ett privat fönster: om id:t blir detsamma känns du igen ändå.",
    tipsH: "Så minskar du fingeravtrycket", t1: "Tor Browser och Mullvad Browser får alla användare att se likadana ut. Det är det säkraste sättet.", t2: "Firefox har inställningen privacy.resistFingerprinting, och Brave slumpar delar av fingeravtrycket.",
    t3: "Ju ovanligare inställningar, typsnitt och tillägg du har, desto lättare är du att känna igen. Ibland är det bättre att vara vanlig.", t4: "Att rensa kakor hjälper inte mot fingeravtryck, men det hindrar fortfarande den vanligaste spårningen.",
    bits: "{b} bitar", na: "saknas", yes: "ja", no: "nej", fonts: "{n} av {m} testade", devices: "{a} mikrofoner, {v} kameror, {o} högtalare (namnen syns inte utan tillåtelse)",
    k: { ua: "Webbläsare och system (User-Agent)", uach: "Exakt version och modell (Client Hints)", lang: "Språk", tz: "Tidszon", screen: "Skärm", dpr: "Pixeltäthet", depth: "Färgdjup", cores: "Processorkärnor", mem: "Arbetsminne (ungefär)", touch: "Pekskärm", gpu: "Grafikkort (WebGL)", canvas: "Canvas-avtryck", audio: "Ljudavtryck", fonts: "Installerade typsnitt", media: "Kameror och mikrofoner", prefs: "Inställningar (tema, rörelse)", dnt: "Do Not Track / GPC", cookies: "Kakor tillåtna", storage: "Lagringsutrymme", net: "Nätverkstyp", pdf: "Inbyggd PDF-visare", math: "Avrundning i matematik" } },
  en: { title: "What does your browser reveal?", h: "What does your browser reveal?", back: "← All sites", h1: "What does your browser reveal?",
    lead: "Every website can read lots of details about your browser without asking: screen size, time zone, language, graphics card and which fonts you have. Together they form a fingerprint that can recognise you even if you clear your cookies. This page shows what is visible. Nothing is stored on a server and nothing is sent.",
    idL: "Your fingerprint", listH: "This is what every website sees", thWhat: "Property", thVal: "Your value", thBits: "Rough uniqueness",
    bitsNote: "“Bits” measure how much a property differs between browsers. 1 bit splits everyone into two equal groups, and 10 bits gives about 1 in 1,000. The values are rough rules of thumb based on how common different values tend to be. It is not a measurement against a database.",
    uniq: "If the properties were independent, together they would give about {b} bits. That is more than the roughly 32 bits needed to single out one browser among all in the world. In reality many are linked, for example browser and graphics card, so the real uniqueness is lower. Large studies have found that between a third and almost 90% of browsers were unique, depending on which ones were measured.",
    same: "Same fingerprint as the last time you were here ({d}), even though the page uses no cookies to recognise you.", diff: "The fingerprint has changed since last time ({d}). Something in the browser was updated or changed.", first: "Try opening the page in a private window: if the id is the same, you are recognised anyway.",
    tipsH: "How to reduce your fingerprint", t1: "Tor Browser and Mullvad Browser make all users look the same. It is the safest way.", t2: "Firefox has the privacy.resistFingerprinting setting, and Brave randomises parts of the fingerprint.",
    t3: "The more unusual your settings, fonts and extensions, the easier you are to recognise. Sometimes it is better to be ordinary.", t4: "Clearing cookies does not help against fingerprinting, but it still stops the most common tracking.",
    bits: "{b} bits", na: "missing", yes: "yes", no: "no", fonts: "{n} of {m} tested", devices: "{a} microphones, {v} cameras, {o} speakers (names are hidden without permission)",
    k: { ua: "Browser and system (User-Agent)", uach: "Exact version and model (Client Hints)", lang: "Languages", tz: "Time zone", screen: "Screen", dpr: "Pixel density", depth: "Colour depth", cores: "CPU cores", mem: "Memory (approximate)", touch: "Touch screen", gpu: "Graphics card (WebGL)", canvas: "Canvas fingerprint", audio: "Audio fingerprint", fonts: "Installed fonts", media: "Cameras and microphones", prefs: "Settings (theme, motion)", dnt: "Do Not Track / GPC", cookies: "Cookies allowed", storage: "Storage space", net: "Network type", pdf: "Built-in PDF viewer", math: "Rounding in maths" } }
};
/* rough rule-of-thumb entropy in bits per signal (not measured) */
const BITS = { ua: 10, uach: 3, lang: 3, tz: 3, screen: 5, dpr: 2, depth: 1, cores: 2, mem: 1.5, touch: 1, gpu: 6, canvas: 8, audio: 3, fonts: 7, media: 2, prefs: 1.5, dnt: 1, cookies: 0.2, storage: 2, net: 1, pdf: 0.5, math: 1 };
const FONTS = ["Arial", "Arial Black", "Bahnschrift", "Calibri", "Cambria", "Candara", "Comic Sans MS", "Consolas", "Constantia", "Corbel", "Courier New", "Ebrima", "Franklin Gothic Medium", "Gabriola", "Georgia", "Impact", "Lucida Console", "Lucida Sans Unicode", "Microsoft Sans Serif", "Palatino Linotype", "Segoe Print", "Segoe Script", "Segoe UI", "Sylfaen", "Tahoma", "Times New Roman", "Trebuchet MS", "Verdana", "American Typewriter", "Avenir", "Avenir Next", "Baskerville", "Chalkboard", "Futura", "Geneva", "Gill Sans", "Helvetica", "Helvetica Neue", "Lucida Grande", "Menlo", "Monaco", "Optima", "SF Pro", "Skia", "Cantarell", "DejaVu Sans", "DejaVu Serif", "Droid Sans", "Fira Sans", "Liberation Sans", "Liberation Serif", "Noto Sans", "Noto Color Emoji", "Roboto", "Ubuntu", "Open Sans", "Lato", "Source Sans Pro", "Inter", "Montserrat"];
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

function canvasPrint() {
  const c = document.createElement("canvas"); c.width = 280; c.height = 60; const g = c.getContext("2d");
  g.textBaseline = "top"; g.font = "16px 'Arial'"; g.fillStyle = "#f60"; g.fillRect(100, 1, 62, 20);
  g.fillStyle = "#069"; g.fillText("Bästa fingeravtrycket 😃 ÅÄÖ", 2, 15); g.fillStyle = "rgba(102,204,0,0.7)"; g.fillText("Bästa fingeravtrycket 😃 ÅÄÖ", 4, 17);
  g.globalCompositeOperation = "multiply"; g.fillStyle = "rgb(255,0,255)"; g.beginPath(); g.arc(50, 50, 30, 0, Math.PI * 2); g.fill();
  return c.toDataURL();
}
async function audioPrint() {
  const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!AC) return null;
  const ctx = new AC(1, 44100, 44100), osc = ctx.createOscillator(), comp = ctx.createDynamicsCompressor();
  osc.type = "triangle"; osc.frequency.value = 10000;
  [["threshold", -50], ["knee", 40], ["ratio", 12], ["attack", 0], ["release", 0.25]].forEach(([k, v]) => { if (comp[k] && comp[k].setValueAtTime) comp[k].setValueAtTime(v, 0); });
  osc.connect(comp); comp.connect(ctx.destination); osc.start(0);
  const buf = await ctx.startRendering(), d = buf.getChannelData(0); let s = 0; for (let i = 4500; i < 5000; i++) s += Math.abs(d[i]);
  return s.toFixed(10);
}
function gpu() {
  try {
    const c = document.createElement("canvas"), gl = c.getContext("webgl") || c.getContext("experimental-webgl"); if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? `${gl.getParameter(ext.UNMASKED_VENDOR_WEBGL)} · ${gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)}` : `${gl.getParameter(gl.VENDOR)} · ${gl.getParameter(gl.RENDERER)}`;
  } catch (e) { return null; }
}
function fonts() {
  const base = ["monospace", "sans-serif", "serif"], txt = "mmmmmmmmmmlliWWWåäö@#", c = document.createElement("canvas").getContext("2d"), w = {};
  base.forEach(b => { c.font = `72px ${b}`; w[b] = c.measureText(txt).width; });
  return FONTS.filter(f => base.some(b => { c.font = `72px '${f}', ${b}`; return c.measureText(txt).width !== w[b]; }));
}
async function collect() {
  const n = navigator, v = {};
  v.ua = n.userAgent;
  if (n.userAgentData && n.userAgentData.getHighEntropyValues) {
    try { const h = await n.userAgentData.getHighEntropyValues(["platformVersion", "model", "architecture", "bitness", "fullVersionList"]); v.uach = [h.platform, h.platformVersion, h.architecture, h.bitness, h.model, (h.fullVersionList || []).map(b => b.brand + " " + b.version).join(", ")].filter(Boolean).join(" · "); } catch (e) {}
  }
  v.lang = (n.languages || [n.language]).join(", ");
  v.tz = `${Intl.DateTimeFormat().resolvedOptions().timeZone} (UTC${-new Date().getTimezoneOffset() >= 0 ? "+" : "−"}${Math.abs(new Date().getTimezoneOffset() / 60)})`;
  v.screen = `${screen.width} × ${screen.height} (${screen.availWidth} × ${screen.availHeight})`;
  v.dpr = String(devicePixelRatio); v.depth = screen.colorDepth + " bit";
  v.cores = n.hardwareConcurrency ? String(n.hardwareConcurrency) : null; v.mem = n.deviceMemory ? n.deviceMemory + " GB" : null;
  v.touch = String(n.maxTouchPoints || 0);
  v.gpu = gpu();
  v.canvas = (await sha(canvasPrint())).slice(0, 16);
  try { const a = await audioPrint(); v.audio = a ? (await sha(a)).slice(0, 16) + " (" + a.slice(0, 8) + "…)" : null; } catch (e) { v.audio = null; }
  const f = fonts(); v.fonts = f; v._fontsLabel = t("fonts", { n: f.length, m: FONTS.length });
  try { if (n.mediaDevices && n.mediaDevices.enumerateDevices) { const d = await n.mediaDevices.enumerateDevices(); v.media = { a: d.filter(x => x.kind === "audioinput").length, v: d.filter(x => x.kind === "videoinput").length, o: d.filter(x => x.kind === "audiooutput").length }; } } catch (e) {}
  v.prefs = [matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light", matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduced-motion" : "", matchMedia("(prefers-contrast: more)").matches ? "more-contrast" : "", matchMedia("(pointer: coarse)").matches ? "coarse-pointer" : "fine-pointer"].filter(Boolean).join(", ");
  v.dnt = `DNT ${n.doNotTrack ?? "–"} · GPC ${n.globalPrivacyControl ? "on" : "–"}`;
  v.cookies = n.cookieEnabled ? t("yes") : t("no");
  try { const q = await n.storage.estimate(); v.storage = Math.round(q.quota / 1e9) + " GB"; } catch (e) { v.storage = null; }
  v.net = n.connection ? [n.connection.effectiveType, n.connection.downlink && n.connection.downlink + " Mbit/s"].filter(Boolean).join(" · ") : null;
  v.pdf = n.pdfViewerEnabled == null ? null : n.pdfViewerEnabled ? t("yes") : t("no");
  v.math = [Math.tan(-1e300), Math.sinh(1), Math.expm1(1), Math.cbrt(100)].map(x => String(x).slice(-6)).join(" ");
  return v;
}
let VAL = null;
function show(key) {
  const v = VAL[key];
  if (v == null || v === "") return `<span class="muted">${E(t("na"))}</span>`;
  if (key === "fonts") return `${E(t("fonts", { n: v.length, m: FONTS.length }))}<br><small class="muted">${E(v.slice(0, 18).join(", "))}${v.length > 18 ? " …" : ""}</small>`;
  if (key === "media") return E(t("devices", v));
  return E(String(v));
}
async function render() {
  if (!VAL) return;
  const K = t("k"), keys = Object.keys(BITS);
  let total = 0;
  $("#rows").innerHTML = keys.map(k => { const has = VAL[k] != null && VAL[k] !== ""; const b = has ? BITS[k] : 0; total += b; return `<tr><th scope="row">${E(K[k])}</th><td class="val">${show(k)}</td><td class="num">${has ? E(t("bits", { b: String(b).replace(".", KIT.lang === "sv" ? "," : ".") })) : "–"}</td></tr>`; }).join("");
  const stable = JSON.stringify(keys.filter(k => k !== "storage" && k !== "net").map(k => [k, VAL[k]]));
  const id = (await sha(stable)).slice(0, 20);
  $("#fid").textContent = id.match(/.{1,5}/g).join(" ");
  const b = Math.round(total), cap = Math.min(b, 33);
  $("#uniq").textContent = t("uniq", { b });
  $("#bitsBar").style.width = (cap / 33 * 100).toFixed(1) + "%";
  let prev = null; try { prev = JSON.parse(localStorage.getItem("fp-last") || "null"); } catch (e) {}
  const d = prev && new Date(prev.at).toLocaleString(KIT.lang === "sv" ? "sv-SE" : "en-GB");
  $("#again").textContent = prev ? (prev.id === id ? t("same", { d }) : t("diff", { d })) : t("first");
  if (!prev || prev.id !== id) try { localStorage.setItem("fp-last", JSON.stringify({ id, at: Date.now() })); } catch (e) {}
}
KIT.i18n(D, () => render());
collect().then(v => { VAL = v; render(); });
