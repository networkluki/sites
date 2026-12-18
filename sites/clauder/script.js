/* Clauder – UI, sources and rendering. Ranking and query understanding live in engine.js (window.CL). */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const E = KIT.esc, S = KIT.store, t = KIT.t, enc = encodeURIComponent;

const D = {
  sv: {
    back: "← Alla sidor", label: "Sök med Clauder", ph: "Sök eller skriv en fråga …", clear: "Rensa", search: "Sök", sugA: "Förslag",
    tagline: "Sök i Wikipedia, öppna källor och sidorna här – utan spårning.", tabsA: "Typ av resultat",
    tAll: "Allt", tImages: "Bilder", tNews: "Nyheter", tCode: "Kod", tBooks: "Böcker", tScience: "Forskning", panelA: "Fakta",
    aboutS: "Om Clauder", setS: "Inställningar", optHist: "Spara sökhistorik i den här webbläsaren", clearHist: "Rensa historik", histCleared: "Historiken är rensad.",
    optNew: "Öppna resultat i ny flik", optWiki: "Wikipedia på", wAuto: "samma språk som sidan", close: "Stäng",
    optSem: "AI-förslag: hitta sidor med liknande betydelse (laddar 90 kB)", semH: "🧠 AI-förslag – liknande betydelse", semNote: "Hittade via betydelse, inte exakta ord. Experimentellt: en språkmodell (multilingual-e5) har i förväg räknat ut vilka sidor ord hör ihop med.",
    mic: "Röstsökning", micTitle: "Röstsökning. Välj i inställningarna om talet ska tolkas av webbläsarens molntjänst eller av en AI-modell här på datorn.",
    optVoice: "Röstsökning", vBrowser: "webbläsarens taligenkänning (ljudet skickas till en molntjänst)", vLocal: "lokal AI-modell (ljudet stannar på datorn)",
    vConsent: "Lokal röstsökning: första gången laddas en taligenkänningsmodell ner (cirka {mb} MB). Den sparas i webbläsaren och ljudet lämnar aldrig datorn. Fortsätt?",
    vLoading: "Laddar taligenkänningen … {p}", vListening: "Lyssnar … (slutar när du tystnar)", vThinking: "Tolkar talet …", vNothing: "Hörde inget tal.", listening: "Lyssnar … säg vad du vill söka efter", micErr: "Röstsökningen fungerade inte ({e}).", micDenied: "Du behöver tillåta mikrofonen för röstsökning.",
    fine: "Clauder är ett eget hobbyprojekt. Sökningar går direkt från din webbläsare till källorna; inget sparas på någon server.",
    ex: ["solsystemet", "väder i lund", "12*(3+4)^2", "100 usd i sek", "dagar till julafton", "vad betyder hygge", "schack", "!gh three.js"],
    meta: "{n} resultat · {s} s · {src}", metaNone: "{s} s · {src}", searching: "Söker …",
    noRes: "Inga resultat för ”{q}”.", noTip: "Prova andra eller färre ord, kolla stavningen eller byt flik.", didYou: "Menade du:",
    more: "Fler resultat", srcErr: "{src} svarade inte just nu.", retry: "Försök igen", fromSites: "Från sidorna här", site: "Sida på nqu97.github.io",
    readMore: "Läs mer på Wikipedia", onMap: "Visa på karta", imgsOf: "Bilder", wikiLang: "Wikipedia",
    calcL: "Miniräknare", convL: "Omvandling", alsoL: "Samma som", curL: "Valuta · ECB-kurs {d}", curErr: "Kunde inte hämta valutakursen just nu.",
    weatherL: "Väder", feels: "Känns som {v}°", wind: "Vind {v} m/s", hum: "Luftfuktighet {v} %", rainP: "{v} % regn", wErr: "Hittade ingen plats som heter ”{p}”.", wxErr: "Vädret kunde inte hämtas just nu. Försök igen om en stund.",
    timeL: "Klockan", utc: "UTC{o}", diff: "{h} h {dir} din tid", ahead: "före", behind: "efter", same: "Samma tid som du",
    defL: "Ordförklaring", fromWikt: "Från Wiktionary (definitionerna är på engelska)", fromWiktEn: "From Wiktionary", defErr: "Hittade ingen förklaring av ”{w}”.",
    coinL: "Singla slant", heads: "Krona", tails: "Klave", again: "Igen", diceL: "Tärning", sum: "Summa {v}", randL: "Slumptal {a}–{b}",
    pwL: "Starkt lösenord", pwNote: "Skapat i din webbläsare med crypto.getRandomValues – skickas ingenstans.", newOne: "Nytt", copy: "Kopiera", copied: "Kopierat!",
    uuidL: "UUID v4", colorL: "Färg", cdL: "Nedräkning", cdDays: "{n} dagar kvar till {x}", cdOne: "1 dag kvar till {x}", cdToday: "{x} är i dag! 🎉",
    bang: "Går till {name} …", hist: "Tidigare sökning", remove: "Ta bort",
    license: "Licens", by: "av {a}", openSrc: "Öppna källan", moreImg: "Fler bilder", imgVia: "Bilder från {src} – kolla licensen innan du använder dem.",
    points: "{p} poäng", comments: "{c} kommentarer", sortRel: "Mest relevant", sortNew: "Senaste", hnH: "Hacker News", wnH: "Wikinews",
    soH: "Frågor och svar – Stack Overflow", ghH: "Projekt – GitHub", answers: "{n} svar", votes: "{n} röster", answered: "besvarad", stars: "{n} ★", updated: "uppdaterad {d}",
    byA: "av {a}", first: "först utgiven {y}", editions: "{n} utgåvor", moreBooks: "Fler böcker", etal: "m.fl.", cites: "citerad {n} gånger", inJ: "i {j}",
    aboutH: "Så fungerar Clauder",
    about1: "Clauder är en sökmotor som körs helt i din webbläsare. Den har ingen egen server: varje sökning skickas direkt till öppna källor som tillåter det, och svaren sätts ihop och visas här.",
    aboutSrc: "Källor", aboutIA: "Direktsvar – prova", aboutBang: "Genvägar – skriv !kod före eller efter sökningen",
    aboutRank: "Sidorna här rankas med Clauders eget index: BM25 (samma grundidé som många sökmotorer), plus matchning av ordbörjan, sammansatta ord och stavfel.",
    aboutPriv: "Integritet: Clauder använder inga kakor och ingen spårning. Sökhistoriken sparas bara i din webbläsare (kan stängas av). Källorna ser din sökning och din IP-adress, som när du besöker dem direkt.",
    aboutAdd: "Tips: i många webbläsare kan du lägga till Clauder som sökmotor (högerklicka i adressfältet eller se sökmotorinställningarna).",
    srcAll: "Allt: Wikipedia och sidorna här", srcImg: "Bilder: Openverse (fritt licensierade), annars Wikimedia Commons", srcNews: "Nyheter: Hacker News och Wikinews",
    srcCode: "Kod: Stack Overflow och GitHub", srcBooks: "Böcker: Open Library", srcSci: "Forskning: Crossref", srcIA: "Direktsvar: Open-Meteo, Frankfurter (ECB), Wiktionary",
    wmo: { 0: "Klart", 1: "Mest klart", 2: "Halvklart", 3: "Mulet", 45: "Dimma", 48: "Rimfrost-dimma", 51: "Lätt duggregn", 53: "Duggregn", 55: "Kraftigt duggregn", 56: "Underkylt duggregn", 57: "Underkylt duggregn", 61: "Lätt regn", 63: "Regn", 65: "Kraftigt regn", 66: "Underkylt regn", 67: "Underkylt regn", 71: "Lätt snöfall", 73: "Snöfall", 75: "Kraftigt snöfall", 77: "Snökorn", 80: "Regnskurar", 81: "Regnskurar", 82: "Kraftiga skurar", 85: "Snöbyar", 86: "Kraftiga snöbyar", 95: "Åska", 96: "Åska med hagel", 99: "Åska med hagel" }
  },
  en: {
    back: "← All sites", label: "Search with Clauder", ph: "Search or ask a question …", clear: "Clear", search: "Search", sugA: "Suggestions",
    tagline: "Search Wikipedia, open sources and the sites here – without tracking.", tabsA: "Result type",
    tAll: "All", tImages: "Images", tNews: "News", tCode: "Code", tBooks: "Books", tScience: "Research", panelA: "Facts",
    aboutS: "About Clauder", setS: "Settings", optHist: "Save search history in this browser", clearHist: "Clear history", histCleared: "History cleared.",
    optNew: "Open results in a new tab", optWiki: "Wikipedia in", wAuto: "the page language", close: "Close",
    optSem: "AI suggestions: find pages with a similar meaning (loads 90 kB)", semH: "🧠 AI suggestions – similar meaning", semNote: "Found by meaning, not exact words. Experimental: a language model (multilingual-e5) worked out in advance which pages words belong with.",
    mic: "Voice search", micTitle: "Voice search. Choose in the settings whether speech is understood by the browser's cloud service or by an AI model on this computer.",
    optVoice: "Voice search", vBrowser: "the browser's speech recognition (audio is sent to a cloud service)", vLocal: "local AI model (audio stays on the computer)",
    vConsent: "Local voice search: the first time, a speech recognition model is downloaded (about {mb} MB). It is kept in the browser and the audio never leaves the computer. Continue?",
    vLoading: "Loading speech recognition … {p}", vListening: "Listening … (stops when you go quiet)", vThinking: "Understanding the speech …", vNothing: "Heard no speech.", listening: "Listening … say what you want to search for", micErr: "Voice search did not work ({e}).", micDenied: "Allow the microphone to use voice search.",
    fine: "Clauder is a personal hobby project. Searches go straight from your browser to the sources; nothing is stored on a server.",
    ex: ["solar system", "weather in london", "12*(3+4)^2", "100 usd to eur", "days until new year", "define serendipity", "chess", "!gh three.js"],
    meta: "{n} results · {s} s · {src}", metaNone: "{s} s · {src}", searching: "Searching …",
    noRes: "No results for “{q}”.", noTip: "Try other or fewer words, check the spelling or switch tabs.", didYou: "Did you mean:",
    more: "More results", srcErr: "{src} is not responding right now.", retry: "Try again", fromSites: "From the sites here", site: "Page on nqu97.github.io",
    readMore: "Read more on Wikipedia", onMap: "Show on map", imgsOf: "Images", wikiLang: "Wikipedia",
    calcL: "Calculator", convL: "Conversion", alsoL: "Same as", curL: "Currency · ECB rate {d}", curErr: "Could not load the exchange rate right now.",
    weatherL: "Weather", feels: "Feels like {v}°", wind: "Wind {v} m/s", hum: "Humidity {v} %", rainP: "{v} % rain", wErr: "Found no place called “{p}”.", wxErr: "Could not load the weather right now. Try again in a moment.",
    timeL: "Time", utc: "UTC{o}", diff: "{h} h {dir} your time", ahead: "ahead of", behind: "behind", same: "Same time as you",
    defL: "Definition", fromWikt: "From Wiktionary", fromWiktEn: "From Wiktionary", defErr: "Found no definition of “{w}”.",
    coinL: "Coin flip", heads: "Heads", tails: "Tails", again: "Again", diceL: "Dice", sum: "Sum {v}", randL: "Random number {a}–{b}",
    pwL: "Strong password", pwNote: "Made in your browser with crypto.getRandomValues – sent nowhere.", newOne: "New", copy: "Copy", copied: "Copied!",
    uuidL: "UUID v4", colorL: "Colour", cdL: "Countdown", cdDays: "{n} days until {x}", cdOne: "1 day until {x}", cdToday: "{x} is today! 🎉",
    bang: "Going to {name} …", hist: "Earlier search", remove: "Remove",
    license: "Licence", by: "by {a}", openSrc: "Open source page", moreImg: "More images", imgVia: "Images from {src} – check the licence before you use them.",
    points: "{p} points", comments: "{c} comments", sortRel: "Most relevant", sortNew: "Newest", hnH: "Hacker News", wnH: "Wikinews",
    soH: "Questions and answers – Stack Overflow", ghH: "Projects – GitHub", answers: "{n} answers", votes: "{n} votes", answered: "answered", stars: "{n} ★", updated: "updated {d}",
    byA: "by {a}", first: "first published {y}", editions: "{n} editions", moreBooks: "More books", etal: "et al.", cites: "cited {n} times", inJ: "in {j}",
    aboutH: "How Clauder works",
    about1: "Clauder is a search engine that runs entirely in your browser. It has no server of its own: each search is sent straight to open sources that allow it, and the answers are combined and shown here.",
    aboutSrc: "Sources", aboutIA: "Instant answers – try", aboutBang: "Shortcuts – type !code before or after your search",
    aboutRank: "The sites here are ranked by Clauder’s own index: BM25 (the same basic idea many search engines use), plus matching of word starts, compound words and typos.",
    aboutPriv: "Privacy: Clauder uses no cookies and no tracking. Search history is kept only in your browser (you can turn it off). The sources see your search and your IP address, just as when you visit them directly.",
    aboutAdd: "Tip: many browsers let you add Clauder as a search engine (right-click the address bar or see the search engine settings).",
    srcAll: "All: Wikipedia and the sites here", srcImg: "Images: Openverse (openly licensed), otherwise Wikimedia Commons", srcNews: "News: Hacker News and Wikinews",
    srcCode: "Code: Stack Overflow and GitHub", srcBooks: "Books: Open Library", srcSci: "Research: Crossref", srcIA: "Instant answers: Open-Meteo, Frankfurter (ECB), Wiktionary",
    wmo: { 0: "Clear", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast", 45: "Fog", 48: "Rime fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Freezing drizzle", 57: "Freezing drizzle", 61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Rain showers", 81: "Rain showers", 82: "Heavy showers", 85: "Snow showers", 86: "Heavy snow showers", 95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail" }
  }
};
const WICON = c => c === 0 ? "☀️" : c === 1 ? "🌤️" : c === 2 ? "⛅" : c === 3 ? "☁️" : c <= 48 ? "🌫️" : c <= 57 ? "🌦️" : c <= 67 ? "🌧️" : c <= 77 ? "🌨️" : c <= 82 ? "🌦️" : c <= 86 ? "🌨️" : "⛈️";
const TABS = ["all", "images", "news", "code", "books", "science"];

/* ---------- state & settings ---------- */
const st = { q: "", tab: "all", run: 0, more: {}, news: "rel" };
const set = Object.assign({ hist: true, newTab: false, wiki: "auto", sem: true, voice: "" }, S.get("clauder:set", {}));
let hist = S.get("clauder:hist", []);
const saveSet = () => S.set("clauder:set", set);
const wl = () => set.wiki === "auto" ? (KIT.lang === "en" ? "en" : "sv") : set.wiki;
const loc = () => KIT.lang === "en" ? "en-GB" : "sv-SE";
const nf = (v, max = 10) => new Intl.NumberFormat(loc(), { maximumFractionDigits: max }).format(v);
const fmtDate = (d, o = { year: "numeric", month: "short", day: "numeric" }) => new Intl.DateTimeFormat(loc(), o).format(d);
let clockTimer = null;

/* ---------- helpers ---------- */
const cache = new Map();
function getJSON(url, ms = 9000) {
  if (cache.has(url)) return cache.get(url);
  const p = (async () => {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, referrerPolicy: "no-referrer", credentials: "omit" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(tm); }
  })();
  cache.set(url, p);
  p.catch(() => cache.delete(url));
  return p;
}
const parser = new DOMParser();
const strip = h => (parser.parseFromString(String(h == null ? "" : h), "text/html").body.textContent || "").replace(/\s+/g, " ").trim();
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function hl(text, terms) {
  text = String(text || "");
  const ts = [...new Set(terms || [])].filter(x => x.length > 1).sort((a, b) => b.length - a.length).slice(0, 14);
  if (!ts.length) return E(text);
  const re = new RegExp("(" + ts.map(reEsc).join("|") + ")", "giu");
  return text.split(re).map((p, i) => i % 2 ? `<mark>${E(p)}</mark>` : E(p)).join("");
}
function safe(u) {
  u = String(u || "").trim();
  if (u.startsWith("//")) u = "https:" + u;
  try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch (e) { return null; }
}
const tgt = () => set.newTab ? ' target="_blank" rel="noopener noreferrer"' : ' rel="noreferrer"';
function crumbs(u) {
  try {
    const x = new URL(u);
    const parts = decodeURIComponent(x.pathname).split("/").filter(Boolean).slice(0, 3).map(p => p.replace(/_/g, " "));
    return [x.host.replace(/^www\./, "")].concat(parts).join(" › ");
  } catch (e) { return ""; }
}
const shorten = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + " …" : s; };
const words = q => CL.tokenize(q);

