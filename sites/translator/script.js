/* Översättaren: Swedish <-> English with OPUS-MT (Helsinki-NLP, Apache 2.0) via transformers.js in the shared AI worker.
   Only the model files are downloaded; the text never leaves the browser. */
"use strict";
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], E = KIT.esc, t = KIT.t;
const D = {
  sv: { title: "Översättaren", h: "Översättaren", back: "← Alla sidor", h1: "Översättaren",
    lead: "Översätt mellan svenska och engelska utan att texten lämnar din dator. En översättningsmodell laddas ner till webbläsaren första gången och körs sedan helt lokalt, även utan internet.",
    trH: "Översätt", sv: "Svenska", en: "Engelska", swapA: "Byt håll", srcL: "Text att översätta", dstL: "Översättning", go: "Översätt", back2: "↩ Översätt tillbaka", copy: "📋 Kopiera", copied: "Kopierat.",
    exL: "Exempel:", ex0: "Vardag", ex1: "Nyhet", ex2: "Ordspråk", rtH: "Tillbaka till originalspråket",
    loading: "Laddar ner modellen ({p} av {t} MB). Det görs bara första gången.", loadingNoSize: "Laddar modellen …", working: "Översätter mening {i} av {n} …", done: "Klart på {s} sekunder.", err: "Något gick fel: {e}", empty: "Skriv något att översätta först.",
    aboutH: "Om översättaren",
    a1: "Modellerna kommer från forskningsprojektet OPUS-MT vid Helsingfors universitet och är tränade på miljontals öppna parallelltexter. De är fria att använda (Apache 2.0). Varje riktning är en egen modell på ungefär 75 MB som laddas ner från Hugging Face första gången och sedan sparas i webbläsaren.",
    a2: "Texten delas upp i meningar som översätts en i taget. Allt räknas i webbläsaren med WebAssembly, så det kan ta några sekunder för en längre text.",
    a3: "Små modeller gör fler fel än de stora tjänsterna: namn, idiom och långa meningar blir ibland konstiga. Knappen ”Översätt tillbaka” visar hur mycket av innehållet som överlever en tur och retur, vilket ofta säger något om kvaliteten.",
    a4: "Det enda sidan hämtar från nätet är själva modellen och programmet som kör den. Texten du skriver skickas aldrig någonstans." },
  en: { title: "Translator", h: "Translator", back: "← All sites", h1: "Translator",
    lead: "Translate between Swedish and English without the text leaving your computer. A translation model is downloaded to the browser the first time and then runs entirely locally, even offline.",
    trH: "Translate", sv: "Swedish", en: "English", swapA: "Swap direction", srcL: "Text to translate", dstL: "Translation", go: "Translate", back2: "↩ Translate back", copy: "📋 Copy", copied: "Copied.",
    exL: "Examples:", ex0: "Everyday", ex1: "News", ex2: "Proverb", rtH: "Back to the original language",
    loading: "Downloading the model ({p} of {t} MB). This only happens the first time.", loadingNoSize: "Loading the model …", working: "Translating sentence {i} of {n} …", done: "Done in {s} seconds.", err: "Something went wrong: {e}", empty: "Write something to translate first.",
    aboutH: "About the translator",
    a1: "The models come from the OPUS-MT research project at the University of Helsinki and are trained on millions of open parallel texts. They are free to use (Apache 2.0). Each direction is its own model of about 75 MB, downloaded from Hugging Face the first time and then kept in the browser.",
    a2: "The text is split into sentences that are translated one at a time. Everything is computed in the browser with WebAssembly, so a longer text can take a few seconds.",
    a3: "Small models make more mistakes than the big services: names, idioms and long sentences sometimes come out odd. The “Translate back” button shows how much of the content survives a round trip, which often says something about the quality.",
    a4: "The only things the page fetches from the internet are the model and the program that runs it. The text you write is never sent anywhere." }
};
const EX = {
  sv: ["Hej! Jag heter Kim och bor i Umeå. På helgerna gillar jag att åka skidor och dricka kaffe med vänner.", "Regeringen presenterade på tisdagen ett förslag om att bygga ut järnvägen mellan Stockholm och Göteborg. Arbetet beräknas ta tio år.", "Borta bra men hemma bäst. Man ska inte sälja skinnet innan björnen är skjuten."],
  en: ["Hi! My name is Kim and I live in Umeå. At weekends I like skiing and having coffee with friends.", "On Tuesday the government presented a proposal to expand the railway between Stockholm and Gothenburg. The work is expected to take ten years.", "There is no place like home. Don't count your chickens before they hatch."]
};
const MODELS = { "sv-en": "Xenova/opus-mt-sv-en", "en-sv": "Xenova/opus-mt-en-sv" };
let from = KIT.store.get("tr:from", KIT.lang === "en" ? "en" : "sv"), ai = null, busy = false;
const to = () => from === "sv" ? "en" : "sv";
async function getAi() {
  if (ai) return ai; ai = await import("../_kit/ai.js");
  ai.progressTracker(p => {
    if (!busy) return; const box = $("#prog");
    if (!p || p.ratio >= 1) { box.hidden = true; return; }
    box.hidden = false; $("#bar").style.width = (p.ratio * 100).toFixed(1) + "%";
    $("#progT").textContent = t("loading", { p: (p.loaded / 1e6).toFixed(0), t: (p.total / 1e6).toFixed(0) });
  });
  return ai;
}
function labels() { $("#fromL").textContent = t(from); $("#toL").textContent = t(to()); $("#src").lang = from; $("#dst").lang = to(); }
function split(text) { // paragraphs, then sentences; keeps the layout
  return text.split(/\n/).map(p => p.trim() ? p.match(/[^.!?…]+[.!?…]+["”’)]*\s*|[^.!?…]+$/g).map(s => s.trim()).filter(Boolean) : []);
}
async function translate(text, dir) {
  const a = await getAi(), paras = split(text), total = paras.reduce((n, p) => n + p.length, 0); let k = 0; const out = [];
  for (const p of paras) {
    const res = [];
    for (const s of p) { k++; $("#info").textContent = t("working", { i: k, n: total }); const r = await a.run("translation", MODELS[dir], s); res.push(r.text[0]); }
    out.push(res.join(" "));
  }
  return out.join("\n");
}
async function go() {
  const text = $("#src").value.trim(); if (!text) { $("#info").textContent = t("empty"); return; }
  if (busy) return; busy = true; $("#go").disabled = $("#back").disabled = true; $("#roundtrip").hidden = true; const t0 = performance.now();
  try { $("#dst").value = await translate(text, `${from}-${to()}`); $("#info").textContent = t("done", { s: ((performance.now() - t0) / 1000).toFixed(1).replace(".", KIT.lang === "sv" ? "," : ".") }); }
  catch (e) { $("#info").textContent = t("err", { e: e.message }); }
  finally { busy = false; $("#go").disabled = $("#back").disabled = false; $("#prog").hidden = true; }
}
async function roundtrip() {
  const text = $("#dst").value.trim(); if (!text || busy) return; busy = true; $("#go").disabled = $("#back").disabled = true; const t0 = performance.now();
  try { $("#rtText").textContent = await translate(text, `${to()}-${from}`); $("#roundtrip").hidden = false; $("#info").textContent = t("done", { s: ((performance.now() - t0) / 1000).toFixed(1).replace(".", KIT.lang === "sv" ? "," : ".") }); }
  catch (e) { $("#info").textContent = t("err", { e: e.message }); }
  finally { busy = false; $("#go").disabled = $("#back").disabled = false; $("#prog").hidden = true; }
}
$("#go").addEventListener("click", go);
$("#back").addEventListener("click", roundtrip);
$("#swap").addEventListener("click", () => { from = to(); KIT.store.set("tr:from", from); const d = $("#dst").value; if (d) { $("#src").value = d; $("#dst").value = ""; } $("#roundtrip").hidden = true; labels(); });
$("#copy").addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#dst").value); $("#info").textContent = t("copied"); } catch (e) {} });
$("#src").addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); go(); } });
$$("[data-ex]").forEach(b => b.addEventListener("click", () => { $("#src").value = EX[from][+b.dataset.ex]; $("#dst").value = ""; $("#roundtrip").hidden = true; }));
KIT.i18n(D, () => { labels(); if (!$("#src").value) $("#src").value = EX[from][0]; });