function card(o) {
  const u = safe(o.url); if (!u) return "";
  const th = o.thumb && safe(o.thumb);
  return `<article class="r">
    ${th ? `<img class="rt" src="${E(th)}" alt="" loading="lazy">` : ""}
    <div class="rs"><span class="fav" style="--c:${E(o.color || "#64748b")}">${E(o.badge || "•")}</span><span class="rsrc"><b>${E(o.src)}</b><cite>${E(crumbs(u))}</cite></span></div>
    <h3><a href="${E(u)}"${tgt()}>${hl(o.title, o.terms)}</a></h3>
    ${o.desc ? `<p class="rd">${E(o.desc)}</p>` : ""}
    ${o.snippet ? `<p>${hl(o.snippet, o.terms)}</p>` : ""}${o.extra || ""}
  </article>`;
}
const errBox = (src, tab) => `<div class="err">⚠️ ${E(t("srcErr", { src }))} <button type="button" data-act="retry" data-tab="${E(tab)}">${E(t("retry"))}</button></div>`;
const skeleton = () => `<div class="sk">${"<div></div>".repeat(5)}</div>`;
function setMeta(n, t0, srcs) {
  const s = nf((performance.now() - t0) / 1000, 2);
  $("#meta").textContent = n ? t("meta", { n: nf(n), s, src: srcs.join(", ") }) : t("metaNone", { s, src: srcs.join(", ") });
}

/* ---------- own index (the sites in this repository) ---------- */
let ownP = null;
function loadOwn() {
  if (!ownP) {
    // This repository has no full-text index: the own search is built from the site list (title, description, tags).
    ownP = getJSON("../manifest.json", 15000).then(m => {
      const docs = (Array.isArray(m && m.sites) ? m.sites : []).filter(s => s && s.slug && s.slug !== "clauder").map(s => {
        const title = String(s.title || s.slug), desc = String(s.description || "");
        // the folder name counts as words too ("todo-app" answers a search for "todo"); the tags are searched, not shown
        return { slug: s.slug, svT: title, enT: title, title, desc, text: (String(s.slug).replace(/-/g, " ") + " " + (Array.isArray(s.tags) ? s.tags.join(" ") : "")).trim(), url: new URL("../" + s.slug + "/", location.href).href };
      });
      return CL.buildIndex(docs);
    });
    ownP.catch(() => { ownP = null; });
  }
  return ownP;
}
const ownTitle = d => KIT.lang === "en" ? d.enT : d.svT;

/* ---------- AI suggestions: a word→page table distilled from a multilingual sentence model (see scripts/semantic) ---------- */
let semP = null;
const loadSem = () => semP || (semP = getJSON("semantic.json", 15000).catch(e => { semP = null; throw e; }));
const STEMS = ["arnas", "ernas", "ornas", "arna", "erna", "orna", "ande", "ende", "aren", "ens", "ets", "are", "ar", "er", "or", "en", "et", "na", "s"];
async function semantic(q, idx, skipUrls) {
  const sem = await loadSem(), score = new Map();
  const words = CL.tokenize(q).filter(w => w.length >= 3);
  for (const w of words) {
    let e = sem.words[w];
    if (!e) for (const s of STEMS) if (w.length - s.length >= 4 && w.endsWith(s) && (e = sem.words[w.slice(0, -s.length)])) break;
    if (!e) continue;
    for (const [i, sc] of e) score.set(i, (score.get(i) || 0) + sc / words.length);
  }
  const bySlug = Object.fromEntries(idx.docs.map(d => [d.slug, d]));
  const ranked = [...score].sort((a, b) => b[1] - a[1]);
  if (!ranked.length || ranked[0][1] < 13) return [];
  const best = ranked[0][1];
  return ranked.filter(([, sc]) => sc >= best * 0.75).map(([i]) => bySlug[sem.sites[i]]).filter(d => d && !skipUrls.includes(d.url)).slice(0, 3).map(d => ({
    url: d.url, title: ownTitle(d), desc: d.desc, snippet: "", src: "nqu97.github.io", badge: "🧠", color: "#a78bfa", terms: []
  }));
}

/* ---------- voice search (Web Speech API, where the browser has it) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function voice() {
  if (!SR) return;
  if (rec) { rec.stop(); return; }
  rec = new SR();
  rec.lang = KIT.lang === "en" ? "en-GB" : "sv-SE"; rec.interimResults = true; rec.maxAlternatives = 1;
  const btn = $("#mic"), before = $("#q").placeholder;
  btn.setAttribute("aria-pressed", "true"); $("#q").placeholder = t("listening"); $("#q").value = "";
  rec.onresult = e => {
    const r = e.results[e.results.length - 1], text = r[0].transcript.trim();
    $("#q").value = text; $("#clear").hidden = !text;
    if (r.isFinal && text) { rec.stop(); go(text.replace(/[.!?]$/, "")); }
  };
  rec.onerror = e => { $("#meta").textContent = e.error === "not-allowed" || e.error === "service-not-allowed" ? t("micDenied") : t("micErr", { e: e.error }); };
  rec.onend = () => { btn.setAttribute("aria-pressed", "false"); $("#q").placeholder = before; rec = null; };
  try { rec.start(); } catch (e) { rec = null; btn.setAttribute("aria-pressed", "false"); }
}

/* local voice search: Whisper in a Web Worker (../_kit/voice.js), nothing leaves the computer */
let localJob = null;
const voiceMode = () => set.voice || (SR ? "browser" : "local");
async function voiceLocal() {
  if (localJob) { localJob.stop(); return; }
  const lang = KIT.lang === "en" ? "en" : "sv", btn = $("#mic"), before = $("#q").placeholder;
  let v;
  try { v = await import("../_kit/voice.js"); } catch (e) { $("#meta").textContent = t("micErr", { e: e.message }); return; }
  if (!v.hasConsent(lang)) { if (!confirm(t("vConsent", { mb: v.MODELS[lang].mb }))) return; v.giveConsent(lang); }
  btn.setAttribute("aria-pressed", "true"); $("#q").value = "";
  localJob = v.listen({ lang, onState: (state, info) => {
    $("#q").placeholder = state === "loading" ? t("vLoading", { p: info && info.total ? Math.round(info.ratio * 100) + " %" : "" }) : state === "listening" ? t("vListening") : t("vThinking");
  } });
  try {
    const text = await localJob.promise;
    if (text) { $("#q").value = text; $("#clear").hidden = false; go(text.replace(/[.!?]$/, "")); } else $("#meta").textContent = t("vNothing");
  } catch (e) { $("#meta").textContent = e && e.name === "NotAllowedError" ? t("micDenied") : t("micErr", { e: e && e.message || e }); }
  finally { btn.setAttribute("aria-pressed", "false"); $("#q").placeholder = before; localJob = null; }
}

/* ---------- instant answers ---------- */
async function geocode(place) {
  const d = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${enc(place)}&count=1&language=${KIT.lang === "en" ? "en" : "sv"}`);
  const r = d.results && d.results[0];
  if (!r) throw new Error("noplace");
  return r;
}
const placeName = r => [r.name, r.admin1 && r.admin1 !== r.name ? r.admin1 : null, r.country].filter(Boolean).join(", ");
const ia = (label, body, cls = "") => `<section class="ia ${cls}" aria-label="${E(label)}"><p class="ia-l">${E(label)}</p>${body}</section>`;
const copyBtn = text => `<button type="button" class="mini" data-copy="${E(text)}">${E(t("copy"))}</button>`;
function rand(n) { const a = new Uint32Array(1), lim = Math.floor(0x100000000 / n) * n; do crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; }
function password(len = 20) { const cs = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#$%&*+-=?@_"; let p = ""; for (let i = 0; i < len; i++) p += cs[rand(cs.length)]; return p; }

async function instant(q) {
  const it = CL.intent(q);
  if (!it) return "";
  const L = t;
  switch (it.type) {
    case "calc":
      return ia(L("calcL"), `<p class="ia-q">${E(it.expr)} =</p><p class="ia-v">${E(nf(it.value))}</p>${copyBtn(String(it.value))}`, "calc");
    case "convert": {
      const others = [...new Set(Object.values(CL.UNITS).filter(u => u.kind === it.kind).map(u => u.label))].filter(l => l !== it.from && l !== it.to).slice(0, 6);
      const alt = others.map(l => { const key = Object.keys(CL.UNITS).find(k => CL.UNITS[k].label === l); const r = CL.parseConvert(`${it.n} ${it.from.toLowerCase()} i ${key}`) || CL.parseConvert(`${it.n} ${Object.keys(CL.UNITS).find(k => CL.UNITS[k].label === it.from)} i ${key}`); return r ? `<span>${E(nf(r.value, 6))} ${E(l)}</span>` : ""; }).join("");
      return ia(L("convL"), `<p class="ia-q">${E(nf(it.n))} ${E(it.from)} =</p><p class="ia-v">${E(nf(it.value, 6))} ${E(it.to)}</p>${alt ? `<p class="ia-alt"><b>${E(L("alsoL"))}</b> ${alt}</p>` : ""}`);
    }
    case "currency": {
      try {
        const d = await getJSON(`https://api.frankfurter.dev/v1/latest?from=${it.from}&to=${it.to}`);
        const r = d.rates[it.to];
        return ia(L("curL", { d: d.date }), `<p class="ia-q">${E(nf(it.n))} ${it.from} =</p><p class="ia-v">${E(nf(it.n * r, 2))} ${it.to}</p><p class="ia-alt">1 ${it.from} = ${E(nf(r, 4))} ${it.to} · 1 ${it.to} = ${E(nf(1 / r, 4))} ${it.from}</p>`);
      } catch (e) { return ia(L("convL"), `<p class="muted">${E(L("curErr"))}</p>`); }
    }
    case "weather": {
      try {
        const g = await geocode(it.place);
        const w = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${g.latitude}&longitude=${g.longitude}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,relative_humidity_2m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5&wind_speed_unit=ms`);
        const c = w.current, wm = L("wmo") || {};
        const days = w.daily.time.map((d, i) => `<li><b>${E(i ? fmtDate(new Date(d + "T12:00"), { weekday: "short" }) : (KIT.lang === "en" ? "Today" : "I dag"))}</b><span class="wi">${WICON(w.daily.weather_code[i])}</span><span>${Math.round(w.daily.temperature_2m_max[i])}° <small>${Math.round(w.daily.temperature_2m_min[i])}°</small></span>${w.daily.precipitation_probability_max[i] != null ? `<small>${E(L("rainP", { v: w.daily.precipitation_probability_max[i] }))}</small>` : ""}</li>`).join("");
        return ia(`${L("weatherL")} · ${placeName(g)}`, `<div class="wx"><span class="wbig">${WICON(c.weather_code)}</span><div><p class="ia-v">${Math.round(c.temperature_2m)}°C</p><p>${E(wm[c.weather_code] || "")}</p></div><ul class="wmeta"><li>${E(L("feels", { v: Math.round(c.apparent_temperature) }))}</li><li>${E(L("wind", { v: nf(c.wind_speed_10m, 1) }))}</li><li>${E(L("hum", { v: c.relative_humidity_2m }))}</li></ul></div><ul class="days">${days}</ul><p class="src">Open-Meteo</p>`, "weather");
      } catch (e) { return ia(L("weatherL"), `<p class="muted">${E(e.message === "noplace" ? L("wErr", { p: it.place }) : L("wxErr"))}</p>`); }
    }
    case "time": {
      try {
        const g = await geocode(it.place);
        const tz = g.timezone;
        const off = () => { const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" }).formatToParts(new Date()).find(x => x.type === "timeZoneName"); return (p ? p.value : "GMT").replace("GMT", "") || "+00:00"; };
        const mins = o => { const m = o.match(/([+-])(\d{2}):?(\d{2})?/); return m ? (m[1] === "-" ? -1 : 1) * (+m[2] * 60 + +(m[3] || 0)) : 0; };
        const dm = mins(off()) + new Date().getTimezoneOffset();
        const diff = dm === 0 ? L("same") : L("diff", { h: nf(Math.abs(dm) / 60, 2), dir: dm > 0 ? L("ahead") : L("behind") });
        const html = ia(`${L("timeL")} · ${placeName(g)}`, `<p class="ia-v clock" data-tz="${E(tz)}"></p><p class="clockd" data-tz="${E(tz)}"></p><p class="ia-alt">${E(tz)} · ${E(L("utc", { o: off() }))} · ${E(diff)}</p>`, "time");
        setTimeout(tickClock, 0);
        return html;
      } catch (e) { return e.message === "noplace" ? ia(L("timeL"), `<p class="muted">${E(L("wErr", { p: it.place }))}</p>`) : ""; }
    }
    case "define": {
      const tryWord = async w => getJSON(`https://en.wiktionary.org/api/rest_v1/page/definition/${enc(w)}`);
      let d = null;
      try { d = await tryWord(it.word); } catch (e) { try { d = await tryWord(it.word.toLowerCase()); } catch (e2) { d = null; } }
      if (!d) return ia(L("defL"), `<p class="muted">${E(L("defErr", { w: it.word }))}</p>`);
      const key = KIT.lang === "sv" && d.sv ? "sv" : d.en ? "en" : Object.keys(d)[0];
      const blocks = (d[key] || []).slice(0, 3).map(e => `<p class="pos">${E(e.partOfSpeech)}${e.language && key !== "en" ? ` · ${E(e.language)}` : ""}</p><ol>${(e.definitions || []).map(x => strip(x.definition)).filter(Boolean).slice(0, 3).map(x => `<li>${E(x)}</li>`).join("")}</ol>`).join("");
      return ia(`${L("defL")} · ${it.word}`, `${blocks}<p class="src"><a href="https://en.wiktionary.org/wiki/${enc(it.word)}"${tgt()}>${E(KIT.lang === "sv" ? L("fromWikt") : L("fromWiktEn"))}</a></p>`, "define");
    }
    case "coin": return ia(L("coinL"), `<p class="ia-v">${rand(2) ? "🪙 " + E(L("heads")) : "🪙 " + E(L("tails"))}</p><button type="button" class="mini" data-act="again">${E(L("again"))}</button>`);
    case "dice": {
      const rolls = Array.from({ length: it.n }, () => 1 + rand(it.sides));
      const face = v => it.sides === 6 ? "⚀⚁⚂⚃⚄⚅"[v - 1] : v;
      return ia(`${L("diceL")} · ${it.n}d${it.sides}`, `<p class="ia-v dice">${rolls.map(v => `<span title="${v}">${face(v)}</span>`).join(" ")}</p>${it.n > 1 ? `<p>${E(L("sum", { v: rolls.reduce((a, b) => a + b, 0) }))}</p>` : ""}<button type="button" class="mini" data-act="again">${E(L("again"))}</button>`);
    }
    case "random": return ia(L("randL", { a: it.a, b: it.b }), `<p class="ia-v">${it.a + rand(it.b - it.a + 1)}</p><button type="button" class="mini" data-act="again">${E(L("again"))}</button>`);
    case "password": { const p = password(); return ia(L("pwL"), `<p class="ia-v mono">${E(p)}</p><p class="muted">${E(L("pwNote"))}</p>${copyBtn(p)} <button type="button" class="mini" data-act="again">${E(L("newOne"))}</button>`); }
    case "uuid": { const u = crypto.randomUUID ? crypto.randomUUID() : "–"; return ia(L("uuidL"), `<p class="ia-v mono">${E(u)}</p>${copyBtn(u)} <button type="button" class="mini" data-act="again">${E(L("newOne"))}</button>`); }
    case "color": {
      const c = CL.hexInfo(it.hex);
      return ia(L("colorL"), `<div class="sw" style="background:${it.hex};color:${c.text}">${E(it.hex)}</div><p class="ia-alt mono">HEX ${E(it.hex)} · RGB ${c.r}, ${c.g}, ${c.b} · HSL ${c.h}°, ${c.s} %, ${c.l} %</p>${copyBtn(it.hex)}`);
    }
    case "countdown": {
      const x = it.label;
      const txt = it.days === 0 ? L("cdToday", { x }) : it.days === 1 ? L("cdOne", { x }) : L("cdDays", { n: nf(it.days), x });
      return it.days < 0 ? "" : ia(L("cdL"), `<p class="ia-v">${E(nf(it.days))}</p><p>${E(txt)} · ${E(fmtDate(it.date, { weekday: "long", year: "numeric", month: "long", day: "numeric" }))}</p>`);
    }
  }
  return "";
}
function tickClock() {
  clearInterval(clockTimer);
  const els = $$(".clock[data-tz], .clockd[data-tz]");
  if (!els.length) return;
  const upd = () => els.forEach(el => {
    const tz = el.dataset.tz;
    el.textContent = el.classList.contains("clock")
      ? new Intl.DateTimeFormat(loc(), { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date())
      : new Intl.DateTimeFormat(loc(), { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
  });
  upd(); clockTimer = setInterval(upd, 1000);
}

/* ---------- tab: all ---------- */
async function runAll(q, run) {
  const t0 = performance.now(), lang = wl(), terms = words(q);
  const wikiP = getJSON(`https://${lang}.wikipedia.org/w/rest.php/v1/search/page?q=${enc(q)}&limit=30`).then(d => d.pages || []);
  const sugP = getJSON(`https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${enc(q)}&srinfo=suggestion&srprop=&srlimit=1&format=json&origin=*`, 5000).then(d => (d.query && d.query.searchinfo && d.query.searchinfo.suggestion) || null).catch(() => null);
  const [insR, wikiR, ownR] = await Promise.allSettled([instant(q), wikiP, loadOwn().then(idx => ({ idx, res: CL.search(idx, q) }))]);
  if (run !== st.run) return;
  const ins = insR.status === "fulfilled" ? insR.value : "";
  const pages = wikiR.status === "fulfilled" ? wikiR.value : null;
  const own = ownR.status === "fulfilled" ? ownR.value : null;

  const wiki = (pages || []).map(p => ({
    url: `https://${lang}.wikipedia.org/wiki/${enc(p.key)}`, title: p.title, desc: p.description || "", snippet: strip(p.excerpt),
    src: "Wikipedia", badge: "W", color: "#94a3b8", thumb: p.thumbnail && p.thumbnail.url, terms
  }));
  let ownHits = [];
  if (own && own.res.length) {
    const top = own.res[0].score;
    ownHits = own.res.filter(r => r.score >= Math.max(1.5, top * 0.3)).slice(0, 3).map(r => ({
      url: r.doc.url, title: ownTitle(r.doc), snippet: CL.snippet(r.doc.desc, own.res.terms), desc: "",
      src: "nqu97.github.io", badge: "n", color: "#2dd4bf", terms: own.res.terms
    }));
  }
  let semHits = [];
  if (set.sem && own && !ownHits.length) { // only when the word search found nothing on the site
    try { semHits = await semantic(q, own.idx, ownHits.map(h => h.url)); } catch (e) { semHits = []; }
    if (run !== st.run) return;
  }
  const total = wiki.length + ownHits.length + semHits.length;
  const srcs = ["Wikipedia", "nqu97"];

  let sug = await Promise.race([sugP, new Promise(r => setTimeout(() => r(null), 1200))]);
  if (run !== st.run) return;
  if (!sug && !ins && !wiki.length && !ownHits.length && own) sug = CL.suggest(own.idx, q);
  if (sug && sug.toLowerCase() === q.toLowerCase()) sug = null;

  let html = ins;
  if (sug) html += `<p class="dym">${E(t("didYou"))} <a href="?q=${enc(sug)}" data-q="${E(sug)}"><b><i>${E(sug)}</i></b></a></p>`;
  if (pages === null) html += errBox("Wikipedia", "all");
  const ownBlock = ownHits.length ? `<section class="own"><h2>${E(t("fromSites"))}</h2>${ownHits.map(card).join("")}</section>` : "";
  const first = wiki.slice(0, 1).map(card).join(""), rest = wiki.slice(1, 10).map(card).join("");
  const semBlock = semHits.length ? `<section class="own sem"><h2>${E(t("semH"))}</h2><p class="semnote">${E(t("semNote"))}</p>${semHits.map(card).join("")}</section>` : "";
  html += first + ownBlock + semBlock + rest;
  if (wiki.length > 10) html += `<div class="morewrap"><button type="button" class="more" data-act="moreWiki">${E(t("more"))}</button></div><div id="wikiMore" hidden>${wiki.slice(10).map(card).join("")}</div>`;
  if (!total && !ins && pages !== null) html += `<div class="none"><p>${E(t("noRes", { q }))}</p><p class="muted">${E(t("noTip"))}</p></div>`;
  $("#results").innerHTML = html;
  setMeta(total, t0, srcs);
  tickClock();

  // knowledge panel for the top hit when it is clearly what was searched for
  const p0 = pages && pages[0];
  $("#panel").innerHTML = "";
  if (p0 && looksLike(q, p0.title)) {
    try {
      const s = await getJSON(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${enc(p0.key)}`);
      if (run !== st.run || s.type === "disambiguation") return;
      const img = s.thumbnail && safe(s.thumbnail.source), page = safe(s.content_urls && s.content_urls.desktop && s.content_urls.desktop.page);
      const geo = s.coordinates ? `<a href="https://www.openstreetmap.org/?mlat=${+s.coordinates.lat}&mlon=${+s.coordinates.lon}#map=9/${+s.coordinates.lat}/${+s.coordinates.lon}"${tgt()}>🗺️ ${E(t("onMap"))}</a>` : "";
      $("#panel").innerHTML = `<div class="kp">${img ? `<img src="${E(img)}" alt="${E(s.title)}">` : ""}<h2>${E(s.title)}</h2>${s.description ? `<p class="kd">${E(s.description)}</p>` : ""}<p class="kx">${E(shorten(s.extract, 620))}</p><p class="kl">${page ? `<a href="${E(page)}"${tgt()}>${E(t("readMore"))} ↗</a>` : ""}${geo}<button type="button" class="linkish" data-act="tab" data-tab="images">🖼️ ${E(t("imgsOf"))}</button></p></div>`;
    } catch (e) { /* the panel is optional */ }
  }
}
function looksLike(q, title) {
  const a = q.toLowerCase().trim(), b = title.toLowerCase().replace(/\s*\(.*\)$/, "").trim();
  if (a === b) return true;
  if (a.length >= 4 && (b.startsWith(a) || a.startsWith(b)) && Math.abs(a.length - b.length) <= 4) return true;
  const ta = words(a), tb = words(b);
  return tb.length > 0 && tb.length <= 4 && tb.every(w => ta.includes(w)) && ta.length <= tb.length + 1;
}

/* ---------- tab: images ---------- */
let imgItems = [];
async function runImages(q, run, page = 1) {
  const t0 = performance.now();
  let items = [], src = "Openverse";
  try {
    const d = await getJSON(`https://api.openverse.org/v1/images/?q=${enc(q)}&page_size=30&page=${page}&mature=false`);
    items = (d.results || []).map(r => ({ thumb: r.thumbnail || r.url, full: r.url, title: r.title || "", by: r.creator || "", lic: `${(r.license || "").toUpperCase()} ${r.license_version || ""}`.trim(), page: r.foreign_landing_url, prov: r.source || r.provider || "" }));
  } catch (e) {
    src = "Wikimedia Commons";
    try {
      const d = await getJSON(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${enc("filetype:bitmap " + q)}&gsrnamespace=6&gsrlimit=30&gsroffset=${(page - 1) * 30}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=420&iiextmetadatafilter=Artist|LicenseShortName&format=json&origin=*`);
      const pages = Object.values((d.query && d.query.pages) || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
      items = pages.filter(p => p.imageinfo).map(p => { const ii = p.imageinfo[0], m = ii.extmetadata || {}; return { thumb: ii.thumburl || ii.url, full: ii.url, title: p.title.replace(/^File:|^Fil:/, "").replace(/\.\w+$/, ""), by: strip(m.Artist && m.Artist.value), lic: strip(m.LicenseShortName && m.LicenseShortName.value), page: ii.descriptionurl, prov: "Wikimedia Commons" }; });
    } catch (e2) { if (run === st.run) { $("#results").innerHTML = errBox("Openverse / Wikimedia Commons", "images"); setMeta(0, t0, ["Openverse"]); } return; }
  }
  if (run !== st.run) return;
  items = items.filter(i => safe(i.thumb) && safe(i.page || i.full));
  const start = page === 1 ? 0 : imgItems.length;
  imgItems = page === 1 ? items : imgItems.concat(items);
  const fig = (it, i) => `<figure class="im"><button type="button" data-img="${i}" aria-label="${E(it.title)}"><img src="${E(safe(it.thumb))}" alt="${E(it.title)}" loading="lazy"></button><figcaption>${E(shorten(it.title, 60))}${it.by ? ` <small>${E(t("by", { a: shorten(it.by, 30) }))}</small>` : ""}</figcaption></figure>`;
  if (page === 1) {
    $("#results").innerHTML = items.length
      ? `<p class="note">${E(t("imgVia", { src }))}</p><div class="grid" id="grid">${items.map(fig).join("")}</div>${items.length >= 30 ? `<div class="morewrap"><button type="button" class="more" data-act="moreImg">${E(t("moreImg"))}</button></div>` : ""}`
      : `<div class="none"><p>${E(t("noRes", { q }))}</p><p class="muted">${E(t("noTip"))}</p></div>`;
    setMeta(items.length, t0, [src]);
  } else {
    $("#grid").insertAdjacentHTML("beforeend", items.map((it, i) => fig(it, start + i)).join(""));
    if (items.length < 30) { const b = $("[data-act=moreImg]"); if (b) b.remove(); }
  }
  st.more.img = page;
}
function openImg(i) {
  const it = imgItems[i]; if (!it) return;
  const full = safe(it.full) || safe(it.thumb), page = safe(it.page);
  $("#lbBody").innerHTML = `<img src="${E(full)}" alt="${E(it.title)}"><div class="lbm"><h2>${E(it.title)}</h2><p>${it.by ? E(t("by", { a: it.by })) + " · " : ""}${it.lic ? `${E(t("license"))}: ${E(it.lic)} · ` : ""}${E(it.prov)}</p>${page ? `<a href="${E(page)}"${tgt()}>${E(t("openSrc"))} ↗</a>` : ""}</div>`;
  $("#lb").showModal();
}

/* ---------- tab: news ---------- */
async function runNews(q, run) {
  const t0 = performance.now(), terms = words(q), lang = wl();
  const hnUrl = st.news === "new"
    ? `https://hn.algolia.com/api/v1/search_by_date?query=${enc(q)}&tags=story&hitsPerPage=20&numericFilters=points%3E3`
    : `https://hn.algolia.com/api/v1/search?query=${enc(q)}&tags=story&hitsPerPage=20`;
  const [hn, wn] = await Promise.allSettled([
    getJSON(hnUrl),
    getJSON(`https://${lang}.wikinews.org/w/api.php?action=query&list=search&srsearch=${enc(q)}&srlimit=8&srprop=snippet%7Ctimestamp&format=json&origin=*`)
  ]);
  if (run !== st.run) return;
  const toggle = `<div class="seg" role="group"><button type="button" data-news="rel" aria-pressed="${st.news === "rel"}">${E(t("sortRel"))}</button><button type="button" data-news="new" aria-pressed="${st.news === "new"}">${E(t("sortNew"))}</button></div>`;
  let html = toggle, n = 0;
  if (hn.status === "fulfilled") {
    const hits = (hn.value.hits || []).filter(h => h.title);
    n += hits.length;
    html += `<h2 class="sec">${E(t("hnH"))}</h2>` + hits.map(h => {
      const disc = `https://news.ycombinator.com/item?id=${enc(h.objectID)}`;
      const url = safe(h.url) || disc;
      return card({ url, title: h.title, src: "Hacker News", badge: "Y", color: "#f97316", terms,
        extra: `<p class="rmeta">${E(fmtDate(new Date(h.created_at)))} · ${E(t("points", { p: h.points || 0 }))} · <a href="${E(disc)}"${tgt()}>${E(t("comments", { c: h.num_comments || 0 }))}</a></p>` });
    }).join("");
  } else html += errBox("Hacker News", "news");
  if (wn.status === "fulfilled") {
    const r = (wn.value.query && wn.value.query.search) || [];
    n += r.length;
    if (r.length) html += `<h2 class="sec">${E(t("wnH"))}</h2>` + r.map(x => card({ url: `https://${lang}.wikinews.org/wiki/${enc(x.title.replace(/ /g, "_"))}`, title: x.title, snippet: strip(x.snippet), src: "Wikinews", badge: "N", color: "#60a5fa", terms, extra: `<p class="rmeta">${E(fmtDate(new Date(x.timestamp)))}</p>` })).join("");
  }
  if (!n && hn.status === "fulfilled") html += `<div class="none"><p>${E(t("noRes", { q }))}</p><p class="muted">${E(t("noTip"))}</p></div>`;
  $("#results").innerHTML = html;
  setMeta(n, t0, ["Hacker News", "Wikinews"]);
}

/* ---------- tab: code ---------- */
async function runCode(q, run) {
  const t0 = performance.now(), terms = words(q);
  const [so, gh] = await Promise.allSettled([
    getJSON(`https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${enc(q)}&site=stackoverflow&pagesize=8`),
    getJSON(`https://api.github.com/search/repositories?q=${enc(q)}&per_page=8`)
  ]);
  if (run !== st.run) return;
  let html = "", n = 0;
  html += `<h2 class="sec">${E(t("soH"))}</h2>`;
  if (so.status === "fulfilled") {
    const items = so.value.items || []; n += items.length;
    html += items.map(x => card({ url: x.link, title: strip(x.title), src: "Stack Overflow", badge: "S", color: "#f48024", terms,
      extra: `<p class="rmeta">${x.is_answered ? `<span class="ok">✔ ${E(t("answered"))}</span> · ` : ""}${E(t("votes", { n: x.score }))} · ${E(t("answers", { n: x.answer_count }))} · ${E(fmtDate(new Date(x.creation_date * 1000)))}</p><p class="tags">${(x.tags || []).slice(0, 5).map(g => `<span>${E(g)}</span>`).join("")}</p>` })).join("") || `<p class="muted">–</p>`;
  } else html += errBox("Stack Overflow", "code");
  html += `<h2 class="sec">${E(t("ghH"))}</h2>`;
  if (gh.status === "fulfilled") {
    const items = gh.value.items || []; n += items.length;
    html += items.map(x => card({ url: x.html_url, title: x.full_name, snippet: x.description || "", src: "GitHub", badge: "G", color: "#a78bfa", terms,
      extra: `<p class="rmeta">${E(t("stars", { n: nf(x.stargazers_count) }))}${x.language ? ` · ${E(x.language)}` : ""} · ${E(t("updated", { d: fmtDate(new Date(x.pushed_at || x.updated_at)) }))}</p>` })).join("") || `<p class="muted">–</p>`;
  } else html += errBox("GitHub", "code");
  $("#results").innerHTML = html;
  setMeta(n, t0, ["Stack Overflow", "GitHub"]);
}

/* ---------- tab: books ---------- */
async function runBooks(q, run, page = 1) {
  const t0 = performance.now(), terms = words(q);
  let d;
  try { d = await getJSON(`https://openlibrary.org/search.json?q=${enc(q)}&limit=20&page=${page}&fields=key,title,author_name,first_publish_year,cover_i,edition_count`, 12000); }
  catch (e) { if (run === st.run) { $("#results").innerHTML = errBox("Open Library", "books"); setMeta(0, t0, ["Open Library"]); } return; }
  if (run !== st.run) return;
  const docs = d.docs || [];
  const html = docs.map(b => {
    const url = `https://openlibrary.org${String(b.key).startsWith("/") ? b.key : "/" + b.key}`;
    const cover = b.cover_i ? `https://covers.openlibrary.org/b/id/${+b.cover_i}-M.jpg` : null;
    const by = (b.author_name || []).slice(0, 3).join(", ");
    return `<article class="book">${cover ? `<img src="${E(cover)}" alt="" loading="lazy">` : `<div class="nocover">📖</div>`}<div><h3><a href="${E(url)}"${tgt()}>${hl(b.title, terms)}</a></h3>${by ? `<p>${E(t("byA", { a: by }))}</p>` : ""}<p class="rmeta">${b.first_publish_year ? E(t("first", { y: b.first_publish_year })) : ""}${b.edition_count ? ` · ${E(t("editions", { n: b.edition_count }))}` : ""}</p></div></article>`;
  }).join("");
  if (page === 1) {
    $("#results").innerHTML = docs.length ? `<div class="books" id="books">${html}</div>${d.numFound > 20 ? `<div class="morewrap"><button type="button" class="more" data-act="moreBooks">${E(t("moreBooks"))}</button></div>` : ""}` : `<div class="none"><p>${E(t("noRes", { q }))}</p><p class="muted">${E(t("noTip"))}</p></div>`;
    setMeta(d.numFound || 0, t0, ["Open Library"]);
  } else {
    $("#books").insertAdjacentHTML("beforeend", html);
    if (page * 20 >= d.numFound) { const b = $("[data-act=moreBooks]"); if (b) b.remove(); }
  }
  st.more.books = page;
}

/* ---------- tab: science ---------- */
async function runScience(q, run) {
  const t0 = performance.now(), terms = words(q);
  let d;
  try { d = await getJSON(`https://api.crossref.org/works?query=${enc(q)}&rows=15&select=DOI,title,author,issued,container-title,type,is-referenced-by-count`, 12000); }
  catch (e) { if (run === st.run) { $("#results").innerHTML = errBox("Crossref", "science"); setMeta(0, t0, ["Crossref"]); } return; }
  if (run !== st.run) return;
  const items = (d.message && d.message.items) || [];
  const html = items.filter(x => x.title && x.title[0]).map(x => {
    const au = (x.author || []).map(a => [a.given, a.family].filter(Boolean).join(" ")).filter(Boolean);
    const who = au.slice(0, 3).join(", ") + (au.length > 3 ? " " + t("etal") : "");
    const y = x.issued && x.issued["date-parts"] && x.issued["date-parts"][0] && x.issued["date-parts"][0][0];
    const j = x["container-title"] && x["container-title"][0];
    return card({ url: `https://doi.org/${x.DOI}`, title: strip(x.title[0]), src: "Crossref", badge: "R", color: "#34d399", terms,
      extra: `<p class="rmeta">${[who, y, j ? t("inJ", { j: strip(j) }) : "", x["is-referenced-by-count"] ? t("cites", { n: nf(x["is-referenced-by-count"]) }) : ""].filter(Boolean).map(E).join(" · ")}</p><p class="rmeta mono">DOI ${E(x.DOI)}</p>` });
  }).join("");
  $("#results").innerHTML = html || `<div class="none"><p>${E(t("noRes", { q }))}</p><p class="muted">${E(t("noTip"))}</p></div>`;
  setMeta(d.message && d.message["total-results"] || 0, t0, ["Crossref"]);
}

/* ---------- running a search ---------- */
function run() {
  const r = ++st.run, q = st.q;
  clearInterval(clockTimer);
  TABS.forEach(x => $("#app").classList.toggle("t-" + x, x === st.tab));
  $$("#tabs [data-tab]").forEach(b => { const on = b.dataset.tab === st.tab; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
  $("#results").innerHTML = skeleton(); $("#panel").innerHTML = ""; $("#meta").textContent = t("searching");
  ({ all: runAll, images: runImages, news: runNews, code: runCode, books: runBooks, science: runScience })[st.tab](q, r).catch(err => {
    if (r === st.run) $("#results").innerHTML = errBox("Clauder", st.tab);
    console.error(err);
  });
}
function showHome() {
  st.q = ""; ++st.run; clearInterval(clockTimer);
  $("#app").classList.add("home"); $("#app").classList.remove("res");
  $("#q").value = ""; $("#clear").hidden = true;
  $("#results").innerHTML = ""; $("#panel").innerHTML = ""; $("#meta").textContent = "";
  document.title = "Clauder";
}
function go(q, tab = st.tab, push = true) {
  q = String(q || "").trim().slice(0, 200);
  closeSug();
  if (!q) { if (push) history.pushState({}, "", location.pathname); showHome(); return; }
  const bang = CL.parseBang(q, wl());
  if (bang) {
    $("#meta").textContent = t("bang", { name: bang.name });
    location.assign(bang.url);
    return;
  }
  st.q = q; st.tab = TABS.includes(tab) ? tab : "all";
  $("#q").value = q; $("#clear").hidden = false;
  $("#app").classList.remove("home"); $("#app").classList.add("res");
  document.title = `${q} – Clauder`;
  if (push) {
    const url = `?q=${enc(q)}${st.tab !== "all" ? `&t=${st.tab}` : ""}`;
    if (location.search !== url) history.pushState({}, "", url);
  }
  remember(q);
  run();
}
function fromUrl(push = false) {
  const p = new URLSearchParams(location.search);
  const q = p.get("q") || "", tab = p.get("t") || "all";
  st.tab = TABS.includes(tab) ? tab : "all";
  if (q.trim()) go(q, st.tab, push); else showHome();
}

/* ---------- history ---------- */
function remember(q) {
  if (!set.hist) return;
  hist = [q].concat(hist.filter(h => h.toLowerCase() !== q.toLowerCase())).slice(0, 30);
  S.set("clauder:hist", hist);
}

/* ---------- suggestions (autocomplete) ---------- */
let sugItems = [], sugSel = -1, sugTimer = null, sugRun = 0;
function closeSug() { $("#sug").hidden = true; $("#q").setAttribute("aria-expanded", "false"); $("#q").removeAttribute("aria-activedescendant"); sugSel = -1; }
function drawSug() {
  const ul = $("#sug");
  if (!sugItems.length) { closeSug(); return; }
  const v = $("#q").value.trim().toLowerCase();
  ul.innerHTML = sugItems.map((s, i) => {
    const icon = s.kind === "hist" ? "🕘" : s.kind === "site" ? "🧭" : s.kind === "ans" ? "⚡" : "🔍";
    const txt = s.kind === "ans" ? E(s.text) : (v && s.text.toLowerCase().startsWith(v) ? `${E(s.text.slice(0, v.length))}<b>${E(s.text.slice(v.length))}</b>` : `<b>${E(s.text)}</b>`);
    return `<li id="sug-${i}" role="option" aria-selected="${i === sugSel}" data-i="${i}"><span class="si" aria-hidden="true">${icon}</span><span class="st">${txt}${s.sub ? `<small>${E(s.sub)}</small>` : ""}</span>${s.kind === "hist" ? `<button type="button" class="sx" data-rm="${E(s.text)}" aria-label="${E(t("remove"))}: ${E(s.text)}">✕</button>` : ""}</li>`;
  }).join("");
  ul.hidden = false; $("#q").setAttribute("aria-expanded", "true");
  if (sugSel >= 0) $("#q").setAttribute("aria-activedescendant", "sug-" + sugSel); else $("#q").removeAttribute("aria-activedescendant");
}
async function updateSug() {
  const v = $("#q").value, q = v.trim(), r = ++sugRun;
  const lq = q.toLowerCase();
  const items = [];
  const h = hist.filter(x => !lq || (x.toLowerCase().startsWith(lq) && x.toLowerCase() !== lq)).slice(0, lq ? 3 : 6).map(x => ({ kind: "hist", text: x }));
  if (q) {
    const it = CL.intent(q);
    if (it && it.type === "calc") items.push({ kind: "ans", text: `= ${nf(it.value)}`, q });
    if (it && it.type === "convert") items.push({ kind: "ans", text: `= ${nf(it.value, 6)} ${it.to}`, q });
  }
  items.push(...h);
  sugItems = items; sugSel = -1; drawSug();
  if (!q || q.startsWith("!") || q.length > 80) return;
  const lang = wl();
  const [w, own] = await Promise.allSettled([
    getJSON(`https://${lang}.wikipedia.org/w/rest.php/v1/search/title?q=${enc(q)}&limit=6`, 4000),
    loadOwn()
  ]);
  if (r !== sugRun || $("#q").value !== v) return;
  const seen = new Set(items.map(i => i.text.toLowerCase()));
  if (w.status === "fulfilled") {
    (w.value.pages || []).forEach(p => { if (!seen.has(p.title.toLowerCase()) && items.length < 9) { seen.add(p.title.toLowerCase()); items.push({ kind: "wiki", text: p.title, sub: p.description || "" }); } });
  }
  if (own.status === "fulfilled") {
    own.value.docs.filter(d => [d.svT, d.enT].some(x => x.toLowerCase().includes(lq)) && lq.length >= 2).slice(0, 2).forEach(d => {
      const tt = ownTitle(d);
      if (!seen.has(tt.toLowerCase())) { seen.add(tt.toLowerCase()); items.push({ kind: "site", text: tt, sub: t("site"), url: d.url }); }
    });
  }
  sugItems = items; drawSug();
}
function pickSug(i) {
  const s = sugItems[i]; if (!s) return;
  if (s.kind === "site") { location.assign(s.url); return; }
  go(s.kind === "ans" ? s.q : s.text);
}

/* ---------- about & chips ---------- */
function renderStatic() {
  $("#chips").innerHTML = t("ex").map(x => `<button type="button" class="chip" data-q="${E(x)}">${E(x)}</button>`).join("");
  const ex = KIT.lang === "en"
    ? ["2^10/4", "5 km to miles", "100 usd to sek", "weather in tokyo", "time in new york", "define serendipity", "days until christmas", "#38d6c4", "roll a die", "3d6", "random 1-100", "password", "uuid"]
    : ["2^10/4", "5 km i miles", "100 usd i sek", "väder i tokyo", "tid i new york", "vad betyder hygge", "dagar till julafton", "#38d6c4", "kasta tärning", "3d6", "slumpa 1-100", "lösenord", "uuid"];
  const bangs = Object.entries(CL.BANGS).map(([k, v]) => `<li><code>!${E(k)}</code> ${E(v[0])}</li>`).join("");
  $("#aboutBody").innerHTML = `<h2>${E(t("aboutH"))}</h2><p>${E(t("about1"))}</p>
    <h3>${E(t("aboutSrc"))}</h3><ul>${["srcAll", "srcImg", "srcNews", "srcCode", "srcBooks", "srcSci", "srcIA"].map(k => `<li>${E(t(k))}</li>`).join("")}</ul>
    <h3>${E(t("aboutIA"))}</h3><p class="chips left">${ex.map(x => `<button type="button" class="chip" data-q="${E(x)}">${E(x)}</button>`).join("")}</p>
    <h3>${E(t("aboutBang"))}</h3><ul class="bangs">${bangs}</ul>
    <p>${E(t("aboutRank"))}</p><p>${E(t("aboutPriv"))}</p><p class="muted">${E(t("aboutAdd"))}</p>`;
  $("#optHist").checked = set.hist; $("#optNew").checked = set.newTab; $("#optWiki").value = set.wiki; $("#optSem").checked = set.sem !== false;
  $("#mic").title = t("micTitle");
  $("#optVoice").innerHTML = (SR ? `<option value="browser">${E(t("vBrowser"))}</option>` : "") + `<option value="local">${E(t("vLocal"))}</option>`; $("#optVoice").value = voiceMode();
}

/* ---------- events ---------- */
$("#form").addEventListener("submit", e => {
  e.preventDefault();
  if (sugSel >= 0 && !$("#sug").hidden) pickSug(sugSel); else go($("#q").value);
  $("#q").blur();
});
$("#q").addEventListener("input", () => { $("#clear").hidden = !$("#q").value; clearTimeout(sugTimer); sugTimer = setTimeout(updateSug, 140); });
let quietFocus = false; // the page's own autofocus should not pop up the history list
$("#q").addEventListener("focus", () => { if (quietFocus) { quietFocus = false; return; } clearTimeout(sugTimer); sugTimer = setTimeout(updateSug, 60); });
$("#q").addEventListener("blur", () => setTimeout(closeSug, 150));
$("#q").addEventListener("keydown", e => {
  if ($("#sug").hidden && e.key === "ArrowDown") { updateSug(); return; }
  if ($("#sug").hidden) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const n = sugItems.length;
    sugSel = e.key === "ArrowDown" ? (sugSel + 1) % n : (sugSel <= 0 ? n - 1 : sugSel - 1);
    drawSug();
    const s = sugItems[sugSel]; if (s && s.kind !== "ans") $("#q").value = s.text;
  } else if (e.key === "Escape") { closeSug(); }
});
$("#sug").addEventListener("mousedown", e => {
  e.preventDefault();
  const rm = e.target.closest("[data-rm]");
  if (rm) { hist = hist.filter(h => h !== rm.dataset.rm); S.set("clauder:hist", hist); updateSug(); return; }
  const li = e.target.closest("li[data-i]"); if (li) pickSug(+li.dataset.i);
});
$("#clear").addEventListener("click", () => { $("#q").value = ""; $("#clear").hidden = true; $("#q").focus(); });
$("#logo").addEventListener("click", e => { e.preventDefault(); go(""); setTimeout(() => $("#q").focus(), 0); });
$("#tabs").addEventListener("click", e => { const b = e.target.closest("[data-tab]"); if (b && st.q) go(st.q, b.dataset.tab); });
$("#tabs").addEventListener("keydown", e => {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  const i = TABS.indexOf(st.tab), n = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
  go(st.q, n); setTimeout(() => $(`#tabs [data-tab=${n}]`).focus(), 0);
});
document.addEventListener("click", e => {
  const c = e.target.closest("[data-q]");
  if (c && !e.target.closest("#sug")) { e.preventDefault(); go(c.dataset.q, c.closest(".about") ? "all" : st.tab); window.scrollTo(0, 0); return; }
  const a = e.target.closest("[data-act]");
  if (a) {
    const act = a.dataset.act;
    if (act === "retry") { cache.clear(); run(); }
    else if (act === "moreWiki") { $("#wikiMore").hidden = false; a.parentElement.remove(); }
    else if (act === "moreImg") { a.disabled = true; runImages(st.q, st.run, (st.more.img || 1) + 1).finally(() => { a.disabled = false; }); }
    else if (act === "moreBooks") { a.disabled = true; runBooks(st.q, st.run, (st.more.books || 1) + 1).finally(() => { a.disabled = false; }); }
    else if (act === "tab") go(st.q, a.dataset.tab);
    else if (act === "again") { const box = a.closest(".ia"); instant(st.q).then(h => { if (box && h) box.outerHTML = h; }); }
    return;
  }
  const cp = e.target.closest("[data-copy]");
  if (cp) { navigator.clipboard && navigator.clipboard.writeText(cp.dataset.copy).then(() => { const o = cp.textContent; cp.textContent = t("copied"); setTimeout(() => { cp.textContent = o; }, 1200); }).catch(() => {}); return; }
  const im = e.target.closest("[data-img]");
  if (im) { openImg(+im.dataset.img); return; }
  const nw = e.target.closest("[data-news]");
  if (nw) { st.news = nw.dataset.news; run(); }
});
$("#lbx").addEventListener("click", () => $("#lb").close());
$("#lb").addEventListener("click", e => { if (e.target === $("#lb")) $("#lb").close(); });
addEventListener("popstate", () => fromUrl(false));
addEventListener("keydown", e => {
  if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName) && !$("#lb").open) { e.preventDefault(); $("#q").focus(); $("#q").select(); }
});
$("#optHist").addEventListener("change", e => { set.hist = e.target.checked; saveSet(); });
$("#optNew").addEventListener("change", e => { set.newTab = e.target.checked; saveSet(); if (st.q) run(); });
$("#optSem").addEventListener("change", e => { set.sem = e.target.checked; saveSet(); if (st.q) run(); });
const localVoiceOk = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && window.Worker);
if (SR || localVoiceOk) { $("#mic").hidden = false; $("#mic").addEventListener("click", () => voiceMode() === "local" && localVoiceOk ? voiceLocal() : voice()); }
$("#voiceRow").hidden = !(SR || localVoiceOk);
$("#optVoice").addEventListener("change", e => { set.voice = e.target.value; saveSet(); });
$("#optWiki").addEventListener("change", e => { set.wiki = e.target.value; saveSet(); if (st.q) run(); });
$("#clearHist").addEventListener("click", () => { hist = []; S.set("clauder:hist", hist); const b = $("#clearHist"); b.textContent = t("histCleared"); setTimeout(() => { b.textContent = t("clearHist"); }, 1500); });

let booted = false;
KIT.i18n(D, () => {
  renderStatic();
  if (!booted) { booted = true; fromUrl(false); if (!st.q && !matchMedia("(pointer:coarse)").matches) setTimeout(() => { quietFocus = true; $("#q").focus(); }, 50); }
  else if (st.q) run();
});
